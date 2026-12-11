import json
from pathlib import Path

import httpx
import pytest
from sqlalchemy import select
from pydantic import SecretStr

from app import opening_labels, redaction
from app.config import settings
from app.db import SessionLocal
from app.models import MessageAssessment, TriageLabel
from tests.test_core import new_client_request, staff_get


CASES = json.loads(Path(__file__).with_name("opening_label_cases.json").read_text(encoding="utf8"))


def result(label):
    return {"status": "completed", "output": [{"type": "message", "content": [
        {"type": "output_text", "text": json.dumps({"label": label})}]}]}


def test_golden_outbound_payloads(monkeypatch):
    monkeypatch.setattr(settings, "openai_api_key", SecretStr("test"))
    for case in CASES:
        sent = []

        def capture(request):
            payload = json.loads(request.content)
            assert payload["store"] is False
            assert set(payload) == {"store", "model", "input", "instructions", "text", "reasoning", "max_output_tokens"}
            sent.append(payload["input"])
            return httpx.Response(200, json=result("needs_review"))

        with httpx.Client(transport=httpx.MockTransport(capture)) as client:
            opening_labels.classify(case["body"], client)
        assert sent == ([] if case["input"] is None else [case["input"]]), case["id"]


@pytest.mark.parametrize(("body", "expected"), [
    ("Hey team! thanks for the work you've done. kudos", TriageLabel.no_action_needed),
    ("hey team thanks kudos", TriageLabel.no_action_needed),
    ("hey team thanks kudos please call me", TriageLabel.needs_review),
    ("Hi team, thank you for your help!", TriageLabel.no_action_needed),
    ("Hey team! thanks for the work you've done. Could you check my balance?", TriageLabel.needs_review),
    ("Thanks for your help. Still waiting.", TriageLabel.needs_review),
    ("Thanks for your help?", TriageLabel.needs_review),
    ("Thank you for yesterday!", TriageLabel.no_action_needed),
    ("URGENT - thank you, I've found it now!", TriageLabel.no_action_needed),
    ("Thanks so much for all your help today, really appreciated.", TriageLabel.no_action_needed),
    ("Thanks, but where do I send my new address", TriageLabel.needs_review),
    ("Thank you. Also I've moved house.", TriageLabel.needs_review),
])
def test_local_check_on_no_action_label(monkeypatch, body, expected):
    monkeypatch.setattr(settings, "openai_api_key", SecretStr("test"))
    with httpx.Client(transport=httpx.MockTransport(
        lambda request: httpx.Response(200, json=result("no_action_needed"))
    )) as client:
        assert opening_labels.classify(body, client) == expected


@pytest.mark.parametrize("failure", ["initialisation", "analysis", "masking"])
def test_redaction_failure_skips_provider(monkeypatch, failure):
    from unittest.mock import Mock

    analyzer, anonymizer = Mock(), Mock()
    engines = Mock(return_value=(analyzer, anonymizer))
    stage = {"initialisation": engines, "analysis": analyzer.analyze, "masking": anonymizer.anonymize}
    stage[failure].side_effect = RuntimeError("synthetic redaction failure")
    monkeypatch.setattr(redaction, "_engines", engines)
    client = Mock(spec=httpx.Client)
    assert opening_labels.classify("Please contact ana@example.test", client) == TriageLabel.skipped
    client.post.assert_not_called()


def test_worker_labels_only_original_submission(login, monkeypatch):
    monkeypatch.setattr(settings, "openai_api_key", SecretStr("test"))
    client, staff = login("elena"), login("maya")
    rid = new_client_request(client, subject="Hidden subject", body="Thanks!")
    before = staff_get(staff, rid)
    assert before["triage_label"] == "pending"
    seen = []

    def fake_provider(self, url, *, headers, json):
        seen.append(json["input"])
        return httpx.Response(200, json=result("no_action_needed"), request=httpx.Request("POST", url))

    with monkeypatch.context() as patch:
        patch.setattr(httpx.Client, "post", fake_provider)
        assert opening_labels.process_one()
    assert seen == ["Thanks!"]
    after = staff_get(staff, rid)
    assert after == {**before, "triage_label": "no_action_needed"}
    assert "triage_label" not in client.get("/api/client/requests").text
    assert "triage_label" not in client.get(f"/api/client/requests/{rid}").text
    base = f"/api/staff/requests/{rid}"
    staff.post(base + "/messages", json={"kind": "note", "body": "Private note"})
    staff.post(base + "/messages", json={"kind": "reply", "body": "Reply"})
    staff.post(f"/api/staff/messages/{before['messages'][0]['id']}/triage", json={"decision": "same_request"})
    staff.post(base + "/close", json={"outcome": "Resolved", "version": before["version"]})
    # A message on the closed request is classified too (T1/T5 situations).
    client.post(f"/api/client/requests/{rid}/messages", json={"body": "Where should I send my new address?"})
    with monkeypatch.context() as patch:
        patch.setattr(httpx.Client, "post", fake_provider)
        assert opening_labels.process_one()
    assert seen[-1] == "Where should I send my new address?"
    # The model said "no action", but the message asks something: downgraded.
    assert staff_get(staff, rid)["triage_label"] == "needs_review"
    msg_id = staff_get(staff, rid)["messages"][-1]["id"]
    split = staff.post(f"/api/staff/messages/{msg_id}/triage", json={"decision": "new_request", "subject": "New"})
    assert split.status_code == 200 and split.json()["triage_label"] is None
    assert not opening_labels.process_one()


def test_failure_retry_and_conservative_dismissal(login, monkeypatch):
    monkeypatch.setattr(settings, "openai_api_key", SecretStr("test"))
    rid = new_client_request(login("elena"), body="Thanks but can you check?")
    responses = iter([(429, {}), (200, result("no_action_needed"))])

    def provider(self, url, **kwargs):
        status, response = next(responses)
        return httpx.Response(status, json=response, request=httpx.Request("POST", url))

    monkeypatch.setattr(httpx.Client, "post", provider)
    assert opening_labels.process_one()
    with SessionLocal.begin() as db:
        job = db.scalar(select(MessageAssessment).where(MessageAssessment.request_id == rid))
        assert job.label == TriageLabel.pending and job.attempts == 1
        job.available_at = job.available_at.replace(year=2000)
    assert opening_labels.process_one()
    with SessionLocal() as db:
        assert db.scalar(select(MessageAssessment.label).where(MessageAssessment.request_id == rid)) == TriageLabel.needs_review


def test_disabled_by_default_and_provider_refusal(login, monkeypatch):
    client, staff = login("elena"), login("leo")
    rid = new_client_request(client)
    assert staff_get(staff, rid)["triage_label"] is None
    monkeypatch.setattr(settings, "openai_api_key", SecretStr("test"))
    rid = new_client_request(client, body="Please confirm.")
    response = {"status": "completed", "output": [{"type": "message", "content": [{"type": "refusal"}]}]}
    with monkeypatch.context() as patch:
        patch.setattr(httpx.Client, "post", lambda *a, **kw: httpx.Response(200, json=response, request=httpx.Request("POST", "https://example.test")))
        assert opening_labels.process_one()
    assert staff_get(staff, rid)["triage_label"] == "unavailable"

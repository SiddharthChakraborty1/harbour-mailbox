"""The behaviours Harbour must be able to rely on."""


def new_client_request(client, subject="Question", body="Hello"):
    r = client.post("/api/client/requests", json={"subject": subject, "body": body})
    assert r.status_code == 201, r.text
    return r.json()["id"]


def staff_get(staff, request_id):
    r = staff.get(f"/api/staff/requests/{request_id}")
    assert r.status_code == 200, r.text
    return r.json()


def take(staff, request_id, owner_id, reason=None):
    version = staff_get(staff, request_id)["version"]
    return staff.post(f"/api/staff/requests/{request_id}/assign",
                      json={"owner_id": owner_id, "reason": reason, "version": version})


# ---------- boundaries from the brief ----------

def test_internal_note_never_reaches_the_client(login, users):
    elena, leo = login("elena"), login("leo")
    rid = new_client_request(elena)
    leo.post(f"/api/staff/requests/{rid}/messages", json={"kind": "note", "body": "SECRET-NOTE"})
    leo.post(f"/api/staff/requests/{rid}/messages", json={"kind": "reply", "body": "Visible reply"})

    detail = elena.get(f"/api/client/requests/{rid}")
    listing = elena.get("/api/client/requests")
    assert "SECRET-NOTE" not in detail.text and "SECRET-NOTE" not in listing.text
    assert [m["body"] for m in detail.json()["messages"]] == ["Hello", "Visible reply"]
    # Staff-only data isn't even part of the client response shape.
    assert not {"events", "tasks", "kind"} & (detail.json().keys() | detail.json()["messages"][0].keys())


def test_client_cannot_see_or_write_to_another_clients_request(login, users):
    elena, sam = login("elena"), login("sam")
    rid = new_client_request(elena, body="Elena's private message")

    assert sam.get(f"/api/client/requests/{rid}").status_code == 404
    assert sam.post(f"/api/client/requests/{rid}/messages", json={"body": "hi"}).status_code == 404
    assert "Elena's private message" not in sam.get("/api/client/requests").text


def test_clients_cannot_use_staff_api_and_anonymous_users_get_nothing(login, users):
    from fastapi.testclient import TestClient
    from app.main import app
    assert login("elena").get("/api/staff/requests").status_code == 403
    assert TestClient(app).get("/api/client/requests").status_code == 401


def test_deferred_sections_and_compact_writes(login, users):
    client, staff = login("elena"), login("leo")
    rid = new_client_request(client)
    base = f"/api/staff/requests/{rid}"
    initial = staff.get(base, params={"compact": True}).json()
    assert initial["unsorted_messages"] and initial["open_tasks"] == 0
    assert {"messages", "tasks", "events"}.isdisjoint(initial)

    saved = staff.post(base + "/messages?compact=true", json={"kind": "note", "body": "Internal only"})
    assert saved.status_code == 200
    assert {"messages", "tasks", "events"}.isdisjoint(saved.json())
    full = staff_get(staff, rid)
    for section, field in [("messages", "messages"), ("tasks", "tasks"), ("history", "events")]:
        assert staff.get(f"{base}/{section}").json() == full[field]
        assert client.get(f"{base}/{section}").status_code == 403
        assert staff.get(f"/api/staff/requests/{rid + 1000}/{section}").status_code == 404
    assert full["messages"][-1]["body"] == "Internal only"
    assert "Internal only" not in client.get(f"/api/client/requests/{rid}").text


# ---------- the workflow rules ----------

def test_cannot_close_while_a_task_is_open(login, users):
    elena, maya = login("elena"), login("maya")
    rid = new_client_request(elena)
    take(maya, rid, users["maya"])
    first_msg = staff_get(maya, rid)["messages"][0]["id"]
    maya.post(f"/api/staff/messages/{first_msg}/triage", json={"decision": "same_request"})
    maya.post(f"/api/staff/requests/{rid}/tasks", json={"description": "Signed form", "waiting_on": "client"})
    detail = staff_get(maya, rid)
    assert detail["waiting_on_client"] is True

    r = maya.post(f"/api/staff/requests/{rid}/close", json={"outcome": "Done", "version": detail["version"]})
    assert r.status_code == 400 and "task" in r.json()["detail"]

    task_id = detail["tasks"][0]["id"]
    maya.patch(f"/api/staff/requests/{rid}/tasks/{task_id}", json={"status": "done"})
    r = maya.post(f"/api/staff/requests/{rid}/close",
                  json={"outcome": "Signed form received", "version": staff_get(maya, rid)["version"]})
    assert r.status_code == 200 and r.json()["status"] == "closed"


def test_moving_someone_elses_request_needs_a_reason_and_is_recorded(login, users):
    elena, maya, leo = login("elena"), login("maya"), login("leo")
    rid = new_client_request(elena)
    take(maya, rid, users["maya"])

    assert take(leo, rid, users["leo"]).status_code == 400          # no reason given
    r = take(leo, rid, users["leo"], reason="Maya on leave")
    assert r.status_code == 200
    body = r.json()
    assert body["owner"]["id"] == users["leo"]
    assert body["acknowledged_at"] is not None                       # picked it himself
    last = body["events"][-1]
    assert last["type"] == "reassigned" and last["data"]["reason"] == "Maya on leave"
    assert last["data"]["from_name"] == "Maya" and last["actor"]["id"] == users["leo"]


def test_assigning_to_someone_else_needs_their_acknowledgement(login, users):
    elena, maya = login("elena"), login("maya")
    rid = new_client_request(elena)
    body = take(maya, rid, users["leo"]).json()
    assert body["unacknowledged"] is True


def test_task_given_to_a_colleague_appears_in_their_work(login, users):
    elena, leo, maya = login("elena"), login("leo"), login("maya")
    rid = new_client_request(elena)
    take(leo, rid, users["leo"])
    leo.post(f"/api/staff/requests/{rid}/tasks",
             json={"description": "Check proof of address", "waiting_on": "us", "assignee_id": users["maya"]})

    mine = {r["id"]: r for r in maya.get("/api/staff/requests?view=mine").json()}
    assert rid in mine and mine[rid]["my_tasks"] == ["Check proof of address"]
    assert mine[rid]["owner"]["id"] == users["leo"]          # Leo still owns the request


def test_tasks_need_an_owner_first(login, users):
    elena, maya = login("elena"), login("maya")
    rid = new_client_request(elena)
    r = maya.post(f"/api/staff/requests/{rid}/tasks", json={"description": "Signed form", "waiting_on": "client"})
    assert r.status_code == 400 and "owner" in r.json()["detail"]


def test_reply_by_a_colleague_is_allowed_but_recorded(login, users):
    elena, maya, leo = login("elena"), login("maya"), login("leo")
    rid = new_client_request(elena)
    take(maya, rid, users["maya"])
    r = leo.post(f"/api/staff/requests/{rid}/messages", json={"kind": "reply", "body": "Covering for Maya"})
    assert r.status_code == 200
    last = r.json()["events"][-1]
    assert last["type"] == "replied" and last["data"]["by_owner"] is False and last["data"]["owner_name"] == "Maya"


def test_stale_version_is_rejected_instead_of_overwriting(login, users):
    elena, maya, leo = login("elena"), login("maya"), login("leo")
    rid = new_client_request(elena)
    seen = staff_get(maya, rid)["version"]          # both screens show this version
    assert take(leo, rid, users["leo"]).status_code == 200
    r = maya.post(f"/api/staff/requests/{rid}/assign",
                  json={"owner_id": users["maya"], "reason": "x", "version": seen})
    assert r.status_code == 409
    assert staff_get(maya, rid)["owner"]["id"] == users["leo"]


def test_reply_on_closed_request_waits_for_triage_and_can_be_split(login, users):
    elena, maya = login("elena"), login("maya")
    rid = new_client_request(elena, subject="Application")
    take(maya, rid, users["maya"])
    first_msg = staff_get(maya, rid)["messages"][0]["id"]
    maya.post(f"/api/staff/messages/{first_msg}/triage", json={"decision": "same_request"})
    maya.post(f"/api/staff/requests/{rid}/close", json={"outcome": "Submitted", "version": staff_get(maya, rid)["version"]})

    elena.post(f"/api/client/requests/{rid}/messages", json={"body": "Also, I've moved."})
    old = staff_get(maya, rid)
    assert old["status"] == "closed" and old["needs_triage"] is True          # nothing reopened
    triage_ids = [r["id"] for r in maya.get("/api/staff/requests?view=triage").json()]
    assert rid in triage_ids

    new_msg = old["messages"][-1]["id"]
    r = maya.post(f"/api/staff/messages/{new_msg}/triage",
                  json={"decision": "new_request", "subject": "Change of address", "owner_id": users["maya"]})
    new = r.json()
    assert new["id"] != rid and new["parent"]["id"] == rid
    assert [m["body"] for m in new["messages"]] == ["Also, I've moved."]
    old = staff_get(maya, rid)
    assert old["status"] == "closed" and old["needs_triage"] is False
    assert old["follow_ups"][0]["id"] == new["id"]


def test_triage_choices_depend_on_the_request_state(login, users):
    client, staff = login("elena"), login("maya")

    # Brand-new request (no owner, one message): can't be split, can be closed as "no action".
    spam = new_client_request(client, body="Thanks again for everything!")
    first = staff_get(staff, spam)["messages"][0]["id"]
    rejected = staff.post(f"/api/staff/messages/{first}/triage", json={"decision": "new_request", "subject": "x"})
    assert rejected.status_code == 400 and "closed" in rejected.json()["detail"]
    dismissed = staff.post(f"/api/staff/messages/{first}/triage", json={"decision": "no_action"}).json()
    assert dismissed["status"] == "closed" and dismissed["outcome"] == "No action needed"

    # Open request that already has an owner: the message can only be kept.
    rid = new_client_request(client)
    base = f"/api/staff/requests/{rid}"
    take(staff, rid, users["maya"])
    before = staff_get(staff, rid)
    path = f"/api/staff/messages/{before['messages'][0]['id']}/triage"
    for decision in ("no_action", "new_request"):
        rejected = staff.post(path, json={"decision": decision, "subject": "Follow-up"})
        assert rejected.status_code == 400 and "closed" in rejected.json()["detail"]
    assert staff_get(staff, rid) == before
    assert staff.post(path, json={"decision": "same_request"}).status_code == 200
    assert staff.post(base + "/close", json={"version": before["version"], "outcome": "Answered"}).status_code == 200

    client.post(f"/api/client/requests/{rid}/messages", json={"body": "Thank you"})
    msg_id = staff_get(staff, rid)["messages"][-1]["id"]
    dismissed = staff.post(f"/api/staff/messages/{msg_id}/triage", json={"decision": "no_action"}).json()
    assert dismissed["status"] == "closed" and dismissed["unsorted_messages"] is False

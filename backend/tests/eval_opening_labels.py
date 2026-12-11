"""Explicit live model evaluation, using only the synthetic golden set."""
import json
from pathlib import Path

import httpx

from app.config import settings
from app.opening_labels import classify


def main():
    if not settings.openai_api_key:
        raise SystemExit("Set OPENAI_API_KEY in the backend environment to run the live evaluation.")
    cases = json.loads(Path(__file__).with_name("opening_label_cases.json").read_text(encoding="utf8"))
    errors = 0
    with httpx.Client(timeout=20, trust_env=False) as client:
        for case in cases:
            label = classify(case["body"], client)
            if label != case["label"]:
                errors += 1
                print(f"{case['id']}: expected {case['label']}, received {label.value}")
    print(f"{settings.openai_model}: {len(cases) - errors}/{len(cases)} expected outcomes")
    raise SystemExit(bool(errors))


if __name__ == "__main__":
    main()

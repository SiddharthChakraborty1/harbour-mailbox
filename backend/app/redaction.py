"""Local English PII masking for the client-authored portion of an email."""
import logging
import re
from functools import lru_cache


TAIL = re.compile(
    r"^\s*(?:>.*|--\s*|[- ]*(?:original|forwarded) message[- :]*|on .+ wrote:|"
    r"(?:from|sent|to|subject):.*|(?:kind regards|best regards|regards|best wishes)[,.!]?)\s*$",
    re.I | re.M,
)

# Keep the address recognizer local even for private domains and .test.
# Specific structured identifiers complement spaCy's English entity model.
PATTERNS = {
    "EMAIL_ADDRESS": r"[\w.+%-]+@[\w.-]+\.[\w-]+",
    "URL": r"\b(?:https?://|www\.)[^\s<>]+",
    "POLICY_REFERENCE": r"\b[A-Z]{2,12}-\d[\w-]*\b|"
                        r"(?<=\b(?:policy|member|plan)\s+(?:reference|number|id|no\.?)"
                        r"(?:\s+is)?[ \t:#]+)(?=[\w/-]*\d)[\w/-]+\b",
    "UK_SORT_CODE": r"\b\d{2}[- ]\d{2}[- ]\d{2}\b",
    "ACCOUNT_NUMBER": r"\b\d{8,}\b",
    "PHONE_NUMBER": r"(?<!\w)(?:\+44\s?(?:\(0\)\s?)?|0)(?:\d[\s()-]?){9}\d\b",
    "MONEY": r"(?:[£€$]\s?\d[\d,]*(?:\.\d{2})?)",
    "LOCATION": r"\b\d{1,5}\s+(?:[\w'-]+\s+){1,4}(?:lane|road|street|avenue|drive|close|way)\b"
                r"(?:,\s*[\w '-]+?\s+[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}\b)?",
    "UK_POSTCODE": r"\b[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}\b",
    "PERSON": r"(?i:(?<=\bhi )|(?<=\bdear )|(?<=\bhello )|(?<=\bthis is )|(?<=\bmy name is )|"
              r"(?<=\bbrother )|(?<=\bsister )|(?<=\bpartner )|(?<=\bname: ))"
              r"(?-i:[\p{Lu}][\p{L}'’-]*(?:[ \t]+[\p{Lu}][\p{L}'’-]*){0,3})",
}


@lru_cache(maxsize=1)
def _engines():
    from presidio_analyzer import AnalyzerEngine, Pattern, PatternRecognizer, RecognizerRegistry
    from presidio_analyzer.nlp_engine import SpacyNlpEngine
    from presidio_analyzer.predefined_recognizers import (
        CreditCardRecognizer, IbanRecognizer, IpRecognizer, PhoneRecognizer, SpacyRecognizer, UsSsnRecognizer,
    )
    from presidio_anonymizer import AnonymizerEngine
    from spacy.util import is_package

    model = "en_core_web_sm"
    if not is_package(model):
        raise RuntimeError("The local English redaction model is missing")
    nlp = SpacyNlpEngine(models=[{"lang_code": "en", "model_name": model}])
    registry = RecognizerRegistry(supported_languages=["en"])
    for recognizer in (SpacyRecognizer(), CreditCardRecognizer(), IbanRecognizer(), IpRecognizer(),
                       PhoneRecognizer(supported_regions=["GB", "US"]), UsSsnRecognizer()):
        registry.add_recognizer(recognizer)
    for entity, expression in PATTERNS.items():
        registry.add_recognizer(PatternRecognizer(
            supported_entity=entity, patterns=[Pattern(entity, expression, 0.9)],
        ))
    return AnalyzerEngine(nlp_engine=nlp, registry=registry, supported_languages=["en"]), AnonymizerEngine()


def mask_opening_body(body: str) -> str | None:
    text = TAIL.split(body.replace("\r\n", "\n"), maxsplit=1)[0].strip()
    if not text:
        return None
    try:
        analyzer, anonymizer = _engines()
        spans = analyzer.analyze(text=text, language="en", score_threshold=0.35)
        return anonymizer.anonymize(text=text, analyzer_results=spans).text
    except Exception:
        # No raw fallback or exception details: a recognizer error can contain text.
        logging.getLogger(__name__).warning("Local redaction unavailable; skipping opening label")
        return None

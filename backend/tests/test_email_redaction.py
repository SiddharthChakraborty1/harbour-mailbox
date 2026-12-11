"""Synthetic correspondence. Exercise the production redactor without a provider call."""
import pytest

from app.redaction import mask_opening_body


TRANSFER_EMAIL = """Hi Maya,

I posted my signed transfer form last Thursday. My policy reference is DEMO-48127.
Could you confirm it arrived before my appointment on Tuesday?
If a page is missing, you can reach me at nina.patel+forms@example.test or on 07700 900184.

Kind regards,
Nina Patel"""


@pytest.mark.parametrize(("body", "private", "expected"), [
    pytest.param(
        TRANSFER_EMAIL,
        ["Maya", "Nina", "Patel", "DEMO-48127", "Tuesday", "nina.patel+forms@example.test", "07700 900184"],
        "Could you confirm it arrived before my appointment on <DATE_TIME>?",
        id="policy-reference-plus-address-and-phone",
    ),
    pytest.param(
        """Hello, this is Léa Moreau. My new postal address is 17 Fiction Lane, Bristol BS0 0ZZ.
Please update the address on my statements. I still use lea.moreau@example.test for email.""",
        ["Léa", "Moreau", "17 Fiction Lane", "Bristol", "BS0 0ZZ", "lea.moreau@example.test"],
        "Please update the address on my statements.",
        id="unicode-name-and-postal-address",
    ),
    pytest.param(
        """Could you check the document at https://portal.example.test/confirm/IvoChen?token=DEMO-881?
My brother Ivo Chen shared it with me. His email is ivo.chen@example.test.

Best wishes,
Ada Chen""",
        ["Ada", "Ivo", "Chen", "portal.example.test", "IvoChen", "DEMO-881", "ivo.chen@example.test"],
        "My brother <PERSON> shared it with me.",
        id="third-party-and-private-link",
    ),
    pytest.param(
        """Thanks, I've found it now!

On Friday, Ravi Shah <ravi.shah@example.test> wrote:
Could you confirm the balance of £18,450 on account DEMO-771?""",
        ["Ravi", "Shah", "ravi.shah@example.test", "18,450", "DEMO-771"],
        "Thanks, I've found it now!",
        id="quoted-correspondence-and-balance",
    ),
    pytest.param(
        """Any update?

-----Original Message-----
From: Ana Silva <ana.silva@example.test>
Subject: Documents for Theo Silva, date of birth 14/03/1988
Please send the signed copy to theo.silva@example.test.""".replace("\n", "\r\n"),
        ["Ana", "Silva", "Theo", "ana.silva@example.test", "14/03/1988", "theo.silva@example.test"],
        "Any update?",
        id="forwarded-headers-and-date-of-birth",
    ),
    pytest.param(
        """Please resend the appointment details to confirm+urgent@example.test.
My old email, thanks@example.test, is no longer monitored.
Regards,
Bea Green""",
        ["Bea", "Green", "confirm+urgent@example.test", "thanks@example.test"],
        "My old email, <EMAIL_ADDRESS>, is no longer monitored.",
        id="intent-words-inside-email-addresses",
    ),
    pytest.param(
        """Would you verify the payment of £2,340 to Kay Ellis?
The sort code was 00-00-00 and the account was 00001234. My email is milo.yu@example.test.

Best regards,
Milo Yu""",
        ["Kay", "Ellis", "2,340", "00-00-00", "00001234", "Milo", "Yu", "milo.yu@example.test"],
        "The sort code was <UK_SORT_CODE> and the account was <ACCOUNT_NUMBER>.",
        id="payment-and-bank-details",
    ),
    pytest.param(
        """Client details for your records
Name: Amira Diaz
Email: amira.diaz@example.test
Member number: DEMO-7755""",
        ["Amira", "Diaz", "amira.diaz@example.test", "DEMO-7755"],
        "Member number: <POLICY_REFERENCE>",
        id="identifiers-only-masked",
    ),
])
def test_email_redaction(body, private, expected):
    actual = mask_opening_body(body)
    assert actual is not None
    for value in private:
        assert value.casefold() in body.casefold()
        assert value.casefold() not in actual.casefold()
    assert expected in actual


def test_harbour_reference_without_demo_prefix():
    assert mask_opening_body("Could you check policy number AB76Z93?") == (
        "Could you check policy number <POLICY_REFERENCE>?"
    )

"""Classify client messages that need sorting, not only openings.

One assessment per message (message_id becomes the key), so a request can
have one for its opening message and more for messages on it after closing.
Existing rows keep their data; only the table name and keys change.
"""
from alembic import op

revision = "7c1d2e3f4a5b"
down_revision = "56a79410d8ab"
branch_labels = None
depends_on = None


def upgrade():
    op.rename_table("opening_assessments", "message_assessments")
    op.drop_constraint("opening_assessments_pkey", "message_assessments", type_="primary")
    op.drop_constraint("opening_assessments_message_id_key", "message_assessments", type_="unique")
    op.create_primary_key("message_assessments_pkey", "message_assessments", ["message_id"])
    op.create_index("ix_message_assessments_request_id", "message_assessments", ["request_id"])


def downgrade():
    # Only safe while each request has at most one assessment.
    op.drop_index("ix_message_assessments_request_id", "message_assessments")
    op.drop_constraint("message_assessments_pkey", "message_assessments", type_="primary")
    op.create_unique_constraint("opening_assessments_message_id_key", "message_assessments", ["message_id"])
    op.create_primary_key("opening_assessments_pkey", "message_assessments", ["request_id"])
    op.rename_table("message_assessments", "opening_assessments")

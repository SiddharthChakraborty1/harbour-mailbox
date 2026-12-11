"""Queue and store assessments only for newly submitted client requests."""
from alembic import op
import sqlalchemy as sa

revision = "56a79410d8ab"
down_revision = "3e232f20b5e2"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "opening_assessments",
        sa.Column("request_id", sa.Integer, sa.ForeignKey("requests.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("message_id", sa.Integer, sa.ForeignKey("messages.id", ondelete="CASCADE"), unique=True, nullable=False),
        sa.Column("label", sa.String(20), nullable=False),
        sa.Column("attempts", sa.Integer, nullable=False),
        sa.Column("available_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )


def downgrade():
    op.drop_table("opening_assessments")

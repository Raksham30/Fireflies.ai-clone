from datetime import datetime, timezone
from typing import Annotated
from pydantic import AfterValidator, PlainSerializer


def _to_naive_utc(value: datetime) -> datetime:
    """Convert timezone-aware datetimes to naive UTC to match SQLite storage."""
    if value.tzinfo is not None:
        return value.astimezone(timezone.utc).replace(tzinfo=None)
    return value


def _serialize_utc(value: datetime) -> str:
    """Serialize naive UTC datetimes with an explicit Z suffix."""
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    else:
        value = value.astimezone(timezone.utc)
    return value.isoformat().replace("+00:00", "Z")


UTCDatetime = Annotated[
    datetime,
    AfterValidator(_to_naive_utc),
    PlainSerializer(_serialize_utc, return_type=str),
]

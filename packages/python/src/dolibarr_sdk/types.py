"""Types of the records and answers. The records are named as in Dolibarr, e.g. `Facture` for invoices."""

from __future__ import annotations

from typing import Literal, NotRequired, TypedDict

from ._generated.entities import *
from ._pagination import Page, Pagination


class Success(TypedDict):
    code: int
    message: NotRequired[str]


class SuccessResponse(TypedDict):
    """Dolibarr's usual confirmation of an action."""

    success: Success


class Login(TypedDict):
    code: int
    token: str
    entity: int | str
    message: str


class LoginResponse(TypedDict):
    """Answer of `auth.login`."""

    success: Login


class Status(TypedDict):
    code: int
    dolibarr_version: str
    access_locked: str
    # Missing in production mode.
    environment: NotRequired[str]
    timestamp_now_utc: NotRequired[int]
    timestamp_php_tz: NotRequired[str]
    date_tz: NotRequired[str]


class StatusResponse(TypedDict):
    """Answer of `status.get`."""

    success: Status


DocumentContent = TypedDict(
    "DocumentContent",
    {
        "filename": str,
        "content-type": str,
        "filesize": int | Literal[False],
        "content": str,
        "encoding": str,
        "langcode": NotRequired[str],
        "template": NotRequired[str | None],
    },
)
"""A file, encoded as stated in `encoding` (Dolibarr uses base64)."""

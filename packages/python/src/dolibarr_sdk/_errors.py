from __future__ import annotations

import re
from typing import Any


class DolibarrError(Exception):
    """Base class of all errors raised for a failed request."""

    def __init__(self, method: str, path: str, detail: str) -> None:
        super().__init__(method, path, detail)
        self.method = method
        self.path = path
        self._detail = detail

    def __str__(self) -> str:
        return f"{self.method} {self.path}: {self._detail}"


class DolibarrApiError(DolibarrError):
    """Dolibarr answered, but with an error or with something that is not JSON."""

    status: int
    """HTTP status. Can be 200, e.g. for the HTML page shown while the API module is disabled."""
    body: Any
    """Parsed JSON body, or the raw text."""

    def __init__(self, method: str, path: str, status: int, body: Any) -> None:
        super().__init__(method, path, f"{status} {_describe(body)}".rstrip())
        self.args = (method, path, status, body)  # what pickle passes to __init__
        self.status = status
        self.body = body


class DolibarrConnectionError(DolibarrError):
    """No usable answer from the server: network failure or timeout."""

    timeout: bool

    def __init__(self, method: str, path: str, detail: str, timeout: bool) -> None:
        super().__init__(method, path, detail)
        self.args = (method, path, detail, timeout)
        self.timeout = timeout


def _describe(body: Any) -> str:
    error = body.get("error") if isinstance(body, dict) else None
    if isinstance(error, dict) and isinstance(error.get("message"), str):
        # RestException puts its details next to code and message, under numeric keys.
        details = dict.fromkeys(str(value) for key, value in error.items() if key.isdecimal() and value)
        return f"{error['message']} ({', '.join(details)})" if details else str(error["message"])
    if not isinstance(body, str):
        return ""
    text = " ".join(re.sub(r"<[^>]*>", " ", body).split())
    return f"{text[:300]}…" if len(text) > 300 else text

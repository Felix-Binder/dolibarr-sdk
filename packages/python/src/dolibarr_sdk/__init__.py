"""Typed SDK for the complete Dolibarr REST API."""

from ._client import AsyncDolibarr, Dolibarr
from ._errors import DolibarrApiError, DolibarrConnectionError, DolibarrError
from ._pagination import Page, Pagination, paginate, paginate_async

__all__ = [
    "AsyncDolibarr",
    "Dolibarr",
    "DolibarrApiError",
    "DolibarrConnectionError",
    "DolibarrError",
    "Page",
    "Pagination",
    "paginate",
    "paginate_async",
]

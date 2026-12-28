from __future__ import annotations

import re
from collections.abc import AsyncIterator, Awaitable, Iterator
from typing import Any, Generic, Protocol, TypedDict, TypeVar, cast

from ._errors import DolibarrApiError

T = TypeVar("T")
T_co = TypeVar("T_co", covariant=True)


class Pagination(TypedDict):
    total: int
    page: int
    """Zero-based number of this page."""
    page_count: int
    limit: int


class Page(TypedDict, Generic[T]):
    data: list[T]
    pagination: Pagination


class FetchPage(Protocol[T_co]):
    def __call__(self, *, limit: int, page: int) -> T_co: ...


def _check(limit: int) -> None:
    if not isinstance(limit, int) or isinstance(limit, bool) or limit < 1:
        raise ValueError('Dolibarr: "limit" must be a positive integer to iterate')


def _read(result: Any, page: int, has_end_message: bool) -> tuple[list[Any], bool]:
    """Returns the records of a page and whether it was the last one."""
    if isinstance(result, dict) and "pagination" in result:
        return _records(result["data"]), page + 1 >= result["pagination"]["page_count"]
    records = _records(result)
    return records, not records and not has_end_message


def _records(result: Any) -> list[Any]:
    # PHP sends a list with gaps or custom keys as an object.
    return list(result.values()) if isinstance(result, dict) else result


def _is_end(error: DolibarrApiError, end_message: str | None) -> bool:
    return end_message is not None and error.status == 404 and re.search(end_message, str(error)) is not None


def paginate(
    fetch_page: FetchPage[list[T] | Page[T]], *, limit: int = 100, page: int = 0, end_message: str | None = None
) -> Iterator[T]:
    """Yields the records of all pages, one request per page.

    Dolibarr removes records the user may not read after it has cut the page, so a
    short page does not mean the end. Plain lists are read until a page is empty.

    Some endpoints answer 404 after the last page. With `end_message`, exactly the 404
    errors matching this pattern end the iteration, and empty pages do not.
    """
    _check(limit)
    while True:
        try:
            result = fetch_page(limit=limit, page=page)
        except DolibarrApiError as error:
            if _is_end(error, end_message):
                return
            raise
        records, last = _read(result, page, end_message is not None)
        yield from cast("list[T]", records)
        if last:
            return
        page += 1


async def paginate_async(
    fetch_page: FetchPage[Awaitable[list[T] | Page[T]]], *, limit: int = 100, page: int = 0, end_message: str | None = None
) -> AsyncIterator[T]:
    """Like `paginate`, for methods of `AsyncDolibarr`."""
    _check(limit)
    while True:
        try:
            result = await fetch_page(limit=limit, page=page)
        except DolibarrApiError as error:
            if _is_end(error, end_message):
                return
            raise
        records, last = _read(result, page, end_message is not None)
        for record in cast("list[T]", records):
            yield record
        if last:
            return
        page += 1

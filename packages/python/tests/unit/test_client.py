from __future__ import annotations

import asyncio
import json
import subprocess
import sys
from typing import Any

import httpx
import pytest
from helpers import Api, answer

from dolibarr_sdk import AsyncDolibarr, Dolibarr, DolibarrApiError, paginate, paginate_async

BASE = "http://localhost:3000/api/index.php"


def page(ids: list[int], number: int, count: int) -> httpx.Response:
    return answer({"data": [{"id": i} for i in ids], "pagination": {"total": 9, "page": number, "page_count": count, "limit": 1}})


def not_found(message: str) -> httpx.Response:
    return answer({"error": {"code": 404, "message": f"Not Found: {message}"}}, 404)


def test_reads_one_record(api: Api) -> None:
    assert api.call(lambda d: d.invoices.get(42), answer({"ref": "FA-1"}))["ref"] == "FA-1"
    assert (api.requests[0].method, str(api.requests[0].url)) == ("GET", f"{BASE}/invoices/42")


def test_creates_a_record(api: Api) -> None:
    assert api.call(lambda d: d.thirdparties.create({"name": "ACME", "client": 1}), answer(7)) == 7
    assert (api.requests[0].method, str(api.requests[0].url)) == ("POST", f"{BASE}/thirdparties")
    assert json.loads(api.requests[0].content) == {"name": "ACME", "client": 1}


def test_sends_named_body_parameters_and_omits_the_others(api: Api) -> None:
    api.call(lambda d: d.documents.upload(filename="a.txt", modulepart="invoice", ref="FA-1"), answer("ok"))
    assert json.loads(api.requests[0].content) == {"filename": "a.txt", "modulepart": "invoice", "ref": "FA-1"}


def test_sends_no_body_when_all_named_parameters_are_omitted(api: Api) -> None:
    api.call(lambda d: d.orders.validate(1), answer({}))
    assert api.requests[0].content == b""


def test_passes_request_options_through(api: Api) -> None:
    api.call(lambda d: d.invoices.get(1, headers={"X-A": "1"}, timeout=9), answer({}))
    assert api.requests[0].headers["X-A"] == "1"
    assert api.requests[0].extensions["timeout"]["read"] == 9


def test_reads_one_page_with_totals(api: Api) -> None:
    result = api.call(lambda d: d.products.list_page(limit=5), page([1], 0, 1))
    assert result["pagination"]["total"] == 9
    assert dict(api.requests[0].url.params) == {"limit": "5", "pagination_data": "1"}


def test_iterates_with_page_totals_past_an_empty_page(api: Api) -> None:
    result = api.call(lambda d: d.products.iterate(limit=1, sortfield="t.ref"), page([1], 0, 3), page([], 1, 3), page([2], 2, 3))
    assert [p["id"] for p in result] == [1, 2]
    assert [r.url.params["page"] for r in api.requests] == ["0", "1", "2"]
    assert {r.url.params["sortfield"] for r in api.requests} == {"t.ref"}


def test_iterates_plain_lists_until_an_empty_page(api: Api) -> None:
    result = api.call(lambda d: d.users.iterate(page=2), answer([{"id": 1}]), answer({"3": {"id": 2}}), answer([]))
    assert [u["id"] for u in result] == [1, 2]
    assert [dict(r.url.params) for r in api.requests][0] == {"limit": "100", "page": "2"}


@pytest.mark.parametrize(
    ("resource", "message"),
    [("thirdparties", "No third parties found"), ("thirdparties", "No customers found"), ("webhook", "Targets not found")],
)
def test_iterates_nothing_where_dolibarr_answers_404_for_an_empty_list(api: Api, resource: str, message: str) -> None:
    assert api.call(lambda d: getattr(d, resource).iterate(), not_found(message)) == []


NO_DOCUMENTS = "Search for modulepart invoice with Id 1 or Ref FA-1 does not return any document."


def test_iterates_documents_past_pages_emptied_by_the_content_type_filter(api: Api) -> None:
    answers = [answer([]), answer({"3": {"name": "a"}}), not_found(NO_DOCUMENTS)]
    assert api.call(lambda d: d.documents.iterate(modulepart="invoice", id=1), *answers) == [{"name": "a"}]


def test_still_reports_other_404_errors_while_iterating(api: Api) -> None:
    with pytest.raises(DolibarrApiError, match="Invoice not found"):
        api.call(lambda d: d.documents.iterate(modulepart="invoice", id=1), not_found("Invoice not found"))


def test_paginates_any_method_with_limit_and_page() -> None:
    calls: list[tuple[int, int]] = []

    def fetch(*, limit: int, page: int) -> list[int]:
        calls.append((limit, page))
        return [[1, 2], [3], []][page]

    async def fetch_async(*, limit: int, page: int) -> list[int]:
        return fetch(limit=limit, page=page)

    async def run() -> list[int]:
        return [n async for n in paginate_async(fetch_async, limit=2)]

    assert list(paginate(fetch, limit=2)) == [1, 2, 3] == asyncio.run(run())
    assert calls == [(2, 0), (2, 1), (2, 2)] * 2


def test_fetches_nothing_more_after_break() -> None:
    calls: list[int] = []

    def fetch(*, limit: int, page: int) -> list[int]:
        calls.append(page)
        return [1, 2]

    for _ in paginate(fetch):
        break
    assert calls == [0]


@pytest.mark.parametrize("limit", [0, -1, 1.5, True])
def test_rejects_a_limit_that_would_never_end(api: Api, limit: Any) -> None:
    with pytest.raises(ValueError, match="limit"):
        api.call(lambda d: d.users.iterate(limit=limit))
    assert api.requests == []


def test_never_sends_a_request_for_an_empty_id(api: Api) -> None:
    with pytest.raises(ValueError):
        api.call(lambda d: d.thirdparties.delete(""))
    assert api.requests == []


def test_closes_its_own_http_client_but_not_a_foreign_one() -> None:
    with Dolibarr("http://localhost") as dolibarr:
        own = dolibarr._http._client
    assert own.is_closed
    with httpx.Client() as foreign:
        with Dolibarr("http://localhost", http_client=foreign):
            pass
        assert not foreign.is_closed

    async def run() -> None:
        async with AsyncDolibarr("http://localhost") as client:
            inner = client._http._client
        assert inner.is_closed
        async with httpx.AsyncClient() as other:
            async with AsyncDolibarr("http://localhost", http_client=other):
                pass
            assert not other.is_closed

    asyncio.run(run())


def test_loads_the_types_of_the_records_only_on_demand() -> None:
    code = f"import sys; sys.path[:] = {sys.path}; import dolibarr_sdk; print('dolibarr_sdk.types' in sys.modules)"
    assert subprocess.run([sys.executable, "-c", code], capture_output=True, text=True, check=True).stdout == "False\n"

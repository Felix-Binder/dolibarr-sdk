"""Calls every generated method and compares the requests with Dolibarr's own list of endpoints."""

from __future__ import annotations

import inspect
import json
import re
from collections import Counter
from collections.abc import Iterator
from pathlib import Path
from typing import Any

from helpers import Api, answer

from dolibarr_sdk import Dolibarr

[SPEC] = (Path(__file__).parents[4] / "spec").glob("dolibarr-*.json")
ROUTES = json.loads(SPEC.read_text())["routes"]
OPTIONS = {"headers", "timeout"}
BASE = "/api/index.php"


def methods() -> Iterator[tuple[str, str, inspect.Signature]]:
    with Dolibarr("http://localhost") as dolibarr:
        for resource, value in vars(dolibarr).items():
            if not resource.startswith("_"):
                for name, method in inspect.getmembers(value, inspect.ismethod):
                    if not name.startswith("_") and name != "iterate":
                        yield resource, name, inspect.signature(method)


def expected(route: dict[str, Any], page: bool) -> tuple[Any, ...]:
    names = {place: {p["name"] for p in route["params"] if p["in"] == place} for place in ("query", "body")}
    query = names["query"] if page else names["query"] - {"pagination_data"}
    numbers = iter(range(1, 9))
    path = re.sub(r"\{\w+\}", lambda _: f"p{next(numbers)}", route["path"])
    return route["verb"], BASE + path, frozenset(query), frozenset(names["body"])


def test_every_endpoint_is_called_exactly_once_and_correctly(api: Api) -> None:
    sent: Counter[tuple[Any, ...]] = Counter()
    for resource, name, signature in methods():
        positional = [p.name for p in signature.parameters.values() if p.kind is p.POSITIONAL_OR_KEYWORD]
        named = {p.name for p in signature.parameters.values() if p.kind is p.KEYWORD_ONLY}
        assert named >= OPTIONS, f"{resource}.{name}"
        raw = "body" in positional
        args: list[Any] = [f"p{n + 1}" for n in range(len(positional) - raw)] + [{"request_data": 1}] * raw
        kwargs = {field: f"v-{field}" for field in named - OPTIONS}

        def use(d: Any, resource: str = resource, name: str = name, args: Any = args, kwargs: Any = kwargs) -> Any:
            return getattr(getattr(d, resource), name)(*args, **kwargs, headers={"X-Probe": "yes"}, timeout=7)

        result = api.call(use, answer("answer"))
        assert result == (None if name == "export_data" else "answer"), f"{resource}.{name}"
        [request] = api.requests
        assert request.headers["X-Probe"] == "yes"
        assert request.extensions["timeout"]["read"] == 7
        query = dict(request.url.params)
        body = json.loads(request.content) if request.content else {}
        assert query.pop("pagination_data", "1") == "1"
        for field, value in {**query, **body}.items():
            assert value == (1 if field == "request_data" else f"v-{field}"), f"{resource}.{name}"
        names = frozenset(query) | ({"pagination_data"} if "pagination_data" in request.url.params else set())
        sent[(request.method, request.url.path, names, frozenset(body))] += 1

    paged = [r for r in ROUTES if any(p["name"] == "pagination_data" for p in r["params"])]
    assert (len(ROUTES), len(paged)) == (577, 37)
    assert sent == Counter([expected(r, False) for r in ROUTES] + [expected(r, True) for r in paged])


def test_every_resource_that_can_be_paged_can_be_iterated() -> None:
    with Dolibarr("http://localhost") as dolibarr:
        for resource, name, signature in methods():
            if name == "list" and {"limit", "page"} <= set(signature.parameters):
                assert hasattr(getattr(dolibarr, resource), "iterate"), resource

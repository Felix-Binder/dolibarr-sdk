from __future__ import annotations

import asyncio
import json
from collections.abc import Callable
from typing import Any

import httpx

from dolibarr_sdk import AsyncDolibarr, Dolibarr

API_KEY = "geheim-1234"


def answer(body: Any, status: int = 200) -> httpx.Response:
    return httpx.Response(status, content=json.dumps(body), headers={"Content-Type": "application/json"})


class Api:
    """Runs the same call with the sync and the async client against prepared answers."""

    def __init__(self, asynchronous: bool) -> None:
        self.asynchronous = asynchronous
        self.requests: list[httpx.Request] = []

    def call(self, use: Callable[[Any], Any], *answers: httpx.Response | Exception, **config: Any) -> Any:
        self.requests = []
        queue = list(answers)

        def handle(request: httpx.Request) -> httpx.Response:
            self.requests.append(request)
            result = queue.pop(0)
            if isinstance(result, Exception):
                raise result
            return result

        options: dict[str, Any] = {"url": "http://localhost:3000", "api_key": API_KEY, **config}
        transport = httpx.MockTransport(handle)
        if not self.asynchronous:
            with httpx.Client(transport=transport) as http:
                result = use(Dolibarr(http_client=http, **options))
                return list(result) if hasattr(result, "__next__") else result

        async def run() -> Any:
            async with httpx.AsyncClient(transport=transport) as http:
                result = use(AsyncDolibarr(http_client=http, **options))
                if hasattr(result, "__anext__"):
                    return [item async for item in result]
                return await result

        return asyncio.run(run())

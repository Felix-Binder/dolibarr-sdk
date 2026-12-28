from __future__ import annotations

from collections.abc import Mapping
from typing import Any, Literal, Self

import httpx

from ._generated.api import AsyncResources, Resources
from ._http import AsyncHttpClient, Config, HttpClient, check_path

HttpMethod = Literal["GET", "POST", "PUT", "DELETE"]


class Dolibarr(Resources):
    """Client for the REST API of one Dolibarr installation.

    `url` works with or without `/api/index.php`. `api_key` is optional only for
    `auth.login`. `timeout` is the longest wait in seconds for the connection and for
    each part of the answer. With `http_client`, e.g. for a proxy, closing it is up to you.
    """

    def __init__(
        self,
        url: str,
        api_key: str | None = None,
        *,
        entity: int | None = None,
        timeout: float = 30,
        headers: Mapping[str, str] | None = None,
        http_client: httpx.Client | None = None,
    ) -> None:
        self._http = HttpClient(Config(url, api_key, entity=entity, timeout=timeout, headers=headers), http_client)
        super().__init__(self._http)

    def request(
        self,
        method: HttpMethod,
        path: str,
        *,
        query: Mapping[str, object] | None = None,
        body: object = None,
        headers: Mapping[str, str] | None = None,
        timeout: float | None = None,
    ) -> Any:
        """Calls any endpoint, e.g. one of a custom module: `request("GET", "/mymodule/things")`."""
        return self._http.request(method, check_path(path), query=query, body=body, headers=headers, timeout=timeout)

    def close(self) -> None:
        self._http.close()

    def __enter__(self) -> Self:
        return self

    def __exit__(self, *_: object) -> None:
        self.close()


class AsyncDolibarr(AsyncResources):
    """Like `Dolibarr`, for asyncio."""

    def __init__(
        self,
        url: str,
        api_key: str | None = None,
        *,
        entity: int | None = None,
        timeout: float = 30,
        headers: Mapping[str, str] | None = None,
        http_client: httpx.AsyncClient | None = None,
    ) -> None:
        self._http = AsyncHttpClient(Config(url, api_key, entity=entity, timeout=timeout, headers=headers), http_client)
        super().__init__(self._http)

    async def request(
        self,
        method: HttpMethod,
        path: str,
        *,
        query: Mapping[str, object] | None = None,
        body: object = None,
        headers: Mapping[str, str] | None = None,
        timeout: float | None = None,
    ) -> Any:
        """Calls any endpoint, e.g. one of a custom module: `request("GET", "/mymodule/things")`."""
        return await self._http.request(method, check_path(path), query=query, body=body, headers=headers, timeout=timeout)

    async def close(self) -> None:
        await self._http.close()

    async def __aenter__(self) -> Self:
        return self

    async def __aexit__(self, *_: object) -> None:
        await self.close()

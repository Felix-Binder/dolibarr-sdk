from __future__ import annotations

import json
import re
from collections.abc import Mapping
from typing import Any
from urllib.parse import quote, urlencode, urlsplit

import httpx

from ._errors import DolibarrApiError, DolibarrConnectionError

API_PATH = "/api/index.php"


class Config:
    def __init__(
        self,
        url: str,
        api_key: str | None = None,
        *,
        entity: int | None = None,
        timeout: float = 30,
        headers: Mapping[str, str] | None = None,
    ) -> None:
        self.base_url = _base_url(url)
        self.api_key = api_key.strip() if api_key else None
        if self.api_key and not re.fullmatch(r"[\x21-\x7e]+", self.api_key):
            raise ValueError('Dolibarr: "api_key" contains invalid characters')
        self.entity = entity
        self.timeout = timeout
        self.headers = dict(headers or {})


def _base_url(url: str) -> str:
    invalid = 'Dolibarr: "url" must be an absolute http(s) address, e.g. https://erp.example.com'
    if not isinstance(url, str):
        raise ValueError(invalid)
    try:
        parts = urlsplit(url.strip())
        parts.port  # raises for an invalid port
    except ValueError:
        # The original message may contain credentials.
        raise ValueError(invalid) from None
    if parts.scheme not in ("http", "https") or not parts.hostname:
        raise ValueError(invalid)
    if "@" in parts.netloc:
        raise ValueError('Dolibarr: "url" must not contain credentials, use "headers" for basic auth')
    root = f"{parts.scheme}://{parts.netloc}{parts.path}".rstrip("/")
    return root if root.endswith(API_PATH) else root + API_PATH


def build_path(template: str, params: Mapping[str, int | str]) -> str:
    """Fills the placeholders of a path.

    Empty values, dot segments and slashes are rejected: the URL would address a
    different endpoint. Dolibarr decodes `%2F` before routing, so encoding a slash
    does not help.
    """

    def fill(match: re.Match[str]) -> str:
        value = params[match[1]]
        valid = isinstance(value, (int, str)) and not isinstance(value, bool)
        text = str(value) if valid else ""
        if not text.strip() or text in (".", "..") or "/" in text:
            raise ValueError(f'Dolibarr: invalid value for "{match[1]}" in {template}')
        return quote(text, safe="")

    return re.sub(r"\{(\w+)\}", fill, template)


def check_path(path: str) -> str:
    """Checks the path of a custom request."""
    if not re.fullmatch(r"/[^?#\s]*", path) or re.search(r"/(\.|%2e){1,2}(/|$)", path, re.IGNORECASE):
        raise ValueError('Dolibarr: "path" must start with "/" and must not contain "?", "#", spaces, "." or ".." segments')
    return path


def compact(fields: Mapping[str, object]) -> dict[str, object] | None:
    """Drops omitted parameters. Without any left there is no body at all."""
    return {name: value for name, value in fields.items() if value is not None} or None


class _Exchange:
    """Builds one request and interprets its answer. Shared by the sync and the async client."""

    def __init__(
        self,
        config: Config,
        method: str,
        path: str,
        query: Mapping[str, object] | None,
        body: object,
        headers: Mapping[str, str] | None,
        timeout: float | None,
    ) -> None:
        self._method = method
        self._path = path
        self._timeout = config.timeout if timeout is None else timeout
        search = urlencode({k: int(v) if isinstance(v, bool) else v for k, v in (query or {}).items() if v is not None})
        sent = httpx.Headers({"Accept": "application/json", **config.headers})
        sent.update(headers)
        if body is not None:
            sent["Content-Type"] = "application/json"
        if config.api_key:
            sent["DOLAPIKEY"] = config.api_key
        if config.entity is not None:
            sent["DOLAPIENTITY"] = str(config.entity)
        self.arguments: dict[str, Any] = {
            "method": method,
            "url": config.base_url + path + (f"?{search}" if search else ""),
            "headers": sent,
            "content": None if body is None else json.dumps(body, ensure_ascii=False, allow_nan=False).encode(),
            "timeout": self._timeout,
            # Following a redirect would hand the API key to another server and turn POST into GET.
            "follow_redirects": False,
        }

    def failed(self, error: httpx.RequestError) -> DolibarrConnectionError:
        if isinstance(error, httpx.TimeoutException):
            return DolibarrConnectionError(self._method, self._path, f"no answer within {self._timeout} s", True)
        return DolibarrConnectionError(self._method, self._path, "connection failed", False)

    def result(self, response: httpx.Response) -> Any:
        status = response.status_code
        target = response.headers.get("Location")
        if 300 <= status < 400 and target:
            text = f'Redirect to {target}. Set "url" to the final address.'
            raise DolibarrApiError(self._method, self._path, status, text)
        if response.is_success and not response.content:
            return None
        try:
            body = json.loads(response.content)
        except ValueError:
            raise DolibarrApiError(self._method, self._path, status, response.text) from None
        if not response.is_success:
            raise DolibarrApiError(self._method, self._path, status, body)
        return body


class HttpClient:
    def __init__(self, config: Config, client: httpx.Client | None) -> None:
        self._config = config
        self._owned = client is None
        self._client = client or httpx.Client()

    def request(
        self,
        method: str,
        path: str,
        *,
        query: Mapping[str, object] | None = None,
        body: object = None,
        headers: Mapping[str, str] | None = None,
        timeout: float | None = None,
    ) -> Any:
        exchange = _Exchange(self._config, method, path, query, body, headers, timeout)
        try:
            response = self._client.request(**exchange.arguments)
        except httpx.RequestError as error:
            raise exchange.failed(error) from error
        return exchange.result(response)

    def close(self) -> None:
        if self._owned:
            self._client.close()


class AsyncHttpClient:
    def __init__(self, config: Config, client: httpx.AsyncClient | None) -> None:
        self._config = config
        self._owned = client is None
        self._client = client or httpx.AsyncClient()

    async def request(
        self,
        method: str,
        path: str,
        *,
        query: Mapping[str, object] | None = None,
        body: object = None,
        headers: Mapping[str, str] | None = None,
        timeout: float | None = None,
    ) -> Any:
        exchange = _Exchange(self._config, method, path, query, body, headers, timeout)
        try:
            response = await self._client.request(**exchange.arguments)
        except httpx.RequestError as error:
            raise exchange.failed(error) from error
        return exchange.result(response)

    async def close(self) -> None:
        if self._owned:
            await self._client.aclose()


__all__ = ["AsyncHttpClient", "Config", "HttpClient", "build_path", "check_path", "compact"]

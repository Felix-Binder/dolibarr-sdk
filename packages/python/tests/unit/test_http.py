from __future__ import annotations

import http.server
import json
import pickle
import threading
import traceback
from collections.abc import Callable
from typing import Any

import httpx
import pytest
from helpers import API_KEY, Api, answer

from dolibarr_sdk import Dolibarr, DolibarrApiError, DolibarrConnectionError, DolibarrError
from dolibarr_sdk._http import build_path


def test_build_path_encodes_values_completely() -> None:
    assert build_path("/invoices/ref/{ref}", {"ref": "RE 24-001ä"}) == "/invoices/ref/RE%2024-001%C3%A4"
    assert build_path("/a/{id}/b/{type}", {"id": 1, "type": "$&"}) == "/a/1/b/%24%26"


@pytest.mark.parametrize("value", ["", " ", ".", "..", "42/lines/7", None, float("nan"), True, 1.5])
def test_build_path_rejects(value: Any) -> None:
    with pytest.raises(ValueError, match='"id"'):
        build_path("/thirdparties/{id}", {"id": value})


def test_sends_key_and_entity_as_headers_only(api: Api) -> None:
    assert api.call(lambda d: d.request("GET", "/status"), answer({"ok": 1}), entity=2) == {"ok": 1}
    [request] = api.requests
    assert str(request.url) == "http://localhost:3000/api/index.php/status"
    assert request.headers["DOLAPIKEY"] == API_KEY
    assert request.headers["DOLAPIENTITY"] == "2"
    assert request.headers["Accept"] == "application/json"


def test_omits_key_and_entity_when_not_configured(api: Api) -> None:
    api.call(lambda d: d.request("GET", "/status"), answer(1), api_key=None)
    assert "DOLAPIKEY" not in api.requests[0].headers
    assert "DOLAPIENTITY" not in api.requests[0].headers


def test_serializes_the_query(api: Api) -> None:
    s = "(t.ref:like:'SO-%') and (a:=:'x&y')"
    query = {"limit": 5, "page": 0, "b": None, "c": True, "d": False, "s": s}
    api.call(lambda d: d.request("GET", "/orders", query=query), answer([]))
    assert dict(api.requests[0].url.params) == {"limit": "5", "page": "0", "c": "1", "d": "0", "s": s}


def test_encoded_path_values_arrive_unchanged(api: Api) -> None:
    api.call(lambda d: d.invoices.get_by_ref("a%2Fb ä(1)"), answer({}))
    assert api.requests[0].url.raw_path == b"/api/index.php/invoices/ref/a%252Fb%20%C3%A4%281%29"


def test_sends_a_json_body(api: Api) -> None:
    assert api.call(lambda d: d.request("POST", "/orders", body={"a": "ä"}), answer(7)) == 7
    assert json.loads(api.requests[0].content) == {"a": "ä"}
    assert api.requests[0].headers["Content-Type"] == "application/json"


def test_sends_neither_body_nor_content_type_without_a_body(api: Api) -> None:
    api.call(lambda d: d.request("POST", "/orders/1/validate"), answer(1))
    assert api.requests[0].content == b""
    assert "Content-Type" not in api.requests[0].headers


@pytest.mark.parametrize("value", [0, False, None, "", [], {}])
def test_keeps_json_values(api: Api, value: Any) -> None:
    assert api.call(lambda d: d.request("GET", "/x"), answer(value)) == value


def test_returns_none_for_an_empty_response(api: Api) -> None:
    assert api.call(lambda d: d.request("DELETE", "/x"), httpx.Response(204)) is None


def test_request_headers_override_client_headers_but_never_the_key(api: Api) -> None:
    headers = {"x-a": "request", "dolapikey": "other"}
    api.call(lambda d: d.request("GET", "/x", headers=headers), answer(1), headers={"X-A": "client", "X-B": "client"})
    sent = api.requests[0].headers
    assert (sent["X-A"], sent["X-B"], sent["DOLAPIKEY"]) == ("request", "client", API_KEY)


@pytest.mark.parametrize("path", ["mymodule", "/a?x=1", "/a#b", "/a/../b", "/a/./b", "/a/%2e%2E/b", "/a\n"])
def test_rejects_custom_paths_that_would_address_something_else(api: Api, path: str) -> None:
    with pytest.raises(ValueError, match='"path"'):
        api.call(lambda d: d.request("GET", path))
    assert api.requests == []


def failure(api: Api, result: httpx.Response | Exception, **config: Any) -> DolibarrError:
    with pytest.raises(DolibarrError) as caught:
        api.call(lambda d: d.request("GET", "/products/1"), result, **config)
    assert (caught.value.method, caught.value.path) == ("GET", "/products/1")
    return caught.value


def api_error(api: Api, response: httpx.Response) -> DolibarrApiError:
    error = failure(api, response)
    assert isinstance(error, DolibarrApiError)
    return error


def test_maps_a_json_error(api: Api) -> None:
    body = {"error": {"code": 404, "message": "Not Found"}, "debug": {}}
    error = api_error(api, answer(body, 404))
    assert (error.status, error.body) == (404, body)
    assert str(error) == "GET /products/1: 404 Not Found"


def test_shows_the_details_dolibarr_adds_to_a_message(api: Api) -> None:
    body = {"error": {"code": 500, "message": "Error creating MO", "0": "ErrorBadBom", "1": "", "2": "ErrorBadBom", "3": "Second"}}
    assert str(api_error(api, answer(body, 500))) == "GET /products/1: 500 Error creating MO (ErrorBadBom, Second)"


@pytest.mark.parametrize(
    ("status", "text", "message"),
    [
        (501, "API not found", "GET /products/1: 501 API not found"),
        (200, "Module Api not enabled<br>", "GET /products/1: 200 Module Api not enabled"),
        (200, '{"a":', 'GET /products/1: 200 {"a":'),
        (500, "", "GET /products/1: 500"),
    ],
)
def test_maps_answers_that_are_not_json(api: Api, status: int, text: str, message: str) -> None:
    error = api_error(api, httpx.Response(status, text=text))
    assert (error.status, error.body, str(error)) == (status, text, message)


def test_shortens_long_error_pages_but_keeps_the_body(api: Api) -> None:
    error = api_error(api, httpx.Response(500, text="x" * 5000))
    assert len(str(error)) < 400
    assert error.body == "x" * 5000


def test_maps_network_failures(api: Api) -> None:
    cause = httpx.ConnectError("refused")
    error = failure(api, cause)
    assert isinstance(error, DolibarrConnectionError)
    assert error.timeout is False
    assert error.__cause__ is cause


def test_maps_a_timeout(api: Api) -> None:
    error = failure(api, httpx.ReadTimeout("slow"), timeout=1.5)
    assert isinstance(error, DolibarrConnectionError)
    assert error.timeout is True
    assert "1.5 s" in str(error)


def test_uses_the_timeout_of_the_request_before_that_of_the_client(api: Api) -> None:
    api.call(lambda d: d.request("GET", "/x"), answer(1), timeout=3)
    assert api.requests[0].extensions["timeout"]["read"] == 3
    api.call(lambda d: d.request("GET", "/x", timeout=4), answer(1), timeout=3)
    assert api.requests[0].extensions["timeout"]["read"] == 4


def test_never_exposes_the_key(api: Api) -> None:
    error = failure(api, answer({"error": {"code": 401, "message": "Unauthorized"}}, 401))
    dump = repr(error) + str(vars(error)) + "".join(traceback.format_exception(error))
    dolibarr = Dolibarr("http://localhost", API_KEY)
    assert API_KEY not in dump + repr(dolibarr) + repr(vars(dolibarr))
    dolibarr.close()


def test_errors_survive_pickling() -> None:
    api_failure = pickle.loads(pickle.dumps(DolibarrApiError("GET", "/x", 404, "gone")))
    assert (str(api_failure), api_failure.status) == ("GET /x: 404 gone", 404)
    connection = pickle.loads(pickle.dumps(DolibarrConnectionError("GET", "/x", "slow", True)))
    assert (str(connection), connection.timeout) == ("GET /x: slow", True)


def test_never_retries(api: Api) -> None:
    failure(api, answer({}, 503))
    assert len(api.requests) == 1


def serve(reply: Callable[[http.server.BaseHTTPRequestHandler], None]) -> http.server.HTTPServer:
    class Handler(http.server.BaseHTTPRequestHandler):
        def do_POST(self) -> None:
            # Answering before the body is read can reset the connection.
            self.rfile.read(int(self.headers["Content-Length"] or 0))
            reply(self)

        do_GET = do_POST

        def log_message(self, format: str, *args: Any) -> None: ...

    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server


def test_does_not_follow_redirects_even_with_a_client_that_does() -> None:
    received: list[str | None] = []

    def moved(handler: http.server.BaseHTTPRequestHandler) -> None:
        handler.send_response(302)
        handler.send_header("Location", target)
        handler.end_headers()

    def other(handler: http.server.BaseHTTPRequestHandler) -> None:
        received.append(handler.headers["DOLAPIKEY"])
        handler.send_response(200)
        handler.end_headers()

    second, first = serve(other), serve(moved)
    target = f"http://localhost:{second.server_port}/moved"
    try:
        with httpx.Client(follow_redirects=True) as client:
            dolibarr = Dolibarr(f"http://127.0.0.1:{first.server_port}", API_KEY, http_client=client)
            with pytest.raises(DolibarrApiError, match=target) as caught:
                dolibarr.request("POST", "/invoices", body={})
        assert caught.value.status == 302
        assert received == []
    finally:
        for server in (first, second):
            server.shutdown()
            server.server_close()

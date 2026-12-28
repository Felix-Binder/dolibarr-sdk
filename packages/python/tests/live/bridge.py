"""Runs calls with the Python SDK for full.test.ts: one JSON object per line in and out."""

from __future__ import annotations

import asyncio
import json
import os
import sys
from typing import Any

from dolibarr_sdk import AsyncDolibarr, Dolibarr


async def main() -> None:
    asynchronous = sys.argv[1] == "async"
    client = AsyncDolibarr if asynchronous else Dolibarr
    dolibarr: Any = client(os.environ["DOLIBARR_URL"], os.environ["DOLIBARR_API_KEY"], timeout=60)
    for line in sys.stdin:
        call = json.loads(line)
        try:
            method = getattr(getattr(dolibarr, call["resource"]), call["method"])
            result = method(*call["args"], **call["kwargs"])
            answer = {"value": await result if asynchronous else result}
        except Exception as error:
            answer = {"error": f"{type(error).__name__}: {error}"}
        print(json.dumps(answer), flush=True)


asyncio.run(main())

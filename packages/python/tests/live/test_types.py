"""Compares real records with the promised types. Reads only. Needs DOLIBARR_URL and DOLIBARR_API_KEY."""

from __future__ import annotations

import os
import typing
from typing import Any

import pytest

from dolibarr_sdk import Dolibarr, DolibarrApiError, types

pytestmark = pytest.mark.skipif("DOLIBARR_API_KEY" not in os.environ, reason="DOLIBARR_API_KEY is not set")


def test_records_match_their_types() -> None:
    wrong: set[str] = set()
    checked = 0
    with Dolibarr(os.environ["DOLIBARR_URL"], os.environ["DOLIBARR_API_KEY"]) as dolibarr:
        for name, resource in vars(dolibarr).items():
            if name in ("_http", "documents") or not hasattr(resource, "list"):
                continue
            hints = typing.get_type_hints(resource.list, localns=vars(types))
            [record_type] = typing.get_args(hints["return"]) or [Any]
            if not typing.is_typeddict(record_type):
                continue
            fields = typing.get_type_hints(record_type)
            try:
                records: list[Any] = resource.list(limit=50)
            except DolibarrApiError as error:
                assert error.status in (403, 404), error
                continue
            for record in records:
                checked += 1
                for field, value in record.items():
                    allowed = typing.get_args(fields.get(field, Any))
                    if not allowed or Any in allowed:
                        continue
                    plain = tuple(typing.get_origin(t) or (dict if typing.is_typeddict(t) else t) for t in allowed)
                    if float in plain:
                        plain += (int,)
                    if not isinstance(value, plain):
                        wrong.add(f"{record_type.__name__}.{field}: {fields[field]} got {value!r:.40}")
    assert checked > 0
    assert not wrong, "\n".join(sorted(wrong))

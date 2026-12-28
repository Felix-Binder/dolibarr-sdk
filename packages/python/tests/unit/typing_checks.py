"""Never runs. mypy checks it: the expected errors must really be errors, or the ignore is unused."""

from __future__ import annotations

from typing import assert_type

from dolibarr_sdk import AsyncDolibarr, Dolibarr, Page, paginate
from dolibarr_sdk.types import CommandeFournisseur, Facture, Product, Societe, SuccessResponse


def sync(d: Dolibarr) -> None:
    assert_type(d.invoices.get(1), Facture)
    assert_type(d.invoices.list(limit=1), list[Facture])
    assert_type(d.invoices.list_page(), Page[Facture])
    assert_type(d.invoices.create({"socid": 1, "my_module_field": "x"}), int)
    assert_type(d.thirdparties.delete(1), SuccessResponse)
    assert_type(d.thirdparties.get(1).get("name"), str | None)
    changed = d.supplier_orders.update(1, {})
    if changed is not False:
        assert_type(changed, CommandeFournisseur)
    for product in d.products.iterate(limit=5):
        assert_type(product, Product)
    for customer in paginate(d.thirdparties.list, limit=5):
        assert_type(customer, Societe)
    d.documents.download()  # type: ignore[call-arg]
    d.invoices.list(limitt=5)  # type: ignore[call-arg]
    d.invoices.list(sortorder="UP")  # type: ignore[arg-type]
    d.invoices.get()  # type: ignore[call-arg]


async def asynchronous(d: AsyncDolibarr) -> None:
    assert_type(await d.invoices.get(1), Facture)
    assert_type(await d.invoices.list_page(), Page[Facture])
    async for product in d.products.iterate():
        assert_type(product, Product)

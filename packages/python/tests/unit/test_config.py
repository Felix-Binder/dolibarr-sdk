from __future__ import annotations

import pytest

from dolibarr_sdk._http import Config

BASE = "http://localhost:3000/api/index.php"


@pytest.mark.parametrize("url", ["http://localhost:3000", "http://localhost:3000/", BASE, BASE + "/", " http://localhost:3000 "])
def test_normalizes_the_url(url: str) -> None:
    assert Config(url).base_url == BASE


def test_keeps_a_sub_folder() -> None:
    assert Config("https://x.at/erp/").base_url == "https://x.at/erp/api/index.php"


@pytest.mark.parametrize("url", ["", "localhost:3000", "ftp://x.at", "http://", "http://x.at:port", None])
def test_rejects_other_urls(url: str) -> None:
    with pytest.raises(ValueError, match="absolute http"):
        Config(url)


@pytest.mark.parametrize("url", ["ftp://user:geheim@x.at", "https://user:geheim@x.at", "http://u:geheim@x.at:port"])
def test_does_not_echo_credentials_of_a_rejected_url(url: str) -> None:
    with pytest.raises(ValueError) as error:
        Config(url)
    assert "geheim" not in str(error.value)


def test_rejects_a_key_with_control_characters_without_echoing_it() -> None:
    with pytest.raises(ValueError) as error:
        Config(BASE, "gehe\nim")
    assert "gehe" not in str(error.value)


def test_trims_whitespace_around_the_key() -> None:
    assert Config(BASE, " geheim\n").api_key == "geheim"

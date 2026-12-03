from __future__ import annotations

import socket

import pytest

from services.api.app import main as api
from services.api.app.core import security


@pytest.mark.parametrize("url", [
    "file:///etc/passwd",
    "ftp://example.com/file",
    "https://user:secret@example.com/",
    "http://example.com:8080/",
    "https://example.com/\r\nHost: 127.0.0.1",
])
def test_url_parser_rejects_unsafe_schemes_credentials_ports_and_controls(url: str) -> None:
    with pytest.raises(ValueError):
        api.validate_url(url)


@pytest.mark.parametrize("address", ["127.0.0.1", "10.0.0.8", "169.254.169.254", "::1", "fc00::1", "fe80::1"])
def test_private_reserved_and_link_local_addresses_are_blocked(address: str) -> None:
    with pytest.raises(ValueError, match="Private"):
        api.public_addresses(address, 443)


def test_dns_answer_set_must_be_entirely_public(monkeypatch: pytest.MonkeyPatch) -> None:
    public_answer = (socket.AF_INET, socket.SOCK_STREAM, 6, "", ("93.184.216.34", 443))
    private_answer = (socket.AF_INET, socket.SOCK_STREAM, 6, "", ("192.168.1.9", 443))
    monkeypatch.setattr(api.socket, "getaddrinfo", lambda *args, **kwargs: [public_answer, private_answer])

    with pytest.raises(ValueError, match="Private"):
        api.public_addresses("mixed.example", 443)


def test_redirect_to_loopback_is_rejected_before_second_fetch(monkeypatch: pytest.MonkeyPatch) -> None:
    calls: list[str] = []

    def fake_fetch(url: str, *args, **kwargs):
        _, host, _, _ = api.validate_url(url)
        if host == "127.0.0.1":
            raise ValueError("Private, local, and reserved network addresses are blocked")
        calls.append(url)
        return 302, {"location": "http://127.0.0.1/admin"}, b""

    monkeypatch.setattr(security, "fetch_once", fake_fetch)
    with pytest.raises(ValueError):
        api.fetch_public("https://example.com/")
    assert calls == ["https://example.com/"]


def test_non_html_response_is_rejected(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(security, "fetch_once", lambda *args, **kwargs: (200, {"content-type": "application/octet-stream"}, b"binary"))
    with pytest.raises(ValueError, match="HTML or plain-text"):
        api.fetch_public("https://example.com/file")

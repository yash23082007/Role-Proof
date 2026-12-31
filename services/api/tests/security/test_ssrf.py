from __future__ import annotations

import socket

import pytest

from services.api.app.core import security
from services.api.app.ingestion.extract_pdf import extract_pdf


@pytest.mark.parametrize("url", [
    "file:///etc/passwd",
    "ftp://example.com/file",
    "https://user:secret@example.com/",
    "https://@example.com/",
    "https://example.com:0/",
    "https://bad host.example/",
    "http://example.com:8080/",
    "https://example.com/\r\nHost: 127.0.0.1",
])
def test_url_parser_rejects_unsafe_schemes_credentials_ports_and_controls(url: str) -> None:
    with pytest.raises(ValueError):
        security.validate_url(url)


@pytest.mark.parametrize("address", ["127.0.0.1", "10.0.0.8", "169.254.169.254", "::1", "fc00::1", "fe80::1"])
def test_private_reserved_and_link_local_addresses_are_blocked(address: str) -> None:
    with pytest.raises(ValueError, match="Private"):
        security.public_addresses(address, 443)


@pytest.mark.parametrize("address", ["224.0.0.1", "ff02::1"])
def test_multicast_addresses_are_blocked(monkeypatch: pytest.MonkeyPatch, address: str) -> None:
    family = socket.AF_INET6 if ":" in address else socket.AF_INET
    answer = (family, socket.SOCK_STREAM, 6, "", (address, 443, 0, 0) if family == socket.AF_INET6 else (address, 443))
    monkeypatch.setattr(security.socket, "getaddrinfo", lambda *args, **kwargs: [answer])

    with pytest.raises(ValueError, match="Private"):
        security.public_addresses("multicast.example", 443)


def test_idna_host_and_percent_encoded_request_target() -> None:
    scheme, host, port, target = security.validate_url("https://münich.example/café 2026?q=naïve&path=%2F")
    assert (scheme, host, port) == ("https", "xn--mnich-kva.example", 443)
    assert target == "/caf%C3%A9%202026?q=na%C3%AFve&path=%2F"


def test_dns_answer_set_must_be_entirely_public(monkeypatch: pytest.MonkeyPatch) -> None:
    public_answer = (socket.AF_INET, socket.SOCK_STREAM, 6, "", ("93.184.216.34", 443))
    private_answer = (socket.AF_INET, socket.SOCK_STREAM, 6, "", ("192.168.1.9", 443))
    monkeypatch.setattr(security.socket, "getaddrinfo", lambda *args, **kwargs: [public_answer, private_answer])

    with pytest.raises(ValueError, match="Private"):
        security.public_addresses("mixed.example", 443)


def test_redirect_to_loopback_is_rejected_before_second_fetch(monkeypatch: pytest.MonkeyPatch) -> None:
    calls: list[str] = []

    def fake_fetch(url: str, *args, **kwargs):
        _, host, _, _ = security.validate_url(url)
        if host == "127.0.0.1":
            raise ValueError("Private, local, and reserved network addresses are blocked")
        calls.append(url)
        return 302, {"location": "http://127.0.0.1/admin"}, b""

    monkeypatch.setattr(security, "fetch_once", fake_fetch)
    with pytest.raises(ValueError):
        security.fetch_public("https://example.com/")
    assert calls == ["https://example.com/"]


def test_non_html_response_is_rejected(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(security, "fetch_once", lambda *args, **kwargs: (200, {"content-type": "application/octet-stream"}, b"binary"))
    with pytest.raises(ValueError, match="HTML or plain-text"):
        security.fetch_public("https://example.com/file")


def test_quoted_response_charset_is_respected(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(
        security,
        "fetch_once",
        lambda *args, **kwargs: (200, {"content-type": 'text/plain; charset="iso-8859-1"'}, b"caf\xe9"),
    )
    assert security.fetch_public("https://example.com/")[1] == "café"


def test_response_body_read_obeys_absolute_deadline(monkeypatch: pytest.MonkeyPatch) -> None:
    now = [0.0]
    monkeypatch.setattr(security.time, "monotonic", lambda: now[0])

    class FakeSocket:
        def settimeout(self, _timeout: float) -> None:
            pass

    class SlowResponse:
        calls = 0

        def read1(self, _size: int) -> bytes:
            self.calls += 1
            now[0] = 2.0
            return b"late"

    response = SlowResponse()
    with pytest.raises(ValueError, match="time budget"):
        security._read_response_body(response, FakeSocket(), deadline=1.0)
    assert response.calls == 1


def test_pdf_document_is_closed_when_page_extraction_raises(monkeypatch: pytest.MonkeyPatch) -> None:
    import sys
    from types import SimpleNamespace

    class FakePage:
        def get_text(self, _kind: str) -> str:
            raise RuntimeError("broken page")

    class FakeDocument:
        page_count = 1
        closed = False

        def __enter__(self):
            return self

        def __exit__(self, _exc_type, _exc, _traceback):
            self.closed = True

        def __iter__(self):
            return iter([FakePage()])

    document = FakeDocument()
    monkeypatch.setitem(sys.modules, "fitz", SimpleNamespace(open=lambda **_kwargs: document))

    with pytest.raises(ValueError, match="malformed"):
        extract_pdf(b"%PDF-1.7")
    assert document.closed

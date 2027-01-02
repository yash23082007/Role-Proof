from __future__ import annotations
import http.client
import ipaddress
import re
import socket
import ssl
import time
from email.message import Message
from typing import Any
from urllib.parse import quote, urljoin, urlsplit, urlunsplit
from ..config import MAX_PAGE_BYTES, MAX_REDIRECTS, MAX_TEXT
from ..ingestion.extract_html import TextExtractor


def validate_url(value: str) -> tuple[str, str, int, str]:
    if len(value) > 2048:
        raise ValueError("Source URL exceeds the 2,048-character limit")
    try:
        parsed = urlsplit(value)
        raw_host = (parsed.hostname or "").rstrip(".")
        if "%" in raw_host:
            raise ValueError("Percent-encoded hostnames are not supported")
        host = raw_host.encode("idna").decode("ascii").lower()
        port = parsed.port if parsed.port is not None else (443 if parsed.scheme.lower() == "https" else 80)
    except (ValueError, UnicodeError):
        raise ValueError("Invalid source URL") from None
    if parsed.scheme.lower() not in {"http", "https"} or not host or "@" in parsed.netloc:
        raise ValueError("Only public HTTP or HTTPS URLs without credentials are supported")
    if any(ch.isspace() or ch == "\\" for ch in host):
        raise ValueError("Invalid source hostname")
    if port != (443 if parsed.scheme.lower() == "https" else 80):
        raise ValueError("Only standard HTTP and HTTPS ports are supported")
    if any(ord(ch) < 32 for ch in value):
        raise ValueError("Invalid control character in URL")
    path = parsed.path or "/"
    if not path.startswith("/"):
        path = "/" + path
    path = quote(re.sub(r"%(?![0-9A-Fa-f]{2})", "%25", path), safe="/%:@!$&'()*+,;=-._~")
    query = quote(re.sub(r"%(?![0-9A-Fa-f]{2})", "%25", parsed.query), safe="/?%:@!$&'()*+,;=-._~")
    target = path + ("?" + query if query else "")
    return parsed.scheme.lower(), host, port, target

def report_url(value: str) -> str:
    """Drop query strings and userinfo before retaining URL metadata."""
    try:
        parsed = urlsplit(value)
        safe_netloc = parsed.netloc.rsplit("@", 1)[-1]
        return urlunsplit((parsed.scheme, safe_netloc, parsed.path, "", ""))
    except ValueError:
        return ""

def public_addresses(host: str, port: int) -> list[tuple[int, tuple[Any, ...]]]:
    try:
        infos = socket.getaddrinfo(host, port, type=socket.SOCK_STREAM)
    except OSError as exc:
        raise ValueError(f"DNS lookup failed: {exc.__class__.__name__}") from None
    result: list[tuple[int, tuple[Any, ...]]] = []
    for family, socktype, proto, _, sockaddr in infos:
        try:
            ip = ipaddress.ip_address(sockaddr[0].split("%")[0])
        except ValueError:
            raise ValueError("Source host did not resolve to a valid IP") from None
        if ip.is_multicast or not ip.is_global:
            raise ValueError("Private, local, and reserved network addresses are blocked")
        result.append((family, sockaddr))
    if not result:
        raise ValueError("Source host did not resolve")
    return result


def _set_socket_timeout(sock: socket.socket, deadline: float | None) -> None:
    if deadline is None:
        sock.settimeout(5)
        return
    remaining = deadline - time.monotonic()
    if remaining <= 0:
        raise ValueError("Analysis time budget reached during source retrieval")
    sock.settimeout(min(5, remaining))


def _read_response_body(response: http.client.HTTPResponse, sock: socket.socket, deadline: float | None) -> bytes:
    body = bytearray()
    while True:
        _set_socket_timeout(sock, deadline)
        remaining = MAX_PAGE_BYTES + 1 - len(body)
        chunk = response.read1(min(16 * 1024, remaining))
        if not chunk:
            return bytes(body)
        body.extend(chunk)
        if len(body) > MAX_PAGE_BYTES:
            raise ValueError("Source response exceeded the 128 KB limit")
        if deadline is not None and time.monotonic() >= deadline:
            raise ValueError("Analysis time budget reached during source retrieval")


def fetch_once(url: str, deadline: float | None = None, budget: dict[str, int] | None = None) -> tuple[int, dict[str, str], bytes]:
    if deadline is not None and time.monotonic() >= deadline:
        raise ValueError("Analysis time budget reached before source retrieval")
    if budget is not None:
        if budget["remaining"] <= 0:
            raise ValueError("Analysis network-request limit reached")
        budget["remaining"] -= 1
    scheme, host, port, target = validate_url(url)
    addresses = public_addresses(host, port)
    last_error: Exception | None = None
    for family, sockaddr in addresses[:4]:
        sock: socket.socket | None = None
        response: http.client.HTTPResponse | None = None
        try:
            sock = socket.socket(family, socket.SOCK_STREAM)
            _set_socket_timeout(sock, deadline)
            sock.connect(sockaddr)  # Connect to the validated IP, avoiding a second DNS lookup.
            if not ipaddress.ip_address(sock.getpeername()[0].split("%")[0]).is_global:
                raise ValueError("Connected address is not public")
            if scheme == "https":
                _set_socket_timeout(sock, deadline)
                sock = ssl.create_default_context().wrap_socket(sock, server_hostname=host)
            try:
                is_ipv6 = ipaddress.ip_address(host).version == 6
            except ValueError:
                is_ipv6 = False
            host_display = f"[{host}]" if is_ipv6 else host
            host_header = host_display if port == (443 if scheme == "https" else 80) else f"{host_display}:{port}"
            request = (f"GET {target} HTTP/1.1\r\nHost: {host_header}\r\nUser-Agent: RoleProof/0.1 (+local evidence review)\r\nAccept: text/html,application/xhtml+xml;q=0.9\r\nAccept-Encoding: identity\r\nConnection: close\r\n\r\n").encode("ascii", "strict")
            _set_socket_timeout(sock, deadline)
            sock.sendall(request)
            response = http.client.HTTPResponse(sock)
            _set_socket_timeout(sock, deadline)
            response.begin()
            headers = {key.lower(): value for key, value in response.getheaders()}
            body = _read_response_body(response, sock, deadline)
            return response.status, headers, body
        except (OSError, ssl.SSLError, http.client.HTTPException, UnicodeError) as exc:
            last_error = exc
        finally:
            if response:
                response.close()
            if sock:
                sock.close()
    raise ValueError(f"Source could not be retrieved: {(last_error.__class__.__name__ if last_error else 'NetworkError')}")

def fetch_public(url: str, deadline: float | None = None, budget: dict[str, int] | None = None) -> tuple[str, str]:
    current = url
    for redirect in range(MAX_REDIRECTS + 1):
        status, headers, body = fetch_once(current, deadline, budget)
        if status in {301, 302, 303, 307, 308}:
            location = headers.get("location")
            if not location or redirect == MAX_REDIRECTS:
                raise ValueError("Source redirected too many times or omitted its redirect target")
            current = urljoin(current, location)
            validate_url(current)  # Every redirect is checked before it is followed.
            continue
        if status < 200 or status >= 300:
            raise ValueError(f"Source returned HTTP {status}")
        content_type = headers.get("content-type", "").lower()
        content_type_header = Message()
        content_type_header["content-type"] = content_type
        media_type = content_type_header.get_content_type()
        if media_type not in {"text/html", "application/xhtml+xml", "text/plain"}:
            raise ValueError("Source is not an HTML or plain-text page")
        charset = content_type_header.get_content_charset() or "utf-8"
        try:
            text = body.decode(charset, errors="replace")
        except LookupError:
            raise ValueError("Source declared an unsupported character set") from None
        if "html" in content_type:
            parser = TextExtractor()
            parser.feed(text)
            text = " ".join(" ".join(parser.parts).split())
        return report_url(current), text[:MAX_TEXT]
    raise ValueError("Source redirect limit exceeded")

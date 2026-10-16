from urllib.parse import urlsplit


def normalize_host(value: str) -> str:
    """Return an IDNA ASCII host without a leading www label."""
    try:
        host = (urlsplit(value).hostname or value).rstrip(".").encode("idna").decode("ascii").lower()
    except (ValueError, UnicodeError):
        return ""
    return host.removeprefix("www.")


def compare_hosts(first: str, second: str) -> str:
    """Exact host comparison only; subdomain ownership is not inferred."""
    a, b = normalize_host(first), normalize_host(second)
    if not a or not b:
        return "unknown"
    return "match" if a == b else "different"

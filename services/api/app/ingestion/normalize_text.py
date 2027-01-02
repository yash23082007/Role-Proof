import re
from ..config import MAX_URLS
from ..core.security import report_url

MISSING = "Not found in supplied text"
FEE_TERM = re.compile(
    r"\b(?:fees?|deposits?|payments?|refundable equipment|(?:please|must|required to|need to)\s+pay|"
    r"pay\s+(?:an?\s+)?(?:refundable|fee)|pay(?=\s*[$₹£€\d]))\b",
    re.I,
)


def payment_text(text: str) -> str:
    # Keep evidence short enough to edit, even for unpunctuated OCR output.
    excerpts = []
    for sentence in re.split(r"(?<=[.!?])\s+|\n+", text):
        match = FEE_TERM.search(sentence)
        if match:
            start = max(0, match.start() - 100)
            excerpts.append(sentence[start:start + 500].strip())
    return " · ".join(dict.fromkeys(excerpts))


def first(pattern: str, text: str, group: int = 1) -> str:
    match = re.search(pattern, text, flags=re.I | re.M)
    return re.sub(r"[.,;]+$", "", (match.group(group) if match else "").strip())

def extract_claims(text: str, artifact_id: str) -> list[dict[str, str]]:
    company = first(r"^[ \t]*([A-Z][A-Za-z0-9&.' -]{1,48}?)[ \t]+(?:is hiring|is looking|seeks|careers|job opening)", text) or first(r"(?:company|employer)[ \t]*[:\-][ \t]*([^\n;|]+)", text)
    company = re.split(r"\.\s+|\s+(?:role|position|location|salary)\s*:", company, maxsplit=1, flags=re.I)[0]
    role = first(r"\b(?:hiring|looking for|seeks|position(?:\s+is)?|role|job title)\b\s*[:\-]?\s+(?:an?\s+)?([^\n.]{3,80})", text) or first(r"((?:Product|Software|Data|Marketing|Design|Research|Business|Engineering|Sales|Operations)[^\n.]{0,45}(?:Intern|Associate|Analyst|Engineer|Manager|Designer|Developer))", text)
    heading = re.match(
        r"^\s*([A-Z][\w&.' ]{1,60})\s+[—–-]\s+([^\n.(]{2,80}?\b(?:Intern|Associate|Analyst|Engineer|Manager|Designer|Developer))\b",
        text, flags=re.I,
    )
    if heading:
        company = company or heading[1].strip()
        role = heading[2].strip()
    # Prefer explicitly labelled locations to incidental "in ..." phrases in prose.
    location = first(
        r"\b(?:location|based in)\b[ \t]*[:-]?[ \t]*([^\n.;|()]{2,80})", text
    ) or first(
        r"\bin[ \t]+((?-i:[A-Z][\w'-]+(?:[ \t]+[A-Z][\w'-]+){0,3}(?:,[ \t]*[A-Z][\w'-]+)?)|"
        r"Bengaluru|Bangalore|Mumbai|Delhi|New Delhi|Hyderabad|Pune|Chennai|Kolkata|Remote|India)\b", text
    )
    location = re.split(r"\s+(?:work mode|salary|stipend|apply|deadline)\b|[, /-]+(?:hybrid|remote|on[- ]?site)\b",
                        location, maxsplit=1, flags=re.I)[0].strip()
    if location:
        role = re.sub(r"\s+in\s+" + re.escape(location) + r"$", "", role, flags=re.I)
    work = first(r"\b(remote|hybrid|on[- ]site|onsite)\b", text, 1)
    compensation = first(r"\b(?:stipend|salary|compensation|pay)\b\s*[:\-]?\s*((?:₹|INR|Rs\.?|\$|USD|€|£)?\s?\d[\d,.]*\s*(?:₹|INR|Rs\.?|USD|EUR|GBP)?\s*(?:k|K|LPA|per\s+(?:hour|month|year|annum)|/\s*(?:hour|month|year)|monthly|annually)?)", text)
    if not compensation:
        compensation = first(
            r"((?:₹|INR|Rs\.?|\$|USD|€|£)\s*\d[\d,.]*\s*(?:per\s+(?:hour|month|year)|/\s*(?:hour|month|year)|monthly|annually))\b",
            text,
        ) or first(
            r"\b(unpaid(?:\s+[\w-]+){0,3}\s+(?:trial|internship|orientation)|unpaid)\b",
            text,
        )
    deadline = first(r"(?:apply by|deadline|applications? close(?:s)?|closing date)[ \t]*[:\-]?[ \t]*([^\n.;|]{3,80})", text)
    deadline = re.split(r"\s+(?:(?:at|via|on|through|using)\s+)?https?://", deadline, flags=re.I)[0].strip()
    raw_urls = [re.sub(r"[.,;]+$", "", u.strip()) for u in re.findall(r"https?://[^\s)<>]+", text, flags=re.I)]
    safe_urls = list(dict.fromkeys(u for u in (report_url(raw) for raw in raw_urls) if u))[:MAX_URLS]
    app_url = "; ".join(safe_urls)
    email = "; ".join(dict.fromkeys(re.findall(r"(?<![A-Z0-9._%+-])[A-Z0-9._%+-]{1,64}@[A-Z0-9.-]{1,253}\.[A-Z]{2,}", text, flags=re.I)))
    fee = payment_text(text)
    experience = first(r"(?:experience|years? of experience|required experience)\s*[:\-]?\s*([^\n.]{2,60})", text)
    promise = re.search(r"guaranteed job|guaranteed placement|100% placement|assured placement|earn\s+\$?\d", text, re.I)
    promises = ""
    if promise:
        prefix = re.split(r"[\n.!?]", text[max(0, promise.start() - 200):promise.start()])[-1]
        suffix = re.split(r"[\n.!?]", text[promise.end():promise.end() + 200])[0]
        promises = prefix + promise.group() + suffix
    values = [
        ("Company", company), ("Role title", role), ("Location", "" if location.lower() == work.lower() else location), ("Work mode", work),
        ("Compensation", compensation), ("Application deadline", deadline), ("Application URL", app_url), ("Contact email", email),
        ("Payment / fee language", fee), ("Experience requirement", experience), ("Major promise", promises),
    ]
    return [{"label": label, "value": value[:500].strip() or MISSING, "artifact_id": artifact_id} for label, value in values]

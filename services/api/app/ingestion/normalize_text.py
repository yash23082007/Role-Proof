import re
from ..core.security import report_url


def first(pattern: str, text: str, group: int = 1) -> str:
    match = re.search(pattern, text, flags=re.I | re.M)
    return re.sub(r"[.,;]+$", "", (match.group(group) if match else "").strip())

def extract_claims(text: str, artifact_id: str) -> list[dict[str, str]]:
    company = first(r"(?:^|\n)\s*([A-Z][A-Za-z0-9&.' -]{1,48}?)\s+(?:is hiring|is looking|seeks|careers|job opening)", text) or first(r"(?:company|employer)\s*[:\-]\s*([^\n]+)", text)
    role = first(r"(?:hiring|looking for|seeks|position(?:\s+is)?|role|job title)\s+(?:an?\s+)?([^\n.]{3,80})", text) or first(r"((?:Product|Software|Data|Marketing|Design|Research|Business|Engineering|Sales|Operations)[^\n.]{0,45}(?:Intern|Associate|Analyst|Engineer|Manager|Designer|Developer))", text)
    location = first(r"(?:location|based in|in)\s*[:\-]?\s*((?:Bengaluru|Bangalore|Mumbai|Delhi|New Delhi|Hyderabad|Pune|Chennai|Kolkata|Remote|India|[A-Z][a-z]+(?:,\s*[A-Z][a-z]+)?))", text)
    work = first(r"\b(remote|hybrid|on[- ]site|onsite)\b", text, 1)
    compensation = first(r"(?:stipend|salary|compensation|pay)\s*[:\-]?\s*((?:₹|INR|Rs\.?|\$|USD|€|£)?\s?[\d,.]+\s*(?:₹|INR|Rs\.?|USD|EUR|GBP)?\s*(?:k|K|LPA|per\s+(?:month|year|annum)|/\s*(?:month|year)|monthly|annually)?)", text)
    deadline = first(r"(?:apply by|deadline|applications? close(?:s)?|closing date)\s*[:\-]?\s*([^\n.]{3,50})", text)
    app_url = report_url(first(r"https?://[^\s)<>]+", text, 0))
    email = "; ".join(dict.fromkeys(re.findall(r"[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}", text, flags=re.I)))
    fee_parts = [part.strip() for part in re.split(r"(?<=[.!?])\s+|\n+", text) if re.search(r"application fee|registration fee|deposit|\bpay\b|payment|training fee|refundable equipment", part, re.I)]
    fee = " · ".join(dict.fromkeys(fee_parts))
    experience = first(r"(?:experience|years? of experience|required experience)\s*[:\-]?\s*([^\n.]{2,60})", text)
    promises = first(r"[^\n.!?]{0,200}(?:guaranteed job|guaranteed placement|100% placement|assured placement|earn\s+\$?\d)[^\n.!?]{0,200}", text, 0)
    values = [
        ("Company", company), ("Role title", role), ("Location / work mode", " · ".join(x for x in (location, work) if x)),
        ("Compensation", compensation), ("Application deadline", deadline), ("Application URL", app_url), ("Contact email", email),
        ("Payment / fee language", fee), ("Experience requirement", experience), ("Major promise", promises),
    ]
    return [{"label": label, "value": value or "Not found in supplied text", "artifact_id": artifact_id} for label, value in values]

import re
import unicodedata
import uuid
from urllib.parse import urlsplit
from typing import Any

from ..ingestion.normalize_text import MISSING, extract_claims

PERSONAL_EMAIL_DOMAINS = {
    "gmail.com", "yahoo.com", "outlook.com", "hotmail.com",
    "proton.me", "protonmail.com", "icloud.com", "live.com",
    "aol.com", "rediffmail.com", "zohomail.in",
}
SHORTENER_OR_BUILDER_HOSTS = {
    "sites.google.com", "bit.ly", "tinyurl.com", "t.me", "forms.gle", "linktr.ee",
}
_MULTI_LABEL_TLDS = {
    "co.in", "org.in", "net.in", "ac.in", "edu.in", "gov.in", "res.in",
    "co.uk", "org.uk", "ac.uk", "gov.uk",
    "com.au", "net.au", "org.au", "edu.au",
    "co.jp", "co.nz", "co.za", "com.br", "com.sg",
}


def registered_domain(host: str) -> str:
    """Return the registrable domain (eTLD+1) without making network requests."""
    cleaned = host.lower().strip().rstrip(".").removeprefix("www.")
    if not cleaned:
        return ""
    try:
        import tldextract
        extractor = tldextract.TLDExtract(suffix_list_urls=())
        ext = extractor(cleaned)
        if ext.domain and ext.suffix:
            return f"{ext.domain}.{ext.suffix}"
        return cleaned
    except Exception:
        parts = [p for p in cleaned.split(".") if p]
        if len(parts) <= 2:
            return cleaned
        last_two = ".".join(parts[-2:])
        if last_two in _MULTI_LABEL_TLDS and len(parts) >= 3:
            return ".".join(parts[-3:])
        return last_two


def _levenshtein(a: str, b: str) -> int:
    if a == b:
        return 0
    if not a:
        return len(b)
    if not b:
        return len(a)
    prev = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        curr = [i]
        for j, cb in enumerate(b, 1):
            curr.append(min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + (ca != cb)))
        prev = curr
    return prev[-1]


def _lookalike_reason(email_doms: list[str], app_doms: list[str]) -> str | None:
    all_doms = list(dict.fromkeys([d for d in (*email_doms, *app_doms) if d]))
    punycode = [d for d in all_doms if any(label.startswith("xn--") for label in d.split("."))]
    if punycode:
        return f"Internationalized punycode domain detected: {', '.join(punycode)}"
    for e_dom in email_doms:
        e_reg = registered_domain(e_dom)
        e_stem = e_reg.split(".")[0]
        if e_reg in PERSONAL_EMAIL_DOMAINS or len(e_stem) < 4:
            continue
        for a_dom in app_doms:
            a_reg = registered_domain(a_dom)
            a_stem = a_reg.split(".")[0]
            if e_reg == a_reg or len(a_stem) < 4:
                continue
            dist = _levenshtein(e_stem, a_stem)
            if 0 < dist <= 2:
                return f"Close lookalike domains: {e_reg} vs {a_reg} (edit distance {dist})"
    return None


def email_domain(value: str) -> str:
    match = re.search(r"@([^\s>]+)", value)
    return match.group(1).lower().rstrip(".") if match else ""


def host_domain(value: str) -> str:
    try:
        return (urlsplit(value).hostname or "").lower().rstrip(".").removeprefix("www.")
    except ValueError:
        return ""


def prefer_claim(current: dict | None, incoming: dict) -> bool:
    if current is None:
        return True
    if current.get("edited_at") and current["value"] != current["original_value"]:
        return False
    if incoming["value"] == MISSING:
        return False
    if current["value"] == MISSING:
        return True
    # A request for a deposit takes precedence over an earlier no-fee statement.
    return incoming["label"] == "Payment / fee language" and any(
        f["state"] == "attention" for f in build_findings([incoming], [incoming["artifact_id"]])
    )


def normalize_claim_value(label: str, value: str) -> str:
    normalized = unicodedata.normalize("NFKC", value).casefold()
    if label == "Compensation":
        has_inr = bool(re.search(r"₹|\b(?:inr|rupees?)\b|\brs\.?(?=\s|\d|$)", normalized))
        normalized = re.sub(r"₹|\b(?:inr|rupees?)\b|\brs\.?(?=\s|\d|$)", " ", normalized)
        normalized = re.sub(r"(?<=\d),(?=\d{2},|\d{3}(?:\D|$))", "", normalized)
        normalized = re.sub(r"\bUSD\b|\$", " usd ", normalized, flags=re.I)
        normalized = re.sub(r"(?:\bhourly\b|\bper\s+hour\b|/\s*(?:hour|hr)\b)", " per hour ", normalized)
        normalized = re.sub(r"(?:\bmonthly\b|\bper\s+month\b|/\s*month\b)", " per month ", normalized)
        normalized = re.sub(r"(?:\bannually\b|\bannual\b|\byearly\b|\bper\s+(?:year|annum)\b|/\s*year\b)", " per year ", normalized)
        if has_inr:
            normalized = f"{normalized} inr"
    elif label in {"Location / work mode", "Location", "Work mode"}:
        normalized = re.sub(r"\bbangalore\b", "bengaluru", normalized)
        normalized = re.sub(r"\bon[\s-]+site\b", "onsite", normalized)
    return re.sub(r"\s+", " ", normalized).strip(" .,:;")


def build_findings(claims: list[dict[str, str]], source_ids: list[str]) -> list[dict[str, str]]:
    c = {item["label"]: item["value"] for item in claims}
    refs = {item["label"]: item.get("artifact_id") for item in claims if item.get("original_value") != MISSING}
    def ref(label: str) -> str | None:
        value = refs.get(label)
        return value if value in source_ids else None
    findings: list[dict[str, str]] = []
    fee = c.get("Payment / fee language", "")
    if fee != "Not found in supplied text" and fee:
        fee_parts = [part.strip() for part in re.split(r"[·\n]+|(?<=[.!?])\s+", fee) if part.strip()]
        denial_patterns = (
            r"\bno\s+(?:(?:application|registration|training)\s+)?fees?\b(?:\s+(?:is|are)\s+(?:required|charged|requested))?",
            r"\b(?:application|registration|training)\s+fees?\s+(?:is\s+|are\s+)?not\s+(?:required|charged|requested)\b",
            r"\bno\s+payment\b",
            r"\bno\s+(?:refundable\s+)?(?:equipment\s+)?deposit\b",
            r"\b(?:payment|deposit)\s+(?:is\s+)?not\s+(?:required|requested)\b",
            r"\bno\s+obligation\s+to\s+pay\b",
        )
        denied = any(re.search(pattern, fee, re.I) for pattern in denial_patterns)
        request_text = fee
        for pattern in denial_patterns:
            request_text = re.sub(pattern, " ", request_text, flags=re.I)
        ask = bool(re.search(
            r"\b(?:request(?:ed)?|pay|deposits?|transfer|send|payments?|charge|fees?)\b|₹|\$|\bINR\b|\bRs\.?\b",
            request_text,
            re.I,
        ))
        if ask:
            explanation = "The supplied text includes a payment-related request. Verify any fee through an independently found official channel before paying."
            if re.search(r"₹|\b(?:inr|rs\.?|rupees?|upi|training\s+(?:fee|deposit))\b", fee, re.I):
                explanation += " In India, do not pay refundable training/security deposits for jobs; if money was already sent, call 1930 or report at cybercrime.gov.in."
            findings.append(finding("R-PAYMENT-01", "attention", "A payment or deposit is mentioned", explanation, fee, ref("Payment / fee language")))
        elif denied and fee_parts:
            findings.append(finding("R-PAYMENT-01", "consistent", "The text denies a fee or deposit requirement", "This statement comes from the supplied material and has not been independently verified.", fee, ref("Payment / fee language")))
    contact = c.get("Contact email", "")
    email_doms = list(dict.fromkeys(
        d for part in contact.split(";") if (d := email_domain(part))
    )) if contact != "Not found in supplied text" else []
    app_url = c.get("Application URL", "")
    app_urls = [u.strip() for u in app_url.split(";") if u.strip()] if app_url and app_url != "Not found in supplied text" else []
    app_doms = list(dict.fromkeys(d for d in (host_domain(u) for u in app_urls) if d))
    app_dom = app_doms[0] if app_doms else ""
    app_regs = {registered_domain(d) for d in app_doms}
    mismatched_domains = [dom for dom in email_doms if app_regs and registered_domain(dom) not in app_regs]
    if mismatched_domains and app_doms:
        findings.append(finding("R-DOMAIN-01", "attention", "Contact and application domains differ", "The supplied contact email and application URL use different registered domains (eTLD+1). Recruiters may use an agency or separate system; confirm authorization with the employer.", f"Email domains: {', '.join(email_doms)} · Application domains: {', '.join(app_doms)}", ref("Application URL") or ref("Contact email")))
    if any(registered_domain(dom) in PERSONAL_EMAIL_DOMAINS for dom in email_doms):
        findings.append(finding("R-EMAIL-01", "attention", "A personal email provider is listed", "The contact uses a general email provider. This alone does not establish authenticity; verify the recruiter through an official company channel.", contact, ref("Contact email")))
    shorteners = [d for d in app_doms if d in SHORTENER_OR_BUILDER_HOSTS]
    if shorteners:
        findings.append(finding("R-LINK-01", "attention", "URL shortener or free site builder used", "The application link uses a URL shortener or free hosting platform that masks the final employer domain. Check the destination carefully before entering personal details.", ", ".join(shorteners), ref("Application URL")))
    lookalike = _lookalike_reason(email_doms, app_doms)
    if lookalike:
        findings.append(finding("R-LOOKALIKE-01", "attention", "Potential lookalike or punycode domain", "One of the supplied domains uses punycode encoding or closely resembles another domain in the same offer. Inspect the exact spelling carefully before clicking or replying.", lookalike, ref("Application URL") or ref("Contact email"), severity="high"))
    combined_text = " ".join(
        str(item.get("value", "")) for item in claims
        if item.get("value") and item.get("value") != MISSING
    )
    if re.search(r"\b(?:whatsapp|telegram)\b.{0,40}\b(?:only|interview|hr|recruiter|join|group|channel|task)\b|\b(?:interview|apply|reply|contact)\b.{0,25}\b(?:on|via|through)\s+(?:whatsapp|telegram)\b", combined_text, re.I):
        findings.append(finding("R-CHAT-01", "attention", "Messaging-app-only recruiting signal", "The text directs recruiting or interviews to WhatsApp or Telegram. Confirm the role on an independently found official company careers page or email before sharing details.", combined_text[:300], ref("Contact email") or ref("Application URL")))
    if re.search(r"\b(?:within\s+(?:[1-9]|1\d|2[0-4])\s+hours?|urgent(?:ly)?\s+(?:confirm|reply|pay|join)|limited\s+seats?\s+left|expires?\s+today|last\s+chance\s+today)\b", combined_text, re.I):
        findings.append(finding("R-URGENCY-01", "attention", "Short-deadline pressure language detected", "The supplied text urges a decision within hours or cites immediate scarcity. Legitimate employers typically allow time to review written terms.", combined_text[:300], ref("Application deadline")))
    if re.search(r"\b(?:aadhaar|aadhar|pan\s+card|otp|one[- ]time\s+password|bank\s+account\s+details|kyc\s+(?:verification|fee|before\s+offer))\b", combined_text, re.I):
        findings.append(finding("R-KYC-01", "attention", "Upfront identity document or OTP requested", "The text mentions Aadhaar, PAN, KYC, bank details, or OTPs. Never share OTPs or government ID scans with an unverified recruiter; report suspected fraud in India via 1930, cybercrime.gov.in, or Chakshu.", combined_text[:300], ref("Payment / fee language"), severity="high"))
    promise = c.get("Major promise", "")
    if promise and promise != "Not found in supplied text":
        findings.append(finding("R-PROMISE-01", "attention", "A broad guarantee appears in the text", "Review this promise carefully and ask for specific, verifiable terms before relying on it.", promise, ref("Major promise")))
    has_signal = any(f["rule_id"] != "R-SOURCE-01" for f in findings)
    company = c.get("Company", "")
    if company and company != "Not found in supplied text":
        findings.append(finding("R-SOURCE-01", "open", "Company identity is not independently confirmed", "A company name was found in supplied material. This check does not verify its identity or ownership.", company, ref("Company")))
    if not has_signal:
        findings.append(finding("R-SCOPE-01", "open", "No high-signal rule matched", "That does not establish that the opportunity is safe. The review is limited to supplied artifacts and configured rules.", "No configured rule produced a finding."))
    findings.append(finding("R-AUTH-01", "open", "Recruiter authorization remains open", "The available evidence does not establish whether the recruiter is authorized. Find a trusted company contact independently.", "No independent authorization source was checked."))
    return findings

def finding(
    rule: str,
    state: str,
    title: str,
    explanation: str,
    evidence: str,
    source_id: str | None = None,
    severity: str | None = None,
) -> dict[str, str | None]:
    resolved_severity = severity or (
        "high" if state == "conflict" else "medium" if state == "attention" else "info"
    )
    return {
        "id": str(uuid.uuid4()),
        "rule_id": rule,
        "severity": resolved_severity,
        "state": state,
        "title": title,
        "explanation": explanation,
        "evidence": evidence[:1000],
        "source_id": source_id,
    }

def compare_source_claims(
    artifacts: list[dict[str, str]], extracted: dict[str, list[dict]] | None = None,
) -> list[dict[str, str | None]]:
    comparisons: list[dict[str, str | None]] = []
    labels_by_id = {artifact["id"]: artifact.get("label") or artifact["id"] for artifact in artifacts}
    if extracted is None:
        extracted = {a["id"]: extract_claims(a["text"], a["id"]) for a in artifacts}
    for label in ("Company", "Location", "Work mode", "Compensation", "Application deadline"):
        distinct = []
        seen: set[str] = set()
        for source_id, claims in extracted.items():
            value = next((item["value"] for item in claims if item["label"] == label), "")
            if not value or value == MISSING:
                continue
            normalized = normalize_claim_value(label, value)
            if normalized not in seen:
                seen.add(normalized)
                distinct.append((source_id, value))
        if len(distinct) > 1:
            evidence_parts = [f"{labels_by_id.get(src_id, src_id)}: {val}" for src_id, val in distinct]
            second_source = distinct[1][0]
            comparisons.append(finding("R-CONFLICT-01", "conflict", f"{label} differs across supplied sources", "The sources contain different extracted values for this detail. Check every excerpt and confirm which, if any, is current.", " · ".join(evidence_parts), second_source))
    return comparisons


def review_questions(report: dict[str, Any]) -> list[dict]:
    prompts = {
        "R-PAYMENT-01": ("Payment", "Is a payment required before starting, and where are the written terms?"),
        "R-DOMAIN-01": ("Contact", "Why does the contact email use a different domain from the application site?"),
        "R-LOOKALIKE-01": ("Domain", "Can you confirm the exact official careers domain? One supplied domain looks very similar to another."),
        "R-LINK-01": ("Link", "Can you provide the direct link on the official company careers domain instead of a shortener or free site?"),
        "R-CHAT-01": ("Channel", "Can we move communication and interviews to an official company email address and video link?"),
        "R-URGENCY-01": ("Timeline", "Why is an immediate reply required before I can review the complete written offer?"),
        "R-KYC-01": ("Identity", "Why are Aadhaar/PAN/bank/OTP details requested before a verified formal offer?"),
        "R-EMAIL-01": ("Contact", "Could you confirm the opportunity from a company email address?"),
        "R-PROMISE-01": ("Guarantee", "What conditions apply to the promised outcome?"),
        "R-SOURCE-01": ("Organization", "Where can I find this role on the official company website?"),
        "R-AUTH-01": ("Recruiter", "Who at the company can independently confirm the recruiter’s authorization?"),
        "R-SCOPE-01": ("Details", "Can you provide a full job description and the written terms?"),
    }
    questions = []
    for item in report["findings"]:
        if item["state"] == "consistent":
            continue
        if item["state"] == "conflict":
            topic = item["title"].split(" differs")[0]
            text = f"The documents differ on {topic.lower()}. Which terms are current?"
        elif item["rule_id"] in prompts:
            topic, text = prompts[item["rule_id"]]
        else:
            continue
        questions.append({"topic": topic, "text": text, "finding_id": item["id"]})
    if any(source["status"] == "failed" for source in report["sources"]):
        questions.append({"topic": "Sources", "text": "Can you provide a current public link or a copy of the unavailable page?"})
    if any(c["label"] == "Compensation" and c["value"] == "Not found in supplied text" for c in report["claims"]):
        questions.append({"topic": "Compensation", "text": "What is the pay rate and when do payments start?"})
    return questions

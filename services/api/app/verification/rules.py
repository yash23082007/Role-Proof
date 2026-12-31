import re
import unicodedata
import uuid
from urllib.parse import urlsplit
from typing import Any

from ..ingestion.normalize_text import MISSING, extract_claims


def email_domain(value: str) -> str:
    match = re.search(r"@([^\s>]+)", value)
    return match.group(1).lower().rstrip(".") if match else ""

def host_domain(value: str) -> str:
    try:
        return (urlsplit(value).hostname or "").lower().removeprefix("www.")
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
            findings.append(finding("R-PAYMENT-01", "attention", "A payment or deposit is mentioned", "The supplied text includes a payment-related request. Verify any fee through an independently found official channel before paying.", fee, ref("Payment / fee language")))
        elif denied and fee_parts:
            findings.append(finding("R-PAYMENT-01", "consistent", "The text denies a fee or deposit requirement", "This statement comes from the supplied material and has not been independently verified.", fee, ref("Payment / fee language")))
    contact = c.get("Contact email", "")
    email_doms = list(dict.fromkeys(re.findall(r"@([^\s;>]+)", contact.lower()))) if contact != "Not found in supplied text" else []
    app_url = c.get("Application URL", "")
    app_dom = host_domain(app_url) if app_url != "Not found in supplied text" else ""
    mismatched_domains = [dom for dom in email_doms if app_dom and dom != app_dom]
    if mismatched_domains and app_dom:
        findings.append(finding("R-DOMAIN-01", "attention", "Contact and application domains differ", "The supplied contact email and application URL use different domains. Recruiters may use an agency or separate system; confirm authorization with the employer.", f"Email domains: {', '.join(email_doms)} · Application domain: {app_dom}", ref("Application URL") or ref("Contact email")))
    elif any(dom in {"gmail.com", "yahoo.com", "outlook.com", "hotmail.com"} for dom in email_doms):
        findings.append(finding("R-EMAIL-01", "attention", "A personal email provider is listed", "The contact uses a general email provider. This alone does not establish authenticity; verify the recruiter through an official company channel.", contact, ref("Contact email")))
    promise = c.get("Major promise", "")
    if promise and promise != "Not found in supplied text":
        findings.append(finding("R-PROMISE-01", "attention", "A broad guarantee appears in the text", "Review this promise carefully and ask for specific, verifiable terms before relying on it.", promise, ref("Major promise")))
    company = c.get("Company", "")
    if company and company != "Not found in supplied text":
        findings.append(finding("R-SOURCE-01", "open", "Company identity is not independently confirmed", "A company name was found in supplied material. This check does not verify its identity or ownership.", company, ref("Company")))
    if not findings:
        findings.append(finding("R-SCOPE-01", "open", "No high-signal rule matched", "That does not establish that the opportunity is safe. The review is limited to supplied artifacts and configured rules.", "No configured rule produced a finding."))
    findings.append(finding("R-AUTH-01", "open", "Recruiter authorization remains open", "The available evidence does not establish whether the recruiter is authorized. Find a trusted company contact independently.", "No independent authorization source was checked."))
    return findings

def finding(rule: str, state: str, title: str, explanation: str, evidence: str, source_id: str | None = None) -> dict[str, str | None]:
    return {"id": str(uuid.uuid4()), "rule_id": rule, "severity": "medium" if state == "attention" else "info", "state": state, "title": title, "explanation": explanation, "evidence": evidence[:1000], "source_id": source_id}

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
            first_source, first_value = distinct[0]
            second_source, second_value = distinct[1]
            first_name = labels_by_id.get(first_source, first_source)
            second_name = labels_by_id.get(second_source, second_source)
            comparisons.append(finding("R-CONFLICT-01", "conflict", f"{label} differs across supplied sources", "The sources contain different extracted values for this detail. Check both excerpts and confirm which, if either, is current.", f"{first_name}: {first_value} · {second_name}: {second_value}", second_source))
    return comparisons


def review_questions(report: dict[str, Any]) -> list[dict]:
    prompts = {
        "R-PAYMENT-01": ("Payment", "Is a payment required before starting, and where are the written terms?"),
        "R-DOMAIN-01": ("Contact", "Why does the contact email use a different domain from the application site?"),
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

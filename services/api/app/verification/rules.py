import re
import uuid
from urllib.parse import urlsplit

from ..ingestion.normalize_text import extract_claims


def email_domain(value: str) -> str:
    match = re.search(r"@([^\s>]+)", value)
    return match.group(1).lower().rstrip(".") if match else ""

def host_domain(value: str) -> str:
    try:
        return (urlsplit(value).hostname or "").lower().removeprefix("www.")
    except ValueError:
        return ""

def build_findings(claims: list[dict[str, str]], source_ids: list[str]) -> list[dict[str, str]]:
    c = {item["label"]: item["value"] for item in claims}
    refs = {item["label"]: item.get("artifact_id") for item in claims}
    def ref(label: str) -> str | None:
        value = refs.get(label)
        return value if value in source_ids else None
    findings: list[dict[str, str]] = []
    fee = c.get("Payment / fee language", "")
    if fee != "Not found in supplied text" and fee:
        fee_parts = [part.strip() for part in re.split(r"[·\n]+|(?<=[.!?])\s+", fee) if part.strip()]
        denied_parts = [part for part in fee_parts if re.search(r"no\s+(?:application|registration|training)\s+fee|no payment|no\s+fee", part, re.I)]
        denial = bool(fee_parts) and len(denied_parts) == len(fee_parts)
        ask = any(re.search(r"request(?:ed)?|\bpay\b|deposit|transfer|send|payment|charge|fee\s+(?:is\s+)?(?:required|of)|₹|\$|\bINR\b", part, re.I) and not re.search(r"no\s+(?:application|registration|training)\s+fee|no payment|no\s+fee", part, re.I) for part in fee_parts)
        if ask:
            findings.append(finding("R-PAYMENT-01", "attention", "A payment or deposit is mentioned", "The supplied text includes a payment-related request. Verify any fee through an independently found official channel before paying.", fee, ref("Payment / fee language")))
        elif denial:
            findings.append(finding("R-PAYMENT-01", "consistent", "The text says no application fee is required", "This statement comes from the supplied material and has not been independently verified.", fee, ref("Payment / fee language")))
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
    if company != "Not found in supplied text":
        findings.append(finding("R-SOURCE-01", "open", "Company identity is not independently confirmed", "A company name was found in supplied material. This check does not verify its identity or ownership.", company, ref("Company")))
    if not findings:
        findings.append(finding("R-SCOPE-01", "open", "No high-signal rule matched", "That does not establish that the opportunity is safe. The review is limited to supplied artifacts and configured rules.", "No configured rule produced a finding."))
    findings.append(finding("R-AUTH-01", "open", "Recruiter authorization remains open", "The available evidence does not establish whether the recruiter is authorized. Find a trusted company contact independently.", "No independent authorization source was checked."))
    return findings

def finding(rule: str, state: str, title: str, explanation: str, evidence: str, source_id: str | None = None) -> dict[str, str | None]:
    return {"id": str(uuid.uuid4()), "rule_id": rule, "severity": "medium" if state == "attention" else "info", "state": state, "title": title, "explanation": explanation, "evidence": evidence[:1000], "source_id": source_id}

def compare_source_claims(artifacts: list[dict[str, str]]) -> list[dict[str, str | None]]:
    comparisons: list[dict[str, str | None]] = []
    for label in ("Company", "Location / work mode", "Compensation", "Application deadline"):
        observed: list[tuple[str, str]] = []
        for artifact in artifacts:
            value = next((item["value"] for item in extract_claims(artifact["text"], artifact["id"]) if item["label"] == label), "")
            if value and value != "Not found in supplied text":
                observed.append((artifact["id"], value))
        distinct = []
        seen: set[str] = set()
        for source_id, value in observed:
            normalized = re.sub(r"\s+", " ", value.casefold().strip(" .,:;"))
            if normalized not in seen:
                seen.add(normalized)
                distinct.append((source_id, value))
        if len(distinct) > 1:
            first_source, first_value = distinct[0]
            second_source, second_value = distinct[1]
            comparisons.append(finding("R-CONFLICT-01", "conflict", f"{label} differs across supplied sources", "The sources contain different extracted values for this detail. Check both excerpts and confirm which, if either, is current.", f"{first_source}: {first_value} · {second_source}: {second_value}", second_source))
    return comparisons

from __future__ import annotations

import json

import pytest
from fastapi.testclient import TestClient

from services.api.app import main as rp
from services.api.app.core import security


@pytest.fixture()
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(rp, "DB_PATH", tmp_path / "test.sqlite3")
    rp.init_db()
    with TestClient(rp.app, base_url="http://localhost") as test_client:
        yield test_client


def test_claim_extraction_and_transparent_payment_rule(client):
    text = "Northstar Labs is hiring a Product Design Intern in Bengaluru. Stipend: ₹35,000 per month. Contact maya.northstar@gmail.com. A refundable equipment deposit of ₹2,000 is requested."
    response = client.post("/api/checks", json={"text": text})
    assert response.status_code == 201
    report = response.json()
    assert report["status"] == "completed"
    assert {claim["label"] for claim in report["claims"]} >= {"Company", "Role title", "Compensation", "Contact email"}
    payment = next(item for item in report["findings"] if item["rule_id"] == "R-PAYMENT-01")
    assert payment["state"] == "attention"
    assert "fraud" not in payment["title"].lower()
    assert report["limitations"]


def test_no_fee_statement_is_not_flagged_as_payment_request(client):
    response = client.post("/api/checks", json={"text": "Northstar Labs is hiring a Product Design Intern. No application fee is required."})
    report = response.json()
    payment = [item for item in report["findings"] if item["rule_id"] == "R-PAYMENT-01"]
    assert len(payment) == 1
    assert payment[0]["state"] == "consistent"


def test_claim_edit_recalculates_findings_and_delete_removes_run(client):
    created = client.post("/api/checks", json={"text": "A Product Design Intern role. No application fee is required."}).json()
    changed = client.patch(f"/api/checks/{created['id']}/claims", json={"label": "Payment / fee language", "value": "A ₹2,000 refundable deposit is requested before onboarding"})
    assert changed.status_code == 200
    payment = next(item for item in changed.json()["findings"] if item["rule_id"] == "R-PAYMENT-01")
    assert payment["state"] == "attention"
    deleted = client.delete(f"/api/checks/{created['id']}")
    assert deleted.status_code == 204
    assert client.get(f"/api/checks/{created['id']}").status_code == 404


def test_url_guards_reject_credentials_nonstandard_ports_and_private_ips():
    with pytest.raises(ValueError):
        rp.validate_url("http://user:password@example.com/")
    with pytest.raises(ValueError):
        rp.validate_url("http://example.com:8080/")
    with pytest.raises(ValueError):
        rp.public_addresses("127.0.0.1", 80)
    assert "token=secret" not in rp.report_url("https://example.com/job?token=secret&ref=careers")
    assert "user:pass" not in rp.report_url("https://user:pass@example.com/job")


def test_redirect_to_loopback_is_rejected_before_second_fetch(monkeypatch):
    calls = []
    def fake_fetch(url, *args, **kwargs):
        _, host, _, _ = rp.validate_url(url)
        if host == "127.0.0.1":
            raise ValueError("Private, local, and reserved network addresses are blocked")
        calls.append(url)
        return 302, {"location": "http://127.0.0.1/admin"}, b""
    monkeypatch.setattr(security, "fetch_once", fake_fetch)
    with pytest.raises(ValueError):
        rp.fetch_public("https://example.com/")
    assert len(calls) == 1


def test_source_fetch_failure_is_saved_as_unresolved_source(client, monkeypatch):
    monkeypatch.setattr(rp, "URL_FETCH_ENABLED", True)
    monkeypatch.setattr(rp, "fetch_public", lambda url, *args, **kwargs: (_ for _ in ()).throw(ValueError("Private, local, and reserved network addresses are blocked")))
    response = client.post("/api/checks", json={"listing_url": "https://example.com/"})
    assert response.status_code == 201
    report = response.json()
    assert report["sources"][0]["status"] == "failed"
    assert report["status"] == "completed"
    assert report["findings"]


def test_direct_compensation_conflict_links_to_source(client, monkeypatch):
    monkeypatch.setattr(rp, "URL_FETCH_ENABLED", True)
    monkeypatch.setattr(rp, "fetch_public", lambda _url, *args, **kwargs: ("https://northstar.example/job", "Northstar Labs is hiring a Product Design Intern. Stipend: ₹50,000 per month."))
    text = "Northstar Labs is hiring a Product Design Intern. Stipend: ₹35,000 per month."
    report = client.post("/api/checks", json={"text": text, "listing_url": "https://northstar.example/job"}).json()
    conflict = next(item for item in report["findings"] if item["rule_id"] == "R-CONFLICT-01")
    assert conflict["state"] == "conflict"
    assert conflict["source_id"] in {source["id"] for source in report["sources"]}
    assert "₹35,000" in conflict["evidence"] and "₹50,000" in conflict["evidence"]


def test_disallowed_origin_and_oversized_request_are_rejected(client):
    response = client.post("/api/checks", headers={"Origin": "https://attacker.example"}, json={"text": "role"})
    assert response.status_code == 403
    oversized = client.post("/api/checks", content=b" " * (151 * 1024), headers={"Content-Type": "application/json", "Content-Length": str(151 * 1024)})
    assert oversized.status_code == 413


def test_upload_size_and_file_type_limits(client):
    response = client.post("/api/checks/upload", files=[("files", ("payload.exe", b"MZbad", "application/octet-stream"))])
    assert response.status_code == 415


def test_pdf_text_upload_is_parsed_and_run_is_persisted(client):
    import fitz
    doc = fitz.open()
    page = doc.new_page()
    page.insert_text((72, 72), "Northstar Labs is hiring a Product Design Intern. Stipend: ₹35,000 per month.")
    content = doc.tobytes()
    response = client.post("/api/checks/upload", files=[("files", ("offer.pdf", content, "application/pdf"))])
    assert response.status_code == 201
    report = response.json()
    assert any(item["label"] == "Company" and item["value"] == "Northstar Labs" for item in report["claims"])
    assert report["sources"][0]["status"] == "supplied"
    assert client.get("/api/checks").json()[0]["id"] == report["id"]


def test_malformed_pdf_fails_without_creating_run(client):
    response = client.post("/api/checks/upload", files=[("files", ("bad.pdf", b"not a pdf", "application/pdf"))])
    assert response.status_code == 422
    assert client.get("/api/checks").json() == []


def test_csv_export_escapes_formula_like_claim_values(client):
    created = client.post("/api/checks", json={"text": "An opportunity with few details."}).json()
    client.patch(f"/api/checks/{created['id']}/claims", json={"label": "Company", "value": "=HYPERLINK(\"https://attacker.example\")"})
    exported = client.get(f"/api/checks/{created['id']}/export.csv").text
    assert "'=HYPERLINK" in exported


def test_export_json_contains_method_and_export_csv_has_rows(client):
    created = client.post("/api/checks", json={"text": "A role with no other details."}).json()
    report = client.get(f"/api/checks/{created['id']}/export.json")
    assert report.status_code == 200
    assert json.loads(report.text)["methodology_version"] == "0.1.0"
    csv = client.get(f"/api/checks/{created['id']}/export.csv")
    assert csv.status_code == 200
    assert "Finding" in csv.text


def test_static_route_does_not_expose_database_path(client):
    assert client.get("/").status_code == 404
    assert client.get("/styles.css").status_code == 404
    assert client.get("/data/roleproof.sqlite3").status_code == 404


def test_versioned_api_report_evidence_edit_feedback_and_delete(client):
    created = client.post("/api/v1/checks", json={"text": "Acme is hiring a Product Designer. Stipend: $4,000 per month."})
    assert created.status_code == 202
    report = created.json()
    run_id = report["id"]
    final_report = client.get(f"/api/v1/runs/{run_id}").json()
    assert final_report["status"] == "completed"
    assert client.get(f"/api/v1/checks/{run_id}/report").status_code == 200
    assert client.get(f"/api/v1/checks/{run_id}/evidence").json()["items"]
    events = client.get(f"/api/v1/runs/{run_id}/events").json()["items"]
    assert [event["stage"] for event in events][0] == "queued"
    assert "evaluating_rules" in [event["stage"] for event in events]
    claim_id = "compensation"
    edited = client.patch(f"/api/v1/checks/{run_id}/claims/{claim_id}", json={"value": "$4,500 per month"})
    assert edited.status_code == 200
    assert next(c for c in edited.json()["claims"] if c["label"] == "Compensation")["value"] == "$4,500 per month"
    feedback = client.post(f"/api/v1/checks/{run_id}/feedback", json={"kind": "useful", "note": "Clear source trail"})
    assert feedback.status_code == 201
    assert feedback.json()["kind"] == "useful"
    assert client.delete(f"/api/v1/checks/{run_id}").status_code == 204


def test_versioned_check_reports_live_stages_and_url_fetch_is_disabled_by_default(client, monkeypatch):
    monkeypatch.setattr(rp, "URL_FETCH_ENABLED", False)
    monkeypatch.setattr(rp, "fetch_public", lambda *args, **kwargs: (_ for _ in ()).throw(AssertionError("network fetch should be gated")))
    created = client.post("/api/v1/checks", json={"text": "Northstar Labs is hiring a designer.", "listing_url": "https://example.com/job"})
    assert created.status_code == 202
    run_id = created.json()["id"]
    report = client.get(f"/api/v1/runs/{run_id}").json()
    assert report["status"] == "completed"
    url_source = next(source for source in report["sources"] if source["url"])
    assert url_source["status"] == "failed"
    assert "URL_FETCH_ENABLED=false" in url_source["detail"]
    events = client.get(f"/api/v1/runs/{run_id}/events").json()["items"]
    assert {event["stage"] for event in events} >= {"queued", "retrieving_sources", "extracting_claims", "evaluating_rules", "complete"}


def test_safe_fetch_rejects_mixed_public_and_private_dns_answers(monkeypatch):
    import socket
    public = (socket.AF_INET, socket.SOCK_STREAM, 6, "", ("93.184.216.34", 443))
    private = (socket.AF_INET, socket.SOCK_STREAM, 6, "", ("10.0.0.8", 443))
    monkeypatch.setattr(rp.socket, "getaddrinfo", lambda *args, **kwargs: [public, private])
    with pytest.raises(ValueError, match="Private"):
        rp.public_addresses("company.example", 443)

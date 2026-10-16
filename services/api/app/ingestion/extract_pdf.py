from ..config import MAX_PAGES, MAX_TEXT


def extract_pdf(content: bytes) -> tuple[str, str]:
    if not content.startswith(b"%PDF-"):
        raise ValueError("File does not have a PDF signature")
    try:
        import fitz  # PyMuPDF is optional for the static prototype.
    except ImportError:
        raise ValueError("PDF extraction is unavailable. Install the optional PyMuPDF dependency.") from None
    try:
        doc = fitz.open(stream=content, filetype="pdf")
    except Exception:
        raise ValueError("PDF could not be opened or is malformed") from None
    if doc.page_count > MAX_PAGES:
        raise ValueError(f"PDF exceeds the {MAX_PAGES}-page limit")
    text = "\n".join(page.get_text("text") for page in doc)
    if not text.strip():
        raise ValueError("No selectable PDF text was found. OCR is not configured in this local build.")
    return text[:MAX_TEXT], f"PDF text extracted from {doc.page_count} page(s)"

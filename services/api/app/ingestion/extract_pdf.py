from ..config import MAX_PAGES, MAX_TEXT


def extract_pdf(content: bytes) -> tuple[str, str]:
    if not content.startswith(b"%PDF-"):
        raise ValueError("File does not have a PDF signature")
    try:
        import fitz
    except ImportError:
        raise ValueError("PDF extraction is unavailable. Install the optional PyMuPDF dependency.") from None
    try:
        with fitz.open(stream=content, filetype="pdf") as doc:
            if doc.page_count > MAX_PAGES:
                raise ValueError(f"PDF exceeds the {MAX_PAGES}-page limit")
            page_count = doc.page_count
            text = "\n".join(page.get_text("text") for page in doc)
    except ValueError:
        raise
    except Exception:
        raise ValueError("PDF could not be opened or is malformed") from None
    if not text.strip():
        raise ValueError("No selectable PDF text was found. Upload a PNG or JPEG screenshot for OCR, or paste the text.")
    return text[:MAX_TEXT], f"PDF text extracted from {page_count} page(s)"

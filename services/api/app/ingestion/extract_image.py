from ..config import MAX_TEXT


def extract_image(content: bytes, filename: str) -> tuple[str, str]:
    is_png = content.startswith(b"\x89PNG\r\n\x1a\n")
    is_jpeg = content.startswith(b"\xff\xd8\xff")
    if not (is_png or is_jpeg):
        raise ValueError("Image does not have a PNG or JPEG signature")
    try:
        from PIL import Image, ImageOps
        import pytesseract
    except ImportError:
        raise ValueError("Image OCR is unavailable. Install the optional Pillow and pytesseract packages plus the Tesseract binary.") from None
    import io
    try:
        with Image.open(io.BytesIO(content)) as source:
            if source.width * source.height > 30_000_000:
                raise ValueError("Image exceeds the 30 megapixel limit")
            image = ImageOps.exif_transpose(source).convert("RGB")
            image.thumbnail((2400, 2400))
            text = pytesseract.image_to_string(image, timeout=8)
    except ValueError:
        raise
    except Exception as exc:
        raise ValueError(f"OCR could not process this image ({exc.__class__.__name__})") from None
    if not text.strip():
        raise ValueError("OCR did not detect readable text in this image")
    return text[:MAX_TEXT], "OCR text extracted from image; verify it against the original"

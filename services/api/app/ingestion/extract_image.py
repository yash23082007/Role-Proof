import io
from pathlib import Path
import shutil
import subprocess
import threading

from ..config import MAX_TEXT

MAX_IMAGE_PIXELS = 30_000_000
_OCR_SEMAPHORE = threading.Semaphore(2)


def local_ocr(image) -> str:
    node = shutil.which("node")
    if not node:
        raise ValueError("Install Tesseract or the local Node dependencies to read screenshots.")
    buffer = io.BytesIO()
    image.save(buffer, format="PNG")
    with _OCR_SEMAPHORE:
        result = subprocess.run(
            [node, str(Path(__file__).with_name("ocr.cjs"))],
            input=buffer.getvalue(), capture_output=True, timeout=12, check=False,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        )
    if result.returncode:
        raise ValueError("Screenshot extraction failed. Install the project dependencies or paste the text instead.")
    return result.stdout.decode("utf-8")


def extract_image(content: bytes, filename: str) -> tuple[str, str]:
    is_png = content.startswith(b"\x89PNG\r\n\x1a\n")
    is_jpeg = content.startswith(b"\xff\xd8\xff")
    if not (is_png or is_jpeg):
        raise ValueError("Image does not have a PNG or JPEG signature")
    try:
        from PIL import Image, ImageOps
    except ImportError:
        raise ValueError("Image OCR is unavailable. Install Pillow plus either Tesseract or the local Node dependencies.") from None
    try:
        Image.MAX_IMAGE_PIXELS = MAX_IMAGE_PIXELS
        with Image.open(io.BytesIO(content)) as source:
            if source.width * source.height > MAX_IMAGE_PIXELS:
                raise ValueError("Image exceeds the 30 megapixel limit")
            image = ImageOps.exif_transpose(source).convert("RGB")
            image.thumbnail((2400, 2400))
            if shutil.which("tesseract"):
                import pytesseract
                text = pytesseract.image_to_string(image, timeout=8)
            else:
                text = local_ocr(image)
    except ValueError:
        raise
    except Exception as exc:
        raise ValueError(f"OCR could not process this image ({exc.__class__.__name__})") from None
    if not text.strip():
        raise ValueError("OCR did not detect readable text in this image")
    return text[:MAX_TEXT], "OCR text extracted from image; verify it against the original"

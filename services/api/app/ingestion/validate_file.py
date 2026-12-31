from fastapi import HTTPException, UploadFile
from fastapi.concurrency import run_in_threadpool
from ..config import MAX_FILE, MAX_TEXT
from .extract_pdf import extract_pdf
from .extract_image import extract_image


async def read_upload(file: UploadFile) -> tuple[str, str]:
    name = (file.filename or "upload").lower()
    if len(name) > 255 or any(ord(ch) < 32 for ch in name):
        raise HTTPException(422, "Use a file name of at most 255 characters without control characters")
    if not (name.endswith(".pdf") or name.endswith(".txt") or name.endswith(".png") or name.endswith(".jpg") or name.endswith(".jpeg")):
        raise HTTPException(415, "Only PDF, UTF-8 text, PNG, and JPEG files are supported")
    content = await file.read(MAX_FILE + 1)
    if len(content) > MAX_FILE:
        raise HTTPException(413, "Each file is limited to 5 MB")
    if name.endswith(".pdf"):
        try:
            return await run_in_threadpool(extract_pdf, content)
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from None
    if name.endswith((".png", ".jpg", ".jpeg")):
        try:
            return await run_in_threadpool(extract_image, content, name)
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from None
    try:
        text = content.decode("utf-8-sig")
    except UnicodeDecodeError:
        raise HTTPException(422, "Text file must use UTF-8 encoding") from None
    if "\x00" in text or not text.strip():
        raise HTTPException(422, "Text file contains no readable text")
    return text[:MAX_TEXT], "UTF-8 text file"

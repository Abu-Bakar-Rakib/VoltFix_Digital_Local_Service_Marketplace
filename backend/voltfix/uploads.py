import io
import os
import uuid
from pathlib import Path
from django.conf import settings
from django.core.files.base import ContentFile
from django.core.files.storage import default_storage
from django.http import FileResponse, Http404
from PIL import Image, UnidentifiedImageError

MAX_UPLOAD_BYTES = 5 * 1024 * 1024  # 5 MB

ALLOWED_IMAGE_FORMATS = {
    'JPEG': ('jpg', 'image/jpeg'),
    'PNG': ('png', 'image/png'),
    'WEBP': ('webp', 'image/webp'),
}

ALLOWED_IMAGE_EXTS = {'.jpg', '.jpeg', '.png', '.webp'}
ALLOWED_SERVED_MIME = {
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.avif': 'image/avif',  # Legacy already-uploaded avatars only; new uploads enforce jpg/png/webp
    '.pdf': 'application/pdf',
}

FORBIDDEN_HEADER_SIGNATURES = (
    b'<svg',
    b'<?xml',
    b'<html',
    b'<!doctype',
    b'<script',
    b'mz',      # PE/EXE/DLL
    b'\x7felf', # ELF binary
    b'#!/'     # Shell script
)


class UploadValidationError(ValueError):
    def __init__(self, message, code='INVALID_FILE'):
        super().__init__(message)
        self.code = code


def validate_and_save_upload(uploaded_file, subdir='misc', allow_pdf=False):
    """
    Strictly validates file size (<= 5 MB), rejects dangerous signatures (svg/html/exe/scripts),
    verifies real content via Pillow / PDF header, and saves under a randomized UUID filename.
    Returns (relative_storage_path, verified_mime_type, public_url_path).
    """
    if not uploaded_file:
        raise UploadValidationError('No file provided.', code='MISSING_FILE')

    size = getattr(uploaded_file, 'size', None)
    if size is not None and size > MAX_UPLOAD_BYTES:
        raise UploadValidationError('File exceeds the 5 MB upload size limit.', code='FILE_TOO_LARGE')

    raw_bytes = uploaded_file.read()
    if len(raw_bytes) == 0:
        raise UploadValidationError('Uploaded file is empty.', code='EMPTY_FILE')
    if len(raw_bytes) > MAX_UPLOAD_BYTES:
        raise UploadValidationError('File exceeds the 5 MB upload size limit.', code='FILE_TOO_LARGE')

    orig_name = str(getattr(uploaded_file, 'name', '') or '')
    ext = Path(orig_name).suffix.lower()

    head_lower = raw_bytes[:512].lstrip().lower()
    for sig in FORBIDDEN_HEADER_SIGNATURES:
        if head_lower.startswith(sig) or (sig in (b'<svg', b'<script') and sig in head_lower):
            raise UploadValidationError('Unsupported or unsafe file type rejected.', code='UNSAFE_FILE_TYPE')

    allowed_exts = set(ALLOWED_IMAGE_EXTS)
    if allow_pdf:
        allowed_exts.add('.pdf')

    if ext and ext not in allowed_exts:
        raise UploadValidationError(
            'Only JPG, PNG, WebP' + (' and PDF' if allow_pdf else '') + ' files are allowed.',
            code='INVALID_FILE_TYPE',
        )

    if allow_pdf and (ext == '.pdf' or raw_bytes[:5] == b'%PDF-'):
        if not raw_bytes[:5] == b'%PDF-' or ext != '.pdf':
            raise UploadValidationError('Invalid PDF document signature.', code='INVALID_PDF')
        lowered_body = raw_bytes[:4096].lower()
        if b'<script' in lowered_body or b'<svg' in lowered_body:
            raise UploadValidationError('Unsafe embedded content inside PDF.', code='UNSAFE_FILE_TYPE')
        safe_ext = 'pdf'
        mime_type = 'application/pdf'
    else:
        try:
            with Image.open(io.BytesIO(raw_bytes)) as img:
                detected_format = (img.format or '').upper()
                img.verify()
        except (UnidentifiedImageError, OSError, SyntaxError, ValueError):
            raise UploadValidationError(
                'Invalid or corrupted image. Only valid JPG, PNG, or WebP images are accepted.',
                code='INVALID_IMAGE',
            )

        if detected_format not in ALLOWED_IMAGE_FORMATS:
            raise UploadValidationError(
                'Unsupported image format. Only JPG, PNG, or WebP images are accepted.',
                code='INVALID_FILE_TYPE',
            )

        safe_ext, mime_type = ALLOWED_IMAGE_FORMATS[detected_format]
        if ext and ext not in ('.jpg', '.jpeg', '.png', '.webp'):
            raise UploadValidationError('File extension mismatch.', code='INVALID_FILE_TYPE')

    clean_subdir = ''.join(ch for ch in str(subdir or 'misc') if ch.isalnum() or ch in ('-', '_', '/')).strip('/') or 'misc'
    random_name = f'{clean_subdir}/{uuid.uuid4().hex}.{safe_ext}'
    saved_path = default_storage.save(random_name, ContentFile(raw_bytes))
    if hasattr(uploaded_file, 'seek'):
        try:
            uploaded_file.seek(0)
        except Exception:
            pass
    return saved_path, mime_type, f'/uploads/{saved_path}'


def serve_protected_upload(request, path):
    """Serve verified uploaded files safely with nosniff and Content-Disposition headers."""
    media_root = Path(settings.MEDIA_ROOT).resolve()
    clean_rel = str(path or '').lstrip('/\\')
    if not clean_rel or '..' in Path(clean_rel).parts:
        raise Http404('File not found')

    target_path = (media_root / clean_rel).resolve()
    try:
        target_path.relative_to(media_root)
    except ValueError:
        raise Http404('File not found')

    if not target_path.is_file():
        raise Http404('File not found')

    ext = target_path.suffix.lower()
    if ext not in ALLOWED_SERVED_MIME:
        raise Http404('File type not allowed')

    content_type = ALLOWED_SERVED_MIME[ext]
    disposition = 'attachment' if ext == '.pdf' else 'inline'
    response = FileResponse(open(target_path, 'rb'), content_type=content_type)
    response['X-Content-Type-Options'] = 'nosniff'
    response['Content-Disposition'] = f'{disposition}; filename="{target_path.name}"'
    response['Content-Security-Policy'] = "default-src 'none'; style-src 'unsafe-inline'"
    response['Cache-Control'] = 'private, max-age=3600'
    return response

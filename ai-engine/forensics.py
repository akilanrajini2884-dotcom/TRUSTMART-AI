"""Certificate & document image forensics helpers for TRUSTMARK AI."""

from __future__ import annotations

import base64
import io
import re
from typing import Any, Dict, List, Optional

import cv2
import numpy as np
from PIL import ExifTags, Image

try:
    import fitz  # PyMuPDF

    PYMUPDF_AVAILABLE = True
except Exception:  # pragma: no cover - optional runtime check
    fitz = None
    PYMUPDF_AVAILABLE = False

try:
    import pytesseract
    from pytesseract import Output as TesseractOutput

    PYTESSERACT_AVAILABLE = True
except Exception:  # pragma: no cover - optional runtime dependency
    pytesseract = None
    TesseractOutput = None
    PYTESSERACT_AVAILABLE = False

try:
    from pyzbar.pyzbar import decode as pyzbar_decode

    PYZBAR_AVAILABLE = True
except Exception:  # pragma: no cover - native libzbar may be absent
    pyzbar_decode = None
    PYZBAR_AVAILABLE = False


EDITING_TOOL_SIGNATURES: tuple[str, ...] = (
    "adobe photoshop",
    "photoshop",
    "canva",
    "gimp",
    "adobe illustrator",
    "illustrator",
    "smallpdf",
    "ilovepdf",
    "sejda",
    "pdfelement",
    "foxit",
    "acrobat",
    "nitro",
    "pixlr",
    "photopea",
    "figma",
    "affinity photo",
    "affinity designer",
    "coreldraw",
    "paint.net",
    "snapseed",
    "picsart",
    "lightroom",
    "inshot",
    "fotor",
    "remove.bg",
)

CAMERA_EXIF_KEYS: tuple[str, ...] = (
    "Make",
    "Model",
    "DateTimeOriginal",
    "ExposureTime",
    "FNumber",
    "ISOSpeedRatings",
)

EMAIL_REGEX = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")
PHONE_REGEX = re.compile(r"(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3,5}\)?[\s.-]?)?\d{3,5}[\s.-]?\d{4}")
SHA256_REGEX = re.compile(r"\b[a-fA-F0-9]{64}\b")
CERT_CODE_REGEX = re.compile(r"\b(?:TM-CERT-[A-Z0-9-]+|CERT[-_ ]?[A-Z0-9-]{4,})\b", re.IGNORECASE)
PII_KEYWORD_REGEX = re.compile(
    r"\b(?:email|e-mail|phone|mobile|mob|tel|contact|address|dob|aadhaar|aadhar|pan)\b",
    re.IGNORECASE,
)


def _composite_to_rgb(image: Image.Image) -> Image.Image:
    """Safely convert RGBA, LA, or palette (P) images onto a solid white RGB background."""
    if image.mode == "RGB":
        return image
    if image.mode in ("RGBA", "LA") or (image.mode == "P" and "transparency" in image.info):
        rgba = image.convert("RGBA")
        background = Image.new("RGB", rgba.size, (255, 255, 255))
        background.paste(rgba, mask=rgba.split()[3])
        return background
    return image.convert("RGB")


def _decode_pil_rgb(image_bytes: bytes) -> Image.Image:
    try:
        img = Image.open(io.BytesIO(image_bytes))
        img.load()
        return _composite_to_rgb(img)
    except Exception as exc:
        raise ValueError(f"Invalid or corrupted image file: {exc}") from exc


def _pil_to_png_bytes(image_rgb: Image.Image) -> bytes:
    buf = io.BytesIO()
    image_rgb.save(buf, format="PNG")
    return buf.getvalue()


def _png_bytes_to_data_url(png_bytes: bytes) -> str:
    return "data:image/png;base64," + base64.b64encode(png_bytes).decode("ascii")


def _is_pdf_upload(file_bytes: bytes, filename: str = "", content_type: str = "") -> bool:
    if file_bytes[:4] == b"%PDF":
        return True
    if (filename or "").lower().endswith(".pdf"):
        return True
    if (content_type or "").lower() == "application/pdf":
        return True
    return False


def _normalize_pdf_date(raw: Optional[str]) -> str:
    if not raw:
        return ""
    cleaned = raw.strip()
    if cleaned.startswith("D:"):
        cleaned = cleaned[2:]
    return cleaned[:14]


def normalize_uploaded_file(
    file_bytes: bytes,
    filename: str = "",
    content_type: str = "",
) -> Dict[str, Any]:
    """
    Universal normalizer for JPEG, PNG (including RGBA/LA/P), WebP, and PDF uploads.
    Extracts original metadata before conversion and produces RGB PNG bytes + previewBase64.
    """
    if not file_bytes:
        raise ValueError("Uploaded file is empty.")

    if _is_pdf_upload(file_bytes, filename, content_type):
        if not PYMUPDF_AVAILABLE or fitz is None:
            raise ValueError(
                "PDF support requires PyMuPDF (fitz). Install pymupdf inside ai-engine/venv."
            )
        try:
            doc = fitz.open(stream=file_bytes, filetype="pdf")
        except Exception as exc:
            raise ValueError(f"Invalid or corrupted PDF file: {exc}") from exc

        try:
            page_count = len(doc)
            if page_count == 0:
                raise ValueError("Uploaded PDF contains no pages.")

            pdf_meta = doc.metadata or {}
            page = doc[0]
            pdf_text = (page.get_text("text") or "").strip()

            # Render Page 1 at ~200 DPI into a crisp RGB Pillow image
            pix = page.get_pixmap(matrix=fitz.Matrix(2.0, 2.0), alpha=False)
            rgb_image = Image.frombytes("RGB", [pix.width, pix.height], pix.samples)
            normalized_png = _pil_to_png_bytes(rgb_image)
        finally:
            doc.close()

        creator = str(pdf_meta.get("creator") or "").strip()
        producer = str(pdf_meta.get("producer") or "").strip()
        author = str(pdf_meta.get("author") or "").strip()
        creation_date = str(pdf_meta.get("creationDate") or "").strip()
        mod_date = str(pdf_meta.get("modDate") or "").strip()

        combined_pdf_meta = f"{creator} {producer} {author}".lower()
        editing_tools: List[str] = []
        for tool in EDITING_TOOL_SIGNATURES:
            if tool in combined_pdf_meta:
                normalized_name = "GIMP" if tool == "gimp" else tool.title()
                if not any(normalized_name.lower() in existing.lower() for existing in editing_tools):
                    editing_tools.append(normalized_name)

        flags: List[str] = []
        risk_score = 0
        if editing_tools:
            flags.append(
                f"PDF metadata references editing/export tool(s): {', '.join(editing_tools)}."
            )
            risk_score += min(65, 38 + (len(editing_tools) - 1) * 15)

        c_norm = _normalize_pdf_date(creation_date)
        m_norm = _normalize_pdf_date(mod_date)
        date_mismatch = bool(c_norm and m_norm and c_norm != m_norm)
        if date_mismatch:
            flags.append(
                f"PDF creationDate ({c_norm}) differs from modDate ({m_norm}) — document was modified after creation."
            )
            risk_score += 22

        if not creator and not producer:
            flags.append("PDF lacks Creator/Producer generator headers.")
            risk_score += 12

        software_tags = [
            f"{label}: {val}"
            for label, val in (("Creator", creator), ("Producer", producer), ("Author", author))
            if val
        ]

        metadata: Dict[str, Any] = {
            "format": "PDF",
            "page_count": page_count,
            "width": pix.width,
            "height": pix.height,
            "mode": "RGB",
            "software_tags": software_tags,
            "exif_tags": {
                k: str(v)[:200]
                for k, v in {
                    "Creator": creator,
                    "Producer": producer,
                    "Author": author,
                    "CreationDate": creation_date,
                    "ModDate": mod_date,
                }.items()
                if v
            },
            "present_camera_headers": [],
            "editing_tools_detected": editing_tools,
            "missing_camera_headers": False,
            "date_mismatch": date_mismatch,
            "flags": flags,
            "metadata_risk_score": _clamp_score(risk_score),
        }

        return {
            "is_pdf": True,
            "format": "PDF",
            "page_count": page_count,
            "width": pix.width,
            "height": pix.height,
            "normalized_png_bytes": normalized_png,
            "previewBase64": _png_bytes_to_data_url(normalized_png),
            "original_metadata": metadata,
            "pdf_text": pdf_text,
        }

    original_metadata = extract_metadata(file_bytes)
    rgb_image = _decode_pil_rgb(file_bytes)
    normalized_png = _pil_to_png_bytes(rgb_image)
    width, height = rgb_image.size

    return {
        "is_pdf": False,
        "format": str(original_metadata.get("format") or "IMAGE"),
        "page_count": 1,
        "width": width,
        "height": height,
        "normalized_png_bytes": normalized_png,
        "previewBase64": _png_bytes_to_data_url(normalized_png),
        "original_metadata": original_metadata,
        "pdf_text": "",
    }


def _decode_cv2_bgr(image_bytes: bytes) -> np.ndarray:
    arr = np.frombuffer(image_bytes, dtype=np.uint8)
    image = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if image is None:
        raise ValueError("Unable to decode image bytes with OpenCV.")
    return image


def _encode_png_data_url(image_bgr: np.ndarray) -> str:
    success, encoded = cv2.imencode(".png", image_bgr)
    if not success:
        raise ValueError("Failed to encode image as PNG.")
    b64 = base64.b64encode(encoded.tobytes()).decode("ascii")
    return f"data:image/png;base64,{b64}"


def _clamp_score(value: float) -> int:
    return max(0, min(100, int(round(value))))


def is_tesseract_runtime_available() -> bool:
    """Return True only if pytesseract and the native tesseract binary are usable."""
    if not PYTESSERACT_AVAILABLE or pytesseract is None:
        return False
    try:
        _ = pytesseract.get_tesseract_version()
        return True
    except Exception:
        return False


def perform_ela(image_bytes: bytes, quality: int = 90) -> dict[str, Any]:
    """Perform Error Level Analysis (ELA) and produce a JET heatmap plus tamper score."""
    original = _decode_pil_rgb(image_bytes)
    width, height = original.size

    jpeg_buffer = io.BytesIO()
    original.save(jpeg_buffer, format="JPEG", quality=quality)
    jpeg_buffer.seek(0)
    recompressed = Image.open(jpeg_buffer).convert("RGB")

    orig_arr = np.asarray(original, dtype=np.float32)
    comp_arr = np.asarray(recompressed, dtype=np.float32)
    diff = np.abs(orig_arr - comp_arr)

    # Per-pixel max channel error highlights localized JPEG quantization mismatches
    gray_error = np.max(diff, axis=2)
    mean_error = float(np.mean(gray_error))
    std_error = float(np.std(gray_error))
    p95_error = float(np.percentile(gray_error, 95))
    p99_error = float(np.percentile(gray_error, 99))
    max_error = float(np.max(gray_error))

    high_threshold = max(18.0, mean_error + 2.5 * std_error)
    high_error_mask = gray_error >= high_threshold
    high_error_ratio = float(np.mean(high_error_mask))

    # Block-level variance catches pasted/edited text boxes or logos
    block_size = max(16, min(width, height) // 16)
    block_means: list[float] = []
    for y in range(0, height, block_size):
        for x in range(0, width, block_size):
            block = gray_error[y : y + block_size, x : x + block_size]
            if block.size > 0:
                block_means.append(float(np.mean(block)))
    block_spread = float(np.std(block_means)) if block_means else 0.0
    block_peak = float(np.max(block_means)) if block_means else 0.0

    # 8x8 grid block variance & outlier hotspot detection (matches browser Canvas ELA)
    grid = 8
    bw = max(1, width // grid)
    bh = max(1, height // grid)
    grid_means: list[float] = []
    for gy in range(grid):
        for gx in range(grid):
            y1 = gy * bh
            y2 = height if gy == grid - 1 else (gy + 1) * bh
            x1 = gx * bw
            x2 = width if gx == grid - 1 else (gx + 1) * bw
            sub = gray_error[y1:y2, x1:x2]
            grid_means.append(float(np.mean(sub)) if sub.size > 0 else 0.0)
    grid_mean_avg = float(np.mean(grid_means)) if grid_means else 0.0
    grid_std = float(np.std(grid_means)) if grid_means else 0.0
    grid_peak = float(np.max(grid_means)) if grid_means else 0.0
    hotspot_threshold = grid_mean_avg + 2.2 * max(grid_std, 0.35)
    hotspot_blocks = sum(1 for v in grid_means if v > hotspot_threshold)
    hotspot_pct = round((hotspot_blocks / max(1, len(grid_means))) * 100.0, 1)

    # Document / Certificate light-paper background heuristic
    orig_u8 = orig_arr.astype(np.uint8)
    luma = 0.299 * orig_u8[:, :, 0] + 0.587 * orig_u8[:, :, 1] + 0.114 * orig_u8[:, :, 2]
    max_c = np.max(orig_u8, axis=2).astype(np.float32)
    min_c = np.min(orig_u8, axis=2).astype(np.float32)
    sat = np.where(max_c > 0, (max_c - min_c) / np.maximum(max_c, 1.0), 0.0)
    light_paper_ratio = float(np.mean((luma >= 188) & (sat <= 0.26)))

    # Amplify brightness while preventing clean uniform noise from turning solid red
    scale = min(15.0, 255.0 / max(max_error, 20.0))
    amplified_gray = np.clip(gray_error * scale, 0, 255).astype(np.uint8)
    heatmap_bgr = cv2.applyColorMap(amplified_gray, cv2.COLORMAP_JET)

    # Blend subtly with original grayscale so users can visually locate altered fields
    original_bgr = cv2.cvtColor(orig_arr.astype(np.uint8), cv2.COLOR_RGB2BGR)
    blended_heatmap = cv2.addWeighted(original_bgr, 0.25, heatmap_bgr, 0.75, 0)

    # Extract suspicious bright hot regions via contour detection
    hot_binary = (gray_error >= max(20.0, p95_error, mean_error + 2.2 * std_error)).astype(
        np.uint8
    ) * 255
    kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (7, 7))
    hot_binary = cv2.morphologyEx(hot_binary, cv2.MORPH_CLOSE, kernel)

    contours, _ = cv2.findContours(hot_binary, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    min_area = max(120, int(width * height * 0.0015))
    hot_regions: list[dict[str, Any]] = []

    for contour in contours:
        area = cv2.contourArea(contour)
        if area < min_area:
            continue
        x, y, w, h = cv2.boundingRect(contour)
        roi = gray_error[y : y + h, x : x + w]
        intensity = float(np.mean(roi)) if roi.size > 0 else 0.0
        hot_regions.append(
            {
                "x": int(x),
                "y": int(y),
                "width": int(w),
                "height": int(h),
                "area_ratio": round(area / float(width * height), 4),
                "intensity": round(intensity, 2),
            }
        )

    hot_regions.sort(key=lambda r: r["intensity"] * (r["width"] * r["height"]), reverse=True)
    hot_regions = hot_regions[:8]

    # Calibrated tamper score (0 = clean uniform compression, 100 = strong localized edits)
    raw_score = (
        (p99_error * 1.45)
        + (block_spread * 3.8)
        + (max(0.0, block_peak - mean_error) * 2.1)
        + (high_error_ratio * 220.0)
        + (len(hot_regions) * 3.0)
    )
    # Suppress baseline noise floor on pristine images
    if p99_error < 10.0 and block_spread < 2.2:
        raw_score *= 0.45

    ela_tamper_score = _clamp_score(raw_score)

    return {
        "ela_heatmap_base64": _encode_png_data_url(blended_heatmap),
        "ela_tamper_score": ela_tamper_score,
        "detected_hot_regions": hot_regions,
        "mean_error": round(mean_error, 2),
        "std_error": round(grid_std, 2),
        "max_error": round(max_error, 2),
        "peak_ela": round(grid_peak, 2),
        "hotspot_blocks": int(hotspot_blocks),
        "hotspot_pct": hotspot_pct,
        "light_paper_ratio": round(light_paper_ratio, 3),
        "p99_error": round(p99_error, 2),
        "high_error_ratio": round(high_error_ratio, 4),
        "image_size": {"width": width, "height": height},
    }


def extract_metadata(image_bytes: bytes) -> dict[str, Any]:
    """Extract EXIF/software headers and flag editing tools or missing camera metadata."""
    image = Image.open(io.BytesIO(image_bytes))
    width, height = image.size
    fmt = image.format or "UNKNOWN"
    mode = image.mode

    exif_tags: dict[str, str] = {}
    raw_exif = image.getexif()
    if raw_exif:
        for tag_id, value in raw_exif.items():
            tag_name = str(ExifTags.TAGS.get(tag_id, tag_id))
            try:
                text_val = str(value).strip()
            except Exception:
                continue
            if text_val:
                exif_tags[tag_name] = text_val[:200]

    info_tags: dict[str, str] = {}
    for key, value in (image.info or {}).items():
        if isinstance(value, (str, int, float)):
            info_tags[str(key)] = str(value)[:200]
        elif isinstance(value, bytes) and len(value) <= 2048:
            try:
                info_tags[str(key)] = value.decode("utf-8", errors="ignore")[:200]
            except Exception:
                continue

    software_candidates: list[str] = []
    for source_dict in (exif_tags, info_tags):
        for k, v in source_dict.items():
            if k.lower() in {
                "software",
                "creator",
                "creatortool",
                "producer",
                "processingsoftware",
                "author",
                "artist",
                "description",
                "comment",
                "imagedescription",
            }:
                software_candidates.append(f"{k}: {v}")

    # Inspect raw header/XMP slice for editor signatures
    raw_snippet = image_bytes[:131072].decode("latin-1", errors="ignore").lower()
    combined_search_blob = " ".join(
        [
            raw_snippet,
            " ".join(f"{k} {v}" for k, v in exif_tags.items()).lower(),
            " ".join(f"{k} {v}" for k, v in info_tags.items()).lower(),
        ]
    )

    editing_tools_detected: list[str] = []
    for tool in EDITING_TOOL_SIGNATURES:
        if tool in combined_search_blob:
            normalized_name = tool.title()
            if normalized_name == "Gimp":
                normalized_name = "GIMP"
            # Avoid adding both "Adobe Photoshop" and "Photoshop"
            if not any(normalized_name.lower() in existing.lower() for existing in editing_tools_detected):
                editing_tools_detected.append(normalized_name)

    present_camera_headers = [k for k in CAMERA_EXIF_KEYS if k in exif_tags]
    missing_camera_headers = len(present_camera_headers) == 0

    flags: list[str] = []
    risk_score = 0

    if editing_tools_detected:
        flags.append(
            f"Editing software signature(s) found in metadata: {', '.join(editing_tools_detected)}."
        )
        risk_score += min(65, 38 + (len(editing_tools_detected) - 1) * 15)

    if missing_camera_headers:
        flags.append(
            "Missing original camera EXIF headers (common in screenshots, exported graphics, or stripped files)."
        )
        risk_score += 18

    if not exif_tags:
        flags.append("No EXIF header block present in image.")
        risk_score += 8

    return {
        "format": fmt,
        "width": width,
        "height": height,
        "mode": mode,
        "software_tags": software_candidates[:10],
        "exif_tags": dict(list(exif_tags.items())[:25]),
        "present_camera_headers": present_camera_headers,
        "editing_tools_detected": editing_tools_detected,
        "missing_camera_headers": missing_camera_headers,
        "flags": flags,
        "metadata_risk_score": _clamp_score(risk_score),
    }


def decode_qr_codes(image_bytes: bytes) -> list[dict[str, Any]]:
    """Decode QR codes (and barcodes when pyzbar is available) using OpenCV + pyzbar fallback."""
    image = _decode_cv2_bgr(image_bytes)
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    results: list[dict[str, Any]] = []
    seen_payloads: set[str] = set()

    def _record(
        data: str,
        symbol_type: str,
        detector_name: str,
        points: np.ndarray | None = None,
    ) -> None:
        cleaned = data.strip()
        if not cleaned or cleaned in seen_payloads:
            return
        seen_payloads.add(cleaned)
        bbox: dict[str, int] | None = None
        if points is not None and len(points) > 0:
            pts = np.asarray(points, dtype=np.float32).reshape(-1, 2)
            x_min, y_min = np.min(pts, axis=0)
            x_max, y_max = np.max(pts, axis=0)
            bbox = {
                "x": int(max(0, x_min)),
                "y": int(max(0, y_min)),
                "width": int(max(0, x_max - x_min)),
                "height": int(max(0, y_max - y_min)),
            }
        results.append(
            {
                "data": cleaned,
                "symbol_type": symbol_type,
                "detector": detector_name,
                "bbox": bbox,
            }
        )

    # Primary: OpenCV QRCodeDetector on BGR, gray, and adaptive/Otsu thresholded variants
    detector = cv2.QRCodeDetector()
    _, otsu = cv2.threshold(gray, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    variants = (image, gray, otsu)

    for variant in variants:
        try:
            ok, decoded_list, pts_list, _ = detector.detectAndDecodeMulti(variant)
            if ok and decoded_list:
                for idx, payload in enumerate(decoded_list):
                    pts = pts_list[idx] if pts_list is not None and idx < len(pts_list) else None
                    _record(payload, "QRCODE", "opencv", pts)
        except Exception:
            pass

        if not results:
            try:
                single_data, single_pts, _ = detector.detectAndDecode(variant)
                if single_data:
                    _record(single_data, "QRCODE", "opencv", single_pts)
            except Exception:
                pass

    # Fallback: pyzbar for difficult QR codes and 1D barcodes
    if PYZBAR_AVAILABLE and pyzbar_decode is not None:
        for variant in (gray, otsu, image):
            try:
                decoded_objects = pyzbar_decode(variant)
                for obj in decoded_objects:
                    payload = obj.data.decode("utf-8", errors="ignore")
                    rect = getattr(obj, "rect", None)
                    pts = None
                    if rect is not None:
                        pts = np.array(
                            [
                                [rect.left, rect.top],
                                [rect.left + rect.width, rect.top + rect.height],
                            ]
                        )
                    _record(payload, str(getattr(obj, "type", "QRCODE")), "pyzbar", pts)
            except Exception:
                continue

    return results


def extract_text_ocr(image_bytes: bytes, extra_text: str = "") -> Dict[str, Any]:
    """Extract text via pytesseract (plus optional embedded PDF text) with graceful fallback."""
    tesseract_ok = is_tesseract_runtime_available() and pytesseract is not None
    ocr_text = ""
    ocr_error: Optional[str] = None

    if tesseract_ok and pytesseract is not None:
        image = _decode_cv2_bgr(image_bytes)
        gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
        denoised = cv2.bilateralFilter(gray, 9, 75, 75)
        _, binary = cv2.threshold(denoised, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
        try:
            ocr_text = pytesseract.image_to_string(binary, config="--psm 6")
            if len(ocr_text.strip()) < 20:
                ocr_text = pytesseract.image_to_string(gray)
        except Exception as exc:
            ocr_error = f"OCR execution failed: {exc}"
    else:
        ocr_error = (
            "Tesseract OCR binary is not available on this host. "
            "Install tesseract-ocr or set TESSERACT_CMD in ai-engine/.env."
        )

    combined_parts = [p.strip() for p in (extra_text, ocr_text) if p and p.strip()]
    raw_text = "\n".join(combined_parts)
    available = bool(tesseract_ok or (extra_text and extra_text.strip()))

    cert_codes = list(dict.fromkeys(m.group(0).strip() for m in CERT_CODE_REGEX.finditer(raw_text)))
    hashes = list(dict.fromkeys(m.group(0).lower() for m in SHA256_REGEX.finditer(raw_text)))
    emails = list(dict.fromkeys(m.group(0) for m in EMAIL_REGEX.finditer(raw_text)))
    phones = [
        p.strip()
        for p in dict.fromkeys(m.group(0) for m in PHONE_REGEX.finditer(raw_text))
        if sum(ch.isdigit() for ch in p) >= 8
    ]

    holder_hint: Optional[str] = None
    lines = [line.strip() for line in raw_text.splitlines() if line.strip()]
    for idx, line in enumerate(lines):
        lower = line.lower()
        if any(
            cue in lower
            for cue in ("certify that", "awarded to", "presented to", "issued to", "holder:")
        ):
            if ":" in line and len(line.split(":", 1)[1].strip()) >= 3:
                holder_hint = line.split(":", 1)[1].strip()[:80]
                break
            if idx + 1 < len(lines):
                holder_hint = lines[idx + 1][:80]
                break

    return {
        "available": available,
        "text": raw_text.strip(),
        "detected_cert_codes": cert_codes,
        "detected_hashes": hashes,
        "detected_emails": emails,
        "detected_phones": phones,
        "holder_name_hint": holder_hint,
        "error": None if available else ocr_error,
    }


def _blur_region(canvas: np.ndarray, x: int, y: int, w: int, h: int, pad: int = 8) -> dict[str, int]:
    img_h, img_w = canvas.shape[:2]
    x1 = max(0, x - pad)
    y1 = max(0, y - pad)
    x2 = min(img_w, x + w + pad)
    y2 = min(img_h, y + h + pad)
    roi = canvas[y1:y2, x1:x2]
    if roi.size > 0:
        # Ensure odd positive kernel sizes proportional to region size
        kx = max(21, min(99, (x2 - x1) | 1))
        ky = max(21, min(99, (y2 - y1) | 1))
        canvas[y1:y2, x1:x2] = cv2.GaussianBlur(roi, (kx, ky), 28)
        # Draw subtle cyber-cyan redacted border cue
        cv2.rectangle(canvas, (x1, y1), (x2, y2), (212, 182, 6), 2)
    return {"x": x1, "y": y1, "width": x2 - x1, "height": y2 - y1}


def apply_pii_mask(image_bytes: bytes) -> dict[str, Any]:
    """Detect and blur sensitive contact/PII regions and return a masked base64 preview."""
    image = _decode_cv2_bgr(image_bytes)
    masked = image.copy()
    img_h, img_w = masked.shape[:2]

    masked_regions: list[dict[str, Any]] = []
    ocr_pii_detected = False

    # Pass 1: OCR token-level regex matching for emails, phones, and PII labels
    if is_tesseract_runtime_available() and pytesseract is not None and TesseractOutput is not None:
        try:
            gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
            data = pytesseract.image_to_data(gray, output_type=TesseractOutput.DICT)
            count = len(data.get("text", []))
            for i in range(count):
                token = str(data["text"][i]).strip()
                if not token:
                    continue
                is_email = bool(EMAIL_REGEX.search(token))
                digits = sum(ch.isdigit() for ch in token)
                is_phone = digits >= 8 and bool(PHONE_REGEX.search(token))
                is_label = bool(PII_KEYWORD_REGEX.search(token))
                if is_email or is_phone or is_label:
                    x = int(data["left"][i])
                    y = int(data["top"][i])
                    w = int(data["width"][i])
                    h = int(data["height"][i])
                    # Expand slightly rightward for label values like "Phone: +91..."
                    if is_label:
                        w = min(img_w - x, max(w * 4, int(img_w * 0.25)))
                    box = _blur_region(masked, x, y, w, h, pad=10)
                    masked_regions.append(
                        {
                            **box,
                            "reason": "email" if is_email else "phone" if is_phone else "pii_label",
                        }
                    )
                    ocr_pii_detected = True
        except Exception:
            pass

    # Pass 2: Structural header/footer contact zone masking (also protects when OCR is offline)
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    edges = cv2.Canny(gray, 60, 160)
    footer_y = int(img_h * 0.86)
    header_h = int(img_h * 0.11)

    footer_density = float(np.mean(edges[footer_y:img_h, :] > 0))
    header_density = float(np.mean(edges[0:header_h, :] > 0))

    if header_density > 0.015 or not ocr_pii_detected:
        box = _blur_region(masked, int(img_w * 0.04), int(img_h * 0.02), int(img_w * 0.92), int(img_h * 0.09), pad=4)
        masked_regions.append({**box, "reason": "header_contact_band"})

    if footer_density > 0.015 or not ocr_pii_detected:
        box = _blur_region(masked, int(img_w * 0.04), int(img_h * 0.87), int(img_w * 0.92), int(img_h * 0.11), pad=4)
        masked_regions.append({**box, "reason": "footer_contact_band"})

    note = (
        "Sensitive text tokens and contact bands were blurred before preview."
        if ocr_pii_detected
        else "Header and footer contact zones blurred via structural fallback (Tesseract OCR unavailable)."
    )

    return {
        "masked_preview_base64": _encode_png_data_url(masked),
        "regions_masked_count": len(masked_regions),
        "masked_regions": masked_regions[:20],
        "ocr_pii_detected": ocr_pii_detected,
        "note": note,
    }

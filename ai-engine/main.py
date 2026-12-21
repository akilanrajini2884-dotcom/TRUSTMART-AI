"""TRUSTMARK AI — FastAPI Forensics, Computer Vision & QR/Serial Microservice."""

from __future__ import annotations

import hashlib
import io
import json
import os
import re
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

import cv2
import numpy as np
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image
from pydantic import BaseModel
import uvicorn

from forensics import (
    PYMUPDF_AVAILABLE,
    PYTESSERACT_AVAILABLE,
    PYZBAR_AVAILABLE,
    apply_pii_mask,
    decode_qr_codes,
    extract_text_ocr,
    is_tesseract_runtime_available,
    normalize_uploaded_file,
    perform_ela,
)
from product_matcher import analyze_product_image

try:
    import pytesseract
except Exception:  # pragma: no cover
    pytesseract = None


ALLOWED_ORIGINS = [
    origin.strip().rstrip("/")
    for origin in os.getenv(
        "ALLOWED_ORIGINS", "http://localhost:5173,http://localhost:5174,http://localhost:4000"
    ).split(",")
    if origin.strip()
]
LOCAL_DEV_ORIGIN_REGEX = r"^http://(localhost|127\.0\.0\.1):\d+$"
ALLOW_WILDCARD_CORS = "*" in ALLOWED_ORIGINS
TESSERACT_CMD = os.getenv("TESSERACT_CMD", "").strip()

SHA256_REGEX = re.compile(r"\b[a-fA-F0-9]{64}\b")
CERT_CODE_REGEX = re.compile(
    r"\b(?:TM-CERT-[A-Z0-9-]+|CERT[-_ ]?[A-Z0-9-]{4,})\b", re.IGNORECASE
)
SERIAL_REGEX = re.compile(r"\b(?:AP|NK|AW|SN|TM)-[A-Z0-9-]{4,}\b", re.IGNORECASE)
SUSPICIOUS_CODE_WORDS = (
    "fake",
    "clone",
    "replica",
    "copy",
    "sample",
    "test-fake",
    "counterfeit",
    "000000",
    "123456",
    "abcdef",
    "xxxxxx",
)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    if TESSERACT_CMD and pytesseract is not None:
        pytesseract.pytesseract.tesseract_cmd = TESSERACT_CMD
    yield


app = FastAPI(
    title="TRUSTMARK AI Engine",
    description=(
        "Computer vision (OpenCV ORB/Laplacian/histogram), Error Level Analysis (ELA), "
        "metadata & alignment forensics, OCR, and QR/serial validation microservice."
    ),
    version="2.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"] if ALLOW_WILDCARD_CORS else ALLOWED_ORIGINS,
    allow_origin_regex=None if ALLOW_WILDCARD_CORS else LOCAL_DEV_ORIGIN_REGEX,
    allow_credentials=not ALLOW_WILDCARD_CORS,
    allow_methods=["*"],
    allow_headers=["*"],
)


class QrSerialRequest(BaseModel):
    code: str
    type: Optional[str] = "AUTO"
    serialPrefixes: Optional[List[str]] = None
    knownSignatures: Optional[List[str]] = None


def _clamp_score(value: float) -> int:
    return max(0, min(100, int(round(value))))


def _sha256_hex(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _extract_cv_product_signals(img_bytes: bytes) -> Dict[str, Any]:
    """Compute ORB keypoint density, color histogram uniformity, Laplacian sharpness, and blockiness."""
    arr = np.frombuffer(img_bytes, dtype=np.uint8)
    bgr = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if bgr is None:
        return {
            "orb_keypoints": 0,
            "orb_density": 0.0,
            "sharpness": 0.0,
            "edge_density": 0.0,
            "histogram_entropy": 0.0,
            "compression_artifact_ratio": 0.0,
            "width": 0,
            "height": 0,
        }

    height, width = bgr.shape[:2]
    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
    hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV)

    lap = cv2.Laplacian(gray, cv2.CV_64F)
    # Exclude pure-white studio backdrop pixels (R>240, G>240, B>240) so white e-commerce photos aren't biased down
    fg_mask = ~((bgr[:, :, 2] > 240) & (bgr[:, :, 1] > 240) & (bgr[:, :, 0] > 240))
    if int(np.count_nonzero(fg_mask)) >= max(16, int(width * height * 0.01)):
        sharpness = float(lap[fg_mask].var())
    else:
        sharpness = float(lap.var())
    edges = cv2.Canny(gray, 80, 180)
    edge_density = float(np.mean(edges > 0))

    # ORB keypoint feature density (max 1000 keypoints)
    orb = cv2.ORB_create(nfeatures=1000)
    keypoints = orb.detect(gray, None) or []
    orb_count = len(keypoints)
    megapixels = max(0.05, (width * height) / 1_000_000.0)
    orb_density = orb_count / megapixels

    # Color histogram uniformity / entropy (H & S channels)
    hist_h = cv2.calcHist([hsv], [0], None, [32], [0, 180]).flatten()
    hist_h = hist_h / max(1.0, float(np.sum(hist_h)))
    hist_nonzero = hist_h[hist_h > 0]
    hist_entropy = float(-np.sum(hist_nonzero * np.log2(hist_nonzero)))

    # JPEG 8x8 block boundary gradient ratio (detects heavy re-compression artifacts)
    if width >= 32 and height >= 32:
        dx = np.abs(np.diff(gray.astype(np.float32), axis=1))
        block_cols = dx[:, 7::8]
        non_block_cols = np.delete(dx, slice(7, None, 8), axis=1)
        block_mean = float(np.mean(block_cols)) if block_cols.size else 0.0
        non_block_mean = float(np.mean(non_block_cols)) if non_block_cols.size else 1.0
        blockiness_ratio = block_mean / max(0.5, non_block_mean)
    else:
        blockiness_ratio = 1.0

    return {
        "orb_keypoints": orb_count,
        "orb_density": round(orb_density, 2),
        "sharpness": round(sharpness, 2),
        "edge_density": round(edge_density, 4),
        "histogram_entropy": round(hist_entropy, 3),
        "compression_artifact_ratio": round(blockiness_ratio, 3),
        "width": width,
        "height": height,
    }


def _detect_alignment_anomalies(img_bytes: bytes) -> Dict[str, Any]:
    """Heuristic NLP/layout check detecting uneven text line heights or tilted/spliced boxes."""
    arr = np.frombuffer(img_bytes, dtype=np.uint8)
    bgr = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if bgr is None:
        return {"detected": False, "anomalies": [], "line_height_cv": 0.0}

    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
    h, w = gray.shape[:2]
    thresh = cv2.adaptiveThreshold(
        gray, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C, cv2.THRESH_BINARY_INV, 25, 15
    )
    # Dilate horizontally to group characters into text lines
    kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (max(12, w // 35), 3))
    dilated = cv2.dilate(thresh, kernel, iterations=1)
    contours, _ = cv2.findContours(dilated, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)

    line_heights: List[float] = []
    suspicious_rects = 0
    for c in contours:
        x, y, bw, bh = cv2.boundingRect(c)
        if bw > w * 0.08 and 8 <= bh <= h * 0.14:
            line_heights.append(float(bh))
            # Check inner brightness variance indicative of pasted whiteout box
            roi = gray[y : y + bh, x : x + bw]
            if roi.size > 0 and float(np.mean(roi)) > 246.0 and float(np.std(roi)) > 48.0:
                suspicious_rects += 1

    anomalies: List[str] = []
    line_cv = 0.0
    if len(line_heights) >= 4:
        mean_h = float(np.mean(line_heights))
        std_h = float(np.std(line_heights))
        line_cv = std_h / max(1.0, mean_h)
        if line_cv > 0.65:
            anomalies.append(
                f"Text line-height variance is elevated (CV={line_cv:.2f}), suggesting mixed fonts or overlaid text."
            )
    if suspicious_rects >= 2:
        anomalies.append(
            f"Detected {suspicious_rects} high-contrast text region(s) resembling pasted overlays."
        )

    return {
        "detected": len(anomalies) > 0,
        "anomalies": anomalies,
        "line_height_cv": round(line_cv, 3),
        "text_lines_sampled": len(line_heights),
    }


def _extract_cert_identifiers(
    qr_codes: List[Dict[str, Any]],
    ocr_result: Dict[str, Any],
) -> tuple[Optional[str], Optional[str], Optional[str]]:
    qr_payload: Optional[str] = qr_codes[0]["data"] if qr_codes else None
    extracted_hash: Optional[str] = None
    extracted_code: Optional[str] = None

    for item in qr_codes:
        raw = str(item.get("data", "")).strip()
        if not raw:
            continue
        try:
            parsed = json.loads(raw)
            if isinstance(parsed, dict):
                for hkey in ("sha256Hash", "qrHash", "hash"):
                    if not extracted_hash and isinstance(parsed.get(hkey), str):
                        extracted_hash = parsed[hkey].lower()
                for ckey in ("certNumber", "certCode", "code"):
                    if not extracted_code and isinstance(parsed.get(ckey), str):
                        extracted_code = parsed[ckey].strip()
        except Exception:
            pass
        if not extracted_hash:
            hm = SHA256_REGEX.search(raw)
            if hm:
                extracted_hash = hm.group(0).lower()
        if not extracted_code:
            cm = CERT_CODE_REGEX.search(raw)
            if cm:
                extracted_code = cm.group(0).strip()

    if not extracted_hash and ocr_result.get("detected_hashes"):
        extracted_hash = ocr_result["detected_hashes"][0]
    if not extracted_code and ocr_result.get("detected_cert_codes"):
        extracted_code = ocr_result["detected_cert_codes"][0]

    return qr_payload, extracted_hash, extracted_code


def _build_certificate_explanations(
    trust_score: int,
    tamper_detected: bool,
    ela_score: int,
    editing_tools: List[str],
    qr_found: bool,
) -> tuple[str, str]:
    if tamper_detected or trust_score < 50:
        tools_en = (
            f" Editing metadata ({', '.join(editing_tools)}) was also flagged."
            if editing_tools
            else ""
        )
        en = (
            f"High risk: This certificate scored {trust_score}/100. Error Level Analysis measured "
            f"{ela_score}/100 tamper intensity, indicating possible altered text, seals, or spliced regions."
            f"{tools_en} Verify directly with the issuing organization before accepting."
        )
        tools_ta = (
            f" Metadata-la {', '.join(editing_tools)} editing tool irukku."
            if editing_tools
            else ""
        )
        ta = (
            f"Echarikkai: Indha certificate trust score {trust_score}/100 dhaan. ELA tamper score "
            f"{ela_score}/100 vandhurukku — text, seal, illa logo edit panna chance adhigam.{tools_ta} "
            "Issue panna organization kitta direct-a confirm pannitu accept pannunga."
        )
        return en, ta

    if trust_score < 80:
        qr_en = (
            "QR code detected."
            if qr_found
            else "No embedded QR code was found for instant hash matching."
        )
        qr_ta = (
            "QR code irukku."
            if qr_found
            else "Instant hash check panna QR code illa."
        )
        en = (
            f"Suspicious / needs further check ({trust_score}/100). ELA tamper intensity is {ela_score}/100. "
            f"{qr_en} Cross-check with the official certificate registry before relying on it."
        )
        ta = (
            f"Sandhegam ({trust_score}/100). ELA tamper score {ela_score}/100. "
            f"{qr_ta} Official registry-oda manual-a cross-check pannradhu safe."
        )
        return en, ta

    en = (
        f"Looks genuine: Certificate scored {trust_score}/100 with low ELA tamper intensity ({ela_score}/100) "
        "and no suspicious editing software signatures."
    )
    ta = (
        f"Nalla result: Indha certificate score {trust_score}/100. ELA tamper score romba kammi "
        f"({ela_score}/100), suspicious editing software adaiyaalam edhuvum illa."
    )
    return en, ta


def _build_product_explanations(
    cv_score: int,
    model_label: str,
    anomaly_count: int,
    qr_found: bool,
) -> tuple[str, str]:
    if cv_score >= 80:
        en = (
            f"Visual authenticity looks strong ({cv_score}/100) for {model_label}. "
            f"OpenCV ORB features, focus sharpness, and compression checks passed with "
            f"{'QR label detected' if qr_found else 'consistent surface patterns'}."
        )
        ta = (
            f"{model_label}-ku visual authenticity nalla irukku ({cv_score}/100). "
            "Surface sharpness, ORB feature density, matrum compression check sariya match aagudhu."
        )
        return en, ta

    if cv_score >= 50:
        en = (
            f"Moderate visual confidence ({cv_score}/100) for {model_label}. "
            f"Detected {anomaly_count} edge/texture anomaly region(s). "
            "Verify serial number and packaging carefully before purchasing."
        )
        ta = (
            f"{model_label}-ku naduthara score ({cv_score}/100) dhaan. "
            f"{anomaly_count} anomaly zone irukku. Serial number & packaging-ai nalla check pannunga."
        )
        return en, ta

    en = (
        f"High counterfeit risk ({cv_score}/100) for {model_label}. "
        f"Found {anomaly_count} notable anomaly region(s). "
        "Avoid purchasing without authorized retailer and serial verification."
    )
    ta = (
        f"Echarikkai: {model_label} fake aaga chance adhigam ({cv_score}/100). "
        f"{anomaly_count} anomaly regions irukku. Authorized dealer kitta verify pannama vaangaadheenga."
    )
    return en, ta


@app.get("/health", tags=["system"])
async def health_check() -> Dict[str, Any]:
    return {
        "status": "ok",
        "service": "trustmark-ai-engine",
        "version": "2.0.0",
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "modules": {
            "opencv": True,
            "pillow": True,
            "numpy": True,
            "pymupdf": PYMUPDF_AVAILABLE,
            "pytesseract": PYTESSERACT_AVAILABLE,
            "tesseract_binary": is_tesseract_runtime_available(),
            "pyzbar": PYZBAR_AVAILABLE,
        },
        "capabilities": {
            "opencv": True,
            "pillow": True,
            "pymupdf_ready": PYMUPDF_AVAILABLE,
            "pytesseract_installed": PYTESSERACT_AVAILABLE,
            "tesseract_binary_ready": is_tesseract_runtime_available(),
            "pyzbar_ready": PYZBAR_AVAILABLE,
        },
    }


async def _handle_product_analysis(
    file: UploadFile,
    model_type: Optional[str],
    serial_number: Optional[str],
    reference_name: Optional[str] = None,
    qr_signature: Optional[str] = None,
) -> Dict[str, Any]:
    raw = await file.read()
    if not raw:
        raise HTTPException(status_code=400, detail="Uploaded product file is empty.")

    try:
        normalized = normalize_uploaded_file(
            raw,
            filename=file.filename or "",
            content_type=file.content_type or "",
        )
        img_bytes = normalized["normalized_png_bytes"]
        metadata = normalized["original_metadata"]
        analysis = analyze_product_image(img_bytes, expected_model_type=model_type)
        cv_signals = _extract_cv_product_signals(img_bytes)
        ela = perform_ela(img_bytes, quality=85)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    findings: List[Dict[str, str]] = []
    finding_strings: List[str] = list(analysis["findings"])
    risk_signals: List[str] = []

    sharpness = cv_signals["sharpness"]
    if sharpness >= 120:
        findings.append(
            {
                "label": "Laplacian Sharpness",
                "status": "pass",
                "detail": f"Crisp focus variance ({sharpness}) — clear micro-details visible.",
            }
        )
    elif sharpness >= 45:
        findings.append(
            {
                "label": "Laplacian Sharpness",
                "status": "warn",
                "detail": f"Moderate sharpness ({sharpness}); slight blur may soften serial print.",
            }
        )
    else:
        findings.append(
            {
                "label": "Laplacian Sharpness",
                "status": "fail",
                "detail": f"Low image sharpness ({sharpness}); blurry capture prevents reliable inspection.",
            }
        )
        risk_signals.append("BLURRY_IMAGE")

    orb_density = cv_signals["orb_density"]
    if orb_density >= 350:
        findings.append(
            {
                "label": "ORB Keypoint Feature Density",
                "status": "pass",
                "detail": f"Strong surface feature density ({cv_signals['orb_keypoints']} keypoints, {orb_density}/MP).",
            }
        )
    elif orb_density >= 120:
        findings.append(
            {
                "label": "ORB Keypoint Feature Density",
                "status": "warn",
                "detail": f"Moderate keypoint density ({cv_signals['orb_keypoints']} keypoints, {orb_density}/MP).",
            }
        )
    else:
        findings.append(
            {
                "label": "ORB Keypoint Feature Density",
                "status": "fail",
                "detail": f"Sparse keypoint texture ({cv_signals['orb_keypoints']} keypoints); possible screenshot or low-detail replica.",
            }
        )
        risk_signals.append("LOW_ORB_DENSITY")

    entropy = cv_signals["histogram_entropy"]
    findings.append(
        {
            "label": "Color Histogram Uniformity",
            "status": "pass" if 1.6 <= entropy <= 4.7 else "warn",
            "detail": f"Hue distribution entropy measured at {entropy:.2f} bits.",
        }
    )

    blockiness = cv_signals["compression_artifact_ratio"]
    if blockiness > 1.35:
        findings.append(
            {
                "label": "Compression Artifact Check",
                "status": "warn",
                "detail": f"Elevated 8x8 JPEG blockiness ({blockiness:.2f}x); heavily re-compressed or forwarded image.",
            }
        )
        risk_signals.append("HEAVY_RECOMPRESSION")
    else:
        findings.append(
            {
                "label": "Compression Artifact Check",
                "status": "pass",
                "detail": f"Clean compression structure ({blockiness:.2f}x block ratio).",
            }
        )

    exif_flags = list(metadata.get("flags", []))
    editing_tools = list(metadata.get("editing_tools_detected", []))
    if editing_tools:
        findings.append(
            {
                "label": "EXIF Software Metadata",
                "status": "fail",
                "detail": f"Editing software trace detected: {', '.join(editing_tools)}.",
            }
        )
        risk_signals.append("EDITING_SOFTWARE_METADATA")
    else:
        findings.append(
            {
                "label": "EXIF Software Metadata",
                "status": "pass",
                "detail": "No image-editing software signatures found in file headers.",
            }
        )

    ela_score = int(ela["ela_tamper_score"])
    if ela_score >= 60:
        findings.append(
            {
                "label": "ELA Label Tampering Check",
                "status": "fail",
                "detail": f"High ELA intensity ({ela_score}/100) indicates possible spliced label or serial sticker.",
            }
        )
        finding_strings.append(
            f"ELA flagged potential edited/composited label or box area ({ela_score}/100)."
        )
        risk_signals.append("IMAGE_SPLICE_RISK")
    elif ela_score >= 38:
        findings.append(
            {
                "label": "ELA Label Tampering Check",
                "status": "warn",
                "detail": f"Moderate ELA variance ({ela_score}/100); double-check box serial sticker.",
            }
        )
    else:
        findings.append(
            {
                "label": "ELA Label Tampering Check",
                "status": "pass",
                "detail": f"Low ELA variance ({ela_score}/100); uniform compression across product image.",
            }
        )

    qr_codes = analysis["qr_codes"]
    qr_payload: Optional[str] = qr_codes[0]["data"] if qr_codes else None
    if qr_payload:
        if qr_signature and qr_signature.lower() in qr_payload.lower():
            findings.append(
                {
                    "label": "QR Signature Match",
                    "status": "pass",
                    "detail": f"Decoded QR matches expected signature {qr_signature}.",
                }
            )
        else:
            findings.append(
                {
                    "label": "QR Code Scan",
                    "status": "pass",
                    "detail": f"Decoded QR payload: {qr_payload[:64]}.",
                }
            )
    else:
        findings.append(
            {
                "label": "QR Code Scan",
                "status": "warn",
                "detail": "No QR code detected in the submitted image.",
            }
        )
        risk_signals.append("NO_QR_VISIBLE")

    if normalized["is_pdf"]:
        finding_strings.append(
            f"PDF product sheet rendered (page 1 of {normalized['page_count']}) at 200 DPI."
        )

    # Composite CV score blending visual authenticity, ORB density, sharpness, and inverse ELA
    cv_bonus = 0.0
    if orb_density >= 350:
        cv_bonus += 4.0
    if editing_tools:
        cv_bonus -= 22.0
    if sharpness < 45:
        cv_bonus -= 18.0
    if blockiness > 1.35:
        cv_bonus -= 6.0

    cv_score = _clamp_score(
        (analysis["visual_authenticity_score"] * 0.78)
        + ((100 - ela_score) * 0.22)
        + cv_bonus
    )

    detected_serial = analysis["detected_serial"] or (
        serial_number.strip()
        if isinstance(serial_number, str) and serial_number.strip()
        else None
    )

    label = reference_name or analysis["model_profile_label"]
    explanation_en, explanation_ta = _build_product_explanations(
        cv_score=cv_score,
        model_label=label,
        anomaly_count=len(analysis["anomaly_regions"]),
        qr_found=bool(qr_codes),
    )

    return {
        "filename": file.filename or "product",
        "file_hash_sha256": _sha256_hex(raw),
        "cvScore": cv_score,
        "trust_score": cv_score,
        "tamperScore": float(ela_score),
        "ela_tamper_score": ela_score,
        "visual_authenticity_score": analysis["visual_authenticity_score"],
        "geometry_match_score": analysis["geometry_match_score"],
        "quality_score": analysis["quality_score"],
        "color_edge_score": analysis["color_edge_score"],
        "expected_model_type": analysis["expected_model_type"],
        "model_profile_label": label,
        "detectedSerial": detected_serial,
        "detected_serial": detected_serial,
        "qrPayload": qr_payload,
        "qr_codes": qr_codes,
        "exifFlags": exif_flags,
        "editing_tools_detected": editing_tools,
        "cv_signals": cv_signals,
        "micro_detail_checks": analysis["micro_detail_checks"],
        "anomaly_regions": analysis["anomaly_regions"],
        "is_pdf": normalized["is_pdf"],
        "page_count": normalized["page_count"],
        "previewBase64": normalized["previewBase64"],
        "elaHeatmapBase64": ela["ela_heatmap_base64"],
        "ela_heatmap_base64": ela["ela_heatmap_base64"],
        "findings": findings,
        "finding_messages": finding_strings,
        "risk_signals": risk_signals,
        "metrics": {**analysis["metrics"], **cv_signals},
        "metadata": metadata,
        "explanation_en": explanation_en,
        "explanation_ta": explanation_ta,
    }


@app.post("/analyze/product", tags=["forensics"])
async def analyze_product_v2(
    file: UploadFile = File(...),
    model_type: Optional[str] = Form(None),
    serial_number: Optional[str] = Form(None),
    reference_name: Optional[str] = Form(None),
    qr_signature: Optional[str] = Form(None),
) -> Dict[str, Any]:
    return await _handle_product_analysis(
        file, model_type, serial_number, reference_name, qr_signature
    )


@app.post("/analyze-product", tags=["legacy"])
async def analyze_product_legacy(
    file: UploadFile = File(...),
    model_type: Optional[str] = Form(None),
    serial_number: Optional[str] = Form(None),
) -> Dict[str, Any]:
    return await _handle_product_analysis(file, model_type, serial_number)


async def _handle_certificate_analysis(
    file: UploadFile,
    mask_pii: bool,
    cert_number: Optional[str] = None,
) -> Dict[str, Any]:
    raw = await file.read()
    if not raw:
        raise HTTPException(status_code=400, detail="Uploaded certificate file is empty.")

    try:
        normalized = normalize_uploaded_file(
            raw,
            filename=file.filename or "",
            content_type=file.content_type or "",
        )
        img_bytes = normalized["normalized_png_bytes"]
        metadata = normalized["original_metadata"]
        ela = perform_ela(img_bytes, quality=85)
        qr_codes = decode_qr_codes(img_bytes)
        ocr = extract_text_ocr(img_bytes, extra_text=normalized["pdf_text"])
        alignment = _detect_alignment_anomalies(img_bytes)
        mask_result = apply_pii_mask(img_bytes) if mask_pii else None
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    findings: List[Dict[str, str]] = []
    risk_signals: List[str] = []

    ela_score = int(ela["ela_tamper_score"])
    if ela_score >= 55:
        findings.append(
            {
                "label": "ELA Tampering Heatmap",
                "status": "fail",
                "detail": f"High ELA tamper intensity ({ela_score}/100) with {len(ela['detected_hot_regions'])} hot region(s).",
            }
        )
        risk_signals.append("HIGH_ELA_ANOMALY")
    elif ela_score >= 32:
        findings.append(
            {
                "label": "ELA Tampering Heatmap",
                "status": "warn",
                "detail": f"Moderate ELA compression variance ({ela_score}/100); inspect highlighted areas.",
            }
        )
        risk_signals.append("MODERATE_ELA_VARIANCE")
    else:
        findings.append(
            {
                "label": "ELA Tampering Heatmap",
                "status": "pass",
                "detail": f"Low ELA tamper intensity ({ela_score}/100); compression appears uniform.",
            }
        )

    editing_tools = list(metadata.get("editing_tools_detected", []))
    metadata_flags = list(metadata.get("flags", []))
    if editing_tools:
        findings.append(
            {
                "label": "Editing Software Metadata",
                "status": "fail",
                "detail": f"Metadata references editing/export tool(s): {', '.join(editing_tools)}.",
            }
        )
        risk_signals.append("EDITING_SOFTWARE_METADATA")
    elif metadata.get("date_mismatch"):
        findings.append(
            {
                "label": "PDF Modification Date",
                "status": "warn",
                "detail": "Document modification date differs from original creation date.",
            }
        )
        risk_signals.append("DATE_MISMATCH")
    else:
        findings.append(
            {
                "label": "Document Metadata Check",
                "status": "pass",
                "detail": "No Canva, Photoshop, or post-export editing signatures detected.",
            }
        )

    if alignment["detected"]:
        findings.append(
            {
                "label": "Font & Alignment Consistency",
                "status": "warn",
                "detail": alignment["anomalies"][0],
            }
        )
        risk_signals.append("ALIGNMENT_ANOMALY")
    else:
        findings.append(
            {
                "label": "Font & Alignment Consistency",
                "status": "pass",
                "detail": f"Consistent text line geometry ({alignment['text_lines_sampled']} lines sampled).",
            }
        )

    qr_payload, extracted_hash, extracted_code = _extract_cert_identifiers(qr_codes, ocr)
    if cert_number and not extracted_code:
        extracted_code = cert_number.strip()

    if qr_codes:
        findings.append(
            {
                "label": "Embedded QR Code Decode",
                "status": "pass",
                "detail": f"Decoded {len(qr_codes)} QR symbol(s) using OpenCV detector.",
            }
        )
    else:
        findings.append(
            {
                "label": "Embedded QR Code Decode",
                "status": "warn",
                "detail": "No embedded QR code detected on the certificate.",
            }
        )
        risk_signals.append("MISSING_QR_CODE")

    if ocr["available"]:
        findings.append(
            {
                "label": "OCR & PDF Text Extraction",
                "status": "pass",
                "detail": f"Extracted {len(ocr['text'])} characters for identifier verification.",
            }
        )
    else:
        findings.append(
            {
                "label": "OCR Text Extraction",
                "status": "warn",
                "detail": "Tesseract OCR binary unavailable on host; PDF text & QR checks still ran.",
            }
        )

    # Dynamic weighted scoring (starts from 95) matching browser Canvas ELA engine
    score = 95.0
    editing_tools = list(metadata.get("editing_tools_detected", []))
    metadata_flags = list(metadata.get("flags", []))
    hotspot_blocks = int(ela.get("hotspot_blocks", 0))
    hotspot_pct = float(ela.get("hotspot_pct", 0.0))
    peak_ela = float(ela.get("peak_ela", 0.0))
    mean_ela = float(ela.get("mean_error", 0.0))
    std_ela = float(ela.get("std_error", 0.0))
    light_ratio = float(ela.get("light_paper_ratio", 1.0))
    img_w = int(ela["image_size"]["width"])
    img_h = int(ela["image_size"]["height"])
    file_kb = max(1, round(len(raw) / 1024))
    fname = file.filename or "certificate"

    if editing_tools:
        tool_penalty = min(
            42.0,
            30.0
            + (len(editing_tools) - 1) * 6.0
            + (4.0 if any(t.lower() in ("photoshop", "adobe photoshop", "picsart", "canva") for t in editing_tools) else 0.0),
        )
        score -= tool_penalty

    if hotspot_blocks >= 2 or peak_ela >= 16.0 or mean_ela >= 10.0:
        ela_penalty = min(30.0, max(12.0, hotspot_blocks * 3.5 + max(0.0, peak_ela - 8.0) * 0.9))
        score -= ela_penalty

    low_res = min(img_w, img_h) < 650
    tiny_file = len(raw) < 40_000
    social_flag = bool(re.search(r"(whatsapp|screenshot|^img[_-])", fname, re.IGNORECASE))
    if low_res or tiny_file or social_flag:
        score -= min(18.0, 10.0 + (4.0 if low_res else 0.0) + (3.0 if tiny_file else 0.0) + (3.0 if social_flag else 0.0))
        findings.append(
            {
                "label": "Compression & Capture Check",
                "status": "warn",
                "detail": f'"{fname}" ({img_w}x{img_h} px, {file_kb} KB) shows low-res/compressed/forwarded capture signals.',
            }
        )

    if light_ratio < 0.22 or min(img_w, img_h) < 250:
        score -= 25.0
        findings.append(
            {
                "label": "Document Layout Heuristic",
                "status": "fail",
                "detail": f"Uploaded image does not match standard certificate/document layout (light background ratio: {round(light_ratio * 100)}%).",
            }
        )
        risk_signals.append("NON_DOCUMENT_LAYOUT")

    if alignment["detected"]:
        score -= 8.0

    trust_score_int = _clamp_score(score)
    tamper_detected = ela_score >= 55 or len(editing_tools) > 0 or hotspot_blocks >= 3

    explanation_en, explanation_ta = _build_certificate_explanations(
        trust_score=trust_score_int,
        tamper_detected=tamper_detected,
        ela_score=ela_score,
        editing_tools=editing_tools,
        qr_found=bool(qr_codes),
    )
    explanation_en = (
        f'"{fname}" ({img_w}x{img_h} px, {file_kb} KB, mean ELA {mean_ela}, '
        f'{hotspot_blocks} hotspot blocks / {hotspot_pct}%): {explanation_en}'
    )

    masked_b64 = mask_result["masked_preview_base64"] if mask_result else None
    returned_preview = masked_b64 if (mask_pii and masked_b64) else normalized["previewBase64"]

    return {
        "filename": file.filename or "certificate",
        "file_hash_sha256": _sha256_hex(raw),
        "trust_score": trust_score_int,
        "elaScore": float(ela_score),
        "ela_tamper_score": ela_score,
        "tamperDetected": tamper_detected,
        "tamper_detected": tamper_detected,
        "is_pdf": normalized["is_pdf"],
        "page_count": normalized["page_count"],
        "previewBase64": returned_preview,
        "originalPreviewBase64": normalized["previewBase64"],
        "masked_preview_base64": masked_b64,
        "elaHeatmapBase64": ela["ela_heatmap_base64"],
        "ela_heatmap_base64": ela["ela_heatmap_base64"],
        "detected_hot_regions": ela["detected_hot_regions"],
        "alignment_anomalies": alignment,
        "ela_metrics": {
            "mean_error": ela["mean_error"],
            "std_error": ela.get("std_error", 0.0),
            "max_error": ela["max_error"],
            "peak_ela": ela.get("peak_ela", 0.0),
            "hotspot_blocks": ela.get("hotspot_blocks", 0),
            "hotspot_pct": ela.get("hotspot_pct", 0.0),
            "light_paper_ratio": ela.get("light_paper_ratio", 1.0),
            "p99_error": ela["p99_error"],
            "high_error_ratio": ela["high_error_ratio"],
            "image_size": ela["image_size"],
        },
        "metadata": metadata,
        "metadataFlags": metadata_flags,
        "editing_tools_detected": editing_tools,
        "qr_codes": qr_codes,
        "qrPayload": qr_payload,
        "qr_payload": qr_payload,
        "extracted_hash": extracted_hash,
        "extracted_cert_code": extracted_code,
        "extractedText": "" if mask_pii else ocr["text"],
        "ocr_available": ocr["available"],
        "ocr_text": "" if mask_pii else ocr["text"],
        "ocr_summary": {
            "detected_cert_codes": ocr["detected_cert_codes"],
            "detected_hashes": ocr["detected_hashes"],
            "holder_name_hint": None if mask_pii else ocr["holder_name_hint"],
            "error": ocr["error"],
        },
        "privacy_mask_applied": mask_pii,
        "pii_mask_details": (
            {
                "regions_masked_count": mask_result["regions_masked_count"],
                "ocr_pii_detected": mask_result["ocr_pii_detected"],
                "note": mask_result["note"],
            }
            if mask_result
            else None
        ),
        "findings": findings,
        "risk_signals": risk_signals,
        "explanation_en": explanation_en,
        "explanation_ta": explanation_ta,
    }


@app.post("/analyze/certificate", tags=["forensics"])
async def analyze_certificate_v2(
    file: UploadFile = File(...),
    maskPii: bool = Form(False),
    certNumber: Optional[str] = Form(None),
) -> Dict[str, Any]:
    return await _handle_certificate_analysis(file, maskPii, certNumber)


@app.post("/analyze-certificate", tags=["legacy"])
async def analyze_certificate_legacy(
    file: UploadFile = File(...),
    privacy_mask: bool = Form(False),
) -> Dict[str, Any]:
    return await _handle_certificate_analysis(file, privacy_mask)


@app.post("/analyze/qr-serial", tags=["forensics"])
async def analyze_qr_serial(payload: QrSerialRequest) -> Dict[str, Any]:
    raw_code = (payload.code or "").strip()
    if not raw_code:
        raise HTTPException(status_code=400, detail="code field is required.")

    lower_code = raw_code.lower()
    anomalies: List[str] = []
    findings: List[Dict[str, str]] = []
    parsed_payload: Optional[Dict[str, Any]] = None
    score = 72.0

    # Try JSON QR payload decoding
    if raw_code.startswith("{") and raw_code.endswith("}"):
        try:
            obj = json.loads(raw_code)
            if isinstance(obj, dict):
                parsed_payload = obj
                findings.append(
                    {
                        "label": "QR JSON Structure",
                        "status": "pass",
                        "detail": f"Valid structured QR JSON with keys: {', '.join(list(obj.keys())[:6])}.",
                    }
                )
                score += 10.0
        except Exception:
            anomalies.append("Malformed JSON syntax inside QR payload.")
            findings.append(
                {
                    "label": "QR JSON Structure",
                    "status": "fail",
                    "detail": "QR starts like JSON but failed schema parsing.",
                }
            )
            score -= 35.0

    detected_kind = "SERIAL"
    if SHA256_REGEX.fullmatch(raw_code):
        detected_kind = "SHA256_HASH"
        score += 12.0
        findings.append(
            {
                "label": "SHA-256 Digest Format",
                "status": "pass",
                "detail": "Matches valid 64-character hexadecimal SHA-256 checksum.",
            }
        )
    elif CERT_CODE_REGEX.search(raw_code):
        detected_kind = "CERTIFICATE_ID"
        score += 8.0
        findings.append(
            {
                "label": "Certificate Code Format",
                "status": "pass",
                "detail": "Matches recognized certificate numbering pattern.",
            }
        )
    elif SERIAL_REGEX.search(raw_code):
        detected_kind = "PRODUCT_SERIAL"
        score += 8.0
        findings.append(
            {
                "label": "Product Serial Format",
                "status": "pass",
                "detail": "Matches structured brand serial prefix pattern.",
            }
        )
    elif parsed_payload is not None:
        detected_kind = "QR_JSON"
    elif raw_code.startswith("http://") or raw_code.startswith("https://"):
        detected_kind = "QR_URL"
        if raw_code.startswith("http://"):
            anomalies.append("QR URL uses insecure HTTP instead of HTTPS.")
            findings.append(
                {
                    "label": "URL Protocol Security",
                    "status": "warn",
                    "detail": "Non-HTTPS QR redirect links can indicate spoofing.",
                }
            )
            score -= 18.0
        else:
            findings.append(
                {
                    "label": "URL Protocol Security",
                    "status": "pass",
                    "detail": "QR URL uses HTTPS.",
                }
            )
    else:
        if len(raw_code) < 6:
            anomalies.append("Code is shorter than standard serial/QR lengths (< 6 chars).")
            score -= 32.0
            findings.append(
                {
                    "label": "Identifier Length",
                    "status": "fail",
                    "detail": f"Code length ({len(raw_code)}) is too short to be authentic.",
                }
            )

    # Check known counterfeit or placeholder patterns
    for bad in SUSPICIOUS_CODE_WORDS:
        if bad in lower_code:
            anomalies.append(f"Contains suspicious placeholder/counterfeit token: '{bad}'.")
            score -= 40.0

    if re.search(r"(.)\1{4,}", raw_code):
        anomalies.append("Contains 5+ repeated consecutive characters typical of spoofed serials.")
        score -= 30.0

    if anomalies:
        findings.append(
            {
                "label": "Counterfeit Pattern Screen",
                "status": "fail",
                "detail": "; ".join(anomalies),
            }
        )
    else:
        findings.append(
            {
                "label": "Counterfeit Pattern Screen",
                "status": "pass",
                "detail": "No suspicious placeholder strings or repeated spoof patterns found.",
            }
        )

    # Prefix check if supplied
    if payload.serialPrefixes:
        matched_prefix = next(
            (p for p in payload.serialPrefixes if raw_code.upper().startswith(p.upper())),
            None,
        )
        if matched_prefix:
            findings.append(
                {
                    "label": "Manufacturer Prefix Check",
                    "status": "pass",
                    "detail": f"Matches known manufacturer serial prefix '{matched_prefix}'.",
                }
            )
            score += 10.0

    return {
        "code": raw_code,
        "validFormat": len(anomalies) == 0 and len(raw_code) >= 6,
        "score": _clamp_score(score),
        "detectedKind": detected_kind,
        "parsedPayload": parsed_payload,
        "anomalies": anomalies,
        "findings": findings,
    }


if __name__ == "__main__":
    port = int(os.getenv("PORT", "8000"))
    host = os.getenv("HOST", "0.0.0.0")
    uvicorn.run("main:app", host=host, port=port, reload=True)

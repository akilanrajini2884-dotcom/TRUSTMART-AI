"""TRUSTMARK AI — FastAPI Forensics & Visual Authenticity Microservice."""

from __future__ import annotations

import hashlib
import json
import os
import re
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from typing import Any, Dict, Optional

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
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
        "ALLOWED_ORIGINS", "http://localhost:5173,http://localhost:5000"
    ).split(",")
    if origin.strip()
]
LOCAL_DEV_ORIGIN_REGEX = r"^http://(localhost|127\.0\.0\.1):\d+$"
ALLOW_WILDCARD_CORS = "*" in ALLOWED_ORIGINS
TESSERACT_CMD = os.getenv("TESSERACT_CMD", "").strip()

SHA256_REGEX = re.compile(r"\b[a-fA-F0-9]{64}\b")
CERT_CODE_REGEX = re.compile(r"\b(?:TM-CERT-[A-Z0-9-]+|CERT[-_ ]?[A-Z0-9-]{4,})\b", re.IGNORECASE)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    if TESSERACT_CMD and pytesseract is not None:
        pytesseract.pytesseract.tesseract_cmd = TESSERACT_CMD
    yield


app = FastAPI(
    title="TRUSTMARK AI Engine",
    description=(
        "Computer vision, Error Level Analysis (ELA), metadata forensics, OCR, "
        "QR decoding, and product visual authenticity microservice."
    ),
    version="1.0.0",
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


def _clamp_score(value: float) -> int:
    return max(0, min(100, int(round(value))))


def _sha256_hex(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _extract_cert_identifiers(
    qr_codes: list[dict[str, Any]],
    ocr_result: dict[str, Any],
) -> tuple[str | None, str | None, str | None]:
    qr_payload: str | None = qr_codes[0]["data"] if qr_codes else None
    extracted_hash: str | None = None
    extracted_code: str | None = None

    for item in qr_codes:
        raw = str(item.get("data", "")).strip()
        if not raw:
            continue
        try:
            parsed = json.loads(raw)
            if isinstance(parsed, dict):
                if not extracted_hash and isinstance(parsed.get("sha256Hash"), str):
                    extracted_hash = parsed["sha256Hash"].lower()
                if not extracted_hash and isinstance(parsed.get("hash"), str):
                    extracted_hash = parsed["hash"].lower()
                if not extracted_code and isinstance(parsed.get("certCode"), str):
                    extracted_code = parsed["certCode"].strip()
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
    editing_tools: list[str],
    qr_found: bool,
) -> tuple[str, str]:
    if tamper_detected or trust_score < 45:
        tools_en = f" Editing metadata ({', '.join(editing_tools)}) was also flagged." if editing_tools else ""
        en = (
            f"High risk: This certificate scored {trust_score}/100. Error Level Analysis measured "
            f"{ela_score}/100 tamper intensity, indicating possible altered text, seals, or spliced regions."
            f"{tools_en} Verify directly with the issuing organization before accepting."
        )
        tools_ta = f" Metadata-la {', '.join(editing_tools)} editing tool irukku." if editing_tools else ""
        ta = (
            f"Echarikkai: Indha certificate trust score {trust_score}/100 dhaan. ELA tamper score "
            f"{ela_score}/100 vandhurukku — text, seal, illa logo edit panna chance adhigam.{tools_ta} "
            "Issue panna organization kitta direct-a confirm pannitu accept pannunga."
        )
        return en, ta

    if trust_score < 75:
        qr_en = "QR code detected." if qr_found else "No embedded QR code was found for instant hash matching."
        qr_ta = "QR code irukku." if qr_found else "Instant hash check panna QR code illa."
        en = (
            f"Suspicious / moderate confidence ({trust_score}/100). ELA tamper intensity is {ela_score}/100. "
            f"{qr_en} Manual cross-check with the official certificate registry is recommended."
        )
        ta = (
            f"Sandhegam / naduthara nambikkai ({trust_score}/100). ELA tamper score {ela_score}/100. "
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
    visual_score: int,
    geometry_score: int,
    model_label: str,
    anomaly_count: int,
    qr_found: bool,
) -> tuple[str, str]:
    if visual_score >= 75:
        en = (
            f"Visual authenticity looks strong ({visual_score}/100) for {model_label}. "
            f"Geometry match scored {geometry_score}/100 with "
            f"{'QR label detected' if qr_found else 'consistent surface patterns'}."
        )
        ta = (
            f"{model_label}-ku visual authenticity nalla irukku ({visual_score}/100). "
            f"Geometry match score {geometry_score}/100; surface finish um shape um sariya match aagudhu."
        )
        return en, ta

    if visual_score >= 45:
        en = (
            f"Moderate visual confidence ({visual_score}/100) for {model_label}. "
            f"Geometry scored {geometry_score}/100 with {anomaly_count} edge/texture anomaly region(s). "
            "Compare hotspots carefully against the 3D Digital Twin before purchasing."
        )
        ta = (
            f"{model_label}-ku naduthara visual score ({visual_score}/100) dhaan. "
            f"Geometry {geometry_score}/100, {anomaly_count} anomaly zone irukku. "
            "Vaanguradhukku munnadi 3D Digital Twin hotspots-oda nalla compare pannunga."
        )
        return en, ta

    en = (
        f"High counterfeit risk ({visual_score}/100) for {model_label}. "
        f"Geometry match is {geometry_score}/100 with {anomaly_count} notable anomaly region(s). "
        "Avoid purchasing without authorized retailer and serial verification."
    )
    ta = (
        f"Echarikkai: {model_label} fake aaga chance adhigam ({visual_score}/100). "
        f"Geometry score {geometry_score}/100, {anomaly_count} anomaly regions irukku. "
        "Authorized dealer & serial verify pannama vaangaadheenga."
    )
    return en, ta


@app.get("/health", tags=["system"])
async def health_check() -> Dict[str, Any]:
    return {
        "status": "ok",
        "service": "trustmark-ai-engine",
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "capabilities": {
            "opencv": True,
            "pillow": True,
            "pymupdf_ready": PYMUPDF_AVAILABLE,
            "pytesseract_installed": PYTESSERACT_AVAILABLE,
            "tesseract_binary_ready": is_tesseract_runtime_available(),
            "pyzbar_ready": PYZBAR_AVAILABLE,
        },
    }


@app.post("/analyze-certificate", tags=["forensics"])
async def analyze_certificate(
    file: UploadFile = File(...),
    privacy_mask: bool = Form(False),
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
        ela = perform_ela(img_bytes)
        qr_codes = decode_qr_codes(img_bytes)
        ocr = extract_text_ocr(img_bytes, extra_text=normalized["pdf_text"])
        mask_result = apply_pii_mask(img_bytes) if privacy_mask else None
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    findings: list[str] = []
    risk_signals: list[str] = []

    ela_score = int(ela["ela_tamper_score"])
    if ela_score >= 60:
        msg = f"High ELA tamper intensity ({ela_score}/100) with {len(ela['detected_hot_regions'])} suspicious hot region(s)."
        findings.append(msg)
        risk_signals.append("HIGH_ELA_ANOMALY")
    elif ela_score >= 35:
        msg = f"Moderate ELA compression variance ({ela_score}/100); inspect highlighted regions."
        findings.append(msg)
        risk_signals.append("MODERATE_ELA_VARIANCE")
    else:
        findings.append(f"Low ELA tamper intensity ({ela_score}/100); compression levels appear uniform.")

    for flag in metadata["flags"]:
        findings.append(flag)
    if metadata["editing_tools_detected"]:
        risk_signals.append("EDITING_SOFTWARE_METADATA")
    if metadata["missing_camera_headers"]:
        risk_signals.append("MISSING_CAMERA_EXIF")

    qr_payload, extracted_hash, extracted_code = _extract_cert_identifiers(qr_codes, ocr)
    if qr_codes:
        findings.append(f"Decoded {len(qr_codes)} QR/barcode symbol(s) from certificate.")
    else:
        findings.append("No QR code detected on certificate.")
        risk_signals.append("MISSING_QR_CODE")

    if normalized["is_pdf"]:
        findings.append(
            f"PDF document rendered (page 1 of {normalized['page_count']}) at high resolution for ELA & QR analysis."
        )
        if normalized["pdf_text"]:
            findings.append("Embedded PDF text extracted to supplement OCR identifier checks.")

    if ocr["available"]:
        findings.append("Text extraction completed for code/holder comparison.")
    else:
        findings.append("OCR skipped: Tesseract binary not available on this host.")

    # Compute authenticity trust score (inverse of risk)
    trust_score = 100.0
    trust_score -= ela_score * 0.65
    trust_score -= float(metadata["metadata_risk_score"]) * 0.40
    if not qr_codes:
        trust_score -= 10.0
    else:
        trust_score += 6.0

    trust_score_int = _clamp_score(trust_score)
    tamper_detected = ela_score >= 55 or len(metadata["editing_tools_detected"]) > 0

    explanation_en, explanation_ta = _build_certificate_explanations(
        trust_score=trust_score_int,
        tamper_detected=tamper_detected,
        ela_score=ela_score,
        editing_tools=metadata["editing_tools_detected"],
        qr_found=bool(qr_codes),
    )

    return {
        "filename": file.filename or "certificate",
        "file_hash_sha256": _sha256_hex(raw),
        "trust_score": trust_score_int,
        "ela_tamper_score": ela_score,
        "tamper_detected": tamper_detected,
        "is_pdf": normalized["is_pdf"],
        "page_count": normalized["page_count"],
        "previewBase64": normalized["previewBase64"],
        "ela_heatmap_base64": ela["ela_heatmap_base64"],
        "detected_hot_regions": ela["detected_hot_regions"],
        "ela_metrics": {
            "mean_error": ela["mean_error"],
            "max_error": ela["max_error"],
            "p99_error": ela["p99_error"],
            "high_error_ratio": ela["high_error_ratio"],
            "image_size": ela["image_size"],
        },
        "metadata": metadata,
        "qr_codes": qr_codes,
        "qr_payload": qr_payload,
        "extracted_hash": extracted_hash,
        "extracted_cert_code": extracted_code,
        "ocr_available": ocr["available"],
        "ocr_text": "" if privacy_mask else ocr["text"],
        "ocr_summary": {
            "detected_cert_codes": ocr["detected_cert_codes"],
            "detected_hashes": ocr["detected_hashes"],
            "holder_name_hint": None if privacy_mask else ocr["holder_name_hint"],
            "error": ocr["error"],
        },
        "privacy_mask_applied": privacy_mask,
        "masked_preview_base64": mask_result["masked_preview_base64"] if mask_result else None,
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


@app.post("/analyze-product", tags=["forensics"])
async def analyze_product(
    file: UploadFile = File(...),
    model_type: Optional[str] = Form(None),
    serial_number: Optional[str] = Form(None),
) -> Dict[str, Any]:
    raw = await file.read()
    if not raw:
        raise HTTPException(status_code=400, detail="Uploaded product image is empty.")

    try:
        normalized = normalize_uploaded_file(
            raw,
            filename=file.filename or "",
            content_type=file.content_type or "",
        )
        img_bytes = normalized["normalized_png_bytes"]
        analysis = analyze_product_image(img_bytes, expected_model_type=model_type)
        ela = perform_ela(img_bytes)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    findings = list(analysis["findings"])
    if normalized["is_pdf"]:
        findings.append(
            f"PDF product sheet rendered (page 1 of {normalized['page_count']}) for visual authenticity inspection."
        )
    risk_signals: list[str] = []

    ela_score = int(ela["ela_tamper_score"])
    if ela_score >= 60:
        findings.append(
            f"ELA flagged potential edited/composited label or box area ({ela_score}/100)."
        )
        risk_signals.append("IMAGE_SPLICE_RISK")

    if analysis["visual_authenticity_score"] < 45:
        risk_signals.append("LOW_VISUAL_AUTHENTICITY")
    if analysis["geometry_match_score"] < 65:
        risk_signals.append("GEOMETRY_MISMATCH")
    if len(analysis["anomaly_regions"]) >= 3:
        risk_signals.append("EDGE_TEXTURE_ANOMALIES")
    if not analysis["qr_codes"]:
        risk_signals.append("NO_QR_VISIBLE")

    combined_score = _clamp_score(
        (analysis["visual_authenticity_score"] * 0.85) + ((100 - ela_score) * 0.15)
    )

    detected_serial = analysis["detected_serial"] or (
        serial_number.strip() if isinstance(serial_number, str) and serial_number.strip() else None
    )

    explanation_en, explanation_ta = _build_product_explanations(
        visual_score=combined_score,
        geometry_score=analysis["geometry_match_score"],
        model_label=analysis["model_profile_label"],
        anomaly_count=len(analysis["anomaly_regions"]),
        qr_found=bool(analysis["qr_codes"]),
    )

    return {
        "filename": file.filename or "product",
        "file_hash_sha256": _sha256_hex(raw),
        "trust_score": combined_score,
        "visual_authenticity_score": analysis["visual_authenticity_score"],
        "geometry_match_score": analysis["geometry_match_score"],
        "quality_score": analysis["quality_score"],
        "color_edge_score": analysis["color_edge_score"],
        "expected_model_type": analysis["expected_model_type"],
        "model_profile_label": analysis["model_profile_label"],
        "detected_serial": detected_serial,
        "qr_codes": analysis["qr_codes"],
        "micro_detail_checks": analysis["micro_detail_checks"],
        "anomaly_regions": analysis["anomaly_regions"],
        "ela_tamper_score": ela_score,
        "is_pdf": normalized["is_pdf"],
        "page_count": normalized["page_count"],
        "previewBase64": normalized["previewBase64"],
        "ela_heatmap_base64": ela["ela_heatmap_base64"],
        "findings": findings,
        "risk_signals": risk_signals,
        "metrics": analysis["metrics"],
        "explanation_en": explanation_en,
        "explanation_ta": explanation_ta,
    }


if __name__ == "__main__":
    port = int(os.getenv("PORT", "8000"))
    host = os.getenv("HOST", "0.0.0.0")
    uvicorn.run("main:app", host=host, port=port, reload=True)

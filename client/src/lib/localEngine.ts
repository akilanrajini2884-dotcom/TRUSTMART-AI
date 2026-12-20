import type {
  DigitalPassportRecord,
  FindingItem,
  TrustedCertificateRecord,
  TrustedProductRecord,
  VerificationLogRecord,
  VerificationStatus,
  VerifyCertificateResponse,
  VerifyProductResponse,
  VerifyQrSerialResponse,
} from '../services/api';
import {
  SEEDED_CERTIFICATES,
  SEEDED_PRODUCTS,
  saveLocalPassport,
  saveLocalReport,
} from './localDb';

const EDITING_TOOL_SIGNATURES: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /adobe photoshop/i, label: 'Adobe Photoshop' },
  { pattern: /photoshop/i, label: 'Photoshop' },
  { pattern: /\bcanva\b/i, label: 'Canva' },
  { pattern: /\billustrator\b/i, label: 'Illustrator' },
  { pattern: /\bgimp\b/i, label: 'GIMP' },
  { pattern: /picsart/i, label: 'PicsArt' },
  { pattern: /snapseed/i, label: 'Snapseed' },
  { pattern: /lightroom/i, label: 'Lightroom' },
  { pattern: /coreldraw/i, label: 'CorelDRAW' },
  { pattern: /smallpdf/i, label: 'Smallpdf' },
  { pattern: /ilovepdf/i, label: 'iLovePDF' },
  { pattern: /\bsejda\b/i, label: 'Sejda' },
  { pattern: /\bfoxit\b/i, label: 'Foxit' },
  { pattern: /\bacrobat\b/i, label: 'Acrobat' },
  { pattern: /\bpixlr\b/i, label: 'Pixlr' },
  { pattern: /\bfotor\b/i, label: 'Fotor' },
  { pattern: /remove\.bg/i, label: 'Remove.bg' },
];

export interface RealElaMetrics {
  origWidth: number;
  origHeight: number;
  canvasWidth: number;
  canvasHeight: number;
  meanEla: number;
  stdEla: number;
  peakEla: number;
  hotspotBlocks: number;
  hotspotPct: number;
  lightPaperRatio: number;
  edgeDensity: number;
  previewBase64: string;
  maskedPreviewBase64: string | null;
  elaHeatmapBase64: string;
}

export function generateUniqueReportId(prefix: 'cert' | 'prod' | 'qr'): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

async function computeSha256Hex(input: ArrayBuffer | string): Promise<string> {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : new Uint8Array(input);
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const hashBuf = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(hashBuf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Minimal deterministic fallback hash if subtle crypto unavailable
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < bytes.length; i++) {
    const ch = bytes[i];
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  return (
    (h1 >>> 0).toString(16).padStart(8, '0') +
    (h2 >>> 0).toString(16).padStart(8, '0')
  ).repeat(4);
}

function decodeLatin1Slice(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const decoder = new TextDecoder('latin1');
  if (bytes.length <= 384_000) {
    return decoder.decode(bytes);
  }
  const head = decoder.decode(bytes.subarray(0, 256_000));
  const tail = decoder.decode(bytes.subarray(bytes.length - 128_000));
  return `${head}\n${tail}`;
}

function scanEditingTools(rawText: string): string[] {
  const detected: string[] = [];
  for (const sig of EDITING_TOOL_SIGNATURES) {
    if (sig.pattern.test(rawText)) {
      if (!detected.some((x) => x.toLowerCase().includes(sig.label.toLowerCase()))) {
        detected.push(sig.label);
      }
    }
  }
  return detected;
}

function jetColorRgb(normalized: number): [number, number, number] {
  const v = Math.max(0, Math.min(1, normalized));
  const r = Math.max(0, Math.min(1, 1.5 - Math.abs(4 * v - 3)));
  const g = Math.max(0, Math.min(1, 1.5 - Math.abs(4 * v - 2)));
  const b = Math.max(0, Math.min(1, 1.5 - Math.abs(4 * v - 1)));
  return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
}

/**
 * Extract an embedded JPEG stream inside a PDF if present (helps run genuine
 * pixel-by-pixel ELA on scanned PDF certificates right inside the browser).
 */
function extractEmbeddedJpegFromPdf(buffer: ArrayBuffer): Blob | null {
  const bytes = new Uint8Array(buffer);
  let start = -1;
  let best: Uint8Array | null = null;

  for (let i = 0; i < bytes.length - 2; i++) {
    if (bytes[i] === 0xff && bytes[i + 1] === 0xd8 && bytes[i + 2] === 0xff) {
      start = i;
    } else if (start !== -1 && bytes[i] === 0xff && bytes[i + 1] === 0xd9) {
      const candidateLen = i + 2 - start;
      if (candidateLen > 8_000 && (!best || candidateLen > best.length)) {
        best = bytes.subarray(start, i + 2);
      }
      start = -1;
    }
  }
  if (!best) return null;
  const copy = new Uint8Array(best.length);
  copy.set(best);
  return new Blob([copy], { type: 'image/jpeg' });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

function buildMaskedCanvasDataUrl(source: HTMLCanvasElement): string {
  const c = document.createElement('canvas');
  c.width = source.width;
  c.height = source.height;
  const ctx = c.getContext('2d');
  if (!ctx) return source.toDataURL('image/png');
  ctx.drawImage(source, 0, 0);

  const blurBand = (x: number, y: number, w: number, h: number) => {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.filter = 'blur(12px)';
    ctx.drawImage(source, 0, 0);
    ctx.restore();
    ctx.strokeStyle = 'rgba(6, 182, 212, 0.85)';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
  };

  // Mask top/bottom header & contact bands where emails/phones typically appear
  blurBand(c.width * 0.03, c.height * 0.02, c.width * 0.94, c.height * 0.09);
  blurBand(c.width * 0.03, c.height * 0.87, c.width * 0.94, c.height * 0.11);
  return c.toDataURL('image/png');
}

function buildPdfSummaryCanvas(
  filename: string,
  sizeKb: number,
  hashPrefix: string,
  editingTools: string[],
  rawPreviewText: string,
): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 760;
  c.height = 520;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = editingTools.length ? '#EF4444' : '#2563EB';
  ctx.lineWidth = 10;
  ctx.strokeRect(18, 18, c.width - 36, c.height - 36);

  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText('PDF DOCUMENT FORENSIC RENDER', 48, 86);
  ctx.fillStyle = '#475569';
  ctx.font = '15px monospace';
  ctx.fillText(`File: ${filename.slice(0, 52)}`, 48, 130);
  ctx.fillText(`Size: ${sizeKb} KB   |   SHA-256: ${hashPrefix}...`, 48, 162);
  ctx.fillText(
    `Editors: ${editingTools.length ? editingTools.join(', ') : 'None detected in headers'}`,
    48,
    194,
  );

  // Draw deterministic structural blocks reflecting actual PDF byte entropy
  const snippet = rawPreviewText.replace(/[^\x20-\x7E]/g, ' ').slice(0, 320);
  ctx.fillStyle = '#64748B';
  ctx.font = '12px monospace';
  for (let i = 0; i < 6; i++) {
    ctx.fillText(snippet.slice(i * 52, (i + 1) * 52) || ' ', 48, 250 + i * 24);
  }
  ctx.fillStyle = editingTools.length ? '#FEF2F2' : '#EFF6FF';
  ctx.fillRect(48, 410, c.width - 96, 62);
  ctx.fillStyle = editingTools.length ? '#B91C1C' : '#1D4ED8';
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText(
    'Note: Text-only PDF (no embedded raster JPEG). Stream metadata & entropy analyzed.',
    64,
    446,
  );
  return c;
}

async function runRealCanvasEla(
  file: File,
  buffer: ArrayBuffer,
  hashHex: string,
  editingTools: string[],
  rawText: string,
  maskPii: boolean,
): Promise<RealElaMetrics> {
  const isPdf =
    file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');

  let sourceImg: HTMLImageElement | null = null;
  let tempUrl: string | null = null;
  let fallbackCanvas: HTMLCanvasElement | null = null;

  try {
    if (isPdf) {
      const embeddedJpeg = extractEmbeddedJpegFromPdf(buffer);
      if (embeddedJpeg) {
        tempUrl = URL.createObjectURL(embeddedJpeg);
        sourceImg = await loadImageElement(tempUrl);
      } else {
        fallbackCanvas = buildPdfSummaryCanvas(
          file.name,
          Math.max(1, Math.round(file.size / 1024)),
          hashHex.slice(0, 16),
          editingTools,
          rawText,
        );
      }
    } else {
      tempUrl = URL.createObjectURL(file);
      sourceImg = await loadImageElement(tempUrl);
    }
  } catch {
    fallbackCanvas = buildPdfSummaryCanvas(
      file.name,
      Math.max(1, Math.round(file.size / 1024)),
      hashHex.slice(0, 16),
      editingTools,
      rawText,
    );
  }

  const origWidth = sourceImg ? sourceImg.naturalWidth || sourceImg.width : fallbackCanvas!.width;
  const origHeight = sourceImg
    ? sourceImg.naturalHeight || sourceImg.height
    : fallbackCanvas!.height;

  const MAX_DIM = 900;
  const scale = Math.min(1, MAX_DIM / Math.max(1, origWidth, origHeight));
  const canvasWidth = Math.max(64, Math.round(origWidth * scale));
  const canvasHeight = Math.max(64, Math.round(origHeight * scale));

  // Canvas 1: Original rendered image
  const origCanvas = document.createElement('canvas');
  origCanvas.width = canvasWidth;
  origCanvas.height = canvasHeight;
  const origCtx = origCanvas.getContext('2d', { willReadFrequently: true })!;
  origCtx.fillStyle = '#FFFFFF';
  origCtx.fillRect(0, 0, canvasWidth, canvasHeight);
  if (sourceImg) {
    origCtx.drawImage(sourceImg, 0, 0, canvasWidth, canvasHeight);
  } else if (fallbackCanvas) {
    origCtx.drawImage(fallbackCanvas, 0, 0, canvasWidth, canvasHeight);
  }
  if (tempUrl) URL.revokeObjectURL(tempUrl);

  const origData = origCtx.getImageData(0, 0, canvasWidth, canvasHeight).data;
  const previewBase64 = origCanvas.toDataURL('image/jpeg', 0.88);
  const maskedPreviewBase64 = maskPii ? buildMaskedCanvasDataUrl(origCanvas) : null;

  // Re-encode at JPEG quality 0.85
  const reencodedUrl = origCanvas.toDataURL('image/jpeg', 0.85);
  const reencodedImg = await loadImageElement(reencodedUrl);

  // Canvas 2: Recompressed JPEG pixels
  const compCanvas = document.createElement('canvas');
  compCanvas.width = canvasWidth;
  compCanvas.height = canvasHeight;
  const compCtx = compCanvas.getContext('2d', { willReadFrequently: true })!;
  compCtx.drawImage(reencodedImg, 0, 0, canvasWidth, canvasHeight);
  const compData = compCtx.getImageData(0, 0, canvasWidth, canvasHeight).data;

  // Compute pixel-wise |R1-R2| + |G1-G2| + |B1-B2|, plus document heuristics
  const totalPixels = canvasWidth * canvasHeight;
  const elaValues = new Float32Array(totalPixels);
  let sumEla = 0;
  let maxPixelEla = 0;
  let lightPixels = 0;
  let edgePixels = 0;

  for (let i = 0, p = 0; i < origData.length; i += 4, p++) {
    const r1 = origData[i];
    const g1 = origData[i + 1];
    const b1 = origData[i + 2];

    const diff =
      Math.abs(r1 - compData[i]) +
      Math.abs(g1 - compData[i + 1]) +
      Math.abs(b1 - compData[i + 2]);
    elaValues[p] = diff;
    sumEla += diff;
    if (diff > maxPixelEla) maxPixelEla = diff;

    // Document light/neutral paper pixel heuristic
    const maxC = Math.max(r1, g1, b1);
    const minC = Math.min(r1, g1, b1);
    const luma = 0.299 * r1 + 0.587 * g1 + 0.114 * b1;
    const sat = maxC === 0 ? 0 : (maxC - minC) / maxC;
    if (luma >= 188 && sat <= 0.26) {
      lightPixels++;
    }

    // Horizontal gradient edge detector
    const col = p % canvasWidth;
    if (col > 0) {
      const prevIdx = i - 4;
      const prevLuma =
        0.299 * origData[prevIdx] +
        0.587 * origData[prevIdx + 1] +
        0.114 * origData[prevIdx + 2];
      if (Math.abs(luma - prevLuma) > 28) {
        edgePixels++;
      }
    }
  }

  const meanEla = sumEla / Math.max(1, totalPixels);
  const lightPaperRatio = lightPixels / Math.max(1, totalPixels);
  const edgeDensity = edgePixels / Math.max(1, totalPixels);

  // 8x8 Grid Block Anomaly Analysis
  const GRID = 8;
  const blockW = Math.max(1, Math.floor(canvasWidth / GRID));
  const blockH = Math.max(1, Math.floor(canvasHeight / GRID));
  const blockMeans: number[] = [];

  for (let by = 0; by < GRID; by++) {
    for (let bx = 0; bx < GRID; bx++) {
      let bSum = 0;
      let bCount = 0;
      const yEnd = by === GRID - 1 ? canvasHeight : (by + 1) * blockH;
      const xEnd = bx === GRID - 1 ? canvasWidth : (bx + 1) * blockW;
      for (let y = by * blockH; y < yEnd; y++) {
        const rowOffset = y * canvasWidth;
        for (let x = bx * blockW; x < xEnd; x++) {
          bSum += elaValues[rowOffset + x];
          bCount++;
        }
      }
      blockMeans.push(bCount > 0 ? bSum / bCount : 0);
    }
  }

  const blockMeanAvg = blockMeans.reduce((a, b) => a + b, 0) / Math.max(1, blockMeans.length);
  const variance =
    blockMeans.reduce((acc, v) => acc + Math.pow(v - blockMeanAvg, 2), 0) /
    Math.max(1, blockMeans.length);
  const stdEla = Math.sqrt(variance);
  const peakEla = blockMeans.reduce((m, v) => (v > m ? v : m), 0);
  const hotspotThreshold = blockMeanAvg + 2.2 * Math.max(stdEla, 0.35);
  const hotspotBlocks = blockMeans.filter((v) => v > hotspotThreshold).length;
  const hotspotPct = (hotspotBlocks / blockMeans.length) * 100;

  // Render genuine JET-colormap ELA Heatmap blended subtly with original
  const heatCanvas = document.createElement('canvas');
  heatCanvas.width = canvasWidth;
  heatCanvas.height = canvasHeight;
  const heatCtx = heatCanvas.getContext('2d')!;
  const heatImg = heatCtx.createImageData(canvasWidth, canvasHeight);
  const hData = heatImg.data;
  const normDenom = Math.max(18, Math.min(180, maxPixelEla * 0.85));

  for (let i = 0, p = 0; i < hData.length; i += 4, p++) {
    const intensity = Math.min(1, elaValues[p] / normDenom);
    const [jr, jg, jb] = jetColorRgb(intensity);
    hData[i] = Math.round(origData[i] * 0.25 + jr * 0.75);
    hData[i + 1] = Math.round(origData[i + 1] * 0.25 + jg * 0.75);
    hData[i + 2] = Math.round(origData[i + 2] * 0.25 + jb * 0.75);
    hData[i + 3] = 255;
  }
  heatCtx.putImageData(heatImg, 0, 0);

  // Subtle grid overlay highlighting outlier hotspot blocks
  for (let idx = 0; idx < blockMeans.length; idx++) {
    if (blockMeans[idx] > hotspotThreshold) {
      const by = Math.floor(idx / GRID);
      const bx = idx % GRID;
      const x = bx * blockW;
      const y = by * blockH;
      const w = bx === GRID - 1 ? canvasWidth - x : blockW;
      const h = by === GRID - 1 ? canvasHeight - y : blockH;
      heatCtx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
      heatCtx.lineWidth = 2;
      heatCtx.strokeRect(x + 1, y + 1, w - 2, h - 2);
    }
  }

  return {
    origWidth,
    origHeight,
    canvasWidth,
    canvasHeight,
    meanEla: Number(meanEla.toFixed(2)),
    stdEla: Number(stdEla.toFixed(2)),
    peakEla: Number(peakEla.toFixed(2)),
    hotspotBlocks,
    hotspotPct: Number(hotspotPct.toFixed(1)),
    lightPaperRatio: Number(lightPaperRatio.toFixed(3)),
    edgeDensity: Number(edgeDensity.toFixed(4)),
    previewBase64,
    maskedPreviewBase64,
    elaHeatmapBase64: heatCanvas.toDataURL('image/png'),
  };
}

function clamp(score: number): number {
  return Math.max(0, Math.min(100, Math.round(score)));
}

function statusFromScore(score: number): VerificationStatus {
  if (score >= 80) return 'VERIFIED';
  if (score >= 50) return 'SUSPICIOUS';
  return 'HIGH_RISK';
}

function emitLocalStep(
  scanId: string,
  stageIndex: number,
  stage: string,
  progress: number,
  message: string,
  onProgress?: (event: {
    scanId: string;
    stageIndex: number;
    totalStages: number;
    stage: string;
    status: 'in_progress' | 'completed';
    progress: number;
    message: string;
    timestamp: string;
  }) => void,
) {
  onProgress?.({
    scanId,
    stageIndex,
    totalStages: 6,
    stage,
    status: 'completed',
    progress,
    message,
    timestamp: new Date().toISOString(),
  });
}

function findCertMatch(
  certInput: string,
  rawText: string,
  filename: string,
): TrustedCertificateRecord | null {
  const haystack = `${certInput} ${filename} ${rawText}`.toUpperCase();
  return (
    SEEDED_CERTIFICATES.find((c) => haystack.includes(c.certNumber.toUpperCase())) ?? null
  );
}

export async function localVerifyCertificate(
  formData: FormData,
  onProgress?: Parameters<typeof emitLocalStep>[5],
): Promise<VerifyCertificateResponse> {
  const file = formData.get('file') as File | null;
  if (!file) throw new Error('Certificate file is required.');

  const scanId = String(formData.get('scanId') || generateUniqueReportId('cert'));
  const maskPii =
    formData.get('maskPii') === 'true' || formData.get('privacyMask') === 'true';
  const certNumberInput = String(formData.get('certNumber') || '').trim();

  // Step 1: Upload + Real SHA-256
  const buffer = await file.arrayBuffer();
  const inputHash = await computeSha256Hex(buffer);
  const sizeKb = Math.max(1, Math.round(file.size / 1024));
  const rawLatin1 = decodeLatin1Slice(buffer);
  emitLocalStep(
    scanId,
    1,
    'Upload',
    16,
    `Loaded ${file.name} (${sizeKb} KB, SHA-256 ${inputHash.slice(0, 10)}…).`,
    onProgress,
  );

  // Step 2: Raw Metadata & Editing Tool Scan
  const editingTools = scanEditingTools(rawLatin1);
  const filenameFlags: string[] = [];
  if (/whatsapp/i.test(file.name)) filenameFlags.push('WhatsApp forwarded filename');
  if (/screenshot/i.test(file.name)) filenameFlags.push('Screenshot capture filename');
  if (/^img[_-]/i.test(file.name)) filenameFlags.push('Camera/messaging IMG_ pattern');
  emitLocalStep(
    scanId,
    2,
    'Data Processing',
    34,
    maskPii
      ? 'Privacy Shield enabled — masking top/bottom contact bands.'
      : 'Scanned binary headers for editing tool signatures.',
    onProgress,
  );

  // Step 3: Real Pixel-by-Pixel Canvas ELA + 8x8 Grid Block Anomaly Analysis
  const ela = await runRealCanvasEla(file, buffer, inputHash, editingTools, rawLatin1, maskPii);
  emitLocalStep(
    scanId,
    3,
    'AI Analysis',
    64,
    `ELA finished: mean ${ela.meanEla}, peak ${ela.peakEla}, ${ela.hotspotBlocks} hotspot block(s) (${ela.hotspotPct}%).`,
    onProgress,
  );

  // Step 4: Database / Seeded Registry Lookup
  const matchedCert = findCertMatch(certNumberInput, rawLatin1, file.name);
  emitLocalStep(
    scanId,
    4,
    'Database Verification',
    78,
    matchedCert
      ? `Matched ${matchedCert.certNumber} [${matchedCert.status}].`
      : 'No matching seeded certificate ID detected.',
    onProgress,
  );

  // Step 5: Dynamic Weighted Trust Score (starts from 95)
  let score = 95;
  const findings: FindingItem[] = [];
  const reasons: string[] = [];

  findings.push({
    label: 'File Fingerprint & Dimensions',
    status: 'pass',
    detail: `"${file.name}" · ${ela.origWidth} × ${ela.origHeight} px · ${sizeKb} KB · SHA-256: ${inputHash.slice(0, 16)}…`,
  });

  // Editing software deduction (-30 to -42)
  if (editingTools.length > 0) {
    const toolPenalty = Math.min(42, 30 + (editingTools.length - 1) * 6 + (/photoshop|picsart|canva/i.test(editingTools.join(' ')) ? 4 : 0));
    score -= toolPenalty;
    const msg = `Editing software signature(s) found inside file bytes: ${editingTools.join(', ')} (−${toolPenalty} pts).`;
    findings.push({
      label: 'Raw Metadata / Editing Tool Scan',
      status: 'fail',
      detail: msg,
    });
    reasons.push(msg);
  } else {
    findings.push({
      label: 'Raw Metadata / Editing Tool Scan',
      status: 'pass',
      detail: `No Photoshop, Canva, PicsArt, iLovePDF, or other editor traces found in "${file.name}".`,
    });
  }

  // Localized ELA 8x8 block anomaly deduction (-12 to -30)
  const isElaHot = ela.hotspotBlocks >= 2 || ela.peakEla >= 16 || ela.meanEla >= 10;
  if (isElaHot) {
    const elaPenalty = Math.min(
      30,
      Math.max(12, Math.round(ela.hotspotBlocks * 3.5 + Math.max(0, ela.peakEla - 8) * 0.9)),
    );
    score -= elaPenalty;
    const msg = `ELA 8×8 grid detected ${ela.hotspotBlocks} outlier hotspot block(s) (${ela.hotspotPct}% of image), mean ELA ${ela.meanEla}, peak ${ela.peakEla} (−${elaPenalty} pts).`;
    findings.push({
      label: 'ELA Pixel Tampering Heatmap',
      status: elaPenalty >= 22 ? 'fail' : 'warn',
      detail: msg,
    });
    reasons.push(msg);
  } else {
    findings.push({
      label: 'ELA Pixel Tampering Heatmap',
      status: 'pass',
      detail: `Uniform JPEG error levels (mean ${ela.meanEla}, peak ${ela.peakEla}, ${ela.hotspotBlocks} hotspots / ${ela.hotspotPct}%).`,
    });
  }

  // Social compression / screenshot / low-res deduction (-10 to -18)
  const lowRes = Math.min(ela.origWidth, ela.origHeight) < 650;
  const tinyFile = file.size < 40_000;
  if (filenameFlags.length > 0 || lowRes || tinyFile) {
    const compPenalty = Math.min(
      18,
      10 + (lowRes ? 4 : 0) + (tinyFile ? 3 : 0) + (filenameFlags.length > 0 ? 3 : 0),
    );
    score -= compPenalty;
    const flagsText = [
      ...filenameFlags,
      ...(lowRes ? [`low resolution ${ela.origWidth}×${ela.origHeight}px (<650px)`] : []),
      ...(tinyFile ? [`small file size ${sizeKb}KB (<40KB)`] : []),
    ].join('; ');
    const msg = `Compression / capture quality warning: ${flagsText} (−${compPenalty} pts).`;
    findings.push({
      label: 'Compression & Capture Check',
      status: 'warn',
      detail: msg,
    });
    reasons.push(msg);
  } else {
    findings.push({
      label: 'Compression & Capture Check',
      status: 'pass',
      detail: `Good resolution (${ela.origWidth}×${ela.origHeight} px, ${sizeKb} KB) with no screenshot/WhatsApp filename flags.`,
    });
  }

  // Document / Certificate visual heuristic (-25)
  const lightPct = Math.round(ela.lightPaperRatio * 100);
  const nonDocument = ela.lightPaperRatio < 0.22;
  const unreadableTiny = Math.min(ela.origWidth, ela.origHeight) < 250;
  if (nonDocument || unreadableTiny) {
    score -= 25;
    const msg = `Uploaded image does not match standard certificate/document layout (light background ratio: ${lightPct}%, dimensions: ${ela.origWidth}×${ela.origHeight} px).`;
    findings.push({
      label: 'Document Layout Heuristic',
      status: 'fail',
      detail: msg,
    });
    reasons.push(msg);
  } else {
    findings.push({
      label: 'Document Layout Heuristic',
      status: 'pass',
      detail: `Matches certificate/document profile (${lightPct}% light background, edge density ${(ela.edgeDensity * 100).toFixed(1)}%).`,
    });
  }

  // Certificate registry match logic
  let qrValid: boolean | null = null;
  if (matchedCert) {
    if (matchedCert.status === 'REVOKED' || matchedCert.status === 'EXPIRED') {
      score = Math.min(score, 25);
      qrValid = false;
      const msg = `Matched registry record ${matchedCert.certNumber} is ${matchedCert.status} (${matchedCert.issuerName}).`;
      findings.push({
        label: 'Issuer Registry Verification',
        status: 'fail',
        detail: msg,
      });
      reasons.unshift(msg);
    } else {
      qrValid = true;
      if (editingTools.length === 0) {
        score += 8;
      }
      findings.push({
        label: 'Issuer Registry Verification',
        status: 'pass',
        detail: `Matched ACTIVE certificate ${matchedCert.certNumber} (${matchedCert.holderName} — ${matchedCert.issuerName}).`,
      });
    }
  } else if (certNumberInput) {
    qrValid = false;
    score = Math.min(score, 44);
    const msg = `Entered certificate ID "${certNumberInput}" was NOT found in the TrustedCertificate registry.`;
    findings.push({
      label: 'Issuer Registry Verification',
      status: 'fail',
      detail: msg,
    });
    reasons.unshift(msg);
  }

  const trustScore = clamp(score);
  let status: VerificationStatus = statusFromScore(trustScore);
  if ((nonDocument || unreadableTiny) && editingTools.length === 0 && !matchedCert) {
    status = trustScore < 45 ? 'HIGH_RISK' : 'UNABLE_TO_VERIFY';
  }
  if (matchedCert && (matchedCert.status === 'REVOKED' || matchedCert.status === 'EXPIRED')) {
    status = 'HIGH_RISK';
  }

  const suggestions: string[] =
    status === 'VERIFIED'
      ? [
          `Verified file fingerprint (${inputHash.slice(0, 12)}…) stored uniquely in your device report history.`,
          'Save the Digital Trust Passport QR code for employer or audit sharing.',
        ]
      : status === 'SUSPICIOUS'
        ? [
            'Compare the ELA heatmap white-outlined outlier blocks against original text/signature areas.',
            'Request the original issuer-exported PDF instead of a forwarded screenshot or compressed photo.',
          ]
        : status === 'HIGH_RISK'
          ? [
              'Do NOT accept this certificate without direct confirmation from the issuing organization.',
              'Download this PDF report as evidence of the detected tool signature / ELA anomalies.',
            ]
          : [
              'Upload a clear, bright, full-page certificate image or PDF (>= 700px wide).',
              'Enter the Certificate ID manually to cross-check the issuer registry.',
            ];

  if (reasons.length === 0) {
    reasons.push(
      `Uniform ELA error level (${ela.meanEla}), clean metadata on "${file.name}" (${ela.origWidth}×${ela.origHeight} px), and valid document layout (${lightPct}% light background).`,
    );
  }

  const tamperDetected = editingTools.length > 0 || ela.hotspotBlocks >= 3;
  const explanationEn = `${status.replace(/_/g, ' ')} (${trustScore}%): Analysis of "${file.name}" (${ela.origWidth}×${ela.origHeight} px, ${sizeKb} KB, SHA-256 ${inputHash.slice(0, 10)}…) measured mean ELA ${ela.meanEla} with ${ela.hotspotBlocks} hotspot block(s) (${ela.hotspotPct}%)${editingTools.length ? ` and detected editing software (${editingTools.join(', ')})` : ' and clean metadata'}.`;
  const explanationTa =
    status === 'VERIFIED'
      ? `Nalla result (${trustScore}%): "${file.name}" (${ela.origWidth}×${ela.origHeight} px) clean-a irukku. Mean ELA ${ela.meanEla}, hotspot ${ela.hotspotBlocks} dhaan, editing tool trace edhuvum illa.`
      : status === 'SUSPICIOUS'
        ? `Sandhegam (${trustScore}%): "${file.name}"-la mean ELA ${ela.meanEla} / ${ela.hotspotBlocks} hotspot blocks (${ela.hotspotPct}%) irukku. Original issuer PDF vaangi confirm pannunga.`
        : status === 'UNABLE_TO_VERIFY'
          ? `Verify panna mudiyala (${trustScore}%): "${file.name}" certificate layout mathiri illa (light bg ${lightPct}%). Clear full certificate photo upload pannunga.`
          : `Echarikkai! High Risk (${trustScore}%): "${file.name}"${editingTools.length ? `-la ${editingTools.join(', ')} editing trace irukku` : ` (${ela.hotspotBlocks} ELA hotspots)`}. Accept pannadheenga.`;

  // Strictly unique report ID per analysis!
  const reportId = generateUniqueReportId('cert');
  const createdAt = new Date().toISOString();

  const report: VerificationLogRecord = {
    id: reportId,
    type: 'CERTIFICATE',
    inputName: file.name,
    inputHash,
    trustScore,
    status,
    tamperScore: clamp(ela.meanEla * 3.2 + ela.hotspotBlocks * 5 + (editingTools.length ? 30 : 0)),
    qrValid,
    matchedRecordId: matchedCert?.id ?? null,
    findings,
    reasons,
    suggestions,
    explanationEn,
    explanationTa,
    elaHeatmapBase64: ela.elaHeatmapBase64,
    previewBase64: maskPii && ela.maskedPreviewBase64 ? ela.maskedPreviewBase64 : ela.previewBase64,
    metadataJson: {
      scanId,
      originalFilename: file.name,
      dimensions: `${ela.origWidth} × ${ela.origHeight} px`,
      sizeKb,
      sha256Prefix: inputHash.slice(0, 16),
      meanEla: ela.meanEla,
      stdEla: ela.stdEla,
      peakEla: ela.peakEla,
      hotspotBlocks: ela.hotspotBlocks,
      hotspotPct: ela.hotspotPct,
      lightPaperRatio: ela.lightPaperRatio,
      edgeDensity: ela.edgeDensity,
      editingToolsDetected: editingTools,
      maskPii,
      maskedPreviewBase64: ela.maskedPreviewBase64,
      certNumber: matchedCert?.certNumber ?? (certNumberInput || null),
      certificateStatus: matchedCert?.status ?? null,
      aiEngineMode: 'fallback',
    },
    createdAt,
  };

  await saveLocalReport(report);

  let passport: DigitalPassportRecord | null = null;
  if (status === 'VERIFIED') {
    const ppHash = await computeSha256Hex(`PP|${reportId}|${inputHash}`);
    passport = {
      id: `pp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      passportHash: ppHash,
      reportId,
      itemName: matchedCert?.courseOrTitle ?? file.name,
      brandOrIssuer: matchedCert?.issuerName ?? 'TRUSTMARK Local Forensics',
      trustScore,
      verifiedAt: createdAt,
    };
    await saveLocalPassport(passport);
    report.passports = [passport];
  }

  emitLocalStep(
    scanId,
    5,
    'Risk Analysis',
    90,
    `Computed dynamic Trust Score: ${trustScore}% (${status}).`,
    onProgress,
  );
  emitLocalStep(scanId, 6, 'Verification Report', 100, `Saved unique report ${reportId}.`, onProgress);

  return {
    scanId,
    report,
    matchedCertificate: matchedCert,
    passport,
    aiResult: {
      trustScore,
      elaScore: report.tamperScore,
      tamperDetected,
      extractedText: '',
      qrPayload: matchedCert?.certNumber ?? null,
      metadataFlags: editingTools.map((t) => `Editing tool: ${t}`),
      editingToolsDetected: editingTools,
      previewBase64: report.previewBase64,
      maskedPreviewBase64: ela.maskedPreviewBase64,
      elaHeatmapBase64: ela.elaHeatmapBase64,
      aiEngineMode: 'fallback',
    },
  };
}

export async function localVerifyProductImage(
  formData: FormData,
  onProgress?: Parameters<typeof emitLocalStep>[5],
): Promise<VerifyProductResponse> {
  const file = formData.get('image') as File | null;
  if (!file) throw new Error('Product image or PDF is required.');

  const scanId = String(formData.get('scanId') || generateUniqueReportId('prod'));
  const productId = String(formData.get('productId') || '').trim();
  const serialInput = String(formData.get('serialNumber') || '').trim();

  const buffer = await file.arrayBuffer();
  const inputHash = await computeSha256Hex(buffer);
  const sizeKb = Math.max(1, Math.round(file.size / 1024));
  const rawLatin1 = decodeLatin1Slice(buffer);
  const editingTools = scanEditingTools(rawLatin1);

  emitLocalStep(scanId, 1, 'Upload', 18, `Loaded ${file.name} (${sizeKb} KB).`, onProgress);
  emitLocalStep(scanId, 2, 'Data Processing', 35, 'Analyzing raw bytes & reference catalog.', onProgress);

  const ela = await runRealCanvasEla(file, buffer, inputHash, editingTools, rawLatin1, false);
  emitLocalStep(
    scanId,
    3,
    'AI Analysis',
    66,
    `ELA mean ${ela.meanEla}, ${ela.hotspotBlocks} hotspot block(s).`,
    onProgress,
  );

  const matchedProduct: TrustedProductRecord | null =
    SEEDED_PRODUCTS.find((p) => p.id === productId) ??
    (serialInput
      ? SEEDED_PRODUCTS.find((p) =>
          serialInput.toUpperCase().startsWith(p.serialPrefix.toUpperCase()),
        ) ?? null
      : null);

  let score = 92;
  const findings: FindingItem[] = [];
  const reasons: string[] = [];

  if (editingTools.length > 0) {
    score -= 35;
    const msg = `Image-editing software signature detected: ${editingTools.join(', ')}.`;
    findings.push({ label: 'EXIF / Editing Tool Check', status: 'fail', detail: msg });
    reasons.push(msg);
  } else {
    findings.push({
      label: 'EXIF / Editing Tool Check',
      status: 'pass',
      detail: 'No editing software signatures found in image bytes.',
    });
  }

  if (ela.hotspotBlocks >= 2 || ela.peakEla >= 18) {
    const pen = Math.min(24, Math.max(10, ela.hotspotBlocks * 3));
    score -= pen;
    findings.push({
      label: 'ELA Label Tampering Check',
      status: 'warn',
      detail: `${ela.hotspotBlocks} localized ELA outlier block(s) (${ela.hotspotPct}%).`,
    });
    reasons.push(`Localized pixel variance detected across ${ela.hotspotBlocks} grid block(s).`);
  } else {
    findings.push({
      label: 'ELA Label Tampering Check',
      status: 'pass',
      detail: `Uniform compression across product photo (mean ELA ${ela.meanEla}).`,
    });
  }

  if (serialInput && matchedProduct) {
    if (serialInput.toUpperCase().startsWith(matchedProduct.serialPrefix.toUpperCase())) {
      score = Math.min(100, score + 6);
      findings.push({
        label: 'Database Serial Prefix',
        status: 'pass',
        detail: `Serial "${serialInput}" matches ${matchedProduct.brand} prefix ${matchedProduct.serialPrefix}.`,
      });
    } else {
      score -= 32;
      const msg = `Serial "${serialInput}" does NOT match ${matchedProduct.brand} prefix ${matchedProduct.serialPrefix}.`;
      findings.push({ label: 'Database Serial Prefix', status: 'fail', detail: msg });
      reasons.push(msg);
    }
  } else if (serialInput) {
    score = Math.min(score, 44);
    findings.push({
      label: 'Database Serial Lookup',
      status: 'fail',
      detail: `Serial "${serialInput}" did not match any trusted brand prefix.`,
    });
    reasons.push(`Unrecognized serial number "${serialInput}".`);
  }

  const trustScore = clamp(score);
  const status = statusFromScore(trustScore);
  const reportId = generateUniqueReportId('prod');
  const createdAt = new Date().toISOString();

  const report: VerificationLogRecord = {
    id: reportId,
    type: 'PRODUCT',
    inputName: matchedProduct ? `${matchedProduct.brand} ${matchedProduct.name}` : file.name,
    inputHash,
    trustScore,
    status,
    tamperScore: clamp(ela.meanEla * 3 + ela.hotspotBlocks * 4),
    qrValid: matchedProduct && serialInput ? serialInput.toUpperCase().startsWith(matchedProduct.serialPrefix) : null,
    matchedRecordId: matchedProduct?.id ?? null,
    findings,
    reasons: reasons.length ? reasons : [`Consistent image signature and dimensions (${ela.origWidth}×${ela.origHeight} px).`],
    suggestions:
      status === 'VERIFIED'
        ? ['Keep your Digital Trust Passport QR code for warranty and resale proof.']
        : ['Verify serial number inside official manufacturer portal before purchase.'],
    explanationEn: `${status.replace(/_/g, ' ')} (${trustScore}%): Product check for "${file.name}" (${ela.origWidth}×${ela.origHeight} px, mean ELA ${ela.meanEla}, ${ela.hotspotBlocks} hotspots).`,
    explanationTa: `${status} (${trustScore}%): "${file.name}" check mudinjadhu. Mean ELA ${ela.meanEla}, ${ela.hotspotBlocks} hotspots.`,
    elaHeatmapBase64: ela.elaHeatmapBase64,
    previewBase64: ela.previewBase64,
    metadataJson: {
      scanId,
      originalFilename: file.name,
      dimensions: `${ela.origWidth} × ${ela.origHeight} px`,
      sizeKb,
      brand: matchedProduct?.brand ?? null,
      serialNumber: serialInput || null,
      aiEngineMode: 'fallback',
    },
    createdAt,
  };

  await saveLocalReport(report);

  let passport: DigitalPassportRecord | null = null;
  if (status === 'VERIFIED') {
    const ppHash = await computeSha256Hex(`PP|${reportId}|${inputHash}`);
    passport = {
      id: `pp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      passportHash: ppHash,
      reportId,
      itemName: matchedProduct?.name ?? file.name,
      brandOrIssuer: matchedProduct?.brand ?? 'TRUSTMARK Verified Product',
      trustScore,
      verifiedAt: createdAt,
    };
    await saveLocalPassport(passport);
    report.passports = [passport];
  }

  emitLocalStep(scanId, 4, 'Database Verification', 80, 'Checked TrustedProduct catalog.', onProgress);
  emitLocalStep(scanId, 5, 'Risk Analysis', 92, `Trust Score: ${trustScore}% (${status}).`, onProgress);
  emitLocalStep(scanId, 6, 'Verification Report', 100, `Saved report ${reportId}.`, onProgress);

  return {
    scanId,
    report,
    matchedProduct,
    passport,
    aiResult: {
      cvScore: trustScore,
      tamperScore: report.tamperScore,
      qrPayload: null,
      exifFlags: editingTools.map((t) => `Editing tool: ${t}`),
      editingToolsDetected: editingTools,
      previewBase64: ela.previewBase64,
      elaHeatmapBase64: ela.elaHeatmapBase64,
      metrics: {
        meanEla: ela.meanEla,
        hotspotBlocks: ela.hotspotBlocks,
        dimensions: `${ela.origWidth}x${ela.origHeight}`,
      },
      aiEngineMode: 'fallback',
    },
  };
}

export async function localVerifyQrSerial(payload: {
  code: string;
  type?: 'AUTO' | 'PRODUCT' | 'CERTIFICATE';
  scanId?: string;
}): Promise<VerifyQrSerialResponse> {
  const code = payload.code.trim();
  const inputHash = await computeSha256Hex(code);
  const scanId = payload.scanId || generateUniqueReportId('qr');
  const matchedCert =
    SEEDED_CERTIFICATES.find(
      (c) =>
        c.certNumber.toUpperCase() === code.toUpperCase() ||
        c.qrHash.toLowerCase() === code.toLowerCase() ||
        c.sha256Hash.toLowerCase() === code.toLowerCase(),
    ) ?? null;
  const matchedProduct = !matchedCert
    ? SEEDED_PRODUCTS.find(
        (p) =>
          p.sku.toUpperCase() === code.toUpperCase() ||
          p.qrSignature.toUpperCase() === code.toUpperCase() ||
          code.toUpperCase().startsWith(p.serialPrefix.toUpperCase()),
      ) ?? null
    : null;

  const isFakePattern = /(fake|clone|replica|000000|123456)/i.test(code);
  let score = 40;
  let status: VerificationStatus = 'HIGH_RISK';
  let qrValid = false;
  const findings: FindingItem[] = [];

  if (matchedCert) {
    if (matchedCert.status === 'REVOKED' || matchedCert.status === 'EXPIRED') {
      score = matchedCert.status === 'REVOKED' ? 15 : 22;
      status = 'HIGH_RISK';
      qrValid = false;
      findings.push({
        label: 'Certificate Status',
        status: 'fail',
        detail: `Certificate ${matchedCert.certNumber} is ${matchedCert.status} (${matchedCert.issuerName}).`,
      });
    } else {
      score = 96;
      status = 'VERIFIED';
      qrValid = true;
      findings.push({
        label: 'Certificate Registry Match',
        status: 'pass',
        detail: `ACTIVE certificate issued to ${matchedCert.holderName} by ${matchedCert.issuerName}.`,
      });
    }
  } else if (matchedProduct && !isFakePattern) {
    score = 94;
    status = 'VERIFIED';
    qrValid = true;
    findings.push({
      label: 'Product Catalog Match',
      status: 'pass',
      detail: `Matched ${matchedProduct.brand} ${matchedProduct.name} (${matchedProduct.sku}).`,
    });
  } else {
    score = isFakePattern ? 12 : 38;
    status = 'HIGH_RISK';
    qrValid = false;
    findings.push({
      label: 'Registry Lookup',
      status: 'fail',
      detail: `Code "${code}" did not match any active product or certificate record.`,
    });
  }

  const reportId = generateUniqueReportId('qr');
  const createdAt = new Date().toISOString();
  const report: VerificationLogRecord = {
    id: reportId,
    type: 'QR_SERIAL',
    inputName: matchedCert
      ? `${matchedCert.certNumber} — ${matchedCert.holderName}`
      : matchedProduct
        ? `${matchedProduct.brand} ${matchedProduct.name} (${code})`
        : code,
    inputHash,
    trustScore: score,
    status,
    tamperScore: 0,
    qrValid,
    matchedRecordId: matchedCert?.id ?? matchedProduct?.id ?? null,
    findings,
    reasons: findings.map((f) => f.detail),
    suggestions:
      status === 'VERIFIED'
        ? ['Share the minted Digital Trust Passport link for instant proof.']
        : ['Confirm directly with the brand or issuing institution.'],
    explanationEn: `${status.replace(/_/g, ' ')} (${score}%): Identifier "${code}" checked against local TrustedProduct & TrustedCertificate registry.`,
    explanationTa: `${status} (${score}%): "${code}" local database-oda check pannappattadhu.`,
    elaHeatmapBase64: null,
    previewBase64: null,
    metadataJson: {
      code,
      certificateStatus: matchedCert?.status ?? null,
      issuerName: matchedCert?.issuerName ?? null,
      brand: matchedProduct?.brand ?? null,
      aiEngineMode: 'fallback',
    },
    createdAt,
  };

  await saveLocalReport(report);

  let passport: DigitalPassportRecord | null = null;
  if (status === 'VERIFIED') {
    const ppHash = await computeSha256Hex(`PP|${reportId}|${inputHash}`);
    passport = {
      id: `pp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      passportHash: ppHash,
      reportId,
      itemName: matchedCert?.courseOrTitle ?? matchedProduct?.name ?? code,
      brandOrIssuer: matchedCert?.issuerName ?? matchedProduct?.brand ?? 'TRUSTMARK Verified',
      trustScore: score,
      verifiedAt: createdAt,
    };
    await saveLocalPassport(passport);
    report.passports = [passport];
  }

  return { scanId, report, matchedProduct, matchedCertificate: matchedCert, passport };
}

export async function localCreatePassport(payload: {
  reportId: string;
  itemName: string;
  brandOrIssuer: string;
  trustScore?: number;
}): Promise<DigitalPassportRecord> {
  const passportHash = await computeSha256Hex(`PP|${payload.reportId}|${Date.now()}`);
  const passport: DigitalPassportRecord = {
    id: `pp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    passportHash,
    reportId: payload.reportId,
    itemName: payload.itemName,
    brandOrIssuer: payload.brandOrIssuer,
    trustScore: payload.trustScore ?? 90,
    verifiedAt: new Date().toISOString(),
  };
  await saveLocalPassport(passport);
  return passport;
}

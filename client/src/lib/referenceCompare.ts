import type { FindingItem, VerificationLogRecord, VerificationStatus } from '../services/api';
import { saveLocalReport } from './localDb';
import {
  getMobileNetAndTf,
  mapLabelToCategory,
  type VisionCategory,
  type VisionPrediction,
} from './visionClassifier';

const EDITING_TOOL_PATTERNS: ReadonlyArray<{ label: string; regex: RegExp }> = [
  { label: 'Adobe Photoshop', regex: /adobe\s*photoshop|photoshop\s*(cc|cs|\d)/i },
  { label: 'Canva', regex: /\bcanva\b/i },
  { label: 'Adobe Illustrator', regex: /adobe\s*illustrator/i },
  { label: 'GIMP', regex: /\bgimp\b/i },
  { label: 'PicsArt', regex: /\bpicsart\b/i },
  { label: 'Snapseed', regex: /\bsnapseed\b/i },
  { label: 'Adobe Lightroom', regex: /\blightroom\b/i },
  { label: 'CorelDRAW', regex: /\bcoreldraw\b/i },
  { label: 'Pixlr', regex: /\bpixlr\b/i },
  { label: 'Fotor', regex: /\bfotor\b/i },
  { label: 'Remove.bg', regex: /remove\.bg/i },
];

export interface GridZoneDelta {
  zone: string;
  row: number;
  col: number;
  deviation: number;
  severity: 'ok' | 'moderate' | 'major';
}

export interface CompareVerdictInput {
  embeddingScore: number;
  rawCosine: number;
  colorScore: number;
  structureScore: number;
  categoryScore: number;
  zeroCategoryOverlap: boolean;
  editingTools: string[];
  exactDuplicate: boolean;
  modelLoaded: boolean;
  mismatchZonesCount: number;
  origLabel: string;
  suspectLabel: string;
  origName: string;
  suspectName: string;
}

export interface CompareVerdictOutput {
  trustScore: number;
  status: VerificationStatus;
  verdictHeadline: string;
  findings: FindingItem[];
  reasons: string[];
  suggestions: string[];
  explanationEn: string;
  explanationTa: string;
}

export interface ReferenceComparisonResult {
  report: VerificationLogRecord;
  embeddingScore: number;
  rawCosine: number;
  colorScore: number;
  structureScore: number;
  categoryScore: number;
  mismatchZonesCount: number;
  exactDuplicate: boolean;
  zeroCategoryOverlap: boolean;
  modelLoaded: boolean;
  verdictHeadline: string;
  originalPreviewBase64: string;
  suspectPreviewBase64: string;
  diffOverlayBase64: string;
  origPredictions: VisionPrediction[];
  suspectPredictions: VisionPrediction[];
  zones: GridZoneDelta[];
}

function clamp(n: number, min = 0, max = 99): number {
  return Math.max(min, Math.min(max, Math.round(n)));
}

function scanEditingTools(rawLatin1: string): string[] {
  const hits: string[] = [];
  for (const tool of EDITING_TOOL_PATTERNS) {
    if (tool.regex.test(rawLatin1)) hits.push(tool.label);
  }
  return hits;
}

async function computeSha256Hex(bytes: Uint8Array): Promise<string> {
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle && typeof crypto.subtle.digest === 'function') {
      const copy = new Uint8Array(bytes.byteLength);
      copy.set(bytes);
      const hashBuf = await crypto.subtle.digest('SHA-256', copy.buffer);
      return Array.from(new Uint8Array(hashBuf))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
  } catch {
    // Fallback on restricted mobile WebViews or non-HTTPS origins.
  }
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < bytes.length; i++) {
    h1 = Math.imul(h1 ^ bytes[i], 2654435761);
    h2 = Math.imul(h2 ^ bytes[i], 1597334677);
  }
  return ((h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0')).repeat(4);
}

function dataUrlToBytes(dataUrl: string): Uint8Array {
  const comma = dataUrl.indexOf(',');
  const base64 = comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
  try {
    const bin = atob(base64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return new TextEncoder().encode(dataUrl.slice(0, 4096));
  }
}

async function loadImageFromSource(source: File | string): Promise<{
  img: HTMLImageElement;
  bytes: Uint8Array;
  fileName: string;
}> {
  if (typeof source === 'string') {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.crossOrigin = 'anonymous';
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to decode saved reference image.'));
      el.src = source;
    });
    return { img, bytes: dataUrlToBytes(source), fileName: 'Saved Reference' };
  }

  const buffer = await source.arrayBuffer();
  const url = URL.createObjectURL(source);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(`Failed to decode "${source.name}".`));
      el.src = url;
    });
    return { img, bytes: new Uint8Array(buffer), fileName: source.name };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Auto-trim uniform pure-white studio borders so framing differences don't skew comparisons,
 * then center the foreground cleanly onto a normalized 256×256 white canvas.
 */
function normalizeForegroundCanvas(img: HTMLImageElement, targetSize = 256): HTMLCanvasElement {
  const natW = img.naturalWidth || img.width || targetSize;
  const natH = img.naturalHeight || img.height || targetSize;
  const probeScale = Math.min(1, 256 / Math.max(1, natW, natH));
  const pw = Math.max(16, Math.round(natW * probeScale));
  const ph = Math.max(16, Math.round(natH * probeScale));

  const probe = document.createElement('canvas');
  probe.width = pw;
  probe.height = ph;
  const pCtx = probe.getContext('2d', { willReadFrequently: true })!;
  pCtx.fillStyle = '#FFFFFF';
  pCtx.fillRect(0, 0, pw, ph);
  pCtx.drawImage(img, 0, 0, pw, ph);
  const pData = pCtx.getImageData(0, 0, pw, ph).data;

  let minX = pw;
  let minY = ph;
  let maxX = 0;
  let maxY = 0;
  let fgCount = 0;

  for (let y = 0; y < ph; y++) {
    for (let x = 0; x < pw; x++) {
      const i = (y * pw + x) * 4;
      const r = pData[i];
      const g = pData[i + 1];
      const b = pData[i + 2];
      if (!(r > 242 && g > 242 && b > 242)) {
        fgCount++;
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }

  let sx = 0;
  let sy = 0;
  let sw = natW;
  let sh = natH;

  if (fgCount >= pw * ph * 0.04 && maxX > minX && maxY > minY) {
    const padX = (maxX - minX) * 0.06;
    const padY = (maxY - minY) * 0.06;
    const bx0 = Math.max(0, minX - padX);
    const by0 = Math.max(0, minY - padY);
    const bx1 = Math.min(pw, maxX + padX);
    const by1 = Math.min(ph, maxY + padY);
    sx = (bx0 / pw) * natW;
    sy = (by0 / ph) * natH;
    sw = Math.max(1, ((bx1 - bx0) / pw) * natW);
    sh = Math.max(1, ((by1 - by0) / ph) * natH);
  }

  const out = document.createElement('canvas');
  out.width = targetSize;
  out.height = targetSize;
  const oCtx = out.getContext('2d', { willReadFrequently: true })!;
  oCtx.fillStyle = '#FFFFFF';
  oCtx.fillRect(0, 0, targetSize, targetSize);

  const fit = Math.min((targetSize * 0.92) / sw, (targetSize * 0.92) / sh);
  const dw = sw * fit;
  const dh = sh * fit;
  const dx = (targetSize - dw) / 2;
  const dy = (targetSize - dh) / 2;
  oCtx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
  return out;
}

function rgbToHsv(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const s = max === 0 ? 0 : d / max;
  return [h, s, max];
}

function computeForegroundHsvSimilarity(origData: Uint8ClampedArray, susData: Uint8ClampedArray): number {
  const H_BINS = 12;
  const S_BINS = 6;
  const V_BINS = 6;
  const histA = new Float64Array(H_BINS * S_BINS + V_BINS);
  const histB = new Float64Array(H_BINS * S_BINS + V_BINS);
  let sumA = 0;
  let sumB = 0;

  const fill = (data: Uint8ClampedArray, hist: Float64Array): number => {
    let count = 0;
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      if (r > 242 && g > 242 && b > 242) continue;
      const [h, s, v] = rgbToHsv(r, g, b);
      const hb = Math.min(H_BINS - 1, Math.floor((h / 360) * H_BINS));
      const sb = Math.min(S_BINS - 1, Math.floor(s * S_BINS));
      const vb = Math.min(V_BINS - 1, Math.floor(v * V_BINS));
      hist[hb * S_BINS + sb] += 1;
      hist[H_BINS * S_BINS + vb] += 0.5;
      count += 1.5;
    }
    return count;
  };

  sumA = fill(origData, histA);
  sumB = fill(susData, histB);
  if (sumA < 10 || sumB < 10) return 50;

  // Bhattacharyya coefficient across normalized HSV distribution
  let bc = 0;
  for (let i = 0; i < histA.length; i++) {
    const pa = histA[i] / sumA;
    const pb = histB[i] / sumB;
    bc += Math.sqrt(pa * pb);
  }
  return clamp(bc * 100, 0, 100);
}

function buildGrayscaleAndSobel(data: Uint8ClampedArray, size: number): {
  gray: Float32Array;
  sobel: Float32Array;
} {
  const gray = new Float32Array(size * size);
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    gray[p] = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
  }
  const sobel = new Float32Array(size * size);
  for (let y = 1; y < size - 1; y++) {
    for (let x = 1; x < size - 1; x++) {
      const idx = y * size + x;
      const gx =
        -gray[idx - size - 1] +
        gray[idx - size + 1] -
        2 * gray[idx - 1] +
        2 * gray[idx + 1] -
        gray[idx + size - 1] +
        gray[idx + size + 1];
      const gy =
        -gray[idx - size - 1] -
        2 * gray[idx - size] -
        gray[idx - size + 1] +
        gray[idx + size - 1] +
        2 * gray[idx + size] +
        gray[idx + size + 1];
      sobel[idx] = Math.min(255, Math.hypot(gx, gy) * 0.25);
    }
  }
  return { gray, sobel };
}

function computeGridStructureAndOverlay(
  origCanvas: HTMLCanvasElement,
  susCanvas: HTMLCanvasElement,
  origData: Uint8ClampedArray,
  susData: Uint8ClampedArray,
): {
  structureScore: number;
  mismatchZonesCount: number;
  zones: GridZoneDelta[];
  diffOverlayBase64: string;
} {
  const size = origCanvas.width; // 256
  const GRID = 4;
  const cellSize = Math.floor(size / GRID); // 64
  const a = buildGrayscaleAndSobel(origData, size);
  const b = buildGrayscaleAndSobel(susData, size);

  const zones: GridZoneDelta[] = [];
  let totalDev = 0;
  let mismatchZonesCount = 0;

  for (let row = 0; row < GRID; row++) {
    for (let col = 0; col < GRID; col++) {
      let sumRgbDelta = 0;
      let sumGrayA = 0;
      let sumGraySqA = 0;
      let sumGrayB = 0;
      let sumGraySqB = 0;
      let sumEdgeA = 0;
      let sumEdgeB = 0;
      let n = 0;

      const x0 = col * cellSize;
      const y0 = row * cellSize;
      for (let y = y0; y < y0 + cellSize; y++) {
        for (let x = x0; x < x0 + cellSize; x++) {
          const p = y * size + x;
          const i = p * 4;
          const dr = Math.abs(origData[i] - susData[i]);
          const dg = Math.abs(origData[i + 1] - susData[i + 1]);
          const db = Math.abs(origData[i + 2] - susData[i + 2]);
          sumRgbDelta += (dr + dg + db) / 3;

          const ga = a.gray[p];
          const gb = b.gray[p];
          sumGrayA += ga;
          sumGraySqA += ga * ga;
          sumGrayB += gb;
          sumGraySqB += gb * gb;
          sumEdgeA += a.sobel[p];
          sumEdgeB += b.sobel[p];
          n++;
        }
      }

      const rgbMeanDelta = sumRgbDelta / Math.max(1, n); // 0..255
      const stdA = Math.sqrt(Math.max(0, sumGraySqA / n - (sumGrayA / n) ** 2));
      const stdB = Math.sqrt(Math.max(0, sumGraySqB / n - (sumGrayB / n) ** 2));
      const contrastDelta = Math.abs(stdA - stdB); // 0..128
      const edgeDelta = Math.abs(sumEdgeA / n - sumEdgeB / n); // 0..255

      const deviation = clamp(
        rgbMeanDelta * 0.52 + contrastDelta * 0.55 + edgeDelta * 0.9,
        0,
        100,
      );
      const severity: 'ok' | 'moderate' | 'major' =
        deviation >= 58 ? 'major' : deviation >= 36 ? 'moderate' : 'ok';
      if (severity !== 'ok') mismatchZonesCount++;
      totalDev += deviation;
      zones.push({
        zone: `Z${row * GRID + col + 1}`,
        row,
        col,
        deviation,
        severity,
      });
    }
  }

  const avgDev = totalDev / (GRID * GRID);
  const structureScore = clamp(100 - avgDev * 1.15, 0, 100);

  // Render crisp 512×512 Visual Difference Overlay
  const outSize = 512;
  const scale = outSize / size;
  const out = document.createElement('canvas');
  out.width = outSize;
  out.height = outSize;
  const ctx = out.getContext('2d')!;
  ctx.drawImage(susCanvas, 0, 0, outSize, outSize);

  const cellPx = cellSize * scale;
  for (const z of zones) {
    const x = z.col * cellPx;
    const y = z.row * cellPx;
    if (z.severity === 'ok') {
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 0.5, cellPx - 1, cellPx - 1);
      continue;
    }

    const isMajor = z.severity === 'major';
    ctx.fillStyle = isMajor ? 'rgba(239, 68, 68, 0.30)' : 'rgba(245, 158, 11, 0.24)';
    ctx.fillRect(x + 2, y + 2, cellPx - 4, cellPx - 4);
    ctx.strokeStyle = isMajor ? '#EF4444' : '#F59E0B';
    ctx.lineWidth = isMajor ? 3 : 2;
    ctx.strokeRect(x + 2, y + 2, cellPx - 4, cellPx - 4);

    // Zone tag pill
    const tag = `${z.zone} ${z.deviation}%`;
    ctx.font = 'bold 12px ui-monospace, SFMono-Regular, monospace';
    const tw = ctx.measureText(tag).width + 10;
    ctx.fillStyle = isMajor ? '#B91C1C' : '#B45309';
    ctx.fillRect(x + 5, y + 5, tw, 18);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(tag, x + 10, y + 18);
  }

  return {
    structureScore,
    mismatchZonesCount,
    zones,
    diffOverlayBase64: out.toDataURL('image/jpeg', 0.88),
  };
}

function cosineSimilarity(a: Float32Array, b: Float32Array): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  const denom = Math.sqrt(na) * Math.sqrt(nb);
  if (denom === 0) return 0;
  return dot / denom;
}

function computeCategoryOverlap(
  origPreds: VisionPrediction[],
  susPreds: VisionPrediction[],
): { categoryScore: number; zeroCategoryOverlap: boolean } {
  if (!origPreds.length || !susPreds.length) {
    return { categoryScore: 60, zeroCategoryOverlap: false };
  }
  const oTop = origPreds[0];
  const sTop = susPreds[0];
  const oCat: VisionCategory = mapLabelToCategory(oTop.label);
  const sCat: VisionCategory = mapLabelToCategory(sTop.label);

  if (oTop.label.toLowerCase() === sTop.label.toLowerCase()) {
    return { categoryScore: 100, zeroCategoryOverlap: false };
  }

  const wordsA = new Set(oTop.label.toLowerCase().split(/\s+/).filter((w) => w.length > 2));
  const sharedWord = sTop.label
    .toLowerCase()
    .split(/\s+/)
    .some((w) => wordsA.has(w));
  if (oCat !== 'other' && oCat === sCat && sharedWord) {
    return { categoryScore: 92, zeroCategoryOverlap: false };
  }
  if (oCat !== 'other' && oCat === sCat) {
    return { categoryScore: 82, zeroCategoryOverlap: false };
  }

  const catsA = new Set(origPreds.map((p) => mapLabelToCategory(p.label)).filter((c) => c !== 'other'));
  const catsB = new Set(susPreds.map((p) => mapLabelToCategory(p.label)).filter((c) => c !== 'other'));
  const anyCatOverlap = [...catsA].some((c) => catsB.has(c));
  if (anyCatOverlap) {
    return { categoryScore: 55, zeroCategoryOverlap: false };
  }
  if (catsA.size > 0 && catsB.size > 0) {
    return { categoryScore: 0, zeroCategoryOverlap: true };
  }
  return { categoryScore: 45, zeroCategoryOverlap: false };
}

/**
 * Pure, testable weighted authenticity comparison scoring function.
 */
export function computeComparisonVerdict(input: CompareVerdictInput): CompareVerdictOutput {
  let weighted = input.modelLoaded
    ? input.embeddingScore * 0.45 +
      input.colorScore * 0.2 +
      input.structureScore * 0.2 +
      input.categoryScore * 0.15
    : input.colorScore * 0.45 + input.structureScore * 0.55;

  const findings: FindingItem[] = [];
  const reasons: string[] = [];
  const suggestions: string[] = [];

  if (input.exactDuplicate) {
    findings.push({
      label: 'Exact Duplicate File Check',
      status: 'warn',
      detail: 'Exact Duplicate File Detected (Same Image Uploaded Twice) — SHA-256 bytes match identically.',
    });
    reasons.push('Exact Duplicate File Detected — upload two distinct photos for a true physical inspection.');
  }

  findings.push({
    label: 'Deep AI Feature Match (1024-dim MobileNet)',
    status: !input.modelLoaded
      ? 'warn'
      : input.embeddingScore >= 80
        ? 'pass'
        : input.embeddingScore >= 58
          ? 'warn'
          : 'fail',
    detail: input.modelLoaded
      ? `Cosine similarity: ${input.embeddingScore}% (raw cos: ${input.rawCosine.toFixed(3)}) between "${input.origName}" and "${input.suspectName}".`
      : 'MobileNet unavailable; scored using HSV color & 4×4 Sobel structural analysis.',
  });

  findings.push({
    label: 'Foreground Color & Material Match',
    status: input.colorScore >= 78 ? 'pass' : input.colorScore >= 58 ? 'warn' : 'fail',
    detail: `Normalized HSV distribution similarity: ${input.colorScore}%.`,
  });

  findings.push({
    label: '4×4 Grid Edge & Detail Fidelity',
    status: input.structureScore >= 76 ? 'pass' : input.structureScore >= 56 ? 'warn' : 'fail',
    detail: `Structural fidelity: ${input.structureScore}% (${input.mismatchZonesCount}/16 grid zones flagged with visual deviations).`,
  });

  findings.push({
    label: 'Object Category Alignment',
    status: input.zeroCategoryOverlap
      ? 'fail'
      : input.categoryScore >= 75
        ? 'pass'
        : 'warn',
    detail: `Original: "${input.origLabel}" vs Suspect: "${input.suspectLabel}" (alignment: ${input.categoryScore}%).`,
  });

  let cappedMismatch = false;
  if (input.modelLoaded && input.zeroCategoryOverlap && input.rawCosine < 0.55) {
    weighted = Math.min(weighted, 35);
    cappedMismatch = true;
    findings.unshift({
      label: 'CRITICAL CATEGORY MISMATCH',
      status: 'fail',
      detail: `Completely Different Product / Counterfeit Mismatch — "${input.origLabel}" vs "${input.suspectLabel}" (cosine ${input.rawCosine.toFixed(3)} < 0.55).`,
    });
    reasons.push(`Completely different objects detected ("${input.origLabel}" vs "${input.suspectLabel}").`);
  }

  if (input.editingTools.length > 0) {
    weighted -= 20;
    const msg = `Editing software metadata detected in suspect photo: ${input.editingTools.join(', ')} (-20 pts).`;
    findings.push({ label: 'Suspect Photo Editing Check', status: 'fail', detail: msg });
    reasons.push(msg);
  }

  const trustScore = clamp(weighted, 5, 99);
  const status: VerificationStatus =
    trustScore >= 82 ? 'VERIFIED' : trustScore >= 60 ? 'SUSPICIOUS' : 'HIGH_RISK';

  const verdictHeadline = cappedMismatch
    ? 'Completely Different Product / Counterfeit Mismatch'
    : status === 'VERIFIED'
      ? 'Strong Authentic Visual Match'
      : status === 'SUSPICIOUS'
        ? 'Visual Variations Detected — Inspect Highlighted Zones'
        : 'Likely Counterfeit / Major Structural Mismatch';

  if (reasons.length === 0) {
    if (status === 'VERIFIED') {
      reasons.push(`High visual consistency across deep AI features (${input.embeddingScore}%), color finish (${input.colorScore}%), and structure (${input.structureScore}%).`);
    } else if (status === 'SUSPICIOUS') {
      reasons.push(`${input.mismatchZonesCount} of 16 structural zones show moderate/major deviations between original and suspect photos.`);
    } else {
      reasons.push(`Low visual similarity (AI ${input.embeddingScore}%, structure ${input.structureScore}%) indicates likely counterfeit or wrong item.`);
    }
  }

  if (status === 'VERIFIED') {
    suggestions.push(
      input.exactDuplicate
        ? 'Upload a fresh camera photo of the physical item to verify authenticity beyond identical bytes.'
        : 'Download the PDF verification report for purchase documentation.',
    );
  } else if (status === 'SUSPICIOUS') {
    suggestions.push('Inspect the Amber/Red highlighted zones in the Anomaly Overlay around logos, bezels, stitching, and print alignment.');
    suggestions.push('Cross-check serial number or barcode in the QR / Serial tab.');
  } else {
    suggestions.push('Do NOT complete purchase or accept delivery without independent brand verification.');
  }

  return {
    trustScore,
    status,
    verdictHeadline,
    findings,
    reasons,
    suggestions,
    explanationEn: `${verdictHeadline} (${trustScore}%): Deep AI feature match ${input.embeddingScore}%, color/finish ${input.colorScore}%, structural fidelity ${input.structureScore}%, category alignment ${input.categoryScore}% (${input.mismatchZonesCount}/16 zones flagged).`,
    explanationTa:
      status === 'VERIFIED'
        ? `Nalla match! (${trustScore}%): Original & suspect photos strong-a match aagudhu (AI ${input.embeddingScore}%, color ${input.colorScore}%, structure ${input.structureScore}%).`
        : status === 'SUSPICIOUS'
          ? `Sandhegam (${trustScore}%): ${input.mismatchZonesCount}/16 zones-la differences theriyudhu (AI ${input.embeddingScore}%). Overlay highlight check pannunga.`
          : `Echarikkai! High Risk (${trustScore}%): Original & suspect romba differ aagudhu (AI ${input.embeddingScore}%, structure ${input.structureScore}%). Fake-a irukkalaam!`,
  };
}

export async function compareOriginalVsSuspect(params: {
  originalSource: File | string;
  originalLabel?: string;
  suspectFile: File;
  onProgress?: (label: string, progress: number) => void;
}): Promise<ReferenceComparisonResult> {
  params.onProgress?.('Decoding & normalizing foreground images…', 15);
  const [origLoaded, susLoaded] = await Promise.all([
    loadImageFromSource(params.originalSource),
    loadImageFromSource(params.suspectFile),
  ]);

  const origName = params.originalLabel?.trim() || origLoaded.fileName;
  const suspectName = susLoaded.fileName;

  const origCanvas = normalizeForegroundCanvas(origLoaded.img, 256);
  const susCanvas = normalizeForegroundCanvas(susLoaded.img, 256);
  const origCtx = origCanvas.getContext('2d', { willReadFrequently: true })!;
  const susCtx = susCanvas.getContext('2d', { willReadFrequently: true })!;
  const origData = origCtx.getImageData(0, 0, 256, 256).data;
  const susData = susCtx.getImageData(0, 0, 256, 256).data;

  params.onProgress?.('Checking SHA-256 duplicate bytes & metadata…', 30);
  const rawSusLatin = new TextDecoder('latin1').decode(
    susLoaded.bytes.length <= 384_000 ? susLoaded.bytes : susLoaded.bytes.subarray(0, 256_000),
  );
  const [origSha, susSha] = await Promise.all([
    computeSha256Hex(origLoaded.bytes),
    computeSha256Hex(susLoaded.bytes),
  ]);
  const exactDuplicate = origSha === susSha;
  const editingTools = scanEditingTools(rawSusLatin);

  params.onProgress?.('Loading MobileNet Embeddings…', 48);
  let modelLoaded = false;
  let rawCosine = 0;
  let embeddingScore = 0;
  let origPreds: VisionPrediction[] = [];
  let susPreds: VisionPrediction[] = [];

  const loaded = await getMobileNetAndTf();
  if (loaded) {
    modelLoaded = true;
    const { tf, model } = loaded;
    params.onProgress?.('Computing 1024-dim Cosine Similarity…', 66);
    try {
      let embA = new Float32Array(0);
      let embB = new Float32Array(0);
      tf.tidy(() => {
        const tA = model.infer(origCanvas, true);
        const tB = model.infer(susCanvas, true);
        embA = new Float32Array(tA.dataSync() as Float32Array);
        embB = new Float32Array(tB.dataSync() as Float32Array);
      });
      rawCosine = cosineSimilarity(embA, embB);
      embeddingScore = clamp(Math.max(0, rawCosine) * 100, 0, 100);
    } catch {
      modelLoaded = false;
    }

    try {
      const [rawPredA, rawPredB] = await Promise.all([
        model.classify(origCanvas, 3),
        model.classify(susCanvas, 3),
      ]);
      const fmt = (arr: Array<{ className: string; probability: number }>): VisionPrediction[] =>
        arr.map((p) => ({
          label: (p.className.split(',')[0] || p.className).trim().replace(/\b\w/g, (c) => c.toUpperCase()),
          confidence: Math.max(0, Math.min(100, Math.round(p.probability * 100))),
        }));
      origPreds = fmt(rawPredA);
      susPreds = fmt(rawPredB);
    } catch {
      // Keep predictions empty if classification fails
    }
  }

  params.onProgress?.('Mapping 4×4 Structural Deviations…', 84);
  const colorScore = computeForegroundHsvSimilarity(origData, susData);
  const grid = computeGridStructureAndOverlay(origCanvas, susCanvas, origData, susData);
  const catCheck = computeCategoryOverlap(origPreds, susPreds);

  const verdict = computeComparisonVerdict({
    embeddingScore,
    rawCosine,
    colorScore,
    structureScore: grid.structureScore,
    categoryScore: catCheck.categoryScore,
    zeroCategoryOverlap: catCheck.zeroCategoryOverlap,
    editingTools,
    exactDuplicate,
    modelLoaded,
    mismatchZonesCount: grid.mismatchZonesCount,
    origLabel: origPreds[0]?.label || origName,
    suspectLabel: susPreds[0]?.label || suspectName,
    origName,
    suspectName,
  });

  const originalPreviewBase64 = origCanvas.toDataURL('image/jpeg', 0.88);
  const suspectPreviewBase64 = susCanvas.toDataURL('image/jpeg', 0.88);

  const reportId = `compare-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const createdAt = new Date().toISOString();

  const report: VerificationLogRecord = {
    id: reportId,
    type: 'PRODUCT',
    inputName: `Compare: ${origName} vs ${suspectName}`,
    inputHash: susSha,
    trustScore: verdict.trustScore,
    status: verdict.status,
    tamperScore: editingTools.length > 0 ? 55 : clamp(100 - grid.structureScore, 0, 95),
    qrValid: null,
    matchedRecordId: null,
    findings: verdict.findings,
    reasons: verdict.reasons,
    suggestions: verdict.suggestions,
    explanationEn: verdict.explanationEn,
    explanationTa: verdict.explanationTa,
    elaHeatmapBase64: grid.diffOverlayBase64,
    previewBase64: suspectPreviewBase64,
    metadataJson: {
      sourceKind: 'REFERENCE_COMPARE',
      originalName: origName,
      suspectName,
      originalPreviewBase64,
      suspectPreviewBase64,
      diffOverlayBase64: grid.diffOverlayBase64,
      embeddingScore,
      rawCosine: Number(rawCosine.toFixed(4)),
      colorScore,
      structureScore: grid.structureScore,
      categoryScore: catCheck.categoryScore,
      mismatchZonesCount: grid.mismatchZonesCount,
      exactDuplicate,
      zeroCategoryOverlap: catCheck.zeroCategoryOverlap,
      verdictHeadline: verdict.verdictHeadline,
      origPredictions: origPreds,
      suspectPredictions: susPreds,
      editingToolsDetected: editingTools,
    },
    createdAt,
  };

  await saveLocalReport(report);
  params.onProgress?.('Comparison saved!', 100);

  return {
    report,
    embeddingScore,
    rawCosine,
    colorScore,
    structureScore: grid.structureScore,
    categoryScore: catCheck.categoryScore,
    mismatchZonesCount: grid.mismatchZonesCount,
    exactDuplicate,
    zeroCategoryOverlap: catCheck.zeroCategoryOverlap,
    modelLoaded,
    verdictHeadline: verdict.verdictHeadline,
    originalPreviewBase64,
    suspectPreviewBase64,
    diffOverlayBase64: grid.diffOverlayBase64,
    origPredictions: origPreds,
    suspectPredictions: susPreds,
    zones: grid.zones,
  };
}

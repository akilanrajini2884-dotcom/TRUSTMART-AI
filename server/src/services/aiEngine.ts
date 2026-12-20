import { env } from '../config/env';
import { sha256 } from '../lib/crypto';
import { resolveMimeTypeFromFilename } from '../lib/upload';
import type { FindingItem } from '../types/verification';

export interface AiHealthStatus {
  reachable: boolean;
  url: string;
  status: string;
  modules?: Record<string, boolean>;
  error?: string;
}

export interface AiProductAnalysis {
  cvScore: number;
  tamperScore: number;
  qrPayload: string | null;
  detectedSerial: string | null;
  exifFlags: string[];
  editingToolsDetected: string[];
  findings: FindingItem[];
  previewBase64: string | null;
  elaHeatmapBase64: string | null;
  metrics: Record<string, unknown>;
  isPdf: boolean;
  pageCount: number;
  aiEngineMode: 'python' | 'fallback';
  explanationEn?: string;
  explanationTa?: string;
}

export interface AiCertificateAnalysis {
  trustScore: number;
  elaScore: number;
  tamperDetected: boolean;
  extractedText: string;
  qrPayload: string | null;
  extractedHash: string | null;
  extractedCertCode: string | null;
  metadataFlags: string[];
  editingToolsDetected: string[];
  findings: FindingItem[];
  previewBase64: string | null;
  maskedPreviewBase64: string | null;
  elaHeatmapBase64: string | null;
  detectedHotRegions: Array<Record<string, unknown>>;
  isPdf: boolean;
  pageCount: number;
  aiEngineMode: 'python' | 'fallback';
  explanationEn?: string;
  explanationTa?: string;
}

export interface AiQrSerialAnalysis {
  validFormat: boolean;
  score: number;
  detectedKind: string;
  parsedPayload: Record<string, unknown> | null;
  anomalies: string[];
  findings: FindingItem[];
  aiEngineMode: 'python' | 'fallback';
}

const DEFAULT_TIMEOUT_MS = 25_000;
const HEALTH_TIMEOUT_MS = 3_000;

const EDITING_TOOLS = [
  'adobe photoshop',
  'photoshop',
  'canva',
  'gimp',
  'illustrator',
  'smallpdf',
  'ilovepdf',
  'sejda',
  'photopea',
  'pixlr',
  'figma',
  'picsart',
  'snapseed',
];

const SUSPICIOUS_TOKENS = [
  'fake',
  'clone',
  'replica',
  'copy',
  'counterfeit',
  '000000',
  '123456',
  'abcdef',
  'xxxxxx',
];

function detectEditingToolsFromBuffer(buffer: Buffer): string[] {
  const sample = buffer.subarray(0, Math.min(buffer.length, 200_000)).toString('latin1').toLowerCase();
  const found: string[] = [];
  for (const tool of EDITING_TOOLS) {
    if (sample.includes(tool)) {
      const label = tool === 'gimp' ? 'GIMP' : tool.replace(/\b\w/g, (c) => c.toUpperCase());
      if (!found.some((x) => x.toLowerCase().includes(label.toLowerCase()))) {
        found.push(label);
      }
    }
  }
  return found;
}

function bufferToDataUrl(file: Express.Multer.File): string | null {
  const mime = resolveMimeTypeFromFilename(file.originalname, file.mimetype);
  if (!mime.startsWith('image/')) return null;
  if (file.size > 4 * 1024 * 1024) return null;
  return `data:${mime};base64,${file.buffer.toString('base64')}`;
}

function extractEmbeddedStrings(buffer: Buffer): string {
  const raw = buffer.subarray(0, Math.min(buffer.length, 300_000)).toString('latin1');
  return raw.replace(/[^\x20-\x7E\r\n]/g, ' ');
}

function normalizeFindings(raw: unknown): FindingItem[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((item) => {
    if (item && typeof item === 'object' && 'label' in item && 'detail' in item) {
      const obj = item as Record<string, unknown>;
      const status =
        obj.status === 'pass' || obj.status === 'warn' || obj.status === 'fail'
          ? obj.status
          : 'warn';
      return { label: String(obj.label), status, detail: String(obj.detail) };
    }
    return { label: 'Forensic Check', status: 'pass', detail: String(item) };
  });
}

function buildFallbackProductAnalysis(
  file: Express.Multer.File,
  serialNumber?: string,
): AiProductAnalysis {
  const isPdf = file.buffer.subarray(0, 4).toString('ascii') === '%PDF';
  const editingTools = detectEditingToolsFromBuffer(file.buffer);
  const exifFlags: string[] = [];
  const findings: FindingItem[] = [];

  let cvScore = file.size >= 25_000 ? 74 : file.size >= 5_000 ? 60 : 42;
  let tamperScore = editingTools.length > 0 ? 62 : 18;

  if (file.size < 5_000) {
    exifFlags.push('Very small file size (<5 KB); image may be heavily compressed or unreadable.');
    findings.push({
      label: 'File Resolution & Integrity',
      status: 'fail',
      detail: `File is only ${file.size} bytes — insufficient resolution for visual inspection.`,
    });
  } else {
    findings.push({
      label: 'File Resolution & Integrity',
      status: 'pass',
      detail: `Received valid ${isPdf ? 'PDF' : 'image'} (${Math.round(file.size / 1024)} KB, SHA-256 computed).`,
    });
  }

  if (editingTools.length > 0) {
    exifFlags.push(`Editing software trace in metadata: ${editingTools.join(', ')}.`);
    findings.push({
      label: 'Metadata Forensics (Node Fallback)',
      status: 'fail',
      detail: `Editing software detected in file headers: ${editingTools.join(', ')}.`,
    });
    cvScore -= 28;
  } else {
    findings.push({
      label: 'Metadata Forensics (Node Fallback)',
      status: 'pass',
      detail: 'No editing software signatures detected in raw file headers.',
    });
  }

  findings.push({
    label: 'AI Engine Fallback Mode',
    status: 'warn',
    detail:
      'Python FastAPI CV Engine was unreachable; deterministic Node header/hash forensics completed seamlessly.',
  });

  return {
    cvScore: Math.max(0, Math.min(100, cvScore)),
    tamperScore,
    qrPayload: null,
    detectedSerial: serialNumber?.trim() || null,
    exifFlags,
    editingToolsDetected: editingTools,
    findings,
    previewBase64: bufferToDataUrl(file),
    elaHeatmapBase64: null,
    metrics: {
      fallback: true,
      sizeBytes: file.size,
      sha256Prefix: sha256(file.buffer).slice(0, 16),
    },
    isPdf,
    pageCount: 1,
    aiEngineMode: 'fallback',
  };
}

function buildFallbackCertificateAnalysis(
  file: Express.Multer.File,
  certNumber?: string,
): AiCertificateAnalysis {
  const isPdf = file.buffer.subarray(0, 4).toString('ascii') === '%PDF';
  const editingTools = detectEditingToolsFromBuffer(file.buffer);
  const rawText = extractEmbeddedStrings(file.buffer);
  const hashMatch = rawText.match(/\b[a-fA-F0-9]{64}\b/);
  const codeMatch = rawText.match(/\bTM-CERT-[A-Z0-9-]+\b/i);

  const extractedCertCode = codeMatch?.[0] ?? certNumber?.trim() ?? null;
  const extractedHash = hashMatch?.[0]?.toLowerCase() ?? null;

  const metadataFlags: string[] = [];
  const findings: FindingItem[] = [];
  let elaScore = 16;
  let trustScore = 72;

  if (editingTools.length > 0) {
    metadataFlags.push(`Editing tool signature(s): ${editingTools.join(', ')}.`);
    findings.push({
      label: 'Editing Software Metadata',
      status: 'fail',
      detail: `File headers contain editing tool trace(s): ${editingTools.join(', ')}.`,
    });
    elaScore = 68;
    trustScore = 30;
  } else {
    findings.push({
      label: 'Editing Software Metadata',
      status: 'pass',
      detail: 'No Photoshop, Canva, or PDF editor traces found in raw file headers.',
    });
  }

  findings.push({
    label: 'Fallback Header & Identifier Scan',
    status: extractedCertCode || extractedHash ? 'pass' : 'warn',
    detail: extractedCertCode
      ? `Extracted certificate code: ${extractedCertCode}.`
      : extractedHash
        ? `Extracted SHA-256 digest: ${extractedHash.slice(0, 16)}…`
        : 'No certificate ID/hash found in raw bytes (start Python AI engine for full OCR & QR decode).',
  });

  findings.push({
    label: 'AI Engine Fallback Mode',
    status: 'warn',
    detail:
      'Python FastAPI ELA Engine was unreachable; Node-side header, hash, and DB verification ran instead.',
  });

  return {
    trustScore,
    elaScore,
    tamperDetected: editingTools.length > 0,
    extractedText: '',
    qrPayload: extractedCertCode || extractedHash || null,
    extractedHash,
    extractedCertCode,
    metadataFlags,
    editingToolsDetected: editingTools,
    findings,
    previewBase64: bufferToDataUrl(file),
    maskedPreviewBase64: null,
    elaHeatmapBase64: null,
    detectedHotRegions: [],
    isPdf,
    pageCount: 1,
    aiEngineMode: 'fallback',
  };
}

function buildFallbackQrAnalysis(code: string, serialPrefixes?: string[]): AiQrSerialAnalysis {
  const cleaned = code.trim();
  const lower = cleaned.toLowerCase();
  const anomalies: string[] = [];
  const findings: FindingItem[] = [];
  let parsedPayload: Record<string, unknown> | null = null;
  let score = 70;

  if (cleaned.startsWith('{') && cleaned.endsWith('}')) {
    try {
      const obj = JSON.parse(cleaned) as Record<string, unknown>;
      if (obj && typeof obj === 'object') {
        parsedPayload = obj;
        findings.push({
          label: 'QR JSON Structure',
          status: 'pass',
          detail: 'Valid JSON QR payload parsed cleanly.',
        });
        score += 10;
      }
    } catch {
      anomalies.push('Malformed JSON payload inside QR code.');
      score -= 30;
    }
  }

  let detectedKind = 'SERIAL';
  if (/^[a-fA-F0-9]{64}$/.test(cleaned)) {
    detectedKind = 'SHA256_HASH';
    score += 10;
  } else if (/^TM-CERT-[A-Z0-9-]+$/i.test(cleaned)) {
    detectedKind = 'CERTIFICATE_ID';
    score += 8;
  } else if (/^(AP|NK|AW|SN|TM)-[A-Z0-9-]+$/i.test(cleaned)) {
    detectedKind = 'PRODUCT_SERIAL';
    score += 8;
  } else if (parsedPayload) {
    detectedKind = 'QR_JSON';
  }

  for (const token of SUSPICIOUS_TOKENS) {
    if (lower.includes(token)) {
      anomalies.push(`Suspicious counterfeit keyword/pattern detected: "${token}".`);
      score -= 40;
    }
  }

  if (/(.)\1{4,}/.test(cleaned)) {
    anomalies.push('Contains 5+ repeated consecutive characters typical of fake serials.');
    score -= 28;
  }

  if (cleaned.length < 6) {
    anomalies.push('Code length is too short (< 6 chars).');
    score -= 32;
  }

  if (anomalies.length > 0) {
    findings.push({
      label: 'Counterfeit Pattern Check',
      status: 'fail',
      detail: anomalies.join(' '),
    });
  } else {
    findings.push({
      label: 'Counterfeit Pattern Check',
      status: 'pass',
      detail: 'No spoof keywords or repeated counterfeit patterns detected.',
    });
  }

  if (serialPrefixes?.some((p) => cleaned.toUpperCase().startsWith(p.toUpperCase()))) {
    findings.push({
      label: 'Manufacturer Prefix Match',
      status: 'pass',
      detail: 'Identifier matches a recognized manufacturer serial prefix.',
    });
    score += 8;
  }

  return {
    validFormat: anomalies.length === 0 && cleaned.length >= 6,
    score: Math.max(0, Math.min(100, score)),
    detectedKind,
    parsedPayload,
    anomalies,
    findings,
    aiEngineMode: 'fallback',
  };
}

export async function checkAiEngineHealth(): Promise<AiHealthStatus> {
  const url = `${env.aiEngineUrl.replace(/\/$/, '')}/health`;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS) });
    if (!res.ok) {
      return { reachable: false, url, status: `http_${res.status}` };
    }
    const data = (await res.json()) as Record<string, unknown>;
    return {
      reachable: true,
      url,
      status: String(data.status ?? 'ok'),
      modules: (data.modules ?? data.capabilities) as Record<string, boolean> | undefined,
    };
  } catch (err) {
    return {
      reachable: false,
      url,
      status: 'offline',
      error: err instanceof Error ? err.message : 'Unreachable',
    };
  }
}

export async function analyzeProductWithAi(
  file: Express.Multer.File,
  options?: { serialNumber?: string; modelType?: string; referenceName?: string; qrSignature?: string },
): Promise<AiProductAnalysis> {
  const baseUrl = env.aiEngineUrl.replace(/\/$/, '');
  const targetUrl = `${baseUrl}/analyze/product`;

  try {
    const formData = new FormData();
    const mime = resolveMimeTypeFromFilename(file.originalname, file.mimetype);
    formData.append('file', new Blob([new Uint8Array(file.buffer)], { type: mime }), file.originalname || 'product.bin');
    if (options?.serialNumber) formData.append('serial_number', options.serialNumber);
    if (options?.modelType) formData.append('model_type', options.modelType);
    if (options?.referenceName) formData.append('reference_name', options.referenceName);
    if (options?.qrSignature) formData.append('qr_signature', options.qrSignature);

    const response = await fetch(targetUrl, {
      method: 'POST',
      body: formData,
      signal: AbortSignal.timeout(DEFAULT_TIMEOUT_MS),
    });

    if (!response.ok) {
      throw new Error(`AI Engine returned HTTP ${response.status}`);
    }

    const data = (await response.json()) as Record<string, unknown>;
    return {
      cvScore: Number(data.cvScore ?? data.trust_score ?? 65),
      tamperScore: Number(data.tamperScore ?? data.ela_tamper_score ?? 0),
      qrPayload: typeof data.qrPayload === 'string' ? data.qrPayload : null,
      detectedSerial:
        typeof data.detectedSerial === 'string'
          ? data.detectedSerial
          : typeof data.detected_serial === 'string'
            ? data.detected_serial
            : null,
      exifFlags: Array.isArray(data.exifFlags) ? data.exifFlags.map(String) : [],
      editingToolsDetected: Array.isArray(data.editing_tools_detected)
        ? data.editing_tools_detected.map(String)
        : [],
      findings: normalizeFindings(data.findings),
      previewBase64: typeof data.previewBase64 === 'string' ? data.previewBase64 : null,
      elaHeatmapBase64:
        typeof data.elaHeatmapBase64 === 'string'
          ? data.elaHeatmapBase64
          : typeof data.ela_heatmap_base64 === 'string'
            ? data.ela_heatmap_base64
            : null,
      metrics: (data.metrics as Record<string, unknown>) ?? {},
      isPdf: Boolean(data.is_pdf),
      pageCount: Number(data.page_count ?? 1),
      aiEngineMode: 'python',
      explanationEn: typeof data.explanation_en === 'string' ? data.explanation_en : undefined,
      explanationTa: typeof data.explanation_ta === 'string' ? data.explanation_ta : undefined,
    };
  } catch (err) {
    console.warn(
      `[aiEngine] Product engine unreachable (${err instanceof Error ? err.message : 'unknown'}). Using deterministic Node fallback.`,
    );
    return buildFallbackProductAnalysis(file, options?.serialNumber);
  }
}

export async function analyzeCertificateWithAi(
  file: Express.Multer.File,
  options?: { maskPii?: boolean; certNumber?: string },
): Promise<AiCertificateAnalysis> {
  const baseUrl = env.aiEngineUrl.replace(/\/$/, '');
  const targetUrl = `${baseUrl}/analyze/certificate`;

  try {
    const formData = new FormData();
    const mime = resolveMimeTypeFromFilename(file.originalname, file.mimetype);
    formData.append('file', new Blob([new Uint8Array(file.buffer)], { type: mime }), file.originalname || 'certificate.bin');
    formData.append('maskPii', options?.maskPii ? 'true' : 'false');
    if (options?.certNumber) formData.append('certNumber', options.certNumber);

    const response = await fetch(targetUrl, {
      method: 'POST',
      body: formData,
      signal: AbortSignal.timeout(DEFAULT_TIMEOUT_MS),
    });

    if (!response.ok) {
      throw new Error(`AI Engine returned HTTP ${response.status}`);
    }

    const data = (await response.json()) as Record<string, unknown>;
    return {
      trustScore: Number(data.trust_score ?? 60),
      elaScore: Number(data.elaScore ?? data.ela_tamper_score ?? 0),
      tamperDetected: Boolean(data.tamperDetected ?? data.tamper_detected),
      extractedText: typeof data.extractedText === 'string' ? data.extractedText : '',
      qrPayload:
        typeof data.qrPayload === 'string'
          ? data.qrPayload
          : typeof data.qr_payload === 'string'
            ? data.qr_payload
            : null,
      extractedHash: typeof data.extracted_hash === 'string' ? data.extracted_hash : null,
      extractedCertCode:
        typeof data.extracted_cert_code === 'string' ? data.extracted_cert_code : null,
      metadataFlags: Array.isArray(data.metadataFlags) ? data.metadataFlags.map(String) : [],
      editingToolsDetected: Array.isArray(data.editing_tools_detected)
        ? data.editing_tools_detected.map(String)
        : [],
      findings: normalizeFindings(data.findings),
      previewBase64: typeof data.previewBase64 === 'string' ? data.previewBase64 : null,
      maskedPreviewBase64:
        typeof data.masked_preview_base64 === 'string' ? data.masked_preview_base64 : null,
      elaHeatmapBase64:
        typeof data.elaHeatmapBase64 === 'string'
          ? data.elaHeatmapBase64
          : typeof data.ela_heatmap_base64 === 'string'
            ? data.ela_heatmap_base64
            : null,
      detectedHotRegions: Array.isArray(data.detected_hot_regions)
        ? (data.detected_hot_regions as Array<Record<string, unknown>>)
        : [],
      isPdf: Boolean(data.is_pdf),
      pageCount: Number(data.page_count ?? 1),
      aiEngineMode: 'python',
      explanationEn: typeof data.explanation_en === 'string' ? data.explanation_en : undefined,
      explanationTa: typeof data.explanation_ta === 'string' ? data.explanation_ta : undefined,
    };
  } catch (err) {
    console.warn(
      `[aiEngine] Certificate engine unreachable (${err instanceof Error ? err.message : 'unknown'}). Using deterministic Node fallback.`,
    );
    return buildFallbackCertificateAnalysis(file, options?.certNumber);
  }
}

export async function analyzeQrSerialWithAi(
  code: string,
  type?: string,
  serialPrefixes?: string[],
): Promise<AiQrSerialAnalysis> {
  const baseUrl = env.aiEngineUrl.replace(/\/$/, '');
  const targetUrl = `${baseUrl}/analyze/qr-serial`;

  try {
    const response = await fetch(targetUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, type: type ?? 'AUTO', serialPrefixes }),
      signal: AbortSignal.timeout(8_000),
    });
    if (!response.ok) {
      throw new Error(`AI Engine returned HTTP ${response.status}`);
    }
    const data = (await response.json()) as Record<string, unknown>;
    return {
      validFormat: Boolean(data.validFormat),
      score: Number(data.score ?? 50),
      detectedKind: String(data.detectedKind ?? 'SERIAL'),
      parsedPayload: (data.parsedPayload as Record<string, unknown> | null) ?? null,
      anomalies: Array.isArray(data.anomalies) ? data.anomalies.map(String) : [],
      findings: normalizeFindings(data.findings),
      aiEngineMode: 'python',
    };
  } catch {
    return buildFallbackQrAnalysis(code, serialPrefixes);
  }
}

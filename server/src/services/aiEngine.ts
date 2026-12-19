import { env } from '../config/env';
import { resolveMimeTypeFromFilename } from '../lib/upload';

export class AiEngineUnavailableError extends Error {
  public readonly code = 'AI_ENGINE_OFFLINE';
  public readonly targetUrl: string;
  public readonly statusCode = 503;
  public readonly hint: string;

  constructor(targetUrl: string, detail: string) {
    super(detail);
    this.name = 'AiEngineUnavailableError';
    this.targetUrl = targetUrl;
    this.hint =
      'Start the Python AI Engine microservice (`npm run dev:ai` or `uvicorn app.main:app --port 8000` in /ai-engine) and verify AI_ENGINE_URL in server/.env.';
  }
}

export interface AiProductAnalysis {
  trustScore?: number;
  trust_score?: number;
  visual_authenticity_score?: number;
  geometry_match_score?: number;
  quality_score?: number;
  color_edge_score?: number;
  score?: number;
  findings?: string[];
  risk_signals?: string[];
  micro_detail_checks?: Array<Record<string, unknown>>;
  anomaly_regions?: Array<Record<string, unknown>>;
  ela_tamper_score?: number;
  is_pdf?: boolean;
  page_count?: number;
  previewBase64?: string | null;
  elaHeatmapBase64?: string | null;
  ela_heatmap_base64?: string | null;
  metadata?: Record<string, unknown>;
  metrics?: Record<string, unknown>;
  detectedSerial?: string | null;
  detected_serial?: string | null;
  qr_codes?: Array<{ data: string; symbol_type?: string }>;
  explanationEn?: string;
  explanationTa?: string;
  explanation_en?: string;
  explanation_ta?: string;
  [key: string]: unknown;
}

export interface AiCertificateAnalysis {
  trustScore?: number;
  trust_score?: number;
  score?: number;
  findings?: string[];
  risk_signals?: string[];
  tamperDetected?: boolean;
  tamper_detected?: boolean;
  elaScore?: number;
  ela_score?: number;
  ela_tamper_score?: number;
  is_pdf?: boolean;
  page_count?: number;
  previewBase64?: string | null;
  elaHeatmapBase64?: string | null;
  ela_heatmap_base64?: string | null;
  detected_hot_regions?: Array<Record<string, unknown>>;
  masked_preview_base64?: string | null;
  privacy_mask_applied?: boolean;
  pii_mask_details?: Record<string, unknown> | null;
  ocrText?: string;
  ocr_text?: string;
  qrPayload?: string | null;
  qr_payload?: string | null;
  extractedHash?: string | null;
  extracted_hash?: string | null;
  extractedCertCode?: string | null;
  extracted_cert_code?: string | null;
  qrCodes?: Array<{ data: string; symbol_type?: string }>;
  qr_codes?: Array<{ data: string; symbol_type?: string }>;
  metadata?: Record<string, unknown>;
  explanationEn?: string;
  explanationTa?: string;
  explanation_en?: string;
  explanation_ta?: string;
  [key: string]: unknown;
}

const DEFAULT_TIMEOUT_MS = 30_000;

async function postFileToAiEngine<T>(
  endpointPath: string,
  file: Express.Multer.File,
  extraFields?: Record<string, string>,
): Promise<T> {
  const baseUrl = env.aiEngineUrl.replace(/\/$/, '');
  const targetUrl = `${baseUrl}${endpointPath}`;

  const formData = new FormData();
  const normalizedMime = resolveMimeTypeFromFilename(file.originalname, file.mimetype);
  const blob = new Blob([new Uint8Array(file.buffer)], {
    type: normalizedMime,
  });
  formData.append('file', blob, file.originalname || 'upload.bin');

  if (extraFields) {
    for (const [key, value] of Object.entries(extraFields)) {
      formData.append(key, value);
    }
  }

  let response: Response;
  try {
    response = await fetch(targetUrl, {
      method: 'POST',
      body: formData,
      signal: AbortSignal.timeout(DEFAULT_TIMEOUT_MS),
    });
  } catch (error) {
    const reason =
      error instanceof Error
        ? error.name === 'TimeoutError'
          ? `AI Engine request timed out after ${DEFAULT_TIMEOUT_MS / 1000}s.`
          : error.message
        : 'Unable to reach AI Engine.';
    throw new AiEngineUnavailableError(
      targetUrl,
      `Python AI Engine at ${targetUrl} is unreachable: ${reason}`,
    );
  }

  if (!response.ok) {
    let bodySnippet = '';
    try {
      bodySnippet = (await response.text()).slice(0, 300);
    } catch {
      bodySnippet = '';
    }
    throw new AiEngineUnavailableError(
      targetUrl,
      `Python AI Engine returned HTTP ${response.status} from ${targetUrl}${
        bodySnippet ? `: ${bodySnippet}` : ''
      }`,
    );
  }

  try {
    return (await response.json()) as T;
  } catch {
    throw new AiEngineUnavailableError(
      targetUrl,
      `Python AI Engine returned an invalid JSON payload from ${targetUrl}.`,
    );
  }
}

export async function analyzeProductWithAi(
  file: Express.Multer.File,
  options?: { serialNumber?: string; modelType?: string },
): Promise<AiProductAnalysis> {
  const extras: Record<string, string> = {};
  if (options?.serialNumber) extras.serial_number = options.serialNumber;
  if (options?.modelType) extras.model_type = options.modelType;

  return postFileToAiEngine<AiProductAnalysis>('/analyze-product', file, extras);
}

export async function analyzeCertificateWithAi(
  file: Express.Multer.File,
  options?: { privacyMask?: boolean },
): Promise<AiCertificateAnalysis> {
  const extras: Record<string, string> = {
    privacy_mask: options?.privacyMask ? 'true' : 'false',
  };

  return postFileToAiEngine<AiCertificateAnalysis>('/analyze-certificate', file, extras);
}

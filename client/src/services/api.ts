import axios from 'axios';
import type { ViewerHotspot } from '../components/Viewer3D';

const RAW_API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:4000')
  .trim()
  .replace(/\/$/, '');
export const API_BASE_URL = /\/api(\/v\d+)?$/i.test(RAW_API_URL)
  ? RAW_API_URL
  : `${RAW_API_URL}/api`;

export const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 35_000,
  headers: {
    'Content-Type': 'application/json',
  },
});

export type VerificationStatus =
  | 'VERIFIED'
  | 'SUSPICIOUS'
  | 'HIGH_RISK'
  | 'UNABLE_TO_VERIFY';

export interface HealthResponse {
  status: string;
  service: string;
  timestamp: string;
}

export interface ProductRecord {
  id: string;
  brand: string;
  modelName: string;
  category: string;
  serialNumber: string;
  mrpInr: number;
  modelType: string;
  model3dUrl: string | null;
  hotspotsJson: ViewerHotspot[];
  referenceNotes: string | null;
  createdAt: string;
}

export interface VerificationLogRecord {
  id: string;
  type: 'PRODUCT' | 'CERTIFICATE' | 'LINK';
  inputName: string;
  trustScore: number;
  status: VerificationStatus;
  findingsJson: string[];
  elaHeatmapBase64: string | null;
  metadataJson: Record<string, unknown> | null;
  aiExplanationEn: string;
  aiExplanationTa: string;
  createdAt: string;
}

export interface LinkScanAnalysis {
  normalizedUrl: string;
  domain: string;
  isHttps: boolean;
  isTrustedDomain: boolean;
  discountPercent: number | null;
  trustScore: number;
  status: VerificationStatus;
  findings: string[];
  redFlags: string[];
}

export interface VerifyLinkRequest {
  url: string;
  listedPriceInr?: number;
  mrpInr?: number;
  sellerName?: string;
  productId?: string;
}

export interface VerifyLinkResponse {
  report: VerificationLogRecord;
  analysis: LinkScanAnalysis;
}

export interface VerifyProductResponse {
  scanId: string;
  report: VerificationLogRecord;
  matchedProduct: ProductRecord | null;
  aiResult: Record<string, unknown> & {
    previewBase64?: string | null;
    is_pdf?: boolean;
    page_count?: number;
  };
}

export interface VerifyModel3dResponse {
  scanId: string;
  report: VerificationLogRecord;
  matchedProduct: ProductRecord | null;
  audit: {
    format: string;
    fileName: string;
    sizeBytes: number;
    sha256Hash: string;
    integrityStatus: 'PASS' | 'WARNING' | 'FAILED';
    vertices: number;
    triangles: number;
    meshes: number;
    textures: number;
    hasNormals: boolean;
    boundingBox: { width: number; height: number; depth: number } | null;
    dimensionsLabel: string;
    trustScore: number;
    status: VerificationStatus;
    findings: string[];
    explanationEn: string;
    explanationTa: string;
  };
}

export interface CertificateRecord {
  id: string;
  certCode: string;
  holderName: string;
  issuerName: string;
  courseOrTitle: string;
  issueDate: string;
  sha256Hash: string;
  createdAt: string;
}

export interface IssueCertificateRequest {
  certCode: string;
  holderName: string;
  issuerName: string;
  courseOrTitle: string;
  issueDate: string;
}

export interface IssueCertificateResponse {
  certificate: CertificateRecord;
  sha256Hash: string;
  qrCodeDataUrl: string;
  printableHtml: string;
}

export interface CertificateAiMetadata {
  format?: string;
  width?: number;
  height?: number;
  software_tags?: string[];
  exif_tags?: Record<string, string>;
  present_camera_headers?: string[];
  editing_tools_detected?: string[];
  missing_camera_headers?: boolean;
  flags?: string[];
  metadata_risk_score?: number;
}

export interface CertificateAiResult {
  filename?: string;
  file_hash_sha256?: string;
  trust_score?: number;
  ela_tamper_score?: number;
  tamper_detected?: boolean;
  is_pdf?: boolean;
  page_count?: number;
  previewBase64?: string | null;
  ela_heatmap_base64?: string | null;
  detected_hot_regions?: Array<{
    x: number;
    y: number;
    width: number;
    height: number;
    intensity?: number;
    area_ratio?: number;
  }>;
  metadata?: CertificateAiMetadata;
  qr_codes?: Array<{ data: string; symbol_type?: string; detector?: string }>;
  qr_payload?: string | null;
  extracted_hash?: string | null;
  extracted_cert_code?: string | null;
  ocr_available?: boolean;
  ocr_text?: string;
  ocr_summary?: {
    detected_cert_codes?: string[];
    detected_hashes?: string[];
    holder_name_hint?: string | null;
    error?: string | null;
  };
  privacy_mask_applied?: boolean;
  masked_preview_base64?: string | null;
  pii_mask_details?: {
    regions_masked_count?: number;
    ocr_pii_detected?: boolean;
    note?: string;
  } | null;
  findings?: string[];
  risk_signals?: string[];
  explanation_en?: string;
  explanation_ta?: string;
}

export interface VerifyCertificateResponse {
  report: VerificationLogRecord;
  matchedCertificate: CertificateRecord | null;
  aiResult: CertificateAiResult;
}

export interface BulkCertificateResponse {
  count: number;
  results: VerifyCertificateResponse[];
}

export interface CreateProductRequest {
  brand: string;
  modelName: string;
  category: string;
  serialNumber: string;
  mrpInr: number;
  modelType: string;
  model3dUrl?: string | null;
  hotspotsJson: ViewerHotspot[];
  referenceNotes?: string | null;
}

export interface DigitalPassportRecord {
  id: string;
  passportHash: string;
  verificationLogId: string;
  productName: string;
  serialNumber: string;
  ownerName: string;
  issuedAt: string;
  isActive: boolean;
  verificationLog?: VerificationLogRecord;
}

export interface VerificationLogDetail extends VerificationLogRecord {
  passports?: DigitalPassportRecord[];
}

export interface CreatePassportRequest {
  verificationLogId: string;
  productName: string;
  serialNumber: string;
  ownerName: string;
}

export interface PassportResponse {
  passport: DigitalPassportRecord;
  qrCodeDataUrl: string;
}

export interface ApiDiagnosticError {
  message: string;
  code?: string;
  hint?: string;
  targetUrl?: string;
  statusCode?: number;
}

export function extractApiError(error: unknown): ApiDiagnosticError {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as
      | { error?: string; detail?: string; code?: string; hint?: string; targetUrl?: string }
      | undefined;
    return {
      message:
        data?.detail ??
        data?.error ??
        error.message ??
        'Request failed. Verify the backend server is running.',
      code: data?.code ?? error.code,
      hint: data?.hint,
      targetUrl: data?.targetUrl,
      statusCode: error.response?.status,
    };
  }
  return {
    message: error instanceof Error ? error.message : 'Unexpected error occurred.',
  };
}

export async function checkServerHealth(): Promise<HealthResponse> {
  const response = await api.get<HealthResponse>('/health');
  return response.data;
}

export async function fetchProducts(): Promise<ProductRecord[]> {
  const response = await api.get<{ products: ProductRecord[]; count: number }>('/products');
  return response.data.products;
}

export async function verifyProductLink(payload: VerifyLinkRequest): Promise<VerifyLinkResponse> {
  const response = await api.post<VerifyLinkResponse>('/verify/link', payload);
  return response.data;
}

export async function verifyProductImage(formData: FormData): Promise<VerifyProductResponse> {
  const response = await api.post<VerifyProductResponse>('/verify/product', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return response.data;
}

export async function verifyModel3dFile(formData: FormData): Promise<VerifyModel3dResponse> {
  const response = await api.post<VerifyModel3dResponse>('/verify/model3d', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 90_000,
  });
  return response.data;
}

export async function createProduct(payload: CreateProductRequest): Promise<ProductRecord> {
  const response = await api.post<{ product: ProductRecord }>('/products', payload);
  return response.data.product;
}

export async function fetchCertificates(): Promise<CertificateRecord[]> {
  const response = await api.get<{ certificates: CertificateRecord[]; count: number }>(
    '/certificates',
  );
  return response.data.certificates;
}

export async function issueCertificate(
  payload: IssueCertificateRequest,
): Promise<IssueCertificateResponse> {
  const response = await api.post<IssueCertificateResponse>('/certificates/issue', payload);
  return response.data;
}

export async function verifyCertificateFile(
  formData: FormData,
): Promise<VerifyCertificateResponse> {
  const response = await api.post<VerifyCertificateResponse>('/verify/certificate', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return response.data;
}

export async function verifyCertificatesBulk(
  formData: FormData,
): Promise<BulkCertificateResponse> {
  const response = await api.post<BulkCertificateResponse>('/verify/certificate-bulk', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 90_000,
  });
  return response.data;
}

export async function fetchReports(): Promise<VerificationLogDetail[]> {
  const response = await api.get<{ reports: VerificationLogDetail[]; count: number }>('/reports');
  return response.data.reports;
}

export async function fetchReportById(id: string): Promise<VerificationLogDetail> {
  const response = await api.get<{ report: VerificationLogDetail }>(
    `/reports/${encodeURIComponent(id)}`,
  );
  return response.data.report;
}

export async function fetchPassports(): Promise<DigitalPassportRecord[]> {
  const response = await api.get<{ passports: DigitalPassportRecord[]; count: number }>(
    '/passport',
  );
  return response.data.passports;
}

export async function createPassport(payload: CreatePassportRequest): Promise<PassportResponse> {
  const response = await api.post<PassportResponse>('/passport/create', payload);
  return response.data;
}

export async function fetchPassportByHash(hash: string): Promise<PassportResponse> {
  const response = await api.get<PassportResponse>(`/passport/${encodeURIComponent(hash)}`);
  return response.data;
}

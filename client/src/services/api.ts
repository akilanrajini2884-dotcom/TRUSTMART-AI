import axios from 'axios';
import type { ViewerHotspot } from '../components/Viewer3D';
import { API_BASE_URL, remoteApi, withRemoteFallback } from '../lib/apiClient';
import {
  localCreatePassport,
  localGetPassport,
  localGetReport,
  localListCertificates,
  localListPassports,
  localListProducts,
  localListReports,
  localVerifyCertificate,
  localVerifyCertificatesBulk,
  localVerifyLink,
  localVerifyModel3d,
  localVerifyProductImage,
} from '../lib/localEngine';

export { API_BASE_URL };

export const api = remoteApi;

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
      message: data?.detail ?? data?.error ?? error.message ?? 'Unable to complete verification.',
      code: data?.code ?? error.code,
      hint: data?.hint,
      targetUrl: data?.targetUrl,
      statusCode: error.response?.status,
    };
  }
  return {
    message: error instanceof Error ? error.message : 'Unable to complete verification.',
  };
}

export async function checkServerHealth(): Promise<HealthResponse> {
  return {
    status: 'ok',
    service: 'trustmark-local-engine',
    timestamp: new Date().toISOString(),
  };
}

export async function fetchProducts(): Promise<ProductRecord[]> {
  return withRemoteFallback(
    async () => {
      const response = await remoteApi.get<{ products: ProductRecord[]; count: number }>('/products');
      return response.data.products;
    },
    localListProducts,
  );
}

export async function verifyProductLink(payload: VerifyLinkRequest): Promise<VerifyLinkResponse> {
  return withRemoteFallback(
    async () => {
      const response = await remoteApi.post<VerifyLinkResponse>('/verify/link', payload);
      return response.data;
    },
    () => localVerifyLink(payload),
  );
}

export async function verifyProductImage(formData: FormData): Promise<VerifyProductResponse> {
  return withRemoteFallback(
    async () => {
      const response = await remoteApi.post<VerifyProductResponse>('/verify/product', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      return response.data;
    },
    () => localVerifyProductImage(formData),
  );
}

export async function verifyModel3dFile(formData: FormData): Promise<VerifyModel3dResponse> {
  return withRemoteFallback(
    async () => {
      const response = await remoteApi.post<VerifyModel3dResponse>('/verify/model3d', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      return response.data;
    },
    () => localVerifyModel3d(formData),
  );
}

export async function createProduct(payload: CreateProductRequest): Promise<ProductRecord> {
  return withRemoteFallback(
    async () => {
      const response = await remoteApi.post<{ product: ProductRecord }>('/products', payload);
      return response.data.product;
    },
    async () => ({
      id: `prod-${Date.now().toString(36)}`,
      brand: payload.brand,
      modelName: payload.modelName,
      category: payload.category,
      serialNumber: payload.serialNumber,
      mrpInr: payload.mrpInr,
      modelType: payload.modelType,
      model3dUrl: payload.model3dUrl ?? null,
      hotspotsJson: payload.hotspotsJson,
      referenceNotes: payload.referenceNotes ?? null,
      createdAt: new Date().toISOString(),
    }),
  );
}

export async function fetchCertificates(): Promise<CertificateRecord[]> {
  return withRemoteFallback(
    async () => {
      const response = await remoteApi.get<{ certificates: CertificateRecord[]; count: number }>(
        '/certificates',
      );
      return response.data.certificates;
    },
    localListCertificates,
  );
}

export async function issueCertificate(
  payload: IssueCertificateRequest,
): Promise<IssueCertificateResponse> {
  const response = await remoteApi.post<IssueCertificateResponse>('/certificates/issue', payload);
  return response.data;
}

export async function verifyCertificateFile(
  formData: FormData,
): Promise<VerifyCertificateResponse> {
  return withRemoteFallback(
    async () => {
      const response = await remoteApi.post<VerifyCertificateResponse>('/verify/certificate', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      return response.data;
    },
    () => localVerifyCertificate(formData),
  );
}

export async function verifyCertificatesBulk(
  formData: FormData,
): Promise<BulkCertificateResponse> {
  return withRemoteFallback(
    async () => {
      const response = await remoteApi.post<BulkCertificateResponse>(
        '/verify/certificate-bulk',
        formData,
        { headers: { 'Content-Type': 'multipart/form-data' } },
      );
      return response.data;
    },
    () => localVerifyCertificatesBulk(formData),
  );
}

export async function fetchReports(): Promise<VerificationLogDetail[]> {
  return withRemoteFallback(
    async () => {
      const response = await remoteApi.get<{ reports: VerificationLogDetail[]; count: number }>('/reports');
      return response.data.reports;
    },
    localListReports,
  );
}

export async function fetchReportById(id: string): Promise<VerificationLogDetail> {
  return withRemoteFallback(
    async () => {
      const response = await remoteApi.get<{ report: VerificationLogDetail }>(
        `/reports/${encodeURIComponent(id)}`,
      );
      return response.data.report;
    },
    () => localGetReport(id),
  );
}

export async function fetchPassports(): Promise<DigitalPassportRecord[]> {
  return withRemoteFallback(
    async () => {
      const response = await remoteApi.get<{ passports: DigitalPassportRecord[]; count: number }>(
        '/passport',
      );
      return response.data.passports;
    },
    localListPassports,
  );
}

export async function createPassport(payload: CreatePassportRequest): Promise<PassportResponse> {
  return withRemoteFallback(
    async () => {
      const response = await remoteApi.post<PassportResponse>('/passport/create', payload);
      return response.data;
    },
    () => localCreatePassport(payload),
  );
}

export async function fetchPassportByHash(hash: string): Promise<PassportResponse> {
  return withRemoteFallback(
    async () => {
      const response = await remoteApi.get<PassportResponse>(`/passport/${encodeURIComponent(hash)}`);
      return response.data;
    },
    () => localGetPassport(hash),
  );
}

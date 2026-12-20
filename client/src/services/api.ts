import axios from 'axios';
import {
  API_BASE_URL,
  API_ORIGIN,
  WS_BASE_URL,
  hasRemoteBackend,
  remoteApi,
  withRemoteFallback,
} from '../lib/apiClient';
import {
  SEEDED_CERTIFICATES,
  SEEDED_PRODUCTS,
  getLocalPassport,
  getLocalReport,
  getLocalStats,
  listLocalPassports,
  listLocalReports,
  saveLocalPassport,
  saveLocalReport,
} from '../lib/localDb';
import {
  localCreatePassport,
  localVerifyCertificate,
  localVerifyProductImage,
  localVerifyQrSerial,
  localVerifyWebsiteLink,
} from '../lib/localEngine';
import type { LinkAuditInput, LinkAuditResult } from '../lib/linkAuditor';

export { API_BASE_URL, API_ORIGIN, WS_BASE_URL };
export const api = remoteApi;

export type VerificationStatus =
  | 'VERIFIED'
  | 'SUSPICIOUS'
  | 'HIGH_RISK'
  | 'UNABLE_TO_VERIFY';

export type VerificationType = 'PRODUCT' | 'CERTIFICATE' | 'QR_SERIAL' | 'LINK';

export interface VerifyWebsiteLinkResponse {
  report: VerificationLogRecord;
  audit: LinkAuditResult;
  passport: DigitalPassportRecord | null;
}

export type FindingStatus = 'pass' | 'warn' | 'fail';

export interface FindingItem {
  label: string;
  status: FindingStatus;
  detail: string;
}

export interface HealthResponse {
  status: string;
  service: string;
  timestamp: string;
  database: { connected: boolean; error?: string };
  aiEngine: {
    reachable: boolean;
    url: string;
    status: string;
    modules?: Record<string, boolean>;
    error?: string;
  };
}

export interface DashboardStats {
  totalScans: number;
  verifiedCount: number;
  suspiciousCount: number;
  highRiskCount: number;
  unableToVerifyCount: number;
  tamperChecks: number;
  avgTrustScore: number;
  totalProducts: number;
  totalCertificates: number;
  totalPassports: number;
}

export interface ProductSpecs {
  modelType?: string;
  sampleSerial?: string;
  referenceNotes?: string;
  hotspots?: Array<{
    id: string;
    label: string;
    position: [number, number, number];
    checkTip: string;
  }>;
  [key: string]: unknown;
}

export interface TrustedProductRecord {
  id: string;
  sku: string;
  name: string;
  brand: string;
  category: string;
  serialPrefix: string;
  qrSignature: string;
  referenceImageUrl: string | null;
  referenceHash: string;
  mrp: number;
  specs: ProductSpecs;
  createdAt: string;
}

export interface TrustedCertificateRecord {
  id: string;
  certNumber: string;
  qrHash: string;
  holderName: string;
  issuerName: string;
  courseOrTitle: string;
  issueDate: string;
  expiryDate: string | null;
  status: 'ACTIVE' | 'REVOKED' | 'EXPIRED' | string;
  sha256Hash: string;
  createdAt: string;
}

export interface DigitalPassportRecord {
  id: string;
  passportHash: string;
  reportId: string;
  itemName: string;
  brandOrIssuer: string;
  trustScore: number;
  verifiedAt: string;
  report?: VerificationLogRecord;
}

export interface VerificationLogRecord {
  id: string;
  type: VerificationType;
  inputName: string;
  inputHash: string;
  trustScore: number;
  status: VerificationStatus;
  tamperScore: number;
  qrValid: boolean | null;
  matchedRecordId: string | null;
  findings: FindingItem[];
  reasons: string[];
  suggestions: string[];
  explanationEn: string;
  explanationTa: string;
  elaHeatmapBase64: string | null;
  previewBase64: string | null;
  metadataJson: Record<string, unknown> | null;
  createdAt: string;
  passports?: DigitalPassportRecord[];
}

export interface VerifyProductResponse {
  scanId: string;
  report: VerificationLogRecord;
  matchedProduct: TrustedProductRecord | null;
  passport: DigitalPassportRecord | null;
  aiResult: {
    cvScore: number;
    tamperScore: number;
    qrPayload: string | null;
    exifFlags: string[];
    editingToolsDetected: string[];
    previewBase64: string | null;
    elaHeatmapBase64: string | null;
    metrics: Record<string, unknown>;
    aiEngineMode: 'python' | 'fallback';
  };
}

export interface VerifyCertificateResponse {
  scanId: string;
  report: VerificationLogRecord;
  matchedCertificate: TrustedCertificateRecord | null;
  passport: DigitalPassportRecord | null;
  aiResult: {
    trustScore: number;
    elaScore: number;
    tamperDetected: boolean;
    extractedText: string;
    qrPayload: string | null;
    metadataFlags: string[];
    editingToolsDetected: string[];
    previewBase64: string | null;
    maskedPreviewBase64: string | null;
    elaHeatmapBase64: string | null;
    aiEngineMode: 'python' | 'fallback';
  };
}

export interface VerifyQrSerialResponse {
  scanId: string;
  report: VerificationLogRecord;
  matchedProduct: TrustedProductRecord | null;
  matchedCertificate: TrustedCertificateRecord | null;
  passport: DigitalPassportRecord | null;
}

export interface PassportResponse {
  passport: DigitalPassportRecord;
  qrCodeDataUrl: string;
}

export interface ApiDiagnosticError {
  message: string;
  code?: string;
  statusCode?: number;
}

export interface LocalProgressCallback {
  (event: {
    scanId: string;
    stageIndex: number;
    totalStages: number;
    stage: string;
    status: 'in_progress' | 'completed';
    progress: number;
    message: string;
    timestamp: string;
  }): void;
}

export function extractApiError(error: unknown): ApiDiagnosticError {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as { error?: string; detail?: string; code?: string } | undefined;
    return {
      message: data?.detail ?? data?.error ?? error.message ?? 'Request failed.',
      code: data?.code ?? error.code,
      statusCode: error.response?.status,
    };
  }
  return {
    message: error instanceof Error ? error.message : 'Unable to complete verification.',
  };
}

export async function fetchHealth(): Promise<HealthResponse> {
  return withRemoteFallback(
    async () => {
      const res = await remoteApi.get<HealthResponse>('/health', { timeout: 2500 });
      return res.data;
    },
    async () => ({
      status: 'ok',
      service: 'trustmark-local-browser-engine',
      timestamp: new Date().toISOString(),
      database: { connected: true },
      aiEngine: {
        reachable: true,
        url: 'browser://canvas-ela',
        status: 'local',
      },
    }),
  );
}

export async function fetchStats(): Promise<DashboardStats> {
  return withRemoteFallback(
    async () => {
      const res = await remoteApi.get<DashboardStats>('/stats', { timeout: 3000 });
      return res.data;
    },
    getLocalStats,
  );
}

export async function fetchProducts(): Promise<TrustedProductRecord[]> {
  return withRemoteFallback(
    async () => {
      const res = await remoteApi.get<{ products: TrustedProductRecord[]; count: number }>('/products', {
        timeout: 3000,
      });
      return res.data.products;
    },
    async () => SEEDED_PRODUCTS,
  );
}

export async function fetchCertificates(): Promise<TrustedCertificateRecord[]> {
  return withRemoteFallback(
    async () => {
      const res = await remoteApi.get<{ certificates: TrustedCertificateRecord[]; count: number }>(
        '/certificates',
        { timeout: 3000 },
      );
      return res.data.certificates;
    },
    async () => SEEDED_CERTIFICATES,
  );
}

export async function verifyWebsiteLink(
  payload: LinkAuditInput,
): Promise<VerifyWebsiteLinkResponse> {
  return withRemoteFallback(
    async () => {
      const res = await remoteApi.post<VerifyWebsiteLinkResponse>('/verify/link', payload);
      await saveLocalReport(res.data.report);
      return res.data;
    },
    () => localVerifyWebsiteLink(payload),
  );
}

export async function verifyProductImage(
  formData: FormData,
  onProgress?: LocalProgressCallback,
): Promise<VerifyProductResponse> {
  // Always compute real in-browser MobileNet + 3D/photo inspection first so zero static fallback
  // overrides can ever occur when Python :8000 is offline!
  const localResult = await localVerifyProductImage(formData, onProgress);

  if (hasRemoteBackend()) {
    try {
      formData.append('clientReportJson', JSON.stringify(localResult.report));
      const res = await remoteApi.post<VerifyProductResponse>('/verify/product', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      await saveLocalReport(res.data.report);
      if (res.data.passport) await saveLocalPassport(res.data.passport);
      return res.data;
    } catch {
      return localResult;
    }
  }
  return localResult;
}

export async function verifyCertificateFile(
  formData: FormData,
  onProgress?: LocalProgressCallback,
): Promise<VerifyCertificateResponse> {
  // Always run strict in-browser Gatekeeper + OCR + 8x8 ELA first, then sync to /server if live
  const localResult = await localVerifyCertificate(formData, onProgress);

  if (hasRemoteBackend()) {
    try {
      formData.append('clientReportJson', JSON.stringify(localResult.report));
      const res = await remoteApi.post<VerifyCertificateResponse>('/verify/certificate', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      await saveLocalReport(res.data.report);
      if (res.data.passport) await saveLocalPassport(res.data.passport);
      return res.data;
    } catch {
      return localResult;
    }
  }
  return localResult;
}

export async function verifyQrSerial(payload: {
  code: string;
  type?: 'AUTO' | 'PRODUCT' | 'CERTIFICATE';
  scanId?: string;
  socketId?: string;
}): Promise<VerifyQrSerialResponse> {
  return withRemoteFallback(
    async () => {
      const res = await remoteApi.post<VerifyQrSerialResponse>('/verify/qr-serial', payload);
      await saveLocalReport(res.data.report);
      if (res.data.passport) await saveLocalPassport(res.data.passport);
      return res.data;
    },
    () => localVerifyQrSerial(payload),
  );
}

export async function fetchReports(params?: {
  type?: string;
  search?: string;
}): Promise<VerificationLogRecord[]> {
  return withRemoteFallback(
    async () => {
      const res = await remoteApi.get<{ reports: VerificationLogRecord[]; count: number }>(
        '/reports',
        {
          params: {
            ...(params?.type && params.type !== 'ALL' ? { type: params.type } : {}),
            ...(params?.search?.trim() ? { search: params.search.trim() } : {}),
          },
          timeout: 3500,
        },
      );
      return res.data.reports;
    },
    () => listLocalReports(params),
  );
}

export async function fetchReportById(id: string): Promise<VerificationLogRecord> {
  const cleanId = id.trim();
  // Always resolve exact local IndexedDB record first when available (zero stale reuse!)
  const localHit = await getLocalReport(cleanId);
  if (localHit && cleanId !== 'latest' && cleanId !== 'demo') {
    return localHit;
  }

  if (hasRemoteBackend()) {
    try {
      const res = await remoteApi.get<{ report: VerificationLogRecord }>(
        `/reports/${encodeURIComponent(cleanId)}`,
        { timeout: 3500 },
      );
      if (res.data.report) {
        return res.data.report;
      }
    } catch {
      // Fall through to IndexedDB
    }
  }

  if (localHit) {
    return localHit;
  }
  throw new Error(`Verification report "${cleanId}" not found.`);
}

export async function downloadReportPdfBlob(id: string): Promise<Blob> {
  if (!hasRemoteBackend()) {
    throw new Error('Use client-side jsPDF generator');
  }
  const res = await remoteApi.get<Blob>(`/reports/${encodeURIComponent(id)}/pdf`, {
    responseType: 'blob',
    timeout: 8000,
  });
  return res.data;
}

export async function fetchPassports(): Promise<DigitalPassportRecord[]> {
  return withRemoteFallback(
    async () => {
      const res = await remoteApi.get<{ passports: DigitalPassportRecord[]; count: number }>(
        '/passports',
        { timeout: 3000 },
      );
      return res.data.passports;
    },
    listLocalPassports,
  );
}

export async function fetchPassportByHash(hash: string): Promise<PassportResponse> {
  const clean = hash.trim();
  if (hasRemoteBackend()) {
    try {
      const res = await remoteApi.get<PassportResponse>(`/passport/${encodeURIComponent(clean)}`, {
        timeout: 3000,
      });
      return res.data;
    } catch {
      // Fall back to IndexedDB
    }
  }
  const local = await getLocalPassport(clean);
  if (!local) {
    throw new Error(`Digital passport "${clean}" not found.`);
  }
  return { passport: local, qrCodeDataUrl: '' };
}

export async function createPassport(payload: {
  reportId: string;
  itemName: string;
  brandOrIssuer: string;
  trustScore?: number;
}): Promise<PassportResponse> {
  return withRemoteFallback(
    async () => {
      const res = await remoteApi.post<PassportResponse>('/passport/create', payload);
      await saveLocalPassport(res.data.passport);
      return res.data;
    },
    async () => {
      const passport = await localCreatePassport(payload);
      return { passport, qrCodeDataUrl: '' };
    },
  );
}

export type VerificationType = 'PRODUCT' | 'CERTIFICATE' | 'QR_SERIAL' | 'LINK';

export type VerificationStatus =
  | 'VERIFIED'
  | 'SUSPICIOUS'
  | 'HIGH_RISK'
  | 'UNABLE_TO_VERIFY';

export type FindingStatus = 'pass' | 'warn' | 'fail';

export interface FindingItem {
  label: string;
  status: FindingStatus;
  detail: string;
}

export interface ProductHotspot {
  id: string;
  label: string;
  position: [number, number, number];
  checkTip: string;
}

export interface ProductSpecs {
  modelType?: string;
  sampleSerial?: string;
  referenceNotes?: string;
  hotspots?: ProductHotspot[];
  [key: string]: unknown;
}

/**
 * Strict 4-outcome classification:
 * - VERIFIED: 80–100%
 * - SUSPICIOUS: 50–79%
 * - HIGH_RISK: 0–49%
 * - UNABLE_TO_VERIFY: applied explicitly when input lacks sufficient verifiable data
 */
export function deriveStatusFromScore(score: number): VerificationStatus {
  if (score >= 80) return 'VERIFIED';
  if (score >= 50) return 'SUSPICIOUS';
  return 'HIGH_RISK';
}

export function clampScore(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

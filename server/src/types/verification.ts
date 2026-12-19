export type VerificationType = 'PRODUCT' | 'CERTIFICATE' | 'LINK';

export type VerificationStatus =
  | 'VERIFIED'
  | 'SUSPICIOUS'
  | 'HIGH_RISK'
  | 'UNABLE_TO_VERIFY';

export interface ProductHotspot {
  id: string;
  label: string;
  position: [number, number, number];
  checkTip: string;
}

export function deriveStatusFromScore(score: number): VerificationStatus {
  if (score >= 75) return 'VERIFIED';
  if (score >= 45) return 'SUSPICIOUS';
  return 'HIGH_RISK';
}

export function clampScore(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

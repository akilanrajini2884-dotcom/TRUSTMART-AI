import type {
  DigitalPassport,
  TrustedCertificate,
  TrustedProduct,
  VerificationLog,
} from '@prisma/client';
import type { FindingItem, ProductSpecs } from '../types/verification';

export function parseJsonSafe<T>(value: unknown, fallback: T): T {
  if (value === null || value === undefined) return fallback;
  if (typeof value !== 'string') return value as T;
  if (!value.trim()) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

export function serializeProduct(product: TrustedProduct) {
  return {
    ...product,
    specs: parseJsonSafe<ProductSpecs>(product.specs, {}),
  };
}

export function serializeCertificate(cert: TrustedCertificate) {
  return {
    ...cert,
  };
}

function normalizeFindings(raw: unknown): FindingItem[] {
  const parsed = parseJsonSafe<unknown[]>(raw, []);
  if (!Array.isArray(parsed)) return [];
  return parsed.map((item) => {
    if (item && typeof item === 'object' && 'label' in item && 'detail' in item) {
      const obj = item as Record<string, unknown>;
      const status =
        obj.status === 'pass' || obj.status === 'warn' || obj.status === 'fail'
          ? obj.status
          : 'warn';
      return {
        label: String(obj.label),
        status,
        detail: String(obj.detail),
      };
    }
    const text = String(item);
    const lower = text.toLowerCase();
    const status =
      lower.includes('not found') ||
      lower.includes('revoked') ||
      lower.includes('tamper') ||
      lower.includes('high') ||
      lower.includes('editing') ||
      lower.includes('fake')
        ? 'fail'
        : lower.includes('warn') || lower.includes('expired') || lower.includes('no ')
          ? 'warn'
          : 'pass';
    return { label: 'Check', status, detail: text };
  });
}

export function serializeVerificationLog<
  T extends VerificationLog & { passports?: DigitalPassport[] },
>(log: T) {
  return {
    ...log,
    findings: normalizeFindings(log.findings),
    reasons: parseJsonSafe<string[]>(log.reasons, []),
    suggestions: parseJsonSafe<string[]>(log.suggestions, []),
    metadataJson: log.metadataJson
      ? parseJsonSafe<Record<string, unknown> | null>(log.metadataJson, null)
      : null,
  };
}

export function serializePassport<
  T extends DigitalPassport & { report?: VerificationLog | null },
>(passport: T) {
  return {
    ...passport,
    report: passport.report ? serializeVerificationLog(passport.report) : undefined,
  };
}

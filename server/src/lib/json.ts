import type { DigitalPassport, ProductCatalog, VerificationLog } from '@prisma/client';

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

export function serializeProduct(product: ProductCatalog) {
  return {
    ...product,
    hotspotsJson: parseJsonSafe<Array<Record<string, unknown>>>(product.hotspotsJson, []),
  };
}

export function serializeVerificationLog<
  T extends VerificationLog & { passports?: DigitalPassport[] },
>(log: T) {
  return {
    ...log,
    findingsJson: parseJsonSafe<string[]>(log.findingsJson, []),
    metadataJson: log.metadataJson
      ? parseJsonSafe<Record<string, unknown> | null>(log.metadataJson, null)
      : null,
  };
}

export function serializePassport<
  T extends DigitalPassport & { verificationLog?: VerificationLog | null },
>(passport: T) {
  return {
    ...passport,
    verificationLog: passport.verificationLog
      ? serializeVerificationLog(passport.verificationLog)
      : undefined,
  };
}

import crypto from 'node:crypto';
import { env } from '../config/env';

export function sha256(input: string | Buffer): string {
  return crypto.createHash('sha256').update(input).digest('hex');
}

export function computeCertificateSha256(
  certNumber: string,
  holderName: string,
  issuerName: string,
  issueDate: string,
): string {
  return sha256(`${certNumber}|${holderName}|${issuerName}|${issueDate}`);
}

export function computeQrHash(certNumber: string, sha256Hash: string): string {
  return sha256(`QR|${certNumber}|${sha256Hash}`);
}

export function signPayload(payload: string): string {
  return crypto.createHmac('sha256', env.hashSecret).update(payload).digest('hex');
}

export function verifySignature(payload: string, signature: string): boolean {
  const expected = signPayload(payload);
  const expectedBuf = Buffer.from(expected, 'hex');
  const providedBuf = Buffer.from(signature, 'hex');
  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

export function generatePassportHash(itemRef: string, reportId: string): string {
  return sha256(`${itemRef}:${reportId}:${crypto.randomUUID()}`);
}

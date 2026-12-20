import QRCode from 'qrcode';
import { env } from '../config/env';

export async function generatePassportQrDataUrl(passportHash: string): Promise<string> {
  const url = `${env.passportBaseUrl.replace(/\/$/, '')}/${encodeURIComponent(passportHash)}`;
  return QRCode.toDataURL(url, {
    errorCorrectionLevel: 'H',
    margin: 2,
    width: 320,
    color: {
      dark: '#0F172A',
      light: '#FFFFFF',
    },
  });
}

export async function generateCertificateQrDataUrl(payload: {
  certNumber: string;
  sha256Hash: string;
  qrHash?: string;
}): Promise<string> {
  const qrPayload = JSON.stringify({
    certNumber: payload.certNumber,
    sha256Hash: payload.sha256Hash,
    qrHash: payload.qrHash,
    issuer: 'TRUSTMARK_AI',
  });
  return QRCode.toDataURL(qrPayload, {
    errorCorrectionLevel: 'H',
    margin: 2,
    width: 280,
    color: {
      dark: '#0F172A',
      light: '#FFFFFF',
    },
  });
}

export async function generateQrSvg(value: string): Promise<string> {
  return QRCode.toString(value, {
    type: 'svg',
    errorCorrectionLevel: 'M',
    margin: 1,
  });
}

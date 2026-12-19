import QRCode from 'qrcode';
import { env } from '../config/env';

export async function generatePassportQrDataUrl(passportHash: string): Promise<string> {
  const url = `${env.passportBaseUrl.replace(/\/$/, '')}/${encodeURIComponent(passportHash)}`;
  return QRCode.toDataURL(url, {
    errorCorrectionLevel: 'H',
    margin: 2,
    width: 320,
    color: {
      dark: '#10B981',
      light: '#050B0E',
    },
  });
}

export async function generateCertificateQrDataUrl(payload: {
  certCode: string;
  sha256Hash: string;
}): Promise<string> {
  const qrPayload = JSON.stringify({
    certCode: payload.certCode,
    sha256Hash: payload.sha256Hash,
    issuer: 'TRUSTMARK_AI',
  });
  return QRCode.toDataURL(qrPayload, {
    errorCorrectionLevel: 'H',
    margin: 2,
    width: 280,
    color: {
      dark: '#050B0E',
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

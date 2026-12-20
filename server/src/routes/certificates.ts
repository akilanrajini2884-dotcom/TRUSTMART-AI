import { Router, type NextFunction, type Request, type Response } from 'express';
import { computeCertificateSha256, computeQrHash } from '../lib/crypto';
import { serializeCertificate } from '../lib/json';
import { prisma } from '../lib/prisma';
import { generateCertificateQrDataUrl } from '../lib/qrcode';

export const certificatesRouter = Router();

certificatesRouter.get('/', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const certificates = await prisma.trustedCertificate.findMany({
      orderBy: { createdAt: 'desc' },
    });
    res.json({
      certificates: certificates.map(serializeCertificate),
      count: certificates.length,
    });
  } catch (error) {
    next(error);
  }
});

certificatesRouter.post('/issue', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { certNumber, holderName, issuerName, courseOrTitle, issueDate, expiryDate } =
      req.body as Record<string, unknown>;

    if (
      typeof certNumber !== 'string' ||
      !certNumber.trim() ||
      typeof holderName !== 'string' ||
      !holderName.trim() ||
      typeof issuerName !== 'string' ||
      !issuerName.trim() ||
      typeof courseOrTitle !== 'string' ||
      !courseOrTitle.trim() ||
      typeof issueDate !== 'string' ||
      !issueDate.trim()
    ) {
      res.status(400).json({
        error: 'certNumber, holderName, issuerName, courseOrTitle, and issueDate are required.',
      });
      return;
    }

    const normalized = {
      certNumber: certNumber.trim(),
      holderName: holderName.trim(),
      issuerName: issuerName.trim(),
      courseOrTitle: courseOrTitle.trim(),
      issueDate: issueDate.trim(),
      expiryDate: typeof expiryDate === 'string' && expiryDate.trim() ? expiryDate.trim() : null,
      status: 'ACTIVE',
    };

    const sha256Hash = computeCertificateSha256(
      normalized.certNumber,
      normalized.holderName,
      normalized.issuerName,
      normalized.issueDate,
    );
    const qrHash = computeQrHash(normalized.certNumber, sha256Hash);

    const certificate = await prisma.trustedCertificate.create({
      data: {
        ...normalized,
        sha256Hash,
        qrHash,
      },
    });

    const qrCodeDataUrl = await generateCertificateQrDataUrl({
      certNumber: certificate.certNumber,
      sha256Hash: certificate.sha256Hash,
      qrHash: certificate.qrHash,
    });

    res.status(201).json({
      certificate: serializeCertificate(certificate),
      sha256Hash: certificate.sha256Hash,
      qrHash: certificate.qrHash,
      qrCodeDataUrl,
    });
  } catch (error) {
    next(error);
  }
});

import { Router, type NextFunction, type Request, type Response } from 'express';
import { computeCertificateSha256 } from '../lib/crypto';
import { prisma } from '../lib/prisma';
import { generateCertificateQrDataUrl } from '../lib/qrcode';
import { buildPrintableCertificateHtml } from '../services/certificateTemplate';

export const certificatesRouter = Router();

certificatesRouter.get('/', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const certificates = await prisma.issuedCertificate.findMany({
      orderBy: { createdAt: 'desc' },
    });
    res.json({ certificates, count: certificates.length });
  } catch (error) {
    next(error);
  }
});

certificatesRouter.post('/issue', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { certCode, holderName, issuerName, courseOrTitle, issueDate } = req.body as Record<
      string,
      unknown
    >;

    if (
      typeof certCode !== 'string' ||
      !certCode.trim() ||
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
        error: 'certCode, holderName, issuerName, courseOrTitle, and issueDate are required.',
      });
      return;
    }

    const normalized = {
      certCode: certCode.trim(),
      holderName: holderName.trim(),
      issuerName: issuerName.trim(),
      courseOrTitle: courseOrTitle.trim(),
      issueDate: issueDate.trim(),
    };

    const sha256Hash = computeCertificateSha256(
      normalized.certCode,
      normalized.holderName,
      normalized.issuerName,
      normalized.issueDate,
    );

    const certificate = await prisma.issuedCertificate.create({
      data: {
        ...normalized,
        sha256Hash,
      },
    });

    const qrCodeDataUrl = await generateCertificateQrDataUrl({
      certCode: certificate.certCode,
      sha256Hash: certificate.sha256Hash,
    });

    const printableHtml = buildPrintableCertificateHtml({
      certCode: certificate.certCode,
      holderName: certificate.holderName,
      issuerName: certificate.issuerName,
      courseOrTitle: certificate.courseOrTitle,
      issueDate: certificate.issueDate,
      sha256Hash: certificate.sha256Hash,
      qrCodeDataUrl,
    });

    res.status(201).json({
      certificate,
      sha256Hash: certificate.sha256Hash,
      qrCodeDataUrl,
      printableHtml,
    });
  } catch (error) {
    next(error);
  }
});

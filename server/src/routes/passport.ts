import { Router, type NextFunction, type Request, type Response } from 'express';
import { generatePassportHash, sha256 } from '../lib/crypto';
import { serializePassport } from '../lib/json';
import { prisma } from '../lib/prisma';
import { generatePassportQrDataUrl } from '../lib/qrcode';

export const passportRouter = Router();

const SAMPLE_PASSPORT_HASH = sha256('TRUSTMARK-SAMPLE-AIRPODS-PRO-2-AP-IND-2026-9901');

function buildSamplePassport() {
  const nowIso = new Date().toISOString();
  return {
    id: 'sample-passport',
    passportHash: SAMPLE_PASSPORT_HASH,
    verificationLogId: 'demo',
    productName: 'Apple AirPods Pro (2nd Gen)',
    serialNumber: 'AP-IND-2026-9901',
    ownerName: 'TRUSTMARK Verified Demo Owner',
    issuedAt: nowIso,
    isActive: true,
    verificationLog: {
      id: 'demo',
      type: 'PRODUCT',
      inputName: 'Apple AirPods Pro (2nd Gen)',
      trustScore: 96,
      status: 'VERIFIED',
      findingsJson: [
        'Genuine catalog match: Apple AirPods Pro (2nd Gen) (Serial: AP-IND-2026-9901).',
        '3D CAD Digital Twin silhouette and MagSafe hinge alignment verified.',
      ],
      elaHeatmapBase64: null,
      metadataJson: {
        isSample: true,
        modelType: 'airpods',
        serialNumber: 'AP-IND-2026-9901',
      },
      aiExplanationEn:
        'Sample verified Digital Product Passport shown because no passport has been minted yet. Verify any genuine item and click "Mint Digital Product Passport (QR)" to replace this preview.',
      aiExplanationTa:
        'Sample Digital Product Passport. Verified report-la "Mint Digital Product Passport (QR)" click pannina unga real passport inga kaatum.',
      createdAt: nowIso,
    },
  };
}

// GET /api/passport (and /api/passports) — list all minted passports
passportRouter.get('/', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const passports = await prisma.digitalPassport.findMany({
      orderBy: { issuedAt: 'desc' },
      take: 30,
      include: {
        verificationLog: true,
      },
    });
    res.json({
      passports: passports.map(serializePassport),
      count: passports.length,
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/passport/create
passportRouter.post('/create', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { verificationLogId, productName, serialNumber, ownerName } = req.body as Record<
      string,
      unknown
    >;

    if (
      typeof verificationLogId !== 'string' ||
      !verificationLogId.trim() ||
      typeof productName !== 'string' ||
      !productName.trim() ||
      typeof serialNumber !== 'string' ||
      !serialNumber.trim() ||
      typeof ownerName !== 'string' ||
      !ownerName.trim()
    ) {
      res.status(400).json({
        error: 'verificationLogId, productName, serialNumber, and ownerName are required.',
      });
      return;
    }

    const log = await prisma.verificationLog.findUnique({
      where: { id: verificationLogId.trim() },
    });

    if (!log) {
      res.status(404).json({
        error: `VerificationLog "${verificationLogId.trim()}" not found.`,
      });
      return;
    }

    const passportHash = generatePassportHash(serialNumber.trim(), log.id);

    const passport = await prisma.digitalPassport.create({
      data: {
        passportHash,
        verificationLogId: log.id,
        productName: productName.trim(),
        serialNumber: serialNumber.trim(),
        ownerName: ownerName.trim(),
        isActive: true,
      },
      include: {
        verificationLog: true,
      },
    });

    const qrCodeDataUrl = await generatePassportQrDataUrl(passport.passportHash);

    res.status(201).json({
      passport: serializePassport(passport),
      qrCodeDataUrl,
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/passport/:hash — supports "demo", "demo-hash", and "latest" aliases
passportRouter.get('/:hash', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const hash = req.params.hash?.trim();
    if (!hash) {
      res.status(400).json({ error: 'Passport hash is required.' });
      return;
    }

    if (hash === 'demo' || hash === 'demo-hash' || hash === 'latest') {
      const latest = await prisma.digitalPassport.findFirst({
        orderBy: { issuedAt: 'desc' },
        include: {
          verificationLog: true,
        },
      });
      if (!latest) {
        const sample = buildSamplePassport();
        const qrCodeDataUrl = await generatePassportQrDataUrl(sample.passportHash);
        res.json({ passport: sample, qrCodeDataUrl });
        return;
      }
      const qrCodeDataUrl = await generatePassportQrDataUrl(latest.passportHash);
      res.json({
        passport: serializePassport(latest),
        qrCodeDataUrl,
      });
      return;
    }

    const passport = await prisma.digitalPassport.findUnique({
      where: { passportHash: hash },
      include: {
        verificationLog: true,
      },
    });

    if (!passport) {
      res.status(404).json({ error: `Digital passport "${hash}" not found.` });
      return;
    }

    const qrCodeDataUrl = await generatePassportQrDataUrl(passport.passportHash);

    res.json({
      passport: serializePassport(passport),
      qrCodeDataUrl,
    });
  } catch (error) {
    next(error);
  }
});

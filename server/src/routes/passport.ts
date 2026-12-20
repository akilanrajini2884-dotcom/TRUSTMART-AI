import { Router, type NextFunction, type Request, type Response } from 'express';
import { generatePassportHash } from '../lib/crypto';
import { serializePassport } from '../lib/json';
import { prisma } from '../lib/prisma';
import { generatePassportQrDataUrl } from '../lib/qrcode';

export const passportRouter = Router();

// GET /api/passports (and /api/passport) — list minted Digital Passports
passportRouter.get('/', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const passports = await prisma.digitalPassport.findMany({
      orderBy: { verifiedAt: 'desc' },
      take: 30,
      include: { report: true },
    });
    res.json({
      passports: passports.map(serializePassport),
      count: passports.length,
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/passport/create — mint a new DigitalPassport for a report
passportRouter.post('/create', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { reportId, verificationLogId, itemName, productName, brandOrIssuer, ownerName } =
      req.body as Record<string, unknown>;

    const resolvedReportId =
      typeof reportId === 'string' && reportId.trim()
        ? reportId.trim()
        : typeof verificationLogId === 'string' && verificationLogId.trim()
          ? verificationLogId.trim()
          : '';
    const resolvedItemName =
      typeof itemName === 'string' && itemName.trim()
        ? itemName.trim()
        : typeof productName === 'string' && productName.trim()
          ? productName.trim()
          : '';
    const resolvedBrandOrIssuer =
      typeof brandOrIssuer === 'string' && brandOrIssuer.trim()
        ? brandOrIssuer.trim()
        : typeof ownerName === 'string' && ownerName.trim()
          ? ownerName.trim()
          : 'TRUSTMARK Verified';

    if (!resolvedReportId || !resolvedItemName) {
      res.status(400).json({ error: 'reportId and itemName are required.' });
      return;
    }

    const log = await prisma.verificationLog.findUnique({ where: { id: resolvedReportId } });
    if (!log) {
      res.status(404).json({ error: `VerificationLog "${resolvedReportId}" not found.` });
      return;
    }

    const passportHash = generatePassportHash(resolvedItemName, log.id);
    const passport = await prisma.digitalPassport.create({
      data: {
        passportHash,
        reportId: log.id,
        itemName: resolvedItemName,
        brandOrIssuer: resolvedBrandOrIssuer,
        trustScore: log.trustScore,
      },
      include: { report: true },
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

// GET /api/passport/:hash — supports "latest" and "demo" aliases
passportRouter.get('/:hash', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const hash = req.params.hash?.trim();
    if (!hash) {
      res.status(400).json({ error: 'Passport hash is required.' });
      return;
    }

    const passport =
      hash === 'latest' || hash === 'demo' || hash === 'demo-hash'
        ? await prisma.digitalPassport.findFirst({
            orderBy: { verifiedAt: 'desc' },
            include: { report: true },
          })
        : await prisma.digitalPassport.findUnique({
            where: { passportHash: hash },
            include: { report: true },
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

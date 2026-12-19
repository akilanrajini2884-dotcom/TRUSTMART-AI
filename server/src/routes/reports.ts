import { Router, type NextFunction, type Request, type Response } from 'express';
import { serializeVerificationLog } from '../lib/json';
import { prisma } from '../lib/prisma';

export const reportsRouter = Router();

function buildSampleVerifiedReport() {
  return {
    id: 'demo',
    type: 'PRODUCT',
    inputName: 'Apple AirPods Pro (2nd Gen) — Sample Report',
    trustScore: 94,
    status: 'VERIFIED',
    findingsJson: [
      'Genuine catalog match: Apple AirPods Pro (2nd Gen) (Serial: AP-IND-2026-9901, MRP: ₹24,900).',
      'Focus sharpness and lighting exposure passed micro-detail inspection.',
      'Silhouette aspect ratio aligns with AirPods Pro (2nd Gen) CAD Digital Twin profile.',
      'Low ELA tamper intensity; no spliced sticker or box label edits detected.',
    ],
    elaHeatmapBase64: null,
    metadataJson: {
      isSample: true,
      serialNumber: 'AP-IND-2026-9901',
      modelType: 'airpods',
      geometryMatchScore: 93,
      visualAuthenticityScore: 95,
      note: 'Sample report shown because no VerificationLog rows exist in the database yet.',
    },
    aiExplanationEn:
      'Sample verification report: Apple AirPods Pro (2nd Gen) scored 94/100 (Verified). Run a live product, certificate, or link scan to replace this with your latest saved report.',
    aiExplanationTa:
      'Sample report: Apple AirPods Pro (2nd Gen) score 94/100 (Verified). Live product, certificate, illa link scan pannumbodhu unga latest saved report inga kaatum.',
    createdAt: new Date().toISOString(),
    passports: [],
  };
}

// GET /api/reports — list recent VerificationLog records (limit 30)
reportsRouter.get('/', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const reports = await prisma.verificationLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: 30,
      include: {
        passports: true,
      },
    });
    res.json({
      reports: reports.map(serializeVerificationLog),
      count: reports.length,
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/reports/:id — supports "demo" and "latest" aliases
reportsRouter.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = req.params.id?.trim();
    if (!id) {
      res.status(400).json({ error: 'Report id is required.' });
      return;
    }

    if (id === 'demo' || id === 'latest') {
      const latest = await prisma.verificationLog.findFirst({
        orderBy: { createdAt: 'desc' },
        include: {
          passports: true,
        },
      });
      if (!latest) {
        res.json({ report: buildSampleVerifiedReport() });
        return;
      }
      res.json({ report: serializeVerificationLog(latest) });
      return;
    }

    const report = await prisma.verificationLog.findUnique({
      where: { id },
      include: {
        passports: true,
      },
    });

    if (!report) {
      res.status(404).json({ error: `Verification report "${id}" not found.` });
      return;
    }

    res.json({ report: serializeVerificationLog(report) });
  } catch (error) {
    next(error);
  }
});

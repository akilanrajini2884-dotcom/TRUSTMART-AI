import { Router, type NextFunction, type Request, type Response } from 'express';
import { serializeVerificationLog } from '../lib/json';
import { prisma } from '../lib/prisma';
import { streamVerificationPdf } from '../services/pdfGenerator';

export const reportsRouter = Router();

// GET /api/reports — latest 30 reports with optional ?type= and ?search= filters
reportsRouter.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const rawType = typeof req.query.type === 'string' ? req.query.type.trim().toUpperCase() : '';
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

    const where: Record<string, unknown> = {};
    if (rawType && rawType !== 'ALL') {
      where.type = rawType;
    }
    if (search) {
      where.OR = [
        { inputName: { contains: search } },
        { id: { contains: search } },
        { status: { contains: search.toUpperCase() } },
        { inputHash: { contains: search.toLowerCase() } },
      ];
    }

    const reports = await prisma.verificationLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 30,
      include: { passports: true },
    });

    res.json({
      reports: reports.map(serializeVerificationLog),
      count: reports.length,
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/reports/:id/pdf — Stream professionally formatted PDF using pdfkit
reportsRouter.get('/:id/pdf', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = req.params.id?.trim();
    if (!id) {
      res.status(400).json({ error: 'Report id is required.' });
      return;
    }

    const raw =
      id === 'latest' || id === 'demo'
        ? await prisma.verificationLog.findFirst({ orderBy: { createdAt: 'desc' } })
        : await prisma.verificationLog.findUnique({ where: { id } });

    if (!raw) {
      res.status(404).json({ error: `Verification report "${id}" not found.` });
      return;
    }

    const serialized = serializeVerificationLog(raw);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="trustmark-report-${serialized.id}.pdf"`,
    );

    const pdfDoc = streamVerificationPdf({
      id: serialized.id,
      type: serialized.type,
      inputName: serialized.inputName,
      inputHash: serialized.inputHash,
      trustScore: serialized.trustScore,
      status: serialized.status,
      tamperScore: serialized.tamperScore,
      qrValid: serialized.qrValid,
      findings: serialized.findings,
      reasons: serialized.reasons,
      suggestions: serialized.suggestions,
      explanationEn: serialized.explanationEn,
      explanationTa: serialized.explanationTa,
      elaHeatmapBase64: serialized.elaHeatmapBase64,
      createdAt: serialized.createdAt,
    });

    pdfDoc.pipe(res);
  } catch (error) {
    next(error);
  }
});

// GET /api/reports/:id — supports "latest" and "demo" aliases
reportsRouter.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = req.params.id?.trim();
    if (!id) {
      res.status(400).json({ error: 'Report id is required.' });
      return;
    }

    const report =
      id === 'latest' || id === 'demo'
        ? await prisma.verificationLog.findFirst({
            orderBy: { createdAt: 'desc' },
            include: { passports: true },
          })
        : await prisma.verificationLog.findUnique({
            where: { id },
            include: { passports: true },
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

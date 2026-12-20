import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { checkAiEngineHealth } from '../services/aiEngine';
import { safeResolveUrl } from '../services/urlResolver';
import { certificatesRouter } from './certificates';
import { passportRouter } from './passport';
import { productsRouter } from './products';
import { reportsRouter } from './reports';
import { verifyRouter } from './verify';

export const apiRouter = Router();

// GET /api/health — Server + DB + AI Engine live health check
apiRouter.get('/health', async (_req, res) => {
  let dbHealthy = false;
  let dbError: string | undefined;
  try {
    await prisma.$queryRaw`SELECT 1`;
    dbHealthy = true;
  } catch (err) {
    dbError = err instanceof Error ? err.message : 'Database check failed';
  }

  const aiEngine = await checkAiEngineHealth();

  res.status(dbHealthy ? 200 : 503).json({
    status: dbHealthy ? (aiEngine.reachable ? 'ok' : 'degraded') : 'error',
    service: 'trustmark-ai-server',
    timestamp: new Date().toISOString(),
    database: {
      connected: dbHealthy,
      ...(dbError ? { error: dbError } : {}),
    },
    aiEngine,
  });
});

// GET /api/stats — Dashboard KPI counts
apiRouter.get('/stats', async (_req, res, next) => {
  try {
    const [logs, totalProducts, totalCertificates, totalPassports] = await Promise.all([
      prisma.verificationLog.findMany({
        select: { type: true, status: true, trustScore: true },
      }),
      prisma.trustedProduct.count(),
      prisma.trustedCertificate.count(),
      prisma.digitalPassport.count(),
    ]);

    const totalScans = logs.length;
    const verifiedCount = logs.filter((l) => l.status === 'VERIFIED').length;
    const suspiciousCount = logs.filter((l) => l.status === 'SUSPICIOUS').length;
    const highRiskCount = logs.filter((l) => l.status === 'HIGH_RISK').length;
    const unableToVerifyCount = logs.filter((l) => l.status === 'UNABLE_TO_VERIFY').length;
    const tamperChecks = logs.filter((l) => l.type === 'CERTIFICATE').length;
    const avgTrustScore =
      totalScans > 0
        ? Math.round(logs.reduce((acc, l) => acc + l.trustScore, 0) / totalScans)
        : 0;

    res.json({
      totalScans,
      verifiedCount,
      suspiciousCount,
      highRiskCount,
      unableToVerifyCount,
      tamperChecks,
      avgTrustScore,
      totalProducts,
      totalCertificates,
      totalPassports,
    });
  } catch (error) {
    next(error);
  }
});

apiRouter.get('/', (_req, res) => {
  res.json({
    name: 'TRUSTMARK AI API',
    version: '2.0.0',
    tagline: 'Verify Authenticity. Detect Fraud. Build Digital Trust.',
  });
});

// POST /api/resolve-url — SSRF-safe redirect resolver for Flipkart / Amazon share links
apiRouter.post('/resolve-url', async (req, res) => {
  const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
  if (!rawUrl) {
    res.status(400).json({ error: 'url field is required.' });
    return;
  }
  try {
    const info = await safeResolveUrl(rawUrl);
    res.json(info);
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Unable to resolve URL safely.',
    });
  }
});

apiRouter.use('/products', productsRouter);
apiRouter.use('/certificates', certificatesRouter);
apiRouter.use('/verify', verifyRouter);
apiRouter.use('/reports', reportsRouter);
apiRouter.use('/passport', passportRouter);
apiRouter.use('/passports', passportRouter);

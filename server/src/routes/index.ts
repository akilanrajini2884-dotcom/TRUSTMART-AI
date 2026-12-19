import { Router } from 'express';
import { certificatesRouter } from './certificates';
import { passportRouter } from './passport';
import { productsRouter } from './products';
import { reportsRouter } from './reports';
import { verifyRouter } from './verify';

export const apiRouter = Router();

apiRouter.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'trustmark-ai-server',
    timestamp: new Date().toISOString(),
  });
});

apiRouter.get('/', (_req, res) => {
  res.json({
    name: 'TRUSTMARK AI API',
    version: '1.0.0',
    tagline: 'Verify Authenticity. Detect Fraud. Build Digital Trust.',
  });
});

apiRouter.use('/products', productsRouter);
apiRouter.use('/certificates', certificatesRouter);
apiRouter.use('/verify', verifyRouter);
apiRouter.use('/reports', reportsRouter);
apiRouter.use('/passport', passportRouter);
apiRouter.use('/passports', passportRouter);

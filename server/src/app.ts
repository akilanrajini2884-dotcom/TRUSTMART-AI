import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import multer from 'multer';
import { Prisma } from '@prisma/client';
import { env, isAllowedOrigin } from './config/env';
import { apiRouter } from './routes';
import { AiEngineUnavailableError } from './services/aiEngine';

export function createApp() {
  const app = express();

  app.use(
    cors({
      origin(origin, callback) {
        if (isAllowedOrigin(origin)) {
          callback(null, true);
          return;
        }
        callback(new Error(`Origin ${origin} is not allowed by CORS policy.`));
      },
      credentials: !env.clientOrigins.includes('*'),
    }),
  );
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true }));

  app.use('/api', apiRouter);
  app.use('/api/v1', apiRouter);

  app.use((_req, res) => {
    res.status(404).json({ error: 'Route not found' });
  });

  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof AiEngineUnavailableError) {
      res.status(err.statusCode).json({
        error: 'Python AI Engine is temporarily offline or unreachable.',
        code: err.code,
        targetUrl: err.targetUrl,
        detail: err.message,
        hint: err.hint,
      });
      return;
    }

    if (err instanceof multer.MulterError) {
      res.status(err.code === 'LIMIT_FILE_SIZE' ? 413 : 400).json({
        error:
          err.code === 'LIMIT_FILE_SIZE'
            ? 'Uploaded file exceeds the maximum allowed size (25 MB).'
            : `Upload error: ${err.message}`,
        code: err.code,
      });
      return;
    }

    if (err instanceof Prisma.PrismaClientKnownRequestError) {
      if (err.code === 'P2002') {
        res.status(409).json({
          error: 'A record with that unique identifier already exists.',
          code: err.code,
          meta: err.meta,
        });
        return;
      }
      if (err.code === 'P2025') {
        res.status(404).json({
          error: 'Requested record was not found.',
          code: err.code,
        });
        return;
      }
    }

    if (err.message.includes('not allowed by CORS policy')) {
      res.status(403).json({ error: err.message });
      return;
    }

    if (err.message.startsWith('Unsupported file type:')) {
      res.status(400).json({ error: err.message });
      return;
    }

    console.error('[server] Unhandled error:', err);
    const message = env.nodeEnv === 'production' ? 'Internal server error' : err.message;
    res.status(500).json({ error: message });
  });

  return app;
}

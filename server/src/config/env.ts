import dotenv from 'dotenv';

dotenv.config();

const LOCAL_DEV_ORIGIN_REGEX = /^http:\/\/(localhost|127\.0\.0\.1):\d+$/;

const rawClientUrl = process.env.CLIENT_URL ?? 'http://localhost:5173';
const clientOrigins = rawClientUrl
  .split(',')
  .map((origin) => origin.trim().replace(/\/$/, ''))
  .filter(Boolean);

export const env = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  port: Number.parseInt(process.env.PORT || '4000', 10),
  clientUrl: clientOrigins[0] ?? 'http://localhost:5173',
  clientOrigins: clientOrigins.length > 0 ? clientOrigins : ['http://localhost:5173'],
  databaseUrl: process.env.DATABASE_URL ?? '',
  aiEngineUrl: (process.env.AI_ENGINE_URL ?? 'http://localhost:8000').replace(/\/$/, ''),
  hashSecret: process.env.HASH_SECRET ?? 'dev-insecure-secret-change-me',
  passportBaseUrl: (
    process.env.PASSPORT_BASE_URL ?? `${clientOrigins[0] ?? 'http://localhost:5173'}/passport`
  ).replace(/\/$/, ''),
  uploadDir: process.env.UPLOAD_DIR ?? './uploads',
  maxUploadMb: Number.parseInt(process.env.MAX_UPLOAD_MB ?? '20', 10),
} as const;

export function isAllowedOrigin(origin: string | undefined): boolean {
  if (!origin) return true;
  const normalized = origin.trim().replace(/\/$/, '');
  if (LOCAL_DEV_ORIGIN_REGEX.test(normalized)) return true;
  return env.clientOrigins.includes('*') || env.clientOrigins.includes(normalized);
}

import axios from 'axios';

const RAW_ENV_URL = (import.meta.env.VITE_API_URL || '').trim().replace(/\/$/, '');

function isLocalhostUrl(url: string): boolean {
  return /^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?(\/|$)/i.test(url);
}

export function isProductionHost(): boolean {
  if (typeof window === 'undefined') return true;
  const host = window.location.hostname;
  return host !== 'localhost' && host !== '127.0.0.1';
}

/**
 * Only hit a remote backend if:
 * - On production hosts (Vercel): an explicit non-localhost HTTPS VITE_API_URL is set.
 * - On localhost dev: VITE_API_URL is set (or defaults to http://localhost:4000).
 */
export function hasRemoteBackend(): boolean {
  if (isProductionHost()) {
    if (!RAW_ENV_URL || isLocalhostUrl(RAW_ENV_URL)) return false;
    return /^https:\/\//i.test(RAW_ENV_URL);
  }
  return true;
}

const RESOLVED_ORIGIN = (RAW_ENV_URL || 'http://localhost:4000')
  .replace(/\/$/, '')
  .replace(/\/api(\/v\d+)?$/i, '');

export const API_ORIGIN = RESOLVED_ORIGIN;

export const API_BASE_URL = RAW_ENV_URL
  ? /\/api(\/v\d+)?$/i.test(RAW_ENV_URL)
    ? RAW_ENV_URL
    : `${RESOLVED_ORIGIN}/api`
  : `${RESOLVED_ORIGIN}/api`;

export const WS_BASE_URL = (import.meta.env.VITE_WS_URL || RESOLVED_ORIGIN)
  .trim()
  .replace(/\/$/, '');

export const remoteApi = axios.create({
  baseURL: API_BASE_URL,
  timeout: 12_000,
  headers: {
    'Content-Type': 'application/json',
  },
});

export async function withRemoteFallback<T>(
  remoteCall: () => Promise<T>,
  localFallback: () => Promise<T>,
): Promise<T> {
  if (!hasRemoteBackend()) {
    return localFallback();
  }
  try {
    return await remoteCall();
  } catch {
    return localFallback();
  }
}

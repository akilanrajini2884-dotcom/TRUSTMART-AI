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
 * Only attempt a remote cloud backend if an explicit, non-localhost HTTPS URL
 * is configured on production (or a valid localhost backend during local dev).
 * On Vercel without a live cloud VITE_API_URL, returns false so ZERO network
 * calls, timeouts, or console errors ever fire.
 */
export function hasRemoteBackend(): boolean {
  if (!RAW_ENV_URL) return false;
  if (isProductionHost()) {
    if (isLocalhostUrl(RAW_ENV_URL)) return false;
    return /^https:\/\//i.test(RAW_ENV_URL);
  }
  return true;
}

export const API_BASE_URL = RAW_ENV_URL
  ? /\/api(\/v\d+)?$/i.test(RAW_ENV_URL)
    ? RAW_ENV_URL
    : `${RAW_ENV_URL}/api`
  : '';

export const remoteApi = axios.create({
  baseURL: API_BASE_URL || undefined,
  timeout: 3000,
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
    // Silent instant fallback to built-in Browser Engine — never show Network Error screens.
    return localFallback();
  }
}

import dns from 'node:dns/promises';
import net from 'node:net';

export interface ResolvedUrlInfo {
  resolvedUrl: string;
  domain: string;
  title: string | null;
  ogImage: string | null;
  extractedId: string | null;
  isOfficialMarketplace: boolean;
  redirectCount: number;
}

const OFFICIAL_MARKETPLACE_DOMAINS = [
  'flipkart.com',
  'dl.flipkart.com',
  'fkrt.it',
  'fkrt.co',
  'amazon.in',
  'amazon.com',
  'amzn.in',
  'amzn.to',
  'a.co',
  'myntra.com',
  'meesho.com',
  'ajio.com',
  'nykaa.com',
  'tatacliq.com',
  'croma.com',
  'reliancedigital.in',
  'jiomart.com',
  'boat-lifestyle.com',
  'apple.com',
  'samsung.com',
  'nike.com',
];

function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    const [a, b] = parts;
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    return (
      lower === '::1' ||
      lower === '::' ||
      lower.startsWith('fc') ||
      lower.startsWith('fd') ||
      lower.startsWith('fe80') ||
      lower.startsWith('::ffff:127.') ||
      lower.startsWith('::ffff:10.') ||
      lower.startsWith('::ffff:169.254.') ||
      lower.startsWith('::ffff:192.168.')
    );
  }
  return true;
}

async function assertSafePublicUrl(raw: string): Promise<URL> {
  const parsed = new URL(raw);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http:// and https:// URLs are allowed.');
  }
  const host = parsed.hostname.toLowerCase();
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local')) {
    throw new Error('Internal/localhost URLs are blocked for security.');
  }
  if (net.isIP(host) && isPrivateIp(host)) {
    throw new Error('Private IP addresses are blocked for security.');
  }
  if (!net.isIP(host)) {
    const records = await dns.lookup(host, { all: true });
    if (records.some((r) => isPrivateIp(r.address))) {
      throw new Error('Target domain resolves to a private/internal IP address.');
    }
  }
  return parsed;
}

function isOfficialHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return OFFICIAL_MARKETPLACE_DOMAINS.some((d) => h === d || h.endsWith(`.${d}`));
}

function extractProductId(urlObj: URL): string | null {
  const pid = urlObj.searchParams.get('pid');
  if (pid) return `pid:${pid.toUpperCase()}`;
  const itm = urlObj.pathname.match(/\/(itm[a-zA-Z0-9]+)/i)?.[1];
  if (itm) return itm;
  const asin = urlObj.pathname.match(/\/(?:dp|gp\/product)\/([A-Z0-9]{10})/i)?.[1];
  if (asin) return `ASIN:${asin.toUpperCase()}`;
  return null;
}

function extractMeta(html: string): { title: string | null; ogImage: string | null } {
  const ogTitle =
    html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i)?.[1] ??
    html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:title["']/i)?.[1];
  const titleTag = html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1];
  const ogImage =
    html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i)?.[1] ??
    html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i)?.[1];

  const rawTitle = (ogTitle || titleTag || '').trim().replace(/\s+/g, ' ').slice(0, 140);
  return {
    title: rawTitle || null,
    ogImage: ogImage ? ogImage.trim() : null,
  };
}

export async function safeResolveUrl(inputUrl: string): Promise<ResolvedUrlInfo> {
  const normalized = /^https?:\/\//i.test(inputUrl.trim())
    ? inputUrl.trim()
    : `https://${inputUrl.trim()}`;

  let current = await assertSafePublicUrl(normalized);
  let redirectCount = 0;
  const MAX_REDIRECTS = 5;
  const USER_AGENT =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

  while (redirectCount <= MAX_REDIRECTS) {
    const response = await fetch(current.href, {
      method: 'GET',
      redirect: 'manual',
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
      },
      signal: AbortSignal.timeout(3000),
    });

    if (response.status >= 300 && response.status < 400) {
      const loc = response.headers.get('location');
      if (!loc || redirectCount === MAX_REDIRECTS) break;
      const nextUrl = new URL(loc, current.href).href;
      current = await assertSafePublicUrl(nextUrl);
      redirectCount++;
      continue;
    }

    const contentType = response.headers.get('content-type') || '';
    let title: string | null = null;
    let ogImage: string | null = null;
    if (contentType.includes('text/html')) {
      const text = (await response.text()).slice(0, 120_000);
      const meta = extractMeta(text);
      title = meta.title;
      ogImage = meta.ogImage;
    }

    return {
      resolvedUrl: current.href,
      domain: current.hostname.toLowerCase(),
      title,
      ogImage,
      extractedId: extractProductId(current),
      isOfficialMarketplace: isOfficialHost(current.hostname),
      redirectCount,
    };
  }

  return {
    resolvedUrl: current.href,
    domain: current.hostname.toLowerCase(),
    title: null,
    ogImage: null,
    extractedId: extractProductId(current),
    isOfficialMarketplace: isOfficialHost(current.hostname),
    redirectCount,
  };
}

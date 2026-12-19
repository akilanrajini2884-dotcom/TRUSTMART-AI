import { clampScore, deriveStatusFromScore, type VerificationStatus } from '../types/verification';

const TRUSTED_DOMAINS = [
  'amazon.in',
  'amazon.com',
  'flipkart.com',
  'apple.com',
  'nike.com',
  'myntra.com',
  'ajio.com',
  'croma.com',
  'reliancedigital.in',
  'tatacliq.com',
  'nykaa.com',
  'samsung.com',
];

const SUSPICIOUS_TLDS = [
  '.xyz',
  '.top',
  '.shop',
  '.click',
  '.buzz',
  '.club',
  '.online',
  '.site',
  '.vip',
  '.gq',
  '.tk',
  '.ml',
  '.cf',
];

const SCAM_KEYWORDS = [
  'clearance',
  '90off',
  '90-off',
  '80off',
  'mega-sale',
  'flash-deal',
  'first-copy',
  'master-copy',
  'clone',
  'replica',
  'ua-batch',
  'factory-reject',
  'cheap-',
  'loot-deal',
  'free-gift',
  'cod-only',
];

export interface LinkScanInput {
  url: string;
  listedPriceInr?: number;
  mrpInr?: number;
  sellerName?: string;
}

export interface LinkScanAnalysis {
  normalizedUrl: string;
  domain: string;
  isHttps: boolean;
  isTrustedDomain: boolean;
  discountPercent: number | null;
  trustScore: number;
  status: VerificationStatus;
  findings: string[];
  redFlags: string[];
}

function isDomainMatch(hostname: string, trustedDomain: string): boolean {
  return hostname === trustedDomain || hostname.endsWith(`.${trustedDomain}`);
}

function looksLikeTyposquat(hostname: string): string | null {
  const brandRoots = ['amazon', 'flipkart', 'apple', 'nike', 'samsung', 'myntra'];
  const normalized = hostname
    .replace(/0/g, 'o')
    .replace(/1/g, 'l')
    .replace(/3/g, 'e')
    .replace(/5/g, 's');

  for (const brand of brandRoots) {
    if (
      normalized.includes(brand) &&
      !TRUSTED_DOMAINS.some((trusted) => isDomainMatch(hostname, trusted))
    ) {
      return `Domain "${hostname}" resembles "${brand}" but is not an official retailer domain.`;
    }
  }
  return null;
}

export function analyzeProductLink(input: LinkScanInput): LinkScanAnalysis {
  let parsed: URL;
  try {
    parsed = new URL(
      /^https?:\/\//i.test(input.url.trim())
        ? input.url.trim()
        : `https://${input.url.trim()}`,
    );
  } catch {
    throw new Error('Invalid URL provided. Please enter a valid e-commerce product link.');
  }

  const hostname = parsed.hostname.toLowerCase();
  const fullLower = parsed.href.toLowerCase();
  const isHttps = parsed.protocol === 'https:';
  const isTrustedDomain = TRUSTED_DOMAINS.some((d) => isDomainMatch(hostname, d));

  let score = isTrustedDomain ? 82 : 55;
  const findings: string[] = [];
  const redFlags: string[] = [];

  if (isTrustedDomain) {
    findings.push(`Recognized retailer domain: ${hostname}.`);
  } else {
    const flag = `Unverified store domain "${hostname}" is not in the trusted retailer registry.`;
    redFlags.push(flag);
    findings.push(flag);
  }

  if (!isHttps) {
    score -= 20;
    const flag = 'Connection uses insecure HTTP instead of HTTPS.';
    redFlags.push(flag);
    findings.push(flag);
  } else {
    findings.push('HTTPS transport encryption detected.');
  }

  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(hostname)) {
    score -= 35;
    const flag = 'Link points directly to a raw IP address instead of a brand domain.';
    redFlags.push(flag);
    findings.push(flag);
  }

  const matchedTld = SUSPICIOUS_TLDS.find((tld) => hostname.endsWith(tld));
  if (matchedTld) {
    score -= 22;
    const flag = `High-risk top-level domain (${matchedTld}) frequently abused by fake storefronts.`;
    redFlags.push(flag);
    findings.push(flag);
  }

  const typoWarning = looksLikeTyposquat(hostname);
  if (typoWarning) {
    score -= 30;
    redFlags.push(typoWarning);
    findings.push(typoWarning);
  }

  const matchedKeywords = SCAM_KEYWORDS.filter((kw) => fullLower.includes(kw));
  if (matchedKeywords.length > 0) {
    score -= Math.min(35, matchedKeywords.length * 14);
    const flag = `Counterfeit/scam URL indicators detected: ${matchedKeywords.join(', ')}.`;
    redFlags.push(flag);
    findings.push(flag);
  }

  if (hostname.split('.').length > 4) {
    score -= 10;
    const flag = 'Unusually deep subdomain chain detected.';
    redFlags.push(flag);
    findings.push(flag);
  }

  if (input.sellerName && /clone|replica|copy|unbranded|generic/i.test(input.sellerName)) {
    score -= 28;
    const flag = `Suspicious seller name reported: "${input.sellerName}".`;
    redFlags.push(flag);
    findings.push(flag);
  }

  let discountPercent: number | null = null;
  if (
    typeof input.listedPriceInr === 'number' &&
    typeof input.mrpInr === 'number' &&
    input.mrpInr > 0 &&
    input.listedPriceInr >= 0
  ) {
    discountPercent = Math.round(((input.mrpInr - input.listedPriceInr) / input.mrpInr) * 100);
    if (discountPercent >= 70) {
      score -= 40;
      const flag = `Extreme price anomaly: ₹${input.listedPriceInr} vs MRP ₹${input.mrpInr} (${discountPercent}% off — strong counterfeit indicator).`;
      redFlags.push(flag);
      findings.push(flag);
    } else if (discountPercent >= 50) {
      score -= 22;
      const flag = `Steep discount alert: ${discountPercent}% below MRP (₹${input.listedPriceInr} vs ₹${input.mrpInr}). Verify authorized seller status.`;
      redFlags.push(flag);
      findings.push(flag);
    } else if (discountPercent < -15) {
      score -= 5;
      findings.push(`Listing price (₹${input.listedPriceInr}) exceeds standard MRP (₹${input.mrpInr}).`);
    } else if (discountPercent >= 0) {
      score += 8;
      findings.push(
        `Price ₹${input.listedPriceInr} is within normal retail range (${discountPercent}% below MRP ₹${input.mrpInr}).`,
      );
    }
  }

  if (redFlags.length === 0 && isTrustedDomain && isHttps) {
    score = Math.max(score, 88);
  }

  const trustScore = clampScore(score);
  const status = deriveStatusFromScore(trustScore);

  return {
    normalizedUrl: parsed.href,
    domain: hostname,
    isHttps,
    isTrustedDomain,
    discountPercent,
    trustScore,
    status,
    findings,
    redFlags,
  };
}

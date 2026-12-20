import type { VerificationStatus } from '../types/verification';

export interface LinkRuleHit {
  rule: string;
  impact: number;
  detail: string;
}

export interface LinkScanInput {
  url: string;
  listedPriceInr?: number;
  mrpInr?: number;
  sellerName?: string;
}

export interface LinkScanAnalysis {
  normalizedUrl: string;
  hostname: string;
  apexDomain: string;
  isHttps: boolean;
  isOfficialDomain: boolean;
  discountPercent: number | null;
  trustScore: number;
  status: VerificationStatus;
  rules: LinkRuleHit[];
  findings: Array<{ label: string; status: 'pass' | 'warn' | 'fail'; detail: string }>;
  reasons: string[];
  suggestions: string[];
}

const OFFICIAL_APEX_DOMAINS = [
  'amazon.in',
  'amazon.com',
  'flipkart.com',
  'myntra.com',
  'ajio.com',
  'meesho.com',
  'nykaa.com',
  'croma.com',
  'reliancedigital.in',
  'tatacliq.com',
  'jiomart.com',
  'apple.com',
  'samsung.com',
  'nike.com',
  'adidas.co.in',
  'sony.co.in',
  'boat-lifestyle.com',
];

const PROTECTED_BRANDS = [
  'amazon',
  'flipkart',
  'apple',
  'airpods',
  'nike',
  'samsung',
  'meesho',
  'myntra',
  'iphone',
  'rolex',
];

const HIGH_RISK_TLDS = [
  '.xyz',
  '.top',
  '.click',
  '.buzz',
  '.tk',
  '.ml',
  '.ga',
  '.cf',
  '.gq',
  '.icu',
  '.vip',
  '.shop',
  '.online',
  '.site',
  '.store',
];

const URL_SHORTENERS = ['bit.ly', 'tinyurl.com', 't.co', 'cutt.ly'];
const SOCIAL_SELLERS = ['instagram.com', 'wa.me', 't.me', 'facebook.com'];
const SCAM_KEYWORDS = [
  'firstcopy',
  'first-copy',
  'replica',
  'clone',
  '7a',
  'free-gift',
  '90-off',
  'giveaway',
  'lucky-draw',
  'flash-loot',
  'cheap-airpods',
];

const MULTI_PART_SUFFIXES = new Set([
  'co.in',
  'com.in',
  'co.uk',
  'com.au',
  'org.in',
  'net.in',
]);

function extractApexDomain(hostname: string): string {
  const parts = hostname.toLowerCase().split('.').filter(Boolean);
  if (parts.length <= 2) return parts.join('.');
  const lastTwo = `${parts[parts.length - 2]}.${parts[parts.length - 1]}`;
  if (MULTI_PART_SUFFIXES.has(lastTwo) && parts.length >= 3) {
    return `${parts[parts.length - 3]}.${lastTwo}`;
  }
  return lastTwo;
}

function isHostMatching(hostname: string, domain: string): boolean {
  return hostname === domain || hostname.endsWith(`.${domain}`);
}

export function analyzeProductLink(input: LinkScanInput): LinkScanAnalysis {
  const rawInput = (input.url ?? '').trim();
  if (!rawInput || !rawInput.includes('.') || /\s/.test(rawInput)) {
    throw new Error('Please enter a valid website URL or domain (e.g., https://www.amazon.in/dp/...).');
  }

  let parsed: URL;
  try {
    parsed = new URL(/^https?:\/\//i.test(rawInput) ? rawInput : `https://${rawInput}`);
  } catch {
    throw new Error('Invalid URL format. Please enter a valid shopping link.');
  }

  const hostname = parsed.hostname.toLowerCase().replace(/\.$/, '');
  if (!hostname || !hostname.includes('.') || hostname.startsWith('.') || hostname.length < 4) {
    throw new Error('Invalid domain name. Please enter a full website link.');
  }

  const apexDomain = extractApexDomain(hostname);
  const fullLower = parsed.href.toLowerCase();
  const isHttps = parsed.protocol === 'https:';
  const isOfficialDomain = OFFICIAL_APEX_DOMAINS.some((d) => isHostMatching(hostname, d));
  const isRawIp = /^\d{1,3}(\.\d{1,3}){3}$/.test(hostname);

  let score = 70;
  const rules: LinkRuleHit[] = [
    {
      rule: 'Baseline Unknown Domain Score',
      impact: 70,
      detail: `Starting baseline before domain, protocol, keyword, and price checks for "${hostname}".`,
    },
  ];

  if (isOfficialDomain) {
    score += 24;
    rules.push({
      rule: 'Official Verified Retailer Domain',
      impact: 24,
      detail: `"${apexDomain}" matches the verified official brand/marketplace registry.`,
    });
  }

  const normalizedHost = hostname
    .replace(/0/g, 'o')
    .replace(/1/g, 'l')
    .replace(/3/g, 'e')
    .replace(/5/g, 's');
  const impersonatedBrand = !isOfficialDomain
    ? PROTECTED_BRANDS.find((b) => normalizedHost.includes(b))
    : undefined;
  if (impersonatedBrand) {
    score -= 48;
    rules.push({
      rule: 'Brand Impersonation / Typosquatting',
      impact: -48,
      detail: `Hostname "${hostname}" contains "${impersonatedBrand}", but apex domain "${apexDomain}" is NOT official.`,
    });
  }

  if (isHttps) {
    score += 5;
    rules.push({
      rule: 'HTTPS Encryption',
      impact: 5,
      detail: 'Site uses encrypted HTTPS transport.',
    });
  } else {
    score -= 25;
    rules.push({
      rule: 'Insecure HTTP Protocol',
      impact: -25,
      detail: 'Link uses unencrypted http:// instead of https://.',
    });
  }

  const matchedTld = !isOfficialDomain
    ? HIGH_RISK_TLDS.find((tld) => hostname.endsWith(tld))
    : undefined;
  if (matchedTld) {
    score -= 24;
    rules.push({
      rule: 'High-Risk / Disposable TLD',
      impact: -24,
      detail: `Domain uses high-risk extension "${matchedTld}" commonly associated with counterfeit storefronts.`,
    });
  }

  if (isRawIp) {
    score -= 40;
    rules.push({
      rule: 'Raw IP Address URL',
      impact: -40,
      detail: `URL points directly to IP address "${hostname}" instead of a registered domain.`,
    });
  }

  const matchedShortener = URL_SHORTENERS.find((s) => isHostMatching(hostname, s));
  if (matchedShortener) {
    score -= 22;
    rules.push({
      rule: 'URL Shortener Obfuscation',
      impact: -22,
      detail: `Link hides its true destination behind shortener "${matchedShortener}".`,
    });
  }

  const matchedSocial = SOCIAL_SELLERS.find((s) => isHostMatching(hostname, s));
  if (matchedSocial) {
    score -= 20;
    rules.push({
      rule: 'Unverified Social Seller Channel',
      impact: -20,
      detail: `Seller link routes through "${matchedSocial}" without official marketplace buyer protection.`,
    });
  }

  const matchedKeywords = SCAM_KEYWORDS.filter((kw) => fullLower.includes(kw));
  if (matchedKeywords.length > 0) {
    score -= 28;
    rules.push({
      rule: 'Counterfeit / Scam Keywords',
      impact: -28,
      detail: `Detected suspicious URL keyword(s): ${matchedKeywords.join(', ')}.`,
    });
  }

  const hyphenCount = (hostname.match(/-/g) || []).length;
  const dotCount = (hostname.match(/\./g) || []).length;
  if (hyphenCount >= 3 || dotCount >= 4) {
    score -= 15;
    rules.push({
      rule: 'Suspicious Hostname Structure',
      impact: -15,
      detail: `Detected ${hyphenCount} hyphen(s) and ${dotCount} dot(s) in hostname "${hostname}".`,
    });
  }

  let discountPercent: number | null = null;
  if (
    typeof input.listedPriceInr === 'number' &&
    typeof input.mrpInr === 'number' &&
    Number.isFinite(input.listedPriceInr) &&
    Number.isFinite(input.mrpInr) &&
    input.mrpInr > 0 &&
    input.listedPriceInr >= 0
  ) {
    discountPercent = Math.round(((input.mrpInr - input.listedPriceInr) / input.mrpInr) * 100);
    if (input.listedPriceInr > input.mrpInr) {
      score -= 15;
      rules.push({
        rule: 'Over-MRP Pricing Anomaly',
        impact: -15,
        detail: `Listed price (INR ${input.listedPriceInr}) exceeds MRP (INR ${input.mrpInr}).`,
      });
    } else if (discountPercent >= 80) {
      score -= 38;
      rules.push({
        rule: 'Extreme Counterfeit Discount (>=80%)',
        impact: -38,
        detail: `INR ${input.listedPriceInr} vs MRP INR ${input.mrpInr} (${discountPercent}% off).`,
      });
    } else if (discountPercent >= 65) {
      score -= 24;
      rules.push({
        rule: 'Steep Discount Anomaly (65–79%)',
        impact: -24,
        detail: `INR ${input.listedPriceInr} vs MRP INR ${input.mrpInr} (${discountPercent}% off).`,
      });
    } else if (discountPercent >= 45) {
      score -= 10;
      rules.push({
        rule: 'Aggressive Discount Warning (45–64%)',
        impact: -10,
        detail: `INR ${input.listedPriceInr} vs MRP INR ${input.mrpInr} (${discountPercent}% off).`,
      });
    } else {
      score += 5;
      rules.push({
        rule: 'Normal Retail Price Range (0–44% off)',
        impact: 5,
        detail: `INR ${input.listedPriceInr} vs MRP INR ${input.mrpInr} (${discountPercent}% off).`,
      });
    }
  }

  const trustScore = Math.max(5, Math.min(98, Math.round(score)));
  const status: VerificationStatus =
    trustScore >= 80 ? 'VERIFIED' : trustScore >= 50 ? 'SUSPICIOUS' : 'HIGH_RISK';

  const findings = rules
    .filter((r) => r.rule !== 'Baseline Unknown Domain Score')
    .map((r) => ({
      label: `${r.rule} (${r.impact >= 0 ? `+${r.impact}` : r.impact} pts)`,
      status: (r.impact > 0 ? 'pass' : r.impact <= -24 ? 'fail' : 'warn') as 'pass' | 'warn' | 'fail',
      detail: r.detail,
    }));

  const negativeRules = rules.filter((r) => r.impact < 0);
  const reasons =
    negativeRules.length > 0
      ? negativeRules.map((r) => `${r.rule} (${r.impact} pts): ${r.detail}`)
      : rules
          .filter((r) => r.rule !== 'Baseline Unknown Domain Score')
          .map((r) => `${r.rule} (+${r.impact} pts): ${r.detail}`);

  const suggestions =
    status === 'VERIFIED'
      ? [`Confirm seller rating and warranty coverage on ${apexDomain} before checkout.`]
      : status === 'SUSPICIOUS'
        ? ['Verify authorized dealer status before sending online payment.']
        : ['Do NOT enter card, UPI, or personal details on this website.'];

  return {
    normalizedUrl: parsed.href,
    hostname,
    apexDomain,
    isHttps,
    isOfficialDomain,
    discountPercent,
    trustScore,
    status,
    rules,
    findings,
    reasons,
    suggestions,
  };
}

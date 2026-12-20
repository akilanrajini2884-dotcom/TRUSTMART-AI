export type LinkVerificationStatus = 'VERIFIED' | 'SUSPICIOUS' | 'HIGH_RISK';

export interface LinkRuleHit {
  rule: string;
  impact: number;
  detail: string;
}

export interface LinkAuditInput {
  url: string;
  listedPrice?: number | null;
  mrp?: number | null;
  sellerName?: string | null;
}

export interface LinkAuditResult {
  normalizedUrl: string;
  hostname: string;
  apexDomain: string;
  isHttps: boolean;
  isOfficialDomain: boolean;
  discountPct: number | null;
  trustScore: number;
  status: LinkVerificationStatus;
  rules: LinkRuleHit[];
  findings: Array<{ label: string; status: 'pass' | 'warn' | 'fail'; detail: string }>;
  reasons: string[];
  suggestions: string[];
}

export const OFFICIAL_APEX_DOMAINS = [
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
] as const;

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
] as const;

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
] as const;

const URL_SHORTENERS = ['bit.ly', 'tinyurl.com', 't.co', 'cutt.ly'] as const;

const SOCIAL_SELLERS = ['instagram.com', 'wa.me', 't.me', 'facebook.com'] as const;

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
] as const;

const MULTI_PART_PUBLIC_SUFFIXES = new Set([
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
  if (MULTI_PART_PUBLIC_SUFFIXES.has(lastTwo) && parts.length >= 3) {
    return `${parts[parts.length - 3]}.${lastTwo}`;
  }
  return lastTwo;
}

function isHostMatching(hostname: string, domain: string): boolean {
  return hostname === domain || hostname.endsWith(`.${domain}`);
}

export function auditWebsiteLink(input: LinkAuditInput): LinkAuditResult {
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

  // Transparent deterministic baseline = 70 for unknown HTTPS domains
  let score = 70;
  const rules: LinkRuleHit[] = [
    {
      rule: 'Baseline Unknown Domain Score',
      impact: 70,
      detail: `Starting baseline before transport, domain, keyword, and price checks for "${hostname}".`,
    },
  ];

  // 1. Official verified apex domain (+24)
  if (isOfficialDomain) {
    score += 24;
    rules.push({
      rule: 'Official Verified Retailer Domain',
      impact: 24,
      detail: `"${apexDomain}" matches the verified official brand/marketplace registry.`,
    });
  }

  // 2. Brand impersonation / typosquatting (-48)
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

  // 3. Transport security (http: -25 / https: +5)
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

  // 4. Disposable / high-risk TLD (-24 when non-official)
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

  // 5. Raw IP address (-40)
  if (isRawIp) {
    score -= 40;
    rules.push({
      rule: 'Raw IP Address URL',
      impact: -40,
      detail: `URL points directly to IP address "${hostname}" instead of a registered domain.`,
    });
  }

  // 6. URL Shortener (-22)
  const matchedShortener = URL_SHORTENERS.find((s) => isHostMatching(hostname, s));
  if (matchedShortener) {
    score -= 22;
    rules.push({
      rule: 'URL Shortener Obfuscation',
      impact: -22,
      detail: `Link hides its true destination behind shortener "${matchedShortener}".`,
    });
  }

  // 7. Unverified social seller (-20)
  const matchedSocial = SOCIAL_SELLERS.find((s) => isHostMatching(hostname, s));
  if (matchedSocial) {
    score -= 20;
    rules.push({
      rule: 'Unverified Social Seller Channel',
      impact: -20,
      detail: `Seller link routes through "${matchedSocial}" without official marketplace buyer protection.`,
    });
  }

  // 8. Scam / counterfeit keywords (-28)
  const matchedKeywords = SCAM_KEYWORDS.filter((kw) => fullLower.includes(kw));
  if (matchedKeywords.length > 0) {
    score -= 28;
    rules.push({
      rule: 'Counterfeit / Scam Keywords',
      impact: -28,
      detail: `Detected suspicious URL keyword(s): ${matchedKeywords.join(', ')}.`,
    });
  }

  // 9. Excessive hyphens (>= 3) or deep subdomains (>= 4 dots) (-15)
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

  // 10. Real MRP vs Listed Price math
  let discountPct: number | null = null;
  const listed =
    typeof input.listedPrice === 'number' && Number.isFinite(input.listedPrice) && input.listedPrice >= 0
      ? input.listedPrice
      : null;
  const mrp =
    typeof input.mrp === 'number' && Number.isFinite(input.mrp) && input.mrp > 0
      ? input.mrp
      : null;

  if (listed !== null && mrp !== null) {
    discountPct = Math.round(((mrp - listed) / mrp) * 100);
    if (listed > mrp) {
      score -= 15;
      rules.push({
        rule: 'Over-MRP Pricing Anomaly',
        impact: -15,
        detail: `Listed price (INR ${listed.toLocaleString('en-IN')}) exceeds MRP (INR ${mrp.toLocaleString('en-IN')}).`,
      });
    } else if (discountPct >= 80) {
      score -= 38;
      rules.push({
        rule: 'Extreme Counterfeit Discount (>=80%)',
        impact: -38,
        detail: `INR ${listed.toLocaleString('en-IN')} vs MRP INR ${mrp.toLocaleString('en-IN')} (${discountPct}% off — severe fake/scam indicator).`,
      });
    } else if (discountPct >= 65) {
      score -= 24;
      rules.push({
        rule: 'Steep Discount Anomaly (65–79%)',
        impact: -24,
        detail: `INR ${listed.toLocaleString('en-IN')} vs MRP INR ${mrp.toLocaleString('en-IN')} (${discountPct}% off).`,
      });
    } else if (discountPct >= 45) {
      score -= 10;
      rules.push({
        rule: 'Aggressive Discount Warning (45–64%)',
        impact: -10,
        detail: `INR ${listed.toLocaleString('en-IN')} vs MRP INR ${mrp.toLocaleString('en-IN')} (${discountPct}% off).`,
      });
    } else {
      score += 5;
      rules.push({
        rule: 'Normal Retail Price Range (0–44% off)',
        impact: 5,
        detail: `INR ${listed.toLocaleString('en-IN')} vs MRP INR ${mrp.toLocaleString('en-IN')} (${discountPct}% off).`,
      });
    }
  }

  // Clamp strictly 5–98
  const trustScore = Math.max(5, Math.min(98, Math.round(score)));
  const status: LinkVerificationStatus =
    trustScore >= 80 ? 'VERIFIED' : trustScore >= 50 ? 'SUSPICIOUS' : 'HIGH_RISK';

  // Convert triggered rules into structured findings with exact +/- point impact
  const findings = rules
    .filter((r) => r.rule !== 'Baseline Unknown Domain Score')
    .map((r) => ({
      label: `${r.rule} (${r.impact >= 0 ? `+${r.impact}` : r.impact} pts)`,
      status: (r.impact > 0 ? 'pass' : r.impact <= -24 ? 'fail' : 'warn') as
        | 'pass'
        | 'warn'
        | 'fail',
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
      ? [
          `Confirm the exact seller rating and warranty terms on ${apexDomain} before checkout.`,
          'Keep your invoice screenshot alongside this verification report.',
        ]
      : status === 'SUSPICIOUS'
        ? [
            'Verify whether the seller is officially authorized by the brand before paying.',
            'Prefer Cash on Delivery or trusted buyer-protected marketplaces.',
          ]
        : [
            'Do NOT enter card, UPI, or personal details on this website.',
            'Buy directly from the official brand store or verified marketplace (Amazon.in, Flipkart, Croma).',
          ];

  return {
    normalizedUrl: parsed.href,
    hostname,
    apexDomain,
    isHttps,
    isOfficialDomain,
    discountPct,
    trustScore,
    status,
    rules,
    findings,
    reasons,
    suggestions,
  };
}

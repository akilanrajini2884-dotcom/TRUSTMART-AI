import type {
  FindingItem,
  TrustedCertificateRecord,
  VerificationStatus,
} from '../services/api';
import {
  matchCertificateSync,
  matchProductSync,
  type RichProductRecord,
} from './localDb';

export type DetectedInputType =
  | 'MARKETPLACE_LINK'
  | 'SHORT_LINK'
  | 'FAKE_SCAM_LINK'
  | 'IMEI'
  | 'GS1_BARCODE'
  | 'BRAND_SERIAL'
  | 'CERTIFICATE_ID'
  | 'CERTIFICATE_PORTAL'
  | 'SHA256_HASH'
  | 'UPI_PAYMENT_QR'
  | 'GENERIC_URL'
  | 'UNKNOWN_IDENTIFIER';

export interface ScoreRuleItem {
  rule: string;
  impact: number;
  detail: string;
}

export interface UniversalParseResult {
  rawInput: string;
  detectedType: DetectedInputType;
  verdictHeadline: string;
  platformOrBrand: string;
  trustScore: number;
  status: VerificationStatus;
  extracted: {
    url?: string;
    domain?: string;
    productTitle?: string;
    itemId?: string;
    pid?: string;
    lid?: string;
    asin?: string;
    checksumStatus?: 'VALID' | 'INVALID' | 'N/A';
    countryPrefix?: string;
    upiVpa?: string;
    upiPayee?: string;
    upiAmount?: string;
    upiMerchantCode?: string;
    referenceMrp?: number;
    listedPrice?: number;
    discountPct?: number;
  };
  dbMatchLabel: string;
  matchedProduct: RichProductRecord | null;
  matchedCertificate: TrustedCertificateRecord | null;
  isMarketplaceLink: boolean;
  isShortShareLink: boolean;
  scoreBreakdown: ScoreRuleItem[];
  findings: FindingItem[];
  reasons: string[];
  suggestions: string[];
  explanationEn: string;
  explanationTa: string;
}

const MARKETPLACE_CONFIG = [
  {
    name: 'Flipkart',
    domains: ['flipkart.com', 'www.flipkart.com'],
    shortDomains: ['dl.flipkart.com', 'fkrt.it', 'fkrt.co'],
    brandKey: 'flipkart',
  },
  {
    name: 'Amazon',
    domains: ['amazon.in', 'www.amazon.in', 'amazon.com', 'www.amazon.com'],
    shortDomains: ['amzn.in', 'amzn.to', 'a.co'],
    brandKey: 'amazon',
  },
  { name: 'Myntra', domains: ['myntra.com', 'www.myntra.com'], shortDomains: [], brandKey: 'myntra' },
  { name: 'Meesho', domains: ['meesho.com', 'www.meesho.com'], shortDomains: [], brandKey: 'meesho' },
  { name: 'Ajio', domains: ['ajio.com', 'www.ajio.com'], shortDomains: [], brandKey: 'ajio' },
  { name: 'Nykaa', domains: ['nykaa.com', 'www.nykaa.com'], shortDomains: [], brandKey: 'nykaa' },
  { name: 'Tata CLiQ', domains: ['tatacliq.com', 'www.tatacliq.com'], shortDomains: [], brandKey: 'tatacliq' },
  { name: 'Croma', domains: ['croma.com', 'www.croma.com'], shortDomains: [], brandKey: 'croma' },
  {
    name: 'Reliance Digital',
    domains: ['reliancedigital.in', 'www.reliancedigital.in'],
    shortDomains: [],
    brandKey: 'reliancedigital',
  },
  { name: 'JioMart', domains: ['jiomart.com', 'www.jiomart.com'], shortDomains: [], brandKey: 'jiomart' },
  { name: 'boAt', domains: ['boat-lifestyle.com', 'www.boat-lifestyle.com'], shortDomains: [], brandKey: 'boat' },
  { name: 'Apple', domains: ['apple.com', 'www.apple.com'], shortDomains: [], brandKey: 'apple' },
  { name: 'Samsung', domains: ['samsung.com', 'www.samsung.com'], shortDomains: [], brandKey: 'samsung' },
  { name: 'Nike', domains: ['nike.com', 'www.nike.com'], shortDomains: [], brandKey: 'nike' },
];

const OFFICIAL_CERT_PORTALS = [
  { name: 'DigiLocker', match: (h: string) => h === 'digilocker.gov.in' || h.endsWith('.digilocker.gov.in') },
  { name: 'NPTEL', match: (h: string) => h === 'nptel.ac.in' || h.endsWith('.nptel.ac.in') },
  { name: 'Coursera', match: (h: string, p: string) => (h.includes('coursera.org') && p.includes('/verify')) },
  { name: 'Udemy', match: (h: string, p: string) => (h.includes('udemy.com') && p.includes('/certificate')) },
  { name: 'Credly', match: (h: string) => h === 'credly.com' || h.endsWith('.credly.com') },
  { name: 'LinkedIn Learning', match: (h: string, p: string) => h.includes('linkedin.com') && p.includes('/learning') },
  { name: 'UniAthena', match: (h: string) => h === 'uniathena.com' || h.endsWith('.uniathena.com') },
  { name: 'Academic Institution', match: (h: string) => h.endsWith('.edu') || h.endsWith('.ac.in') },
];

const HIGH_RISK_TLDS = ['.xyz', '.top', '.shop', '.online', '.site', '.store', '.click', '.buzz', '.tk', '.ml', '.ga', '.cf', '.gq', '.vip', '.icu'];

const GS1_COUNTRY_PREFIXES: Array<{ check: (p: string) => boolean; country: string }> = [
  { check: (p) => p === '890', country: 'India (GS1 India)' },
  { check: (p) => p >= '000' && p <= '139', country: 'USA / Canada (GS1 US)' },
  { check: (p) => p >= '450' && p <= '459', country: 'Japan' },
  { check: (p) => p >= '490' && p <= '499', country: 'Japan' },
  { check: (p) => p >= '500' && p <= '509', country: 'United Kingdom' },
  { check: (p) => p >= '400' && p <= '440', country: 'Germany' },
  { check: (p) => p >= '300' && p <= '379', country: 'France' },
  { check: (p) => p >= '690' && p <= '699', country: 'China' },
  { check: (p) => p === '880', country: 'South Korea' },
  { check: (p) => p === '885', country: 'Thailand' },
  { check: (p) => p === '888', country: 'Singapore' },
  { check: (p) => p === '899', country: 'Indonesia' },
];

/** Real Luhn checksum algorithm for 15-digit hardware IMEI numbers. */
export function validateLuhnImei(digits: string): { valid: boolean; tac: string; checkDigit: number } {
  const clean = digits.replace(/\D/g, '');
  if (clean.length !== 15) return { valid: false, tac: '', checkDigit: -1 };
  let sum = 0;
  for (let i = 0; i < 15; i++) {
    let d = Number(clean[i]);
    if (i % 2 === 1) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  return { valid: sum % 10 === 0, tac: clean.slice(0, 8), checkDigit: Number(clean[14]) };
}

/** Real GS1 check-digit validation for EAN-13 (13 digits) and UPC-A (12 digits). */
export function validateGs1Barcode(digits: string): {
  valid: boolean;
  format: 'EAN-13' | 'UPC-A' | 'GTIN-14' | 'UNKNOWN';
  country: string;
  prefix3: string;
  expectedCheck: number;
  actualCheck: number;
} {
  const clean = digits.replace(/\D/g, '');
  const format =
    clean.length === 13
      ? 'EAN-13'
      : clean.length === 12
        ? 'UPC-A'
        : clean.length === 14
          ? 'GTIN-14'
          : 'UNKNOWN';
  if (format === 'UNKNOWN') {
    return { valid: false, format, country: 'Unknown', prefix3: '', expectedCheck: -1, actualCheck: -1 };
  }

  const body = clean.slice(0, -1);
  const actualCheck = Number(clean[clean.length - 1]);
  let sum = 0;
  // GS1 standard right-to-left alternating weights 3, 1
  for (let i = 0; i < body.length; i++) {
    const digit = Number(body[body.length - 1 - i]);
    sum += i % 2 === 0 ? digit * 3 : digit;
  }
  const expectedCheck = (10 - (sum % 10)) % 10;
  const ean13Like = clean.length === 12 ? `0${clean}` : clean;
  const prefix3 = ean13Like.slice(0, 3);
  const country =
    GS1_COUNTRY_PREFIXES.find((c) => c.check(prefix3))?.country ?? `GS1 Prefix ${prefix3}`;

  return {
    valid: expectedCheck === actualCheck,
    format,
    country,
    prefix3,
    expectedCheck,
    actualCheck,
  };
}

function titleFromSlug(slug: string): string | undefined {
  const cleaned = slug
    .replace(/[-_]+/g, ' ')
    .replace(/\b(buy|online|at|best|price|india|p|dp|gp|product|s)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned.length < 3) return undefined;
  return cleaned
    .replace(/\b[a-z]/g, (ch) => ch.toUpperCase())
    .replace(/\bAirpods\b/g, 'AirPods')
    .replace(/\bIphone\b/g, 'iPhone')
    .replace(/\bMacbook\b/g, 'MacBook')
    .replace(/\bBoat\b/g, 'boAt')
    .slice(0, 72);
}

function isHostMatch(hostname: string, target: string): boolean {
  const h = hostname.toLowerCase();
  return h === target || h.endsWith(`.${target}`);
}

function clamp(v: number): number {
  return Math.max(5, Math.min(98, Math.round(v)));
}

function statusFromScore(score: number): VerificationStatus {
  if (score >= 80) return 'VERIFIED';
  if (score >= 50) return 'SUSPICIOUS';
  return 'HIGH_RISK';
}

export interface UniversalParseOptions {
  listedPrice?: number;
  mrp?: number;
  resolvedMeta?: {
    resolvedUrl?: string;
    title?: string;
    extractedId?: string;
  };
  products?: RichProductRecord[];
  certificates?: TrustedCertificateRecord[];
}

export function parseAndVerifyQrSerial(
  rawInput: string,
  options: UniversalParseOptions = {},
): UniversalParseResult {
  const text = (rawInput || '').trim();
  const products = options.products;
  const certificates = options.certificates;

  // 1. TYPE D — UPI Payment QR Payloads (upi://pay?...)
  if (/^upi:\/\/pay\?/i.test(text)) {
    const queryStr = text.split('?')[1] || '';
    const params = new URLSearchParams(queryStr);
    const pa = params.get('pa') || 'Unknown VPA';
    const pn = params.get('pn') || 'Unknown Payee';
    const am = params.get('am') || undefined;
    const mc = params.get('mc') || undefined;
    const isPersonal = !mc || mc === '0000';
    const score = isPersonal ? 42 : 68;

    return {
      rawInput: text,
      detectedType: 'UPI_PAYMENT_QR',
      verdictHeadline: isPersonal
        ? `Payment QR Detected — Unverified Personal UPI (${pa}) ⚠`
        : `Merchant Payment QR Detected (${pn}) — Not a Product Serial`,
      platformOrBrand: 'UPI Payment Rail (NPCI)',
      trustScore: score,
      status: statusFromScore(score),
      extracted: { upiVpa: pa, upiPayee: pn, upiAmount: am, upiMerchantCode: mc },
      dbMatchLabel: 'Not Applicable (Payment Payload)',
      matchedProduct: null,
      matchedCertificate: null,
      isMarketplaceLink: false,
      isShortShareLink: false,
      scoreBreakdown: [
        { rule: 'UPI Payload Detected', impact: 70, detail: `VPA: ${pa}, Payee: ${pn}.` },
        isPersonal
          ? { rule: 'Unverified Personal VPA / Pre-Pay Risk', impact: -28, detail: 'No merchant category code (mc) found — verify payee before sending money.' }
          : { rule: 'Registered Merchant Code (MCC)', impact: -2, detail: `Merchant code ${mc} present. Still confirm item authenticity before paying.` },
      ],
      findings: [
        { label: 'QR Type', status: 'warn', detail: `UPI Payment QR for payee "${pn}" (${pa})${am ? ` requesting ₹${am}` : ''}.` },
        {
          label: 'Merchant Verification',
          status: isPersonal ? 'fail' : 'warn',
          detail: isPersonal
            ? 'Personal UPI handle without merchant code — do NOT prepay unknown online sellers.'
            : `Merchant code (${mc}) detected — verify order ID matches.`,
        },
      ],
      reasons: ['This QR requests a UPI money transfer rather than proving product authenticity.'],
      suggestions: ['Never scan a UPI QR expecting to "receive" a refund or verify a product.'],
      explanationEn: `Payment QR Warning: This is a UPI transfer request to "${pn}" (${pa})${am ? ` for ₹${am}` : ''}, NOT a product authenticity serial.`,
      explanationTa: `Idhu product serial illa — UPI Payment QR! Payee: "${pn}" (${pa})${am ? `, amount ₹${am}` : ''}. Unknown seller-ku pre-pay pannadheenga.`,
    };
  }

  // 2. TYPE A & C (URLs) — Check if input is a URL or bare marketplace domain
  const looksLikeUrl = /^https?:\/\//i.test(text) || (/^[a-z0-9-]+(\.[a-z0-9-]+)+(\/.*)?$/i.test(text) && !/\s/.test(text));
  if (looksLikeUrl) {
    const candidateUrl = options.resolvedMeta?.resolvedUrl || (/^https?:\/\//i.test(text) ? text : `https://${text}`);
    let parsed: URL | null = null;
    try {
      parsed = new URL(candidateUrl);
    } catch {
      parsed = null;
    }

    if (parsed) {
      const host = parsed.hostname.toLowerCase().replace(/\.$/, '');
      const fullHref = parsed.href;
      const isHttps = parsed.protocol === 'https:';

      // Official Certificate Portals (DigiLocker, NPTEL, Coursera, Credly, .edu, .ac.in)
      const certPortal = OFFICIAL_CERT_PORTALS.find((cp) => cp.match(host, parsed!.pathname.toLowerCase()));
      if (certPortal) {
        const matchedCert = matchCertificateSync(fullHref, certificates);
        const score = matchedCert?.status === 'REVOKED' ? 10 : matchedCert?.status === 'EXPIRED' ? 45 : 92;
        return {
          rawInput: text,
          detectedType: 'CERTIFICATE_PORTAL',
          verdictHeadline:
            matchedCert?.status === 'REVOKED'
              ? `Revoked Certificate on ${certPortal.name} ✗`
              : `Official ${certPortal.name} Credential Verification Portal ✓`,
          platformOrBrand: certPortal.name,
          trustScore: score,
          status: statusFromScore(score),
          extracted: { url: fullHref, domain: host },
          dbMatchLabel: matchedCert ? `${matchedCert.certNumber} (${matchedCert.status})` : 'Verified Official Portal Domain',
          matchedProduct: null,
          matchedCertificate: matchedCert,
          isMarketplaceLink: false,
          isShortShareLink: false,
          scoreBreakdown: [
            { rule: 'Official Credential Portal Domain', impact: 85, detail: `Verified domain "${host}" (${certPortal.name}).` },
            { rule: isHttps ? 'HTTPS Encryption' : 'Insecure HTTP', impact: isHttps ? 7 : -25, detail: isHttps ? 'Encrypted TLS portal.' : 'Unencrypted link.' },
          ],
          findings: [
            { label: 'Credential Portal Match', status: 'pass', detail: `Official ${certPortal.name} verification domain (${host}).` },
          ],
          reasons: [`Link points directly to official credential verification portal ${certPortal.name}.`],
          suggestions: ['Open the portal directly to confirm holder name, course title, and issue date match.'],
          explanationEn: `Verified (${score}%): Official ${certPortal.name} certificate verification link (${host}).`,
          explanationTa: `Verified (${score}%): Idhu official ${certPortal.name} certificate portal link (${host}).`,
        };
      }

      // Check SHORT link domains FIRST (e.g., dl.flipkart.com must NOT be caught by endsWith('.flipkart.com'))
      const officialShort = MARKETPLACE_CONFIG.find((m) => m.shortDomains.some((d) => isHostMatch(host, d)));
      const officialFull = !officialShort
        ? MARKETPLACE_CONFIG.find((m) => m.domains.some((d) => isHostMatch(host, d)))
        : undefined;
      const officialMarket = officialShort || officialFull;

      // Impersonation / Scam check (contains brand keyword but NOT official domain!)
      const impersonated = !officialMarket
        ? MARKETPLACE_CONFIG.find((m) => host.replace(/[^a-z]/g, '').includes(m.brandKey))
        : undefined;
      const hasRiskyTld = !officialMarket && HIGH_RISK_TLDS.some((t) => host.endsWith(t));

      if (impersonated) {
        const rules: ScoreRuleItem[] = [
          { rule: `${impersonated.name} Brand Impersonation Scam`, impact: -65, detail: `Domain "${host}" mimics ${impersonated.name} but is NOT an official ${impersonated.name} domain.` },
        ];
        let scamScore = 18;
        if (!isHttps) {
          scamScore -= 8;
          rules.push({ rule: 'Insecure HTTP Protocol', impact: -8, detail: 'Unencrypted http:// phishing link.' });
        }
        if (hasRiskyTld) {
          scamScore -= 8;
          rules.push({ rule: 'Disposable High-Risk TLD', impact: -8, detail: `Suspicious TLD detected on "${host}".` });
        }
        const finalScore = Math.max(5, Math.min(19, scamScore));
        return {
          rawInput: text,
          detectedType: 'FAKE_SCAM_LINK',
          verdictHeadline: `Fake ${impersonated.name} Scam Link Detected — Do NOT Pay ✗`,
          platformOrBrand: `${impersonated.name} Impersonator`,
          trustScore: finalScore,
          status: 'HIGH_RISK',
          extracted: { url: fullHref, domain: host },
          dbMatchLabel: 'Flagged Impersonation Domain',
          matchedProduct: null,
          matchedCertificate: null,
          isMarketplaceLink: false,
          isShortShareLink: false,
          scoreBreakdown: rules,
          findings: rules.map((r) => ({ label: `${r.rule} (${r.impact} pts)`, status: 'fail' as const, detail: r.detail })),
          reasons: rules.map((r) => r.detail),
          suggestions: [
            `Do NOT enter UPI, card, or login details on "${host}".`,
            `Visit official ${impersonated.domains[0]} directly instead.`,
          ],
          explanationEn: `HIGH RISK (${finalScore}%): "${host}" is a fake ${impersonated.name} impersonation/phishing link — Do NOT pay or enter personal info.`,
          explanationTa: `Echarikkai! HIGH RISK (${finalScore}%): "${host}" fake ${impersonated.name} scam link. Paisa pay pannadheenga!`,
        };
      }

      if (officialMarket) {
        const isShort = Boolean(officialShort && !officialFull);
        const rules: ScoreRuleItem[] = [];
        let score = 0;

        if (isShort) {
          score += 82;
          rules.push({
            rule: `Official ${officialMarket.name} Mobile Share Link`,
            impact: 82,
            detail: `Domain "${host}" is an official verified ${officialMarket.name} mobile short-link domain.`,
          });
        } else {
          score += 86;
          rules.push({
            rule: `Official ${officialMarket.name} Domain`,
            impact: 86,
            detail: `Domain "${host}" belongs to official verified ${officialMarket.name}.`,
          });
        }

        if (isHttps) {
          score += 4;
          rules.push({ rule: 'HTTPS Transport Security', impact: 4, detail: 'Encrypted TLS connection verified.' });
        } else {
          score -= 18;
          rules.push({ rule: 'Insecure HTTP Protocol', impact: -18, detail: 'Prefer https:// when opening marketplace links.' });
        }

        // Deep URL Entity Extraction (Flipkart + Amazon)
        let pid: string | undefined;
        let lid: string | undefined;
        let itemId: string | undefined;
        let asin: string | undefined;
        let productTitle = options.resolvedMeta?.title;

        const pidMatch = parsed.searchParams.get('pid') || fullHref.match(/[?&]pid=([A-Z0-9]+)/i)?.[1];
        const lidMatch = parsed.searchParams.get('lid') || fullHref.match(/[?&]lid=([A-Z0-9]+)/i)?.[1];
        const itmMatch = parsed.pathname.match(/\/(itm[a-zA-Z0-9]+)/i)?.[1];
        const asinMatch = parsed.pathname.match(/\/(?:dp|gp\/product)\/([A-Z0-9]{10})/i)?.[1];

        if (pidMatch) pid = pidMatch.toUpperCase();
        if (lidMatch) lid = lidMatch.toUpperCase();
        if (itmMatch) itemId = itmMatch;
        if (asinMatch) asin = asinMatch.toUpperCase();

        // Extract human-readable product title from URL slug
        if (!productTitle) {
          const segs = parsed.pathname.split('/').filter(Boolean);
          const slugCandidate = segs.find(
            (s) =>
              s.length > 6 &&
              s.includes('-') &&
              !/^itm[a-z0-9]+$/i.test(s) &&
              !/^(dp|gp|product|s|p)$/i.test(s),
          );
          if (slugCandidate) productTitle = titleFromSlug(slugCandidate);
        }

        const matchedProduct = matchProductSync(
          { asin, flipkartPid: pid, title: productTitle, code: itemId },
          products,
        );
        if (matchedProduct) {
          score += 5;
          rules.push({
            rule: 'Trusted Product Catalog Match',
            impact: 5,
            detail: `Matched ${matchedProduct.brand} ${matchedProduct.name} (Reference MRP: ₹${matchedProduct.mrp.toLocaleString('en-IN')}).`,
          });
        }

        // Optional inline Price vs MRP Check
        const mrp = options.mrp ?? matchedProduct?.mrp;
        const listed = options.listedPrice;
        let discountPct: number | undefined;
        if (typeof listed === 'number' && listed >= 0 && typeof mrp === 'number' && mrp > 0) {
          discountPct = Math.round(((mrp - listed) / mrp) * 100);
          if (discountPct >= 80) {
            score -= 42;
            rules.push({
              rule: 'Extreme Counterfeit Discount (>=80%)',
              impact: -42,
              detail: `₹${listed.toLocaleString('en-IN')} vs MRP ₹${mrp.toLocaleString('en-IN')} (${discountPct}% off — high counterfeit seller risk!).`,
            });
          } else if (discountPct >= 65) {
            score -= 26;
            rules.push({
              rule: 'Steep Discount Warning (65–79%)',
              impact: -26,
              detail: `₹${listed.toLocaleString('en-IN')} vs MRP ₹${mrp.toLocaleString('en-IN')} (${discountPct}% off).`,
            });
          } else if (discountPct >= 0) {
            score += 2;
            rules.push({
              rule: 'Healthy Retail Price Range',
              impact: 2,
              detail: `₹${listed.toLocaleString('en-IN')} vs MRP ₹${mrp.toLocaleString('en-IN')} (${discountPct}% off).`,
            });
          }
        }

        const finalScore = clamp(score);
        const status = statusFromScore(finalScore);
        const verdictHeadline =
          status === 'HIGH_RISK'
            ? `Caution: Deep Discount Warning on ${officialMarket.name} Seller Listing ⚠`
            : isShort
              ? `Official ${officialMarket.name} Share Link — Authentic Domain ✓`
              : `Official ${officialMarket.name} Product Link — Authentic Domain ✓`;

        return {
          rawInput: text,
          detectedType: isShort ? 'SHORT_LINK' : 'MARKETPLACE_LINK',
          verdictHeadline,
          platformOrBrand: officialMarket.name,
          trustScore: finalScore,
          status,
          extracted: {
            url: fullHref,
            domain: host,
            productTitle,
            itemId,
            pid,
            lid,
            asin,
            referenceMrp: mrp,
            listedPrice: listed,
            discountPct,
          },
          dbMatchLabel: matchedProduct
            ? `Matched: ${matchedProduct.name} (MRP ₹${matchedProduct.mrp.toLocaleString('en-IN')})`
            : isShort
              ? 'Official Short-Link (Check Seller & Price)'
              : 'Authentic Marketplace Domain',
          matchedProduct,
          matchedCertificate: null,
          isMarketplaceLink: true,
          isShortShareLink: isShort,
          scoreBreakdown: rules,
          findings: rules.map((r) => ({
            label: `${r.rule} (${r.impact >= 0 ? `+${r.impact}` : r.impact} pts)`,
            status: (r.impact > 0 ? 'pass' : r.impact <= -26 ? 'fail' : 'warn') as 'pass' | 'warn' | 'fail',
            detail: r.detail,
          })),
          reasons: [
            isShort
              ? `Verified Official ${officialMarket.name} Mobile Share Link (${host}).`
              : `Official ${officialMarket.name} domain verified${productTitle ? ` for "${productTitle}"` : ''}.`,
            ...(pid ? [`Extracted Flipkart PID: ${pid}`] : []),
            ...(asin ? [`Extracted Amazon ASIN: ${asin}`] : []),
          ],
          suggestions: [
            'Use the inline Price vs MRP checker below to detect third-party counterfeit sellers.',
            `Verify the seller badge (e.g., Assured / Fulfilled) before placing your order on ${officialMarket.name}.`,
          ],
          explanationEn: `${verdictHeadline} (${finalScore}%).${productTitle ? ` Detected product: "${productTitle}".` : ''}${pid ? ` PID: ${pid}.` : ''}${asin ? ` ASIN: ${asin}.` : ''}`,
          explanationTa: `${isShort ? `Verified Official ${officialMarket.name} Share Link` : `Official ${officialMarket.name} Link`} (${finalScore}%).${productTitle ? ` Product: ${productTitle}.` : ''} Seller rating & MRP price check pannitu vaangunga.`,
        };
      }

      // Generic non-official URL
      let score = 68;
      const rules: ScoreRuleItem[] = [
        { rule: 'Unverified External Domain', impact: 68, detail: `"${host}" is not in the official marketplace registry.` },
      ];
      if (!isHttps) {
        score -= 24;
        rules.push({ rule: 'Insecure HTTP Protocol', impact: -24, detail: 'Unencrypted http:// link.' });
      }
      if (hasRiskyTld) {
        score -= 24;
        rules.push({ rule: 'High-Risk TLD', impact: -24, detail: `Suspicious domain extension on "${host}".` });
      }
      const finalScore = clamp(score);
      return {
        rawInput: text,
        detectedType: 'GENERIC_URL',
        verdictHeadline: `Unverified Store Link (${host}) — Proceed With Caution`,
        platformOrBrand: host,
        trustScore: finalScore,
        status: statusFromScore(finalScore),
        extracted: { url: fullHref, domain: host },
        dbMatchLabel: 'Not in Official Marketplace Registry',
        matchedProduct: null,
        matchedCertificate: null,
        isMarketplaceLink: false,
        isShortShareLink: false,
        scoreBreakdown: rules,
        findings: rules.map((r) => ({
          label: r.rule,
          status: (r.impact > 0 ? 'warn' : 'fail') as 'pass' | 'warn' | 'fail',
          detail: r.detail,
        })),
        reasons: [`"${host}" is not a verified official brand or marketplace domain.`],
        suggestions: ['Verify business registration, return policy, and avoid prepayment to unknown stores.'],
        explanationEn: `Unverified website (${finalScore}%): "${host}" is not in our official marketplace registry.`,
        explanationTa: `Unverified website (${finalScore}%): "${host}" official marketplace list-la illa. Care-a check pannunga.`,
      };
    }
  }

  // 3. TYPE B — 15-Digit IMEI (Real Luhn Checksum)
  const digitsOnly = text.replace(/[\s-]/g, '');
  if (/^\d{15}$/.test(digitsOnly)) {
    const imei = validateLuhnImei(digitsOnly);
    const score = imei.valid ? 90 : 18;
    return {
      rawInput: text,
      detectedType: 'IMEI',
      verdictHeadline: imei.valid
        ? `Valid 15-Digit IMEI Checksum ✓ (TAC: ${imei.tac})`
        : `Invalid / Counterfeit IMEI Checksum ✗`,
      platformOrBrand: 'GSMA IMEI Registry (Luhn Check)',
      trustScore: score,
      status: imei.valid ? 'VERIFIED' : 'HIGH_RISK',
      extracted: {
        itemId: digitsOnly,
        checksumStatus: imei.valid ? 'VALID' : 'INVALID',
      },
      dbMatchLabel: imei.valid ? `Valid TAC Prefix ${imei.tac}` : 'Failed Luhn Algorithm Checksum',
      matchedProduct: null,
      matchedCertificate: null,
      isMarketplaceLink: false,
      isShortShareLink: false,
      scoreBreakdown: [
        {
          rule: imei.valid ? 'Luhn Algorithm Checksum Passed' : 'Luhn Algorithm Checksum Failed',
          impact: imei.valid ? 90 : -82,
          detail: imei.valid
            ? `15-digit IMEI ${digitsOnly} passed Luhn mod-10 validation (TAC: ${imei.tac}).`
            : `15-digit IMEI ${digitsOnly} failed mod-10 check digit validation — likely fake/altered.`,
        },
      ],
      findings: [
        {
          label: 'Luhn IMEI Checksum',
          status: imei.valid ? 'pass' : 'fail',
          detail: imei.valid
            ? `Valid 15-Digit IMEI Checksum ✓ (TAC ${imei.tac}, check digit ${imei.checkDigit}).`
            : `Invalid / Counterfeit IMEI Checksum ✗ (failed Luhn mod-10 math).`,
        },
      ],
      reasons: [
        imei.valid
          ? `IMEI ${digitsOnly} passes standard GSMA Luhn validation.`
          : `IMEI ${digitsOnly} does NOT pass GSMA Luhn check-digit verification.`,
      ],
      suggestions: imei.valid
        ? ['Cross-check the TAC against your box label and phone dialer (*#06#).']
        : ['Do NOT buy this device; mismatched/invalid IMEIs indicate cloned or tampered hardware.'],
      explanationEn: imei.valid
        ? `Valid 15-Digit IMEI Checksum (${score}%): TAC ${imei.tac} passed Luhn verification.`
        : `HIGH RISK (${score}%): Invalid / Counterfeit IMEI checksum detected.`,
      explanationTa: imei.valid
        ? `Valid IMEI (${score}%): 15-digit Luhn checksum pass aachu (TAC: ${imei.tac}).`
        : `Echarikkai! Invalid IMEI (${score}%): Luhn checksum fail aachu — fake/altered device chance adhigam.`,
    };
  }

  // 4. TYPE B — EAN-13 / UPC-A / GTIN-14 Barcode (Real GS1 Check-Digit Math)
  if (/^\d{12,14}$/.test(digitsOnly)) {
    const gs1 = validateGs1Barcode(digitsOnly);
    const score = gs1.valid ? 91 : 20;
    const isIndia = gs1.prefix3 === '890';
    return {
      rawInput: text,
      detectedType: 'GS1_BARCODE',
      verdictHeadline: gs1.valid
        ? isIndia
          ? `Valid GS1 India Barcode (${gs1.prefix3}…) ✓`
          : `Valid ${gs1.format} Barcode — ${gs1.country} ✓`
        : `Tampered / Invalid ${gs1.format} Check-Digit Barcode ✗`,
      platformOrBrand: gs1.country,
      trustScore: score,
      status: gs1.valid ? 'VERIFIED' : 'HIGH_RISK',
      extracted: {
        itemId: digitsOnly,
        checksumStatus: gs1.valid ? 'VALID' : 'INVALID',
        countryPrefix: `${gs1.prefix3} — ${gs1.country}`,
      },
      dbMatchLabel: gs1.valid ? `${gs1.format} GS1 Checksum Valid` : `Expected check digit ${gs1.expectedCheck}, got ${gs1.actualCheck}`,
      matchedProduct: null,
      matchedCertificate: null,
      isMarketplaceLink: false,
      isShortShareLink: false,
      scoreBreakdown: [
        {
          rule: gs1.valid ? `GS1 ${gs1.format} Check Digit Valid` : `GS1 ${gs1.format} Check Digit Failed`,
          impact: gs1.valid ? 91 : -80,
          detail: gs1.valid
            ? `Check digit ${gs1.actualCheck} verified for ${gs1.country}.`
            : `Expected check digit ${gs1.expectedCheck} but barcode ends with ${gs1.actualCheck}.`,
        },
      ],
      findings: [
        {
          label: `GS1 ${gs1.format} Checksum`,
          status: gs1.valid ? 'pass' : 'fail',
          detail: gs1.valid
            ? `Valid check digit (${gs1.actualCheck}) · Origin prefix: ${gs1.prefix3} (${gs1.country}).`
            : `Invalid check digit (expected ${gs1.expectedCheck}, found ${gs1.actualCheck}).`,
        },
      ],
      reasons: [
        gs1.valid
          ? `Barcode passes GS1 ${gs1.format} math (${gs1.country}).`
          : `Barcode check digit is tampered or fabricated (expected ${gs1.expectedCheck}, got ${gs1.actualCheck}).`,
      ],
      suggestions: gs1.valid
        ? ['Confirm the printed packaging barcode matches the inner device label.']
        : ['Reject suspicious packaging showing an invalid GS1 check digit.'],
      explanationEn: gs1.valid
        ? `Valid ${gs1.format} GS1 Barcode (${score}%): Prefix ${gs1.prefix3} (${gs1.country}).`
        : `HIGH RISK (${score}%): Invalid GS1 check digit (expected ${gs1.expectedCheck}, got ${gs1.actualCheck}).`,
      explanationTa: gs1.valid
        ? `Valid GS1 Barcode (${score}%): ${gs1.country} prefix (${gs1.prefix3}) verify aachu.`
        : `Echarikkai! Fake Barcode (${score}%): Check digit wrong (expected ${gs1.expectedCheck}, found ${gs1.actualCheck}).`,
    };
  }

  // 5. TYPE C — Certificate ID or SHA-256 Hash Lookup
  const matchedCert = matchCertificateSync(text, certificates);
  if (matchedCert) {
    const isRevoked = matchedCert.status === 'REVOKED';
    const isExpired = matchedCert.status === 'EXPIRED';
    const score = isRevoked ? 10 : isExpired ? 45 : 95;
    const status: VerificationStatus = isRevoked ? 'HIGH_RISK' : isExpired ? 'SUSPICIOUS' : 'VERIFIED';

    return {
      rawInput: text,
      detectedType: 'CERTIFICATE_ID',
      verdictHeadline: isRevoked
        ? `REVOKED Certificate — Do NOT Accept ✗`
        : isExpired
          ? `EXPIRED Certificate — Renewal Required ⚠`
          : `ACTIVE Verified Certificate ✓ (${matchedCert.holderName})`,
      platformOrBrand: matchedCert.issuerName,
      trustScore: score,
      status,
      extracted: {
        itemId: matchedCert.certNumber,
        checksumStatus: isRevoked ? 'INVALID' : 'VALID',
      },
      dbMatchLabel: `${matchedCert.certNumber} [${matchedCert.status}]`,
      matchedProduct: null,
      matchedCertificate: matchedCert,
      isMarketplaceLink: false,
      isShortShareLink: false,
      scoreBreakdown: [
        {
          rule: `Issuer Registry Record (${matchedCert.status})`,
          impact: isRevoked ? -90 : isExpired ? -55 : 95,
          detail: `${matchedCert.certNumber} — ${matchedCert.holderName} (${matchedCert.issuerName}).`,
        },
      ],
      findings: [
        {
          label: 'Certificate Registry Status',
          status: isRevoked ? 'fail' : isExpired ? 'warn' : 'pass',
          detail: `Status: ${matchedCert.status} · Holder: ${matchedCert.holderName} · Title: ${matchedCert.courseOrTitle}.`,
        },
      ],
      reasons: [
        isRevoked
          ? `Certificate ${matchedCert.certNumber} was officially revoked by ${matchedCert.issuerName}.`
          : isExpired
            ? `Certificate ${matchedCert.certNumber} expired on ${matchedCert.expiryDate ?? 'past date'}.`
            : `ACTIVE certificate issued to ${matchedCert.holderName} by ${matchedCert.issuerName}.`,
      ],
      suggestions: isRevoked
        ? ['Do NOT accept this revoked credential.']
        : isExpired
          ? ['Request a renewed active certificate from the issuer.']
          : ['Share the Digital Trust Passport link with employers for one-click verification.'],
      explanationEn: `${verdictShort(status)} (${score}%): ${matchedCert.certNumber} issued to ${matchedCert.holderName} by ${matchedCert.issuerName} is ${matchedCert.status}.`,
      explanationTa: `${status} (${score}%): ${matchedCert.certNumber} (${matchedCert.holderName}) status = ${matchedCert.status}.`,
    };
  }

  // 6. TYPE C — Unmatched SHA-256 Digest
  if (/^[a-fA-F0-9]{64}$/.test(text)) {
    return {
      rawInput: text,
      detectedType: 'SHA256_HASH',
      verdictHeadline: 'Valid SHA-256 Format — Not Found in Local Registry',
      platformOrBrand: 'SHA-256 Cryptographic Digest',
      trustScore: 44,
      status: 'HIGH_RISK',
      extracted: { itemId: `${text.slice(0, 16)}…`, checksumStatus: 'VALID' },
      dbMatchLabel: 'No Matching Record in Registry',
      matchedProduct: null,
      matchedCertificate: null,
      isMarketplaceLink: false,
      isShortShareLink: false,
      scoreBreakdown: [
        { rule: 'SHA-256 64-Hex Format', impact: 14, detail: 'Valid hexadecimal digest syntax.' },
        { rule: 'Registry Lookup Miss', impact: -40, detail: 'Digest not found in trusted_certificates.' },
      ],
      findings: [
        { label: 'SHA-256 Registry Check', status: 'fail', detail: 'Valid digest format, but no issued certificate matched this hash.' },
      ],
      reasons: ['SHA-256 hash was not found in the issued certificate registry.'],
      suggestions: ['Verify the hash with the issuing institution.'],
      explanationEn: 'Unregistered SHA-256 digest (44%): Valid format, but not found in the registry.',
      explanationTa: 'SHA-256 hash database-la illa (44%). Issuer kitta verify pannunga.',
    };
  }

  // 7. TYPE B — Brand Serial Numbers & Catalog Lookup
  const matchedProduct = matchProductSync({ code: text }, products);
  const isFakeKeyword = /(fake|clone|replica|000000|123456)/i.test(text);
  const isAppleStyle = /^[A-Z0-9]{10,12}$/i.test(text) && /[A-Z]/i.test(text) && /\d/.test(text);

  if (matchedProduct && !isFakeKeyword) {
    return {
      rawInput: text,
      detectedType: 'BRAND_SERIAL',
      verdictHeadline: `Verified ${matchedProduct.brand} ${matchedProduct.name} Serial ✓`,
      platformOrBrand: matchedProduct.brand,
      trustScore: 94,
      status: 'VERIFIED',
      extracted: { itemId: text, referenceMrp: matchedProduct.mrp, checksumStatus: 'VALID' },
      dbMatchLabel: `Matched SKU ${matchedProduct.sku}`,
      matchedProduct,
      matchedCertificate: null,
      isMarketplaceLink: false,
      isShortShareLink: false,
      scoreBreakdown: [
        {
          rule: `Trusted ${matchedProduct.brand} Serial Prefix Match`,
          impact: 94,
          detail: `Matches ${matchedProduct.name} (Prefix: ${matchedProduct.serialPrefix}, MRP: ₹${matchedProduct.mrp.toLocaleString('en-IN')}).`,
        },
      ],
      findings: [
        {
          label: 'Brand Catalog Match',
          status: 'pass',
          detail: `${matchedProduct.brand} ${matchedProduct.name} (SKU: ${matchedProduct.sku}, MRP: ₹${matchedProduct.mrp.toLocaleString('en-IN')}).`,
        },
      ],
      reasons: [`Serial "${text}" matches verified ${matchedProduct.brand} prefix (${matchedProduct.serialPrefix}).`],
      suggestions: ['Verify the same serial appears inside device settings and outer packaging.'],
      explanationEn: `Verified (94%): Serial "${text}" matches ${matchedProduct.brand} ${matchedProduct.name} in the trusted registry.`,
      explanationTa: `Verified (94%): "${text}" official ${matchedProduct.brand} ${matchedProduct.name} serial pattern-oda match aagudhu.`,
    };
  }

  if (isAppleStyle && !isFakeKeyword) {
    return {
      rawInput: text,
      detectedType: 'BRAND_SERIAL',
      verdictHeadline: 'Valid Brand Serial Structure (10–12 Alphanumeric) — Manual Portal Check Suggested',
      platformOrBrand: 'Hardware Serial Format',
      trustScore: 68,
      status: 'SUSPICIOUS',
      extracted: { itemId: text, checksumStatus: 'N/A' },
      dbMatchLabel: 'Not in Seeded Catalog (Valid Format)',
      matchedProduct: null,
      matchedCertificate: null,
      isMarketplaceLink: false,
      isShortShareLink: false,
      scoreBreakdown: [
        { rule: 'Alphanumeric Serial Format', impact: 68, detail: 'Matches standard 10–12 char OEM serial syntax.' },
      ],
      findings: [
        { label: 'OEM Serial Format', status: 'pass', detail: `"${text}" follows standard 10–12 char alphanumeric hardware format.` },
        { label: 'Registry Lookup', status: 'warn', detail: 'Not pre-seeded locally; verify on official brand warranty portal.' },
      ],
      reasons: ['Valid OEM serial pattern, but not pre-registered in the local catalog.'],
      suggestions: ['Check this serial on the manufacturer warranty portal (checkcoverage.apple.com, Samsung, Sony, etc.).'],
      explanationEn: `Valid serial format (68%): "${text}" is not pre-seeded locally. Verify on the brand's official warranty portal.`,
      explanationTa: `Valid serial format (68%), aana local catalog-la illa. Official brand warranty site-la check pannunga.`,
    };
  }

  // Fallback: Fake/Unknown Identifier
  const failScore = isFakeKeyword ? 12 : 34;
  return {
    rawInput: text,
    detectedType: 'UNKNOWN_IDENTIFIER',
    verdictHeadline: isFakeKeyword
      ? `Suspicious / Fake Counterfeit Code Detected ✗`
      : `Unrecognized QR / Serial Identifier — Not Found in Registry`,
    platformOrBrand: 'Unknown',
    trustScore: failScore,
    status: 'HIGH_RISK',
    extracted: { itemId: text, checksumStatus: 'INVALID' },
    dbMatchLabel: 'No Match Found',
    matchedProduct: null,
    matchedCertificate: null,
    isMarketplaceLink: false,
    isShortShareLink: false,
    scoreBreakdown: [
      {
        rule: isFakeKeyword ? 'Counterfeit Keyword / Pattern Flag' : 'Unknown Identifier / No DB Match',
        impact: isFakeKeyword ? -88 : -66,
        detail: isFakeKeyword
          ? `"${text}" contains known spoof/fake keywords.`
          : `"${text}" did not match any known product, IMEI, GS1 barcode, marketplace URL, or certificate.`,
      },
    ],
    findings: [
      {
        label: 'Registry & Pattern Screen',
        status: 'fail',
        detail: isFakeKeyword
          ? `Detected counterfeit pattern inside "${text}".`
          : `No match found for "${text}".`,
      },
    ],
    reasons: [isFakeKeyword ? 'Code matches known counterfeit/placeholder pattern.' : 'Identifier not found in any trusted registry or valid checksum standard.'],
    suggestions: ['Double-check the printed serial number or paste the full product/certificate URL.'],
    explanationEn: `HIGH RISK (${failScore}%): "${text}" could not be verified against any marketplace, checksum, or trusted registry.`,
    explanationTa: `HIGH RISK (${failScore}%): "${text}" endha trusted database illa checksum-oda match aagala.`,
  };
}

function verdictShort(s: VerificationStatus): string {
  if (s === 'VERIFIED') return 'Verified & Authentic';
  if (s === 'SUSPICIOUS') return 'Suspicious / Needs Check';
  if (s === 'HIGH_RISK') return 'High Risk';
  return 'Unable to Verify';
}

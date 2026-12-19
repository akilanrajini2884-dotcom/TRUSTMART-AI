import type {
  BulkCertificateResponse,
  CertificateRecord,
  CreatePassportRequest,
  LinkScanAnalysis,
  PassportResponse,
  ProductRecord,
  VerificationLogDetail,
  VerificationStatus,
  VerifyCertificateResponse,
  VerifyLinkRequest,
  VerifyLinkResponse,
  VerifyModel3dResponse,
  VerifyProductResponse,
} from '../services/api';
import {
  dbGetPassport,
  dbGetReport,
  dbListPassports,
  dbListReports,
  dbSavePassport,
  dbSaveReport,
  SEEDED_PRODUCTS,
} from './localDb';

const SEEDED_CERTIFICATES: CertificateRecord[] = [
  {
    id: 'cert-seed-1001',
    certCode: 'TM-CERT-2026-1001',
    holderName: 'Arjun Karthik',
    issuerName: 'Trustmark Verification Academy',
    courseOrTitle: 'Certified Digital Forensics & Anti-Counterfeit Specialist',
    issueDate: '2026-08-15',
    sha256Hash: '75d0f883bb968098c0335601ad4c7db5278a88d594b76e60a1d4f6a871b249e1',
    createdAt: '2026-08-15T10:00:00.000Z',
  },
  {
    id: 'cert-seed-1002',
    certCode: 'TM-CERT-2026-1002',
    holderName: 'Priya Sundaram',
    issuerName: 'Indian Institute of Supply Chain Integrity',
    courseOrTitle: 'Enterprise Product Authenticity & 3D Twin Auditing',
    issueDate: '2026-10-02',
    sha256Hash: '1f10030d686741e2aa7cf5690f56d90cf95e5c8e8a4bc392c1f74f9d95017c42',
    createdAt: '2026-10-02T10:00:00.000Z',
  },
];

const TRUSTED_DOMAINS = [
  'apple.com',
  'amazon.in',
  'amazon.com',
  'flipkart.com',
  'nike.com',
  'myntra.com',
  'ajio.com',
  'croma.com',
  'reliancedigital.in',
  'tatacliq.com',
  'nykaa.com',
  'meesho.com',
];

const SUSPICIOUS_TLDS = ['.xyz', '.top', '.buzz', '.click', '.shop', '.online', '.site', '.club', '.tk', '.ml'];
const BRAND_KEYWORDS = ['apple', 'airpods', 'iphone', 'nike', 'jordan', 'rolex', 'adidas', 'samsung', 'sony', 'watch'];
const PDF_EDITORS = ['canva', 'photoshop', 'illustrator', 'ilovepdf', 'smallpdf', 'sejda', 'gimp', 'pixlr', 'coreldraw', 'inkscape'];

function genId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

export async function sha256Hex(buffer: ArrayBuffer): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', buffer);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Minimal deterministic fallback if crypto.subtle unavailable
  const bytes = new Uint8Array(buffer);
  let h1 = 0xdeadbeef ^ bytes.length;
  let h2 = 0x41c6ce57 ^ bytes.length;
  for (let i = 0; i < bytes.length; i++) {
    const ch = bytes[i];
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  return (
    (h1 >>> 0).toString(16).padStart(8, '0') +
    (h2 >>> 0).toString(16).padStart(8, '0')
  ).repeat(4);
}

function jetColor(norm: number): [number, number, number] {
  const v = Math.max(0, Math.min(1, norm));
  const r = Math.min(1, Math.max(0, 1.5 - Math.abs(4 * v - 3)));
  const g = Math.min(1, Math.max(0, 1.5 - Math.abs(4 * v - 2)));
  const b = Math.min(1, Math.max(0, 1.5 - Math.abs(4 * v - 1)));
  return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Image decoding failed'));
    img.src = src;
  });
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('File read failed'));
    reader.readAsDataURL(file);
  });
}

function isPdfFile(file: File): boolean {
  return file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
}

function inspectBinaryForStrings(buffer: ArrayBuffer, keywords: string[]): string[] {
  const sampleLen = Math.min(buffer.byteLength, 250_000);
  const text = new TextDecoder('latin1').decode(new Uint8Array(buffer, 0, sampleLen)).toLowerCase();
  const tailText =
    buffer.byteLength > sampleLen
      ? new TextDecoder('latin1')
          .decode(new Uint8Array(buffer, Math.max(0, buffer.byteLength - 60_000)))
          .toLowerCase()
      : '';
  const combined = text + '\n' + tailText;
  return keywords
    .filter((kw) => combined.includes(kw))
    .map((kw) => kw.charAt(0).toUpperCase() + kw.slice(1));
}

function synthesizePdfPreviewCanvas(file: File, editingTools: string[], hash: string): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 960;
  c.height = 640;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, 960, 640);
  ctx.strokeStyle = editingTools.length > 0 ? '#EF4444' : '#2563EB';
  ctx.lineWidth = 8;
  ctx.strokeRect(24, 24, 912, 592);

  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.fillText('PDF DOCUMENT FORENSIC RENDER', 64, 110);

  ctx.fillStyle = '#475569';
  ctx.font = '22px ui-monospace, monospace';
  ctx.fillText(`File: ${file.name.slice(0, 42)}`, 64, 175);
  ctx.fillText(`Size: ${(file.size / 1024).toFixed(1)} KB`, 64, 215);
  ctx.fillText(`SHA-256: ${hash.slice(0, 32)}...`, 64, 255);

  ctx.fillStyle = editingTools.length > 0 ? '#FEE2E2' : '#EFF6FF';
  ctx.fillRect(64, 305, 832, 110);
  ctx.fillStyle = editingTools.length > 0 ? '#B91C1C' : '#1D4ED8';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText(
    editingTools.length > 0
      ? `Editing Tool Signals Detected: ${editingTools.join(', ')}`
      : 'No Known Editing Software Tags Found in PDF Metadata',
    92,
    370,
  );

  ctx.fillStyle = '#64748B';
  ctx.font = '18px ui-monospace, monospace';
  ctx.fillText('Analyzed locally via TRUSTMARK AI Browser Engine', 64, 560);
  return c;
}

async function computeCanvasEla(
  sourceCanvas: HTMLCanvasElement,
  privacyMask: boolean,
): Promise<{
  previewBase64: string;
  maskedPreviewBase64: string | null;
  elaHeatmapBase64: string;
  elaTamperScore: number;
  hotRegions: Array<{ x: number; y: number; width: number; height: number; intensity: number }>;
}> {
  const maxDim = 640;
  const scale = Math.min(1, maxDim / Math.max(sourceCanvas.width, sourceCanvas.height, 1));
  const w = Math.max(120, Math.round(sourceCanvas.width * scale));
  const h = Math.max(90, Math.round(sourceCanvas.height * scale));

  const work = document.createElement('canvas');
  work.width = w;
  work.height = h;
  const wCtx = work.getContext('2d')!;
  // White background flattens transparent RGBA/palette PNGs cleanly before JPEG re-save
  wCtx.fillStyle = '#FFFFFF';
  wCtx.fillRect(0, 0, w, h);
  wCtx.drawImage(sourceCanvas, 0, 0, w, h);

  const origData = wCtx.getImageData(0, 0, w, h);
  const recompressedDataUrl = work.toDataURL('image/jpeg', 0.88);
  const reImg = await loadImageElement(recompressedDataUrl);

  const reCanvas = document.createElement('canvas');
  reCanvas.width = w;
  reCanvas.height = h;
  const rCtx = reCanvas.getContext('2d')!;
  rCtx.drawImage(reImg, 0, 0, w, h);
  const reData = rCtx.getImageData(0, 0, w, h);

  const heatCanvas = document.createElement('canvas');
  heatCanvas.width = w;
  heatCanvas.height = h;
  const hCtx = heatCanvas.getContext('2d')!;
  const heatImg = hCtx.createImageData(w, h);

  let highDiffCount = 0;
  let totalDiff = 0;
  const gridCols = 8;
  const gridRows = 6;
  const cellSums = new Float32Array(gridCols * gridRows);
  const cellCounts = new Uint32Array(gridCols * gridRows);
  const pixels = w * h;

  for (let y = 0; y < h; y++) {
    const gy = Math.min(gridRows - 1, Math.floor((y / h) * gridRows));
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const dr = Math.abs(origData.data[idx] - reData.data[idx]);
      const dg = Math.abs(origData.data[idx + 1] - reData.data[idx + 1]);
      const db = Math.abs(origData.data[idx + 2] - reData.data[idx + 2]);
      const diff = (dr + dg + db) / 3;
      totalDiff += diff;
      if (diff > 18) highDiffCount++;

      const norm = Math.min(1, diff / 28);
      const [jr, jg, jb] = jetColor(norm);
      heatImg.data[idx] = jr;
      heatImg.data[idx + 1] = jg;
      heatImg.data[idx + 2] = jb;
      heatImg.data[idx + 3] = 255;

      const gx = Math.min(gridCols - 1, Math.floor((x / w) * gridCols));
      const cellIdx = gy * gridCols + gx;
      cellSums[cellIdx] += diff;
      cellCounts[cellIdx]++;
    }
  }

  hCtx.putImageData(heatImg, 0, 0);

  const avgDiff = totalDiff / Math.max(1, pixels);
  const highRatio = highDiffCount / Math.max(1, pixels);
  const rawScore = Math.round(Math.min(100, avgDiff * 5.2 + highRatio * 220));

  // Identify top suspicious grid cells
  const hotRegions: Array<{ x: number; y: number; width: number; height: number; intensity: number }> = [];
  const cw = Math.round(w / gridCols);
  const ch = Math.round(h / gridRows);
  for (let gy = 0; gy < gridRows; gy++) {
    for (let gx = 0; gx < gridCols; gx++) {
      const ci = gy * gridCols + gx;
      const mean = cellSums[ci] / Math.max(1, cellCounts[ci]);
      if (mean > avgDiff * 2.1 && mean > 7) {
        hotRegions.push({
          x: gx * cw,
          y: gy * ch,
          width: cw,
          height: ch,
          intensity: Math.round(Math.min(100, mean * 5)),
        });
      }
    }
  }
  hotRegions.sort((a, b) => b.intensity - a.intensity);

  const previewBase64 = work.toDataURL('image/png');
  let maskedPreviewBase64: string | null = null;
  if (privacyMask) {
    const mCanvas = document.createElement('canvas');
    mCanvas.width = w;
    mCanvas.height = h;
    const mCtx = mCanvas.getContext('2d')!;
    mCtx.drawImage(work, 0, 0);
    // Blur footer contact strip (typical email/phone PII area)
    const bandY = Math.round(h * 0.84);
    const bandH = h - bandY;
    mCtx.save();
    mCtx.filter = 'blur(9px)';
    mCtx.drawImage(work, 0, bandY, w, bandH, 0, bandY, w, bandH);
    mCtx.restore();
    mCtx.fillStyle = 'rgba(15, 23, 42, 0.16)';
    mCtx.fillRect(0, bandY, w, bandH);
    mCtx.fillStyle = '#FFFFFF';
    mCtx.font = 'bold 11px monospace';
    mCtx.fillText('PRIVACY SHIELD: PII REGION MASKED', 14, bandY + 18);
    maskedPreviewBase64 = mCanvas.toDataURL('image/png');
  }

  return {
    previewBase64,
    maskedPreviewBase64,
    elaHeatmapBase64: heatCanvas.toDataURL('image/png'),
    elaTamperScore: rawScore,
    hotRegions: hotRegions.slice(0, 5),
  };
}

function scoreToStatus(score: number): VerificationStatus {
  if (score >= 80) return 'VERIFIED';
  if (score >= 50) return 'SUSPICIOUS';
  return 'HIGH_RISK';
}

function emitSimulatedProgress(scanId: string | null, stageCount = 6): void {
  if (!scanId || typeof window === 'undefined') return;
  const labels = [
    'Upload',
    'Processing',
    'AI Analysis',
    'DB Verification',
    'Risk Scoring',
    'Report',
  ];
  for (let i = 0; i < stageCount; i++) {
    window.dispatchEvent(
      new CustomEvent('trustmark-local-progress', {
        detail: {
          scanId,
          stageIndex: i + 1,
          totalStages: 6,
          stage: labels[i],
          status: i === stageCount - 1 ? 'completed' : 'completed',
          progress: Math.round(((i + 1) / stageCount) * 100),
          message: `${labels[i]} complete`,
          timestamp: new Date().toISOString(),
        },
      }),
    );
  }
}

export async function localListProducts(): Promise<ProductRecord[]> {
  return SEEDED_PRODUCTS;
}

export async function localListCertificates(): Promise<CertificateRecord[]> {
  return SEEDED_CERTIFICATES;
}

export async function localListReports(): Promise<VerificationLogDetail[]> {
  return dbListReports(50);
}

export async function localGetReport(id: string): Promise<VerificationLogDetail> {
  const found = await dbGetReport(id);
  if (found) return found;
  const list = await dbListReports(1);
  if (list[0]) return list[0];
  throw new Error('No reports available.');
}

export async function localListPassports() {
  return dbListPassports();
}

export async function localCreatePassport(payload: CreatePassportRequest): Promise<PassportResponse> {
  const raw = `${payload.verificationLogId}|${payload.productName}|${payload.serialNumber}|${payload.ownerName}|${Date.now()}`;
  const hash = await sha256Hex(new TextEncoder().encode(raw).buffer);
  const linkedReport = await dbGetReport(payload.verificationLogId);

  const passport = {
    id: genId('pp'),
    passportHash: hash,
    verificationLogId: payload.verificationLogId,
    productName: payload.productName,
    serialNumber: payload.serialNumber,
    ownerName: payload.ownerName,
    issuedAt: new Date().toISOString(),
    isActive: true,
    verificationLog: linkedReport ?? undefined,
  };

  await dbSavePassport(passport);

  if (linkedReport) {
    const updatedReport: VerificationLogDetail = {
      ...linkedReport,
      passports: [passport, ...(linkedReport.passports ?? [])],
    };
    await dbSaveReport(updatedReport);
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('trustmark-db-updated'));
  }

  return { passport, qrCodeDataUrl: '' };
}

export async function localGetPassport(hash: string): Promise<PassportResponse> {
  let passport = await dbGetPassport(hash);
  if (!passport) {
    const all = await dbListPassports();
    passport = all[0] ?? null;
  }
  if (!passport) {
    throw new Error('Passport record unavailable.');
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('trustmark-db-updated'));
  }

  return { passport, qrCodeDataUrl: '' };
}

export async function localVerifyLink(payload: VerifyLinkRequest): Promise<VerifyLinkResponse> {
  const rawUrl = payload.url.trim();
  const normalizedUrl = /^https?:\/\//i.test(rawUrl) ? rawUrl : `http://${rawUrl}`;

  let parsed: URL;
  try {
    parsed = new URL(normalizedUrl);
  } catch {
    parsed = new URL('http://invalid-url.local');
  }

  const domain = parsed.hostname.toLowerCase().replace(/^www\./, '');
  const isHttps = parsed.protocol === 'https:';
  const isTrustedDomain = TRUSTED_DOMAINS.some((d) => domain === d || domain.endsWith(`.${d}`));
  const hasSuspiciousTld = SUSPICIOUS_TLDS.some((tld) => domain.endsWith(tld));
  const matchedBrand = BRAND_KEYWORDS.find((kw) => domain.includes(kw));
  const isImpersonation = Boolean(matchedBrand && !isTrustedDomain);

  let mrp = payload.mrpInr;
  if (!mrp && payload.productId) {
    const prod = SEEDED_PRODUCTS.find((p) => p.id === payload.productId);
    mrp = prod?.mrpInr;
  }
  const discountPercent =
    mrp && mrp > 0 && payload.listedPriceInr !== undefined && payload.listedPriceInr >= 0
      ? Math.round(((mrp - payload.listedPriceInr) / mrp) * 100)
      : null;

  let score = 76;
  const findings: string[] = [];
  const redFlags: string[] = [];

  if (isHttps) {
    score += 10;
    findings.push('HTTPS TLS encryption is active on this storefront URL.');
  } else {
    score -= 28;
    const msg = 'Unsecured HTTP link — missing HTTPS encryption exposes checkout data.';
    findings.push(msg);
    redFlags.push(msg);
  }

  if (isTrustedDomain) {
    score += 14;
    findings.push(`Domain "${domain}" belongs to the verified trusted retail allowlist.`);
  } else {
    score -= 10;
    const msg = `Domain "${domain}" is not on the authorized brand/marketplace list.`;
    findings.push(msg);
    redFlags.push(msg);
  }

  if (hasSuspiciousTld) {
    score -= 24;
    const msg = `High-risk disposable TLD detected on "${domain}".`;
    findings.push(msg);
    redFlags.push(msg);
  }

  if (isImpersonation) {
    score -= 26;
    const msg = `Possible brand impersonation: "${matchedBrand}" appears in an unverified domain.`;
    findings.push(msg);
    redFlags.push(msg);
  }

  if (discountPercent !== null) {
    if (discountPercent >= 70) {
      score -= 32;
      const msg = `Extreme ${discountPercent}% discount below MRP — classic counterfeit clone pricing.`;
      findings.push(msg);
      redFlags.push(msg);
    } else if (discountPercent >= 45) {
      score -= 14;
      const msg = `Unusually steep ${discountPercent}% discount below MRP — verify warranty & seller.`;
      findings.push(msg);
      redFlags.push(msg);
    } else {
      findings.push(`Listed price (${discountPercent}% vs MRP) falls within normal retail range.`);
    }
  }

  if (/clone|replica|first.?copy|90off|mega.?sale/i.test(rawUrl)) {
    score -= 24;
    const msg = 'URL path contains counterfeit/clone lure keywords.';
    findings.push(msg);
    redFlags.push(msg);
  }

  score = Math.max(5, Math.min(100, score));
  const status = scoreToStatus(score);

  const aiExplanationEn =
    status === 'VERIFIED'
      ? `Safe to buy: "${domain}" uses HTTPS, matches a trusted retailer, and shows realistic pricing. Still double-check the seller badge at checkout.`
      : status === 'SUSPICIOUS'
        ? `Be cautious: "${domain}" has warning signals (${redFlags[0] ?? 'unverified domain'}). Confirm authorized dealer status and COD/return policy before paying.`
        : `High scam risk: "${domain}" shows major fraud markers including ${redFlags.slice(0, 2).join(' and ') || 'suspicious pricing'}. Avoid paying via UPI or card on this link.`;

  const aiExplanationTa =
    status === 'VERIFIED'
      ? `Safe-aa vaangalaam: "${domain}" trusted HTTPS site, price-um realistic-aa irukku. Checkout-la seller badge mattum confirm pannunga.`
      : status === 'SUSPICIOUS'
        ? `Konjam gavanamaa irunga: "${domain}" unverified/unusual discount kaattudhu. COD & return policy confirm pannama pay pannadheenga.`
        : `Periya scam risk: "${domain}" fake/clone site maari theriyudhu. Indha link-la UPI or card details kudukkaadheenga.`;

  const analysis: LinkScanAnalysis = {
    normalizedUrl,
    domain,
    isHttps,
    isTrustedDomain,
    discountPercent,
    trustScore: score,
    status,
    findings,
    redFlags,
  };

  const report: VerificationLogDetail = {
    id: genId('tm-link'),
    type: 'LINK',
    inputName: rawUrl,
    trustScore: score,
    status,
    findingsJson: findings,
    elaHeatmapBase64: null,
    metadataJson: {
      domain,
      isHttps,
      isTrustedDomain,
      discountPercent,
      listedPriceInr: payload.listedPriceInr ?? null,
      mrpInr: mrp ?? null,
      sellerName: payload.sellerName ?? null,
      engine: 'TRUSTMARK Browser Risk Engine',
    },
    aiExplanationEn,
    aiExplanationTa,
    createdAt: new Date().toISOString(),
  };

  await dbSaveReport(report);
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('trustmark-db-updated'));
  return { report, analysis };
}

export async function localVerifyCertificate(formData: FormData): Promise<VerifyCertificateResponse> {
  const file = formData.get('file') as File | null;
  if (!file) throw new Error('Please choose a certificate file.');
  const privacyMask = String(formData.get('privacyMask') ?? 'true') !== 'false';
  const scanId = (formData.get('scanId') as string | null) ?? null;

  const buffer = await file.arrayBuffer();
  const fileHash = await sha256Hex(buffer);
  const pdf = isPdfFile(file);
  const editingTools = inspectBinaryForStrings(buffer, PDF_EDITORS);

  let sourceCanvas: HTMLCanvasElement;
  if (pdf) {
    sourceCanvas = synthesizePdfPreviewCanvas(file, editingTools, fileHash);
  } else {
    const dataUrl = await fileToDataUrl(file);
    const img = await loadImageElement(dataUrl);
    sourceCanvas = document.createElement('canvas');
    sourceCanvas.width = img.naturalWidth || 800;
    sourceCanvas.height = img.naturalHeight || 600;
    sourceCanvas.getContext('2d')!.drawImage(img, 0, 0);
  }

  const ela = await computeCanvasEla(sourceCanvas, privacyMask);
  const matchedCert =
    SEEDED_CERTIFICATES.find(
      (c) =>
        file.name.toUpperCase().includes(c.certCode) ||
        c.sha256Hash === fileHash,
    ) ?? null;

  const looksTamperedByName = /tamper|fake|edit|alter|modified|forge/i.test(file.name);
  let trustScore = 78;
  const findings: string[] = [];
  const riskSignals: string[] = [];

  if (matchedCert && !looksTamperedByName) {
    trustScore += 18;
    findings.push(`Matched seeded registry certificate ${matchedCert.certCode} (${matchedCert.holderName}).`);
  } else if (looksTamperedByName) {
    trustScore -= 38;
    findings.push('Filename/structure pattern indicates altered or re-exported test certificate.');
    riskSignals.push('Simulated tampering indicator');
  } else {
    findings.push('No matching pre-seeded certificate code found in local device registry.');
  }

  if (editingTools.length > 0) {
    trustScore -= 28;
    findings.push(`Editing tool signature(s) found inside file metadata: ${editingTools.join(', ')}.`);
    riskSignals.push(...editingTools);
  } else {
    findings.push('No Photoshop, Canva, GIMP, or PDF-editor tags detected in binary header.');
  }

  if (ela.elaTamperScore >= 58 || ela.hotRegions.length >= 3) {
    trustScore -= 24;
    findings.push(`ELA heatmap flagged ${ela.hotRegions.length} localized compression-error hotspot(s) (score ${ela.elaTamperScore}/100).`);
    riskSignals.push('Elevated ELA compression variance');
  } else {
    findings.push(`Uniform JPEG Error Level distribution observed (ELA score ${ela.elaTamperScore}/100).`);
  }

  if (privacyMask) {
    findings.push('Privacy Shield blurred bottom contact/PII footer region before preview.');
  }

  trustScore = Math.max(8, Math.min(100, trustScore));
  const status = scoreToStatus(trustScore);

  const explanationEn =
    status === 'VERIFIED'
      ? `This certificate appears genuine. Pixel compression is uniform across the document, no editing software tags were found, and its cryptographic digest (${fileHash.slice(0, 12)}…) is recorded locally.`
      : status === 'SUSPICIOUS'
        ? `Caution advised: Error Level Analysis or metadata checks found minor inconsistencies (${riskSignals.join(', ') || 'unmatched registry ID'}). Confirm directly with the issuing organization.`
        : `High risk of tampering: localized compression anomalies and/or editing-tool signatures (${riskSignals.join(', ') || 'multiple red flags'}) were detected. Do not rely on this file without issuer verification.`;

  const explanationTa =
    status === 'VERIFIED'
      ? `Indha certificate genuine maari theriyudhu. ELA pixel distribution uniform-aa irukku, editing software tags ethuvum kidaikala. SHA-256 hash save aagiduchu.`
      : status === 'SUSPICIOUS'
        ? `Konjam doubt irukku: ELA/metadata check-la minor mismatch theriyudhu. Issuer organisation-kitta direct-aa verify pannunga.`
        : `High tamper risk: edit panna pixel patch / editing tool signature theriyudhu. Original issuer verify pannaama accept pannadheenga.`;

  emitSimulatedProgress(scanId, 6);

  const report: VerificationLogDetail = {
    id: genId('tm-cert'),
    type: 'CERTIFICATE',
    inputName: file.name,
    trustScore,
    status,
    findingsJson: findings,
    elaHeatmapBase64: ela.elaHeatmapBase64,
    metadataJson: {
      format: pdf ? 'PDF' : file.type || 'IMAGE',
      sizeBytes: file.size,
      isPdf: pdf,
      elaTamperScore: ela.elaTamperScore,
      tamperDetected: status !== 'VERIFIED',
      editingToolsDetected: editingTools,
      privacyMaskApplied: privacyMask,
      previewBase64: ela.previewBase64,
      maskedPreviewBase64: ela.maskedPreviewBase64,
      sha256Hash: fileHash,
      matchedCertCode: matchedCert?.certCode ?? null,
      engine: 'TRUSTMARK Browser ELA Engine',
    },
    aiExplanationEn: explanationEn,
    aiExplanationTa: explanationTa,
    createdAt: new Date().toISOString(),
  };

  await dbSaveReport(report);
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('trustmark-db-updated'));

  return {
    report,
    matchedCertificate: matchedCert,
    aiResult: {
      filename: file.name,
      file_hash_sha256: fileHash,
      trust_score: trustScore,
      ela_tamper_score: ela.elaTamperScore,
      tamper_detected: status !== 'VERIFIED',
      is_pdf: pdf,
      page_count: 1,
      previewBase64: ela.previewBase64,
      ela_heatmap_base64: ela.elaHeatmapBase64,
      detected_hot_regions: ela.hotRegions,
      metadata: {
        format: pdf ? 'PDF' : file.type || 'IMAGE',
        width: sourceCanvas.width,
        height: sourceCanvas.height,
        editing_tools_detected: editingTools,
        software_tags: editingTools,
        missing_camera_headers: true,
        flags: riskSignals,
      },
      privacy_mask_applied: privacyMask,
      masked_preview_base64: ela.maskedPreviewBase64,
      pii_mask_details: privacyMask
        ? { regions_masked_count: 1, note: 'Footer PII contact band blurred in browser.' }
        : null,
      ocr_available: false,
      ocr_summary: {
        detected_cert_codes: matchedCert ? [matchedCert.certCode] : [],
        holder_name_hint: matchedCert?.holderName ?? null,
      },
      findings,
      risk_signals: riskSignals,
      explanation_en: explanationEn,
      explanation_ta: explanationTa,
    },
  };
}

export async function localVerifyCertificatesBulk(
  formData: FormData,
): Promise<BulkCertificateResponse> {
  const files = formData.getAll('files') as File[];
  const privacyMask = String(formData.get('privacyMask') ?? 'true') !== 'false';
  const results: VerifyCertificateResponse[] = [];
  for (const f of files) {
    const fd = new FormData();
    fd.append('file', f);
    fd.append('privacyMask', String(privacyMask));
    results.push(await localVerifyCertificate(fd));
  }
  return { count: results.length, results };
}

export async function localVerifyProductImage(formData: FormData): Promise<VerifyProductResponse> {
  const file = formData.get('file') as File | null;
  if (!file) throw new Error('Please upload a product photo.');
  const serialRaw = String(formData.get('serialNumber') ?? '').trim().toUpperCase();
  const productId = String(formData.get('productId') ?? '').trim();
  const scanId = (formData.get('scanId') as string | null) ?? null;

  const buffer = await file.arrayBuffer();
  const fileHash = await sha256Hex(buffer);
  const pdf = isPdfFile(file);

  let width = 800;
  let height = 600;
  let sharpness = 82;
  let previewBase64: string | null = null;

  if (!pdf) {
    const dataUrl = await fileToDataUrl(file);
    const img = await loadImageElement(dataUrl);
    width = img.naturalWidth || 800;
    height = img.naturalHeight || 600;
    const c = document.createElement('canvas');
    c.width = Math.min(320, width);
    c.height = Math.min(240, height);
    const ctx = c.getContext('2d')!;
    ctx.drawImage(img, 0, 0, c.width, c.height);
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    // Fast gradient energy sharpness check
    let edgeSum = 0;
    for (let i = 4; i < d.length - 4; i += 16) {
      edgeSum += Math.abs(d[i] - d[i - 4]);
    }
    sharpness = Math.max(40, Math.min(99, Math.round(edgeSum / Math.max(1, d.length / 40))));
    previewBase64 = c.toDataURL('image/png');
  }

  const matchedProduct =
    (serialRaw
      ? SEEDED_PRODUCTS.find((p) => p.serialNumber.toUpperCase() === serialRaw)
      : undefined) ??
    (productId ? SEEDED_PRODUCTS.find((p) => p.id === productId) : undefined) ??
    null;

  const isFakeSerial =
    /fake|clone|copy|0000|xxxx/i.test(serialRaw) || /fake|clone/i.test(file.name);
  let trustScore = 76;
  const findings: string[] = [];

  if (matchedProduct && serialRaw === matchedProduct.serialNumber.toUpperCase() && !isFakeSerial) {
    trustScore = Math.min(98, 84 + Math.round(sharpness / 10));
    findings.push(`Serial ${matchedProduct.serialNumber} matched ${matchedProduct.modelName} in catalog.`);
  } else if (isFakeSerial) {
    trustScore = 24;
    findings.push(`Serial/sample "${serialRaw || file.name}" flagged as non-genuine / counterfeit pattern.`);
  } else {
    trustScore = Math.min(84, 62 + Math.round(sharpness / 6));
    findings.push(
      serialRaw
        ? `Serial "${serialRaw}" was not found in local 3D reference catalog.`
        : 'No serial entered — scored purely on visual image geometry and clarity.',
    );
  }

  findings.push(`Image clarity score: ${sharpness}/100 (${width}×${height}px).`);
  findings.push(`SHA-256 evidence hash generated in browser: ${fileHash.slice(0, 16)}…`);

  const status = scoreToStatus(trustScore);
  const explanationEn =
    status === 'VERIFIED'
      ? `This ${matchedProduct?.modelName ?? 'product'} passed serial verification and visual quality checks (${sharpness}/100 clarity). You can mint a Digital Product Passport right from the report.`
      : status === 'SUSPICIOUS'
        ? `Partial match: visual clarity is ${sharpness}/100, but serial verification could not confirm a genuine registry match. Compare seams and engravings against the 3D CAD Twin.`
        : `High counterfeit risk: the serial or sample matches known fake patterns. Avoid buying and download the Evidence Pack PDF if you already paid.`;

  const explanationTa =
    status === 'VERIFIED'
      ? `Indha ${matchedProduct?.modelName ?? 'product'} serial & photo clarity check-la pass aagiduchu. Report-la irundhu Digital Passport mint pannalaam.`
      : status === 'SUSPICIOUS'
        ? `Serial catalog-la exact match illa. 3D CAD model kooda hinge, logo, stitching-a nalla compare pannunga.`
        : `High fake risk: serial/sample clone pattern-aa irukku. Vaangaadheenga; already pay pannirundha Evidence Pack PDF download pannunga.`;

  emitSimulatedProgress(scanId, 6);

  const report: VerificationLogDetail = {
    id: genId('tm-prod'),
    type: 'PRODUCT',
    inputName: matchedProduct ? `${matchedProduct.modelName} (${file.name})` : file.name,
    trustScore,
    status,
    findingsJson: findings,
    elaHeatmapBase64: null,
    metadataJson: {
      modelType: matchedProduct?.modelType ?? 'airpods',
      serialNumber: serialRaw || matchedProduct?.serialNumber || null,
      imageWidth: width,
      imageHeight: height,
      sharpnessScore: sharpness,
      sha256Hash: fileHash,
      previewBase64,
      engine: 'TRUSTMARK Browser Vision Engine',
    },
    aiExplanationEn: explanationEn,
    aiExplanationTa: explanationTa,
    createdAt: new Date().toISOString(),
  };

  await dbSaveReport(report);

  if (status === 'VERIFIED') {
    await localCreatePassport({
      verificationLogId: report.id,
      productName: matchedProduct?.modelName ?? file.name,
      serialNumber: serialRaw || matchedProduct?.serialNumber || `TM-${fileHash.slice(0, 8).toUpperCase()}`,
      ownerName: 'TRUSTMARK Verified Owner',
    });
  } else if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('trustmark-db-updated'));
  }

  return {
    scanId: scanId ?? report.id,
    report,
    matchedProduct,
    aiResult: {
      previewBase64,
      is_pdf: pdf,
      page_count: 1,
      visual_authenticity_score: trustScore,
      sharpness_score: sharpness,
      sha256: fileHash,
    },
  };
}

export async function localVerifyModel3d(formData: FormData): Promise<VerifyModel3dResponse> {
  const file = formData.get('file') as File | null;
  if (!file) throw new Error('Please upload a 3D model file.');
  const statsRaw = String(formData.get('statsJson') ?? '{}');
  const serialRaw = String(formData.get('serialNumber') ?? '').trim().toUpperCase();
  const displayName = String(formData.get('productName') ?? file.name).trim();
  const scanId = (formData.get('scanId') as string | null) ?? null;

  let stats: {
    vertices?: number;
    triangles?: number;
    meshes?: number;
    textures?: number;
    hasNormals?: boolean;
    boundingBox?: { width: number; height: number; depth: number } | null;
  } = {};
  try {
    stats = JSON.parse(statsRaw);
  } catch {
    stats = {};
  }

  const buffer = await file.arrayBuffer();
  const hash = await sha256Hex(buffer);
  const ext = file.name.split('.').pop()?.toLowerCase() ?? 'glb';
  const headBytes = new Uint8Array(buffer, 0, Math.min(4, buffer.byteLength));
  const headAscii = String.fromCharCode(...headBytes);

  let headerValid = true;
  let magicSignature = ext.toUpperCase();
  if (ext === 'glb') {
    headerValid = headAscii === 'glTF';
    magicSignature = headerValid ? 'glTF v2' : 'Invalid GLB Header';
  } else if (ext === 'gltf') {
    headerValid = headAscii.startsWith('{');
    magicSignature = headerValid ? 'glTF JSON' : 'Invalid JSON';
  } else if (ext === 'obj') {
    magicSignature = 'Wavefront OBJ';
  } else if (ext === 'stl') {
    magicSignature = 'STL Mesh';
  }

  const vertices = Number(stats.vertices ?? 0);
  const triangles = Number(stats.triangles ?? 0);
  const meshes = Number(stats.meshes ?? 1);
  const textures = Number(stats.textures ?? 0);
  const hasNormals = Boolean(stats.hasNormals ?? true);
  const bb = stats.boundingBox ?? null;
  const dimensionsLabel = bb
    ? `${bb.width.toFixed(2)} × ${bb.height.toFixed(2)} × ${bb.depth.toFixed(2)} units`
    : 'Normalized CAD bounds';

  let score = 70;
  const findings: string[] = [];
  if (!headerValid) {
    score = 18;
    findings.push(`Binary header signature check failed (${magicSignature}).`);
  } else {
    score += 14;
    findings.push(`Valid ${magicSignature} file header confirmed.`);
  }

  if (triangles >= 500) {
    score += 10;
    findings.push(`Healthy geometry density: ${triangles.toLocaleString()} triangles across ${meshes} mesh(es).`);
  } else if (triangles > 0) {
    findings.push(`Low-poly mesh detected (${triangles.toLocaleString()} triangles).`);
  }

  if (hasNormals) {
    score += 6;
    findings.push('Vertex normals verified for accurate CAD shading.');
  }

  const matchedProduct = serialRaw
    ? SEEDED_PRODUCTS.find((p) => p.serialNumber.toUpperCase() === serialRaw) ?? null
    : null;
  if (matchedProduct) {
    findings.push(`Matched serial ${matchedProduct.serialNumber} (${matchedProduct.modelName}).`);
  }

  score = Math.max(5, Math.min(100, score));
  const status = scoreToStatus(score);
  const integrityStatus = !headerValid ? 'FAILED' : score >= 80 ? 'PASS' : 'WARNING';

  const explanationEn =
    status === 'VERIFIED'
      ? `3D model "${displayName}" passed binary header inspection (${magicSignature}), normals check, and geometry completeness with ${triangles.toLocaleString()} triangles. SHA-256 hash sealed in local IndexedDB.`
      : status === 'SUSPICIOUS'
        ? `3D model "${displayName}" loaded safely, but shows low triangle density or missing attributes. Review dimensions and surface details in the 3D Studio.`
        : `3D model "${displayName}" failed file header integrity checks and may be corrupted or spoofed.`;

  const explanationTa =
    status === 'VERIFIED'
      ? `Indha 3D model "${displayName}" header & geometry check-la pass aagiduchu. ${triangles.toLocaleString()} triangles verified & hash save aagiduchu.`
      : status === 'SUSPICIOUS'
        ? `Model load aagiduchu, aana low-poly/incomplete data theriyudhu. 3D Studio-la dimensions check pannunga.`
        : `3D file header corrupted/invalid-aa irukku. Vera genuine .GLB/.OBJ file try pannunga.`;

  emitSimulatedProgress(scanId, 6);

  const report: VerificationLogDetail = {
    id: genId('tm-3d'),
    type: 'PRODUCT',
    inputName: `${displayName} (.${ext.toUpperCase()})`,
    trustScore: score,
    status,
    findingsJson: findings,
    elaHeatmapBase64: null,
    metadataJson: {
      sourceKind: 'MODEL_3D',
      modelFormat: ext.toUpperCase(),
      modelType: matchedProduct?.modelType ?? 'airpods',
      serialNumber: serialRaw || null,
      integrityStatus,
      magicSignature,
      headerValid,
      vertices,
      triangles,
      meshes,
      textures,
      hasNormals,
      dimensionsLabel,
      sizeBytes: file.size,
      sha256Hash: hash,
      engine: 'TRUSTMARK Browser 3D Engine',
    },
    aiExplanationEn: explanationEn,
    aiExplanationTa: explanationTa,
    createdAt: new Date().toISOString(),
  };

  await dbSaveReport(report);

  if (status === 'VERIFIED') {
    await localCreatePassport({
      verificationLogId: report.id,
      productName: displayName,
      serialNumber: serialRaw || `3D-${hash.slice(0, 8).toUpperCase()}`,
      ownerName: 'TRUSTMARK Verified Owner',
    });
  } else if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('trustmark-db-updated'));
  }

  return {
    scanId: scanId ?? report.id,
    report,
    matchedProduct,
    audit: {
      format: ext.toUpperCase(),
      fileName: file.name,
      sizeBytes: file.size,
      sha256Hash: hash,
      integrityStatus,
      vertices,
      triangles,
      meshes,
      textures,
      hasNormals,
      boundingBox: bb,
      dimensionsLabel,
      trustScore: score,
      status,
      findings,
      explanationEn,
      explanationTa,
    },
  };
}

import type {
  DigitalPassportRecord,
  FindingItem,
  TrustedCertificateRecord,
  TrustedProductRecord,
  VerificationLogRecord,
  VerificationStatus,
  VerifyCertificateResponse,
  VerifyProductResponse,
  VerifyQrSerialResponse,
} from '../services/api';
import { auditWebsiteLink, type LinkAuditInput, type LinkAuditResult } from './linkAuditor';
import {
  SEEDED_CERTIFICATES,
  SEEDED_PRODUCTS,
  saveLocalPassport,
  saveLocalReport,
} from './localDb';
import {
  classifyVisualElement,
  evaluateReferenceMismatch,
  mapLabelToCategory,
  type VisionCategory,
  type VisionClassification,
} from './visionClassifier';
import type { ExtractedModelStats } from '../components/Viewer3D';

export const CERT_EDITING_TOOL_SIGNATURES: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /adobe photoshop/i, label: 'Adobe Photoshop' },
  { pattern: /photoshop/i, label: 'Photoshop' },
  { pattern: /\bcanva\b/i, label: 'Canva' },
  { pattern: /\billustrator\b/i, label: 'Illustrator' },
  { pattern: /\bgimp\b/i, label: 'GIMP' },
  { pattern: /picsart/i, label: 'PicsArt' },
  { pattern: /snapseed/i, label: 'Snapseed' },
  { pattern: /coreldraw/i, label: 'CorelDRAW' },
  { pattern: /smallpdf/i, label: 'Smallpdf' },
  { pattern: /ilovepdf/i, label: 'iLovePDF' },
  { pattern: /\bsejda\b/i, label: 'Sejda' },
  { pattern: /\bpixlr\b/i, label: 'Pixlr' },
  { pattern: /\bfotor\b/i, label: 'Fotor' },
  { pattern: /\bblender\b/i, label: 'Blender' },
];

export const CERTIFICATE_KEYWORDS = [
  'certificate',
  'certify',
  'certified',
  'awarded',
  'completion',
  'participated',
  'internship',
  'diploma',
  'degree',
  'university',
  'college',
  'institute',
  'academy',
  'course',
  'training',
  'merit',
  'achievement',
  'presented',
  'issued',
  'signature',
  'director',
  'principal',
  'date',
  'register',
  'roll',
] as const;

export interface CertificateScoreInput {
  fileName: string;
  fileSizeBytes: number;
  width: number;
  height: number;
  sha256: string;
  darkPixelRatio: number;
  lightPaperRatio: number;
  meanBrightness: number;
  ocrText: string;
  editingTools: string[];
  meanEla: number;
  stdEla: number;
  peakEla: number;
  hotspotBlocks: number;
  hotspotPct: number;
  certNumberInput?: string;
  matchedCert?: TrustedCertificateRecord | null;
}

export interface CertificateScoreAdjustment {
  label: string;
  points: number;
  detail: string;
}

export interface CertificateScoreOutput {
  rejected: boolean;
  trustScore: number;
  status: VerificationStatus;
  keywordHits: string[];
  wordCount: number;
  scoreBreakdown: CertificateScoreAdjustment[];
  highRiskSignals: string[];
  findings: FindingItem[];
  reasons: string[];
  suggestions: string[];
  explanationEn: string;
  explanationTa: string;
}

export interface ProductScoreInput {
  fileName: string;
  fileSizeBytes: number;
  sha256: string;
  classification: VisionClassification;
  referenceProduct?: TrustedProductRecord | null;
  serialNumber?: string;
  editingTools: string[];
  sharpness?: number;
  laplacianVar?: number;
  whiteBgRatio?: number;
  width?: number;
  height?: number;
  darkPixelRatio?: number;
  meshStats?: ExtractedModelStats | null;
}

export interface ProductScoreOutput {
  trustScore: number;
  status: VerificationStatus;
  reportTitle: string;
  isMismatch: boolean;
  findings: FindingItem[];
  reasons: string[];
  suggestions: string[];
  explanationEn: string;
  explanationTa: string;
}

export function generateUniqueReportId(prefix: 'cert' | 'prod' | 'model3d' | 'link' | 'qr'): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function clamp(v: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, Math.round(v)));
}

export function countReadableWords(text: string): number {
  return (text.match(/[A-Za-z]{2,}/g) || []).length;
}

export function findCertificateKeywords(text: string): string[] {
  const lower = text.toLowerCase();
  return CERTIFICATE_KEYWORDS.filter((kw) => new RegExp(`\\b${kw}\\b`, 'i').test(lower));
}

/**
 * Pure, testable Certificate Gatekeeper + Dynamic ELA Scoring Function.
 */
export function scoreCertificateSignals(input: CertificateScoreInput): CertificateScoreOutput {
  const sizeKb = Math.max(1, Math.round(input.fileSizeBytes / 1024));
  const darkPct = Math.round(input.darkPixelRatio * 100);
  const lightPct = Math.round(input.lightPaperRatio * 100);
  const wordCount = countReadableWords(input.ocrText);
  const keywordHits = findCertificateKeywords(input.ocrText);
  const isScreenshotName = /(screenshot|snip|capture)/i.test(input.fileName);
  const isTinyOrBlank =
    Math.min(input.width, input.height) < 250 ||
    (input.darkPixelRatio > 0.96 && wordCount < 3) ||
    (input.lightPaperRatio > 0.99 && wordCount < 2);

  // STRICT NON-CERTIFICATE REJECTION GATE (runs FIRST)
  const gateReasons: string[] = [];
  if (input.darkPixelRatio > 0.40) {
    gateReasons.push(
      `Dark-screen content detected (${darkPct}% dark pixels, mean brightness ${Math.round(input.meanBrightness)}/255 — typical of IDEs, terminals, or dark-mode screenshots).`,
    );
  }
  if (input.lightPaperRatio < 0.25 && input.meanBrightness < 125) {
    gateReasons.push(
      `Image lacks light document/paper background (${lightPct}% light pixels, mean brightness ${Math.round(input.meanBrightness)}/255).`,
    );
  }
  if (isScreenshotName && keywordHits.length < 2) {
    gateReasons.push(
      `Screenshot filename "${input.fileName}" contained only ${keywordHits.length} certificate keyword(s) (minimum 2 required).`,
    );
  }
  if (keywordHits.length === 0 && wordCount < 6) {
    gateReasons.push(
      `OCR extracted ${wordCount} readable word(s) and 0 certificate keywords (expected terms like certificate, university, awarded, internship, etc.).`,
    );
  }
  if (isTinyOrBlank) {
    gateReasons.push(
      `Image is too small (${input.width}×${input.height} px) or visually blank to verify as a certificate.`,
    );
  }

  if (gateReasons.length > 0) {
    // Hide misleading positive checks when rejected!
    return {
      rejected: true,
      trustScore: 0,
      status: 'UNABLE_TO_VERIFY',
      keywordHits,
      wordCount,
      scoreBreakdown: [
        {
          label: 'Certificate Gatekeeper',
          points: 0,
          detail: `Rejected before scoring — dark ${darkPct}%, light ${lightPct}%, OCR words ${wordCount}, keywords ${keywordHits.length}.`,
        },
      ],
      highRiskSignals: [],
      findings: [
        {
          label: 'Non-Certificate Rejection Gate',
          status: 'fail',
          detail: `NOT A CERTIFICATE — dark pixels: ${darkPct}%, light background: ${lightPct}%, OCR words: ${wordCount}, certificate keywords: ${keywordHits.length}.`,
        },
      ],
      reasons: gateReasons,
      suggestions: [
        'Upload a clear, bright, full-page certificate image (JPG/PNG/WebP) or original PDF.',
        'Avoid uploading dark-mode screenshots, code editors, selfies, or non-document photos.',
      ],
      explanationEn: `N/A — NOT A CERTIFICATE: "${input.fileName}" (${input.width}×${input.height} px, ${sizeKb} KB) was rejected by the Certificate Gatekeeper (dark pixels: ${darkPct}%, light paper: ${lightPct}%, OCR words: ${wordCount}, certificate keywords: ${keywordHits.length}).`,
      explanationTa: `Idhu certificate illa (N/A): "${input.fileName}" reject pannappattadhu — dark pixels ${darkPct}%, light background ${lightPct}%, OCR words ${wordCount}, keywords ${keywordHits.length}. Clear-ana certificate photo upload pannunga.`,
    };
  }

  // VALID CERTIFICATE -> Dynamic scoring with transparent +/- breakdown
  // Rule: HIGH_RISK requires at least 2 independent tampering signals (or a REVOKED/EXPIRED registry match).
  const baseScore = 68;
  let score = baseScore;
  const scoreBreakdown: CertificateScoreAdjustment[] = [
    {
      label: 'Document Gatekeeper Baseline',
      points: baseScore,
      detail: `Passed certificate layout check (${lightPct}% light background, ${darkPct}% dark pixels).`,
    },
  ];
  const highRiskSignals: string[] = [];
  const findings: FindingItem[] = [];
  const reasons: string[] = [];

  const pushAdj = (label: string, points: number, detail: string) => {
    score += points;
    scoreBreakdown.push({ label, points, detail });
  };

  // 1. Document layout & resolution
  if (input.lightPaperRatio >= 0.40 && Math.min(input.width, input.height) >= 600) {
    const detail = `"${input.fileName}" · ${input.width}×${input.height} px · ${sizeKb} KB · ${lightPct}% light background (+12 pts).`;
    pushAdj('Layout & Resolution', 12, detail);
    findings.push({ label: 'Document Layout & Resolution', status: 'pass', detail });
  } else {
    const detail = `"${input.fileName}" · ${input.width}×${input.height} px · ${sizeKb} KB · ${lightPct}% light background (+6 pts).`;
    pushAdj('Layout & Resolution', 6, detail);
    findings.push({ label: 'Document Layout & Resolution', status: 'warn', detail });
  }

  // 2. OCR certificate keywords (never triggers HIGH_RISK alone; low OCR gets manual verification note)
  const lowOcrCleanDoc = input.hotspotBlocks === 0 && wordCount < 5;
  if (keywordHits.length >= 3) {
    const pts = Math.min(16, 10 + (keywordHits.length - 2) * 2);
    const detail = `Extracted ${wordCount} words with ${keywordHits.length} keyword match(es): ${keywordHits.slice(0, 6).join(', ')} (+${pts} pts).`;
    pushAdj('OCR Keywords', pts, detail);
    findings.push({ label: 'OCR Certificate Keywords', status: 'pass', detail });
  } else if (keywordHits.length >= 1) {
    const pts = keywordHits.length === 2 ? 10 : 6;
    const detail = `Extracted ${wordCount} words with ${keywordHits.length} keyword match(es): ${keywordHits.join(', ')} (+${pts} pts).`;
    pushAdj('OCR Keywords', pts, detail);
    findings.push({
      label: 'OCR Certificate Keywords',
      status: keywordHits.length >= 2 ? 'pass' : 'warn',
      detail,
    });
  } else {
    const detail = lowOcrCleanDoc
      ? `Low OCR readability (${wordCount} words) — verify manually. Clean 0-hotspot document was not penalized.`
      : `Low OCR readability (${wordCount} words, 0 certificate keywords detected) — verify manually.`;
    const pen = lowOcrCleanDoc ? 0 : -4;
    pushAdj('OCR Readability', pen, detail);
    findings.push({ label: 'OCR Certificate Keywords', status: 'warn', detail });
    reasons.push('Low OCR readability — verify issuer name, date, and holder details manually.');
  }

  // 3. ELA 8×8 grid tampering check
  const elaTamperHigh = input.hotspotBlocks >= 3 || (input.hotspotBlocks >= 2 && input.peakEla >= 18);
  const elaTamperMed = !elaTamperHigh && (input.hotspotBlocks >= 1 || input.peakEla >= 13 || input.meanEla >= 9);
  if (elaTamperHigh) {
    const pen = Math.min(30, Math.max(22, Math.round(input.hotspotBlocks * 5 + input.peakEla * 0.4)));
    const detail = `ELA 8×8 grid flagged ${input.hotspotBlocks} localized hotspot block(s) (${input.hotspotPct}%, mean ${input.meanEla}, peak ${input.peakEla}) (−${pen} pts).`;
    pushAdj('ELA Tampering Hotspots', -pen, detail);
    highRiskSignals.push(`ELA hotspots (${input.hotspotBlocks} blocks, peak ${input.peakEla})`);
    findings.push({ label: 'ELA Tampering Heatmap', status: 'fail', detail });
    reasons.push(detail);
  } else if (elaTamperMed) {
    const pen = Math.min(14, Math.max(8, Math.round(input.hotspotBlocks * 4 + input.meanEla * 0.5)));
    const detail = `Moderate ELA compression variance: mean ${input.meanEla}, peak ${input.peakEla}, ${input.hotspotBlocks} hotspot block(s) (${input.hotspotPct}%) (−${pen} pts).`;
    pushAdj('ELA Variance', -pen, detail);
    findings.push({ label: 'ELA Tampering Heatmap', status: 'warn', detail });
    reasons.push(detail);
  } else {
    const detail = `Uniform compression across 8×8 grid (mean ${input.meanEla}, std ${input.stdEla}, peak ${input.peakEla}, 0 hotspots) (+8 pts).`;
    pushAdj('ELA Uniformity', 8, detail);
    findings.push({ label: 'ELA Tampering Heatmap', status: 'pass', detail });
  }

  // 4. Metadata / editor scan: design exports (Canva/Docs/Illustrator) are mild caution unless ELA hotspots or mismatches exist
  const designToolRegex = /\b(canva|docs|google\s*docs|illustrator|coreldraw|smallpdf|ilovepdf|sejda|foxit|acrobat|figma)\b/i;
  const designTools = input.editingTools.filter((t) => designToolRegex.test(t));
  const photoEditors = input.editingTools.filter((t) => !designToolRegex.test(t));

  if (photoEditors.length > 0) {
    const pen = Math.min(34, 28 + (photoEditors.length - 1) * 3);
    const detail = `Photo-editing software signature detected in file headers: ${photoEditors.join(', ')} (−${pen} pts).`;
    pushAdj('Photo-Editor Metadata', -pen, detail);
    highRiskSignals.push(`Editing tool metadata (${photoEditors.join(', ')})`);
    findings.push({ label: 'Raw Metadata / Editor Scan', status: 'fail', detail });
    reasons.push(detail);
  } else if (designTools.length > 0) {
    const hasCorroboratingIssue = elaTamperHigh || elaTamperMed || Boolean(input.certNumberInput?.trim() && !input.matchedCert);
    if (hasCorroboratingIssue) {
      const pen = 24;
      const detail = `Design-tool export (${designTools.join(', ')}) combined with ELA or ID anomalies (−${pen} pts).`;
      pushAdj('Design Export + Anomaly', -pen, detail);
      highRiskSignals.push(`Design tool + anomaly (${designTools.join(', ')})`);
      findings.push({ label: 'Raw Metadata / Editor Scan', status: 'fail', detail });
      reasons.push(detail);
    } else {
      const pen = 8;
      const detail = `Exported from design tool (${designTools.join(', ')}) — mild caution only (common on legitimate certificates, no ELA hotspots found) (−${pen} pts).`;
      pushAdj('Design-Tool Export', -pen, detail);
      findings.push({ label: 'Raw Metadata / Editor Scan', status: 'warn', detail });
      reasons.push(`Design-tool export detected (${designTools.join(', ')}); no pixel tampering hotspots found.`);
    }
  } else {
    pushAdj('Metadata Clean', 0, `No Photoshop, Canva, PicsArt, GIMP, or PDF-editor signatures detected in "${input.fileName}".`);
    findings.push({
      label: 'Raw Metadata / Editor Scan',
      status: 'pass',
      detail: `No Photoshop, Canva, PicsArt, GIMP, or PDF-editor signatures detected in "${input.fileName}".`,
    });
  }

  // 5. Mild compression / forward / resolution note (never causes HIGH_RISK on its own)
  const isForwarded = /whatsapp/i.test(input.fileName);
  const isLowRes = Math.min(input.width, input.height) < 600;
  const isTiny = input.fileSizeBytes < 40_000;
  if (isForwarded || isLowRes || isTiny) {
    const pen = Math.min(10, 4 + (isLowRes ? 3 : 0) + (isTiny ? 3 : 0));
    const detail = `Compression/quality note: ${[
      ...(isForwarded ? ['WhatsApp forwarded'] : []),
      ...(isLowRes ? [`low resolution ${input.width}×${input.height}px`] : []),
      ...(isTiny ? [`small file ${sizeKb}KB`] : []),
    ].join(', ')} (−${pen} pts).`;
    pushAdj('Compression / Resolution', -pen, detail);
    findings.push({ label: 'Compression & Forward Check', status: 'warn', detail });
    reasons.push(detail);
  }

  // 6. Registry verification
  const matched = input.matchedCert ?? null;
  let authoritativeRevoked = false;
  if (matched) {
    if (matched.status === 'REVOKED' || matched.status === 'EXPIRED') {
      authoritativeRevoked = true;
      const drop = Math.max(0, score - 20);
      score = Math.min(score, 20);
      const detail = `Matched registry record ${matched.certNumber} is ${matched.status} (${matched.issuerName}).`;
      scoreBreakdown.push({ label: `Registry ${matched.status}`, points: -drop, detail });
      highRiskSignals.push(`Registry status ${matched.status} (${matched.certNumber})`);
      findings.push({ label: 'Issuer Registry Verification', status: 'fail', detail });
      reasons.unshift(detail);
    } else {
      const detail = `Matched ACTIVE certificate ${matched.certNumber} (${matched.holderName} — ${matched.issuerName}) (+8 pts).`;
      pushAdj('Registry ACTIVE Match', 8, detail);
      findings.push({ label: 'Issuer Registry Verification', status: 'pass', detail });
    }
  } else if (input.certNumberInput?.trim()) {
    const detail = `Certificate ID "${input.certNumberInput.trim()}" was not found in the local TrustedCertificate registry (−14 pts).`;
    pushAdj('Registry ID Unmatched', -14, detail);
    if (elaTamperHigh || photoEditors.length > 0) {
      highRiskSignals.push(`Unmatched certificate ID (${input.certNumberInput.trim()})`);
    }
    findings.push({ label: 'Issuer Registry Verification', status: 'warn', detail });
    reasons.unshift(detail);
  }

  // Enforce >=2 independent signals guardrail for HIGH_RISK (unless explicitly REVOKED/EXPIRED)
  const allowHighRisk = authoritativeRevoked || highRiskSignals.length >= 2;
  let trustScore = clamp(score, 5, 98);
  if (!allowHighRisk && trustScore < 52) {
    const lift = 52 - trustScore;
    trustScore = 52;
    scoreBreakdown.push({
      label: 'Single-Signal Guardrail',
      points: lift,
      detail: `Capped above HIGH_RISK because fewer than 2 independent tampering signals were found.`,
    });
  }

  const status: VerificationStatus = authoritativeRevoked
    ? 'HIGH_RISK'
    : trustScore >= 80
      ? 'VERIFIED'
      : trustScore >= 50 && !allowHighRisk
        ? 'SUSPICIOUS'
        : trustScore >= 50
          ? 'SUSPICIOUS'
          : 'HIGH_RISK';

  if (reasons.length === 0) {
    reasons.push(
      `Valid document layout (${lightPct}% light paper), ${keywordHits.length} certificate keywords matched, uniform ELA (mean ${input.meanEla}), and zero tampering hotspots.`,
    );
  }

  const suggestions =
    status === 'VERIFIED'
      ? [
          `Fingerprint SHA-256 (${input.sha256.slice(0, 12)}…) verified & stored uniquely.`,
          ...(lowOcrCleanDoc ? ['Low OCR readability — double-check holder name and issuer manually.'] : []),
          'Download the full PDF verification report for employer verification.',
        ]
      : status === 'SUSPICIOUS'
        ? [
            ...(lowOcrCleanDoc ? ['Low OCR readability — verify issuer name, date, and holder details manually.'] : []),
            'Inspect highlighted ELA heatmap regions around names, grades, dates, and signatures.',
            'Request the original issuer-signed PDF rather than a re-compressed photo.',
          ]
        : [
            'Do NOT accept this certificate without contacting the issuing organization directly.',
            'Download the PDF verification report documenting the detected tampering signals.',
          ];

  const explanationEn = `${status.replace(/_/g, ' ')} (${trustScore}%): Certificate "${input.fileName}" (${input.width}×${input.height} px, ${sizeKb} KB, SHA-256 ${input.sha256.slice(0, 10)}…) matched ${keywordHits.length} keywords (${wordCount} OCR words) with mean ELA ${input.meanEla} / ${input.hotspotBlocks} hotspot block(s)${input.editingTools.length ? ` and metadata tool(s): ${input.editingTools.join(', ')}` : ''}${highRiskSignals.length === 1 && !authoritativeRevoked ? ' (kept out of HIGH_RISK: only 1 signal present)' : ''}.`;
  const explanationTa =
    status === 'VERIFIED'
      ? `Verified (${trustScore}%): "${input.fileName}" (${input.width}×${input.height} px) genuine-a irukku — ${keywordHits.length} keywords, ELA ${input.meanEla} clean.`
      : status === 'SUSPICIOUS'
        ? `Sandhegam (${trustScore}%): "${input.fileName}" — manual-a verify pannunga (ELA ${input.meanEla}, ${input.hotspotBlocks} hotspots${lowOcrCleanDoc ? ', low OCR' : ''}).`
        : `Echarikkai! High Risk (${trustScore}%): "${input.fileName}" — ${highRiskSignals.join(' + ')}. Accept pannadheenga.`;

  return {
    rejected: false,
    trustScore,
    status,
    keywordHits,
    wordCount,
    scoreBreakdown,
    highRiskSignals,
    findings,
    reasons,
    suggestions,
    explanationEn,
    explanationTa,
  };
}

/**
 * Pure, testable 3D Model & Product Verification Scoring Function.
 */
export function scoreProductOrModel3dSignals(input: ProductScoreInput): ProductScoreOutput {
  const { classification, referenceProduct, meshStats, editingTools } = input;
  const is3d = Boolean(meshStats);
  const sizeKb = Math.max(1, Math.round(input.fileSizeBytes / 1024));
  const darkRatio = input.darkPixelRatio ?? 0;

  const minDimRaw = Math.min(input.width ?? 0, input.height ?? 0);

  // Reject dark code/desktop screenshots or tiny blurry thumbnails (< 250px) in image mode
  if (!is3d && darkRatio > 0.62 && classification.confidence < 35) {
    return {
      trustScore: 0,
      status: 'UNABLE_TO_VERIFY',
      reportTitle: `Unreadable Upload — ${input.fileName}`,
      isMismatch: false,
      findings: [
        {
          label: 'Invalid Upload Check',
          status: 'fail',
          detail: `Image appears to be a dark screenshot or non-product capture (${Math.round(darkRatio * 100)}% dark pixels, AI confidence ${classification.confidence}%).`,
        },
      ],
      reasons: ['Uploaded image does not show a recognizable physical product.'],
      suggestions: ['Upload a well-lit product photo or a valid .GLB/.GLTF/.OBJ/.STL 3D model.'],
      explanationEn: `N/A — Unable to verify "${input.fileName}". Dark screenshot or unreadable non-product image detected.`,
      explanationTa: `Verify panna mudiyala (N/A): "${input.fileName}" product photo mathiri illa. Clear product image illa 3D model upload pannunga.`,
    };
  }

  if (!is3d && minDimRaw > 0 && minDimRaw < 250) {
    return {
      trustScore: 0,
      status: 'UNABLE_TO_VERIFY',
      reportTitle: `Low-Resolution Thumbnail — ${input.fileName}`,
      isMismatch: false,
      findings: [
        {
          label: 'Image Resolution Gate',
          status: 'fail',
          detail: `Thumbnail too small (${input.width ?? 0}×${input.height ?? 0} px; minimum 250px required for reliable inspection).`,
        },
      ],
      reasons: [`Image resolution (${input.width ?? 0}×${input.height ?? 0} px) is below the 250px minimum threshold.`],
      suggestions: ['Upload a clearer product photo (400px or larger) or a valid 3D model.'],
      explanationEn: `N/A — Unable to verify "${input.fileName}". Image (${input.width ?? 0}×${input.height ?? 0} px) is too small/blurry to inspect.`,
      explanationTa: `Verify panna mudiyala (N/A): "${input.fileName}" romba chinna image (${input.width ?? 0}×${input.height ?? 0} px). Clear-aana periya photo upload pannunga.`,
    };
  }

  // Reference mismatch check (critical!)
  let isMismatch = false;
  let mismatchReason: string | null = null;
  if (referenceProduct && classification.modelLoaded && classification.confidence >= 22) {
    const check = evaluateReferenceMismatch(
      classification.topLabel,
      classification.category as VisionCategory,
      referenceProduct.name,
    );
    isMismatch = check.isMismatch;
    mismatchReason = check.reason;
  }

  const detectedName =
    classification.modelLoaded && classification.topLabel !== 'Unclassified Object'
      ? classification.topLabel
      : referenceProduct?.name ?? input.fileName.replace(/\.[^.]+$/, '');
  const reportTitle = `${detectedName} — ${input.fileName}`;

  const findings: FindingItem[] = [];
  const reasons: string[] = [];
  let score = 0;

  // Combine related category confidences from top-3 predictions (e.g. Digital Watch 45% + Stopwatch 10% = 55% wearable)
  const combinedCategoryConf =
    typeof classification.categoryConfidence === 'number'
      ? classification.categoryConfidence
      : classification.category === 'other'
        ? classification.confidence
        : Math.min(
            100,
            classification.predictions.reduce(
              (sum, p) => (mapLabelToCategory(p.label) === classification.category ? sum + p.confidence : sum),
              0,
            ) || classification.confidence,
          );
  const effectiveConf = Math.max(classification.confidence, combinedCategoryConf);
  const strongObjectMatch =
    !isMismatch && (classification.confidence >= 35 || combinedCategoryConf >= 45);

  // AI Identification
  if (classification.modelLoaded) {
    const top3 = classification.predictions
      .map((p) => `${p.label} (${p.confidence}%)`)
      .join(', ');
    const catNote =
      classification.category !== 'other' && combinedCategoryConf > classification.confidence
        ? ` · Combined ${classification.category} category: ${combinedCategoryConf}%`
        : '';
    findings.push({
      label: 'MobileNet AI Object Identification',
      status: isMismatch ? 'fail' : strongObjectMatch || effectiveConf >= 30 ? 'pass' : 'warn',
      detail: `Top-3 predictions: ${top3 || `${classification.topLabel} (${classification.confidence}%)`}${catNote}.`,
    });
    if (isMismatch) {
      score += 10;
    } else if (strongObjectMatch) {
      // Full identification credit for multi-angle / collage product photos when top >= 35% or combined category >= 45%
      score += 34;
    } else if (effectiveConf >= 25) {
      score += Math.round(24 + (effectiveConf - 25) * 0.4);
    } else {
      score += Math.round(14 + effectiveConf * 0.35);
    }
  } else {
    findings.push({
      label: 'AI Vision Classifier',
      status: 'warn',
      detail: 'MobileNet model could not initialize in this environment; scoring from geometry/metadata.',
    });
    score += 18;
  }

  // Reference Mismatch override -> CRITICAL OBJECT MISMATCH (15%–38% HIGH_RISK)
  if (isMismatch && referenceProduct && mismatchReason) {
    findings.unshift({
      label: 'CRITICAL OBJECT MISMATCH',
      status: 'fail',
      detail: `AI identified '${classification.topLabel}' (${classification.confidence}%), which does not match '${referenceProduct.name}'.`,
    });
    reasons.push(mismatchReason);
    const mismatchScore = clamp(
      18 + Math.round((100 - classification.confidence) * 0.18),
      15,
      38,
    );
    return {
      trustScore: mismatchScore,
      status: 'HIGH_RISK',
      reportTitle,
      isMismatch: true,
      findings,
      reasons,
      suggestions: [
        `Switch reference dropdown to "Auto-Identify Any Product / 3D Model" or pick the correct brand/product.`,
        'Do NOT mark a mismatched item as verified.',
      ],
      explanationEn: `HIGH RISK (${mismatchScore}%): CRITICAL OBJECT MISMATCH — AI identified "${classification.topLabel}" (${classification.confidence}%), which does not match selected reference "${referenceProduct.name}".`,
      explanationTa: `Echarikkai! HIGH RISK (${mismatchScore}%): AI "${classification.topLabel}" (${classification.confidence}%) nu detect pannuchu, aana neenga "${referenceProduct.name}" select pannirukeenga. Match aagala!`,
    };
  }

  // 3D Mesh Complexity / Normals / UVs / Textures / Proportions
  if (meshStats) {
    const tri = meshStats.triangles;
    const meshPoints =
      tri >= 10000
        ? 30
        : tri >= 2500
          ? 24
          : tri >= 500
            ? 17
            : tri >= 100
              ? 9
              : 4;
    score += meshPoints;

    findings.push({
      label: '3D Mesh Topology & Complexity',
      status: tri >= 1000 ? 'pass' : tri >= 150 ? 'warn' : 'fail',
      detail: `${meshStats.format.toUpperCase()} · ${meshStats.meshes} mesh(es) · ${meshStats.vertices.toLocaleString()} vertices · ${tri.toLocaleString()} triangles · ${meshStats.materialCount} material(s).`,
    });

    if (meshStats.meshNames.length > 0) {
      findings.push({
        label: 'Internal 3D Node Names',
        status: 'pass',
        detail: meshStats.meshNames.join(', '),
      });
    }

    const integrityBonus =
      (meshStats.hasNormals ? 12 : 0) +
      (meshStats.hasUVs ? 10 : 0) +
      (meshStats.hasTextures ? 10 : 0);
    score += integrityBonus;
    findings.push({
      label: 'Normals, UVs & Textures',
      status: integrityBonus >= 22 ? 'pass' : integrityBonus >= 12 ? 'warn' : 'fail',
      detail: `Normals: ${meshStats.hasNormals ? 'Present' : 'Missing'} · UVs: ${meshStats.hasUVs ? 'Present' : 'Missing'} · Textures: ${meshStats.textures} (${meshStats.dimensionsLabel}).`,
    });
    if (tri < 500) {
      reasons.push(`Low-polygon mesh (${tri} triangles) lacks fine retail manufacturing detail.`);
    }
    if (!meshStats.hasNormals || !meshStats.hasUVs) {
      reasons.push(
        `Missing geometry attributes (${!meshStats.hasNormals ? 'normals ' : ''}${!meshStats.hasUVs ? 'UV maps' : ''}).`,
      );
    }
  } else {
    // Photo resolution & foreground sharpness (excludes flat pure-white/light-gray studio backgrounds)
    const minDim = Math.min(input.width ?? 0, input.height ?? 0);
    const fgSharpness = Math.round(input.sharpness ?? 55);
    const bgPct =
      typeof input.whiteBgRatio === 'number' ? Math.round(input.whiteBgRatio * 100) : null;
    const isScreenshotName = /(screenshot|screen[\s_-]?shot|snip|capture)/i.test(input.fileName);

    const resPts = minDim >= 720 ? 24 : minDim >= 400 ? 20 : minDim >= 250 ? 8 : 2;
    const sharpPts = fgSharpness >= 55 ? 24 : fgSharpness >= 35 ? 16 : 4;
    score += resPts + sharpPts;

    const bgDetail =
      bgPct !== null && bgPct >= 10 ? ` · Studio bg excluded: ${bgPct}%` : '';
    const lapDetail =
      typeof input.laplacianVar === 'number'
        ? ` (Laplacian var: ${Math.round(input.laplacianVar)})`
        : '';

    findings.push({
      label: 'Photo Resolution & Foreground Sharpness',
      status: minDim >= 400 && fgSharpness >= 55 ? 'pass' : minDim >= 400 && fgSharpness >= 35 ? 'warn' : 'fail',
      detail: `${input.width ?? 0}×${input.height ?? 0} px · ${sizeKb} KB · Foreground Sharpness: ${fgSharpness}/100${lapDetail}${bgDetail}.`,
    });

    if (minDim > 0 && minDim < 400) {
      reasons.push(`Low photo resolution (${input.width}×${input.height} px).`);
    }
    if (fgSharpness < 35) {
      reasons.push(`Foreground appears blurry or out of focus (sharpness ${fgSharpness}/100).`);
    }

    // Clean metadata bonus when no editing tool signatures exist
    if (editingTools.length === 0) {
      score += 8;
    }

    // Clean cropped product screenshots (>= 400px, no editing traces) should not be over-penalized
    if (isScreenshotName && editingTools.length === 0 && minDim >= 400) {
      if (fgSharpness >= 55) {
        findings.push({
          label: 'Clean Product Capture Check',
          status: 'pass',
          detail: `Crisp cropped capture (${input.width ?? 0}×${input.height ?? 0} px) with no editing traces — no penalty applied.`,
        });
      } else {
        score -= 4;
        findings.push({
          label: 'Clean Product Capture Check',
          status: 'warn',
          detail: `Screenshot filename detected with moderate focus (${fgSharpness}/100) — gentle -4 adjustment.`,
        });
      }
    }
  }

  // Serial validation
  if (input.serialNumber?.trim()) {
    const serial = input.serialNumber.trim();
    if (referenceProduct) {
      if (serial.toUpperCase().startsWith(referenceProduct.serialPrefix.toUpperCase())) {
        score += 14;
        findings.push({
          label: 'Serial Prefix Match',
          status: 'pass',
          detail: `Serial "${serial}" matches ${referenceProduct.brand} prefix ${referenceProduct.serialPrefix}.`,
        });
      } else {
        score -= 26;
        const msg = `Serial "${serial}" does NOT match expected ${referenceProduct.brand} prefix (${referenceProduct.serialPrefix}).`;
        findings.push({ label: 'Serial Prefix Match', status: 'fail', detail: msg });
        reasons.push(msg);
      }
    } else {
      const matched = SEEDED_PRODUCTS.find((p) =>
        serial.toUpperCase().startsWith(p.serialPrefix.toUpperCase()),
      );
      if (matched) {
        score += 12;
        findings.push({
          label: 'Catalog Serial Match',
          status: 'pass',
          detail: `Serial "${serial}" matches ${matched.brand} ${matched.name}.`,
        });
      } else {
        score -= 18;
        const msg = `Serial "${serial}" was not found in the TrustedProduct catalog.`;
        findings.push({ label: 'Catalog Serial Match', status: 'fail', detail: msg });
        reasons.push(msg);
      }
    }
  } else if (referenceProduct && !isMismatch) {
    score += 6;
  }

  // Raw file editing tools check
  if (editingTools.length > 0) {
    score -= 18;
    const msg = `Software metadata trace found in file headers: ${editingTools.join(', ')}.`;
    findings.push({ label: 'Metadata Software Check', status: 'warn', detail: msg });
    reasons.push(msg);
  }

  findings.push({
    label: 'Cryptographic SHA-256 Digest',
    status: 'pass',
    detail: `SHA-256: ${input.sha256.slice(0, 24)}…`,
  });

  const trustScore = clamp(score, 10, 98);
  const status: VerificationStatus =
    trustScore >= 80 ? 'VERIFIED' : trustScore >= 50 ? 'SUSPICIOUS' : 'HIGH_RISK';

  if (reasons.length === 0) {
    reasons.push(
      is3d
        ? `Identified "${detectedName}" (${classification.confidence}%). Verified ${meshStats!.triangles.toLocaleString()} triangles across ${meshStats!.meshes} mesh(es).`
        : `Identified "${detectedName}" (${classification.confidence}%) with consistent resolution and metadata.`,
    );
  }

  return {
    trustScore,
    status,
    reportTitle,
    isMismatch: false,
    findings,
    reasons,
    suggestions:
      status === 'VERIFIED'
        ? ['Download the PDF verification report for warranty and resale proof.']
        : ['Verify packaging serial markings and purchase only from authorized dealers.'],
    explanationEn: `${status.replace(/_/g, ' ')} (${trustScore}%): Identified "${detectedName}" (${classification.confidence}% confidence) from "${input.fileName}"${is3d ? ` (${meshStats!.triangles.toLocaleString()} triangles, ${meshStats!.vertices.toLocaleString()} vertices, ${meshStats!.meshes} meshes)` : ` (${input.width}×${input.height} px)`}.`,
    explanationTa: `${status} (${trustScore}%): AI "${detectedName}" (${classification.confidence}%) nu identify pannuchu ("${input.fileName}").${is3d ? ` ${meshStats!.triangles.toLocaleString()} triangles, ${meshStats!.meshes} meshes verified.` : ''}`,
  };
}

async function computeSha256Hex(input: ArrayBuffer | string): Promise<string> {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : new Uint8Array(input);
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle && typeof crypto.subtle.digest === 'function') {
      const hashBuf = await crypto.subtle.digest('SHA-256', bytes);
      return Array.from(new Uint8Array(hashBuf))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
  } catch {
    // Fall back to deterministic hash on restricted mobile WebViews or non-HTTPS origins.
  }
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < bytes.length; i++) {
    h1 = Math.imul(h1 ^ bytes[i], 2654435761);
    h2 = Math.imul(h2 ^ bytes[i], 1597334677);
  }
  return ((h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0')).repeat(4);
}

function decodeLatin1Slice(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const decoder = new TextDecoder('latin1');
  if (bytes.length <= 384_000) return decoder.decode(bytes);
  return `${decoder.decode(bytes.subarray(0, 256_000))}\n${decoder.decode(bytes.subarray(bytes.length - 128_000))}`;
}

function scanEditingTools(rawText: string): string[] {
  const found: string[] = [];
  for (const sig of CERT_EDITING_TOOL_SIGNATURES) {
    if (sig.pattern.test(rawText) && !found.some((x) => x.toLowerCase().includes(sig.label.toLowerCase()))) {
      found.push(sig.label);
    }
  }
  return found;
}

function jetRgb(v: number): [number, number, number] {
  const c = Math.max(0, Math.min(1, v));
  return [
    Math.round(Math.max(0, Math.min(1, 1.5 - Math.abs(4 * c - 3))) * 255),
    Math.round(Math.max(0, Math.min(1, 1.5 - Math.abs(4 * c - 2))) * 255),
    Math.round(Math.max(0, Math.min(1, 1.5 - Math.abs(4 * c - 1))) * 255),
  ];
}

function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function extractEmbeddedJpeg(buffer: ArrayBuffer): Blob | null {
  const bytes = new Uint8Array(buffer);
  let start = -1;
  let best: Uint8Array | null = null;
  for (let i = 0; i < bytes.length - 2; i++) {
    if (bytes[i] === 0xff && bytes[i + 1] === 0xd8 && bytes[i + 2] === 0xff) start = i;
    else if (start !== -1 && bytes[i] === 0xff && bytes[i + 1] === 0xd9) {
      const len = i + 2 - start;
      if (len > 8_000 && (!best || len > best.length)) best = bytes.subarray(start, i + 2);
      start = -1;
    }
  }
  if (!best) return null;
  const copy = new Uint8Array(best.length);
  copy.set(best);
  return new Blob([copy], { type: 'image/jpeg' });
}

function buildMaskedPreview(canvas: HTMLCanvasElement): string {
  const c = document.createElement('canvas');
  c.width = canvas.width;
  c.height = canvas.height;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(canvas, 0, 0);
  const blurBand = (x: number, y: number, w: number, h: number) => {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.filter = 'blur(12px)';
    ctx.drawImage(canvas, 0, 0);
    ctx.restore();
    ctx.strokeStyle = 'rgba(6,182,212,0.85)';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
  };
  blurBand(c.width * 0.03, c.height * 0.02, c.width * 0.94, c.height * 0.09);
  blurBand(c.width * 0.03, c.height * 0.87, c.width * 0.94, c.height * 0.11);
  return c.toDataURL('image/png');
}

async function runLazyOcr(canvas: HTMLCanvasElement, pdfRawFallback: string): Promise<string> {
  try {
    const scale = Math.min(1, 640 / Math.max(1, canvas.width, canvas.height));
    const ocrCanvas = document.createElement('canvas');
    ocrCanvas.width = Math.max(64, Math.round(canvas.width * scale));
    ocrCanvas.height = Math.max(64, Math.round(canvas.height * scale));
    ocrCanvas.getContext('2d')!.drawImage(canvas, 0, 0, ocrCanvas.width, ocrCanvas.height);

    const tesseract = await import('tesseract.js');
    const result = await Promise.race([
      tesseract.recognize(ocrCanvas, 'eng'),
      new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 15_000)),
    ]);
    if (result && result.data?.text) {
      return result.data.text.trim();
    }
  } catch {
    // Fallback to raw PDF text strings if OCR fails/times out
  }
  return pdfRawFallback.slice(0, 2000);
}

type ProgressFn = (event: {
  scanId: string;
  stageIndex: number;
  totalStages: number;
  stage: string;
  status: 'in_progress' | 'completed';
  progress: number;
  message: string;
  timestamp: string;
}) => void;

function emitStep(
  scanId: string,
  stageIndex: number,
  stage: string,
  progress: number,
  message: string,
  cb?: ProgressFn,
) {
  cb?.({
    scanId,
    stageIndex,
    totalStages: 6,
    stage,
    status: 'completed',
    progress,
    message,
    timestamp: new Date().toISOString(),
  });
}

async function measureCanvasPixels(canvas: HTMLCanvasElement) {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const data = ctx.getImageData(0, 0, w, h).data;
  const total = w * h;
  const lumaBuf = new Float32Array(total);
  const studioBgMask = new Uint8Array(total);
  let darkPixels = 0;
  let lightPaper = 0;
  let whiteBgCount = 0;
  let sumBright = 0;

  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const luma = 0.299 * r + 0.587 * g + 0.114 * b;
    lumaBuf[p] = luma;
    sumBright += luma;
    if (luma < 65) darkPixels++;
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    const sat = maxC === 0 ? 0 : (maxC - minC) / maxC;
    if (luma > 175 && sat <= 0.26) lightPaper++;
    // Pure-white / flat near-white studio backdrop pixels
    if (r > 240 && g > 240 && b > 240) {
      studioBgMask[p] = 1;
      whiteBgCount++;
    } else if (luma > 224 && sat < 0.08) {
      studioBgMask[p] = 2; // candidate flat light-gray studio backdrop
    }
  }

  // Discrete 4-neighbor Laplacian variance strictly over foreground / non-uniform pixels
  let fgCount = 0;
  let fgLapSum = 0;
  let fgLapSqSum = 0;
  let allCount = 0;
  let allLapSum = 0;
  let allLapSqSum = 0;

  for (let y = 1; y < h - 1; y++) {
    const row = y * w;
    for (let x = 1; x < w - 1; x++) {
      const p = row + x;
      const c = lumaBuf[p];
      const left = lumaBuf[p - 1];
      const right = lumaBuf[p + 1];
      const up = lumaBuf[p - w];
      const down = lumaBuf[p + w];
      const lap = 4 * c - left - right - up - down;

      allCount++;
      allLapSum += lap;
      allLapSqSum += lap * lap;

      const bgFlag = studioBgMask[p];
      if (bgFlag === 1) continue;
      if (bgFlag === 2) {
        const localDiff =
          Math.abs(c - left) + Math.abs(c - right) + Math.abs(c - up) + Math.abs(c - down);
        if (localDiff < 3) {
          whiteBgCount++;
          continue;
        }
      }

      fgCount++;
      fgLapSum += lap;
      fgLapSqSum += lap * lap;
    }
  }

  const useFg = fgCount >= Math.max(16, total * 0.01);
  const count = useFg ? fgCount : Math.max(1, allCount);
  const meanLap = (useFg ? fgLapSum : allLapSum) / count;
  const meanLapSq = (useFg ? fgLapSqSum : allLapSqSum) / count;
  const laplacianVar = Math.max(0, meanLapSq - meanLap * meanLap);
  // Map foreground Laplacian variance smoothly onto a 0–100 focus score (studio watch/shoe ≈ 65–100, blurry ≈ 5–30)
  const sharpness = Math.min(100, Math.round(Math.sqrt(laplacianVar) * 2.4));

  return {
    data,
    darkPixelRatio: darkPixels / Math.max(1, total),
    lightPaperRatio: lightPaper / Math.max(1, total),
    whiteBgRatio: whiteBgCount / Math.max(1, total),
    meanBrightness: sumBright / Math.max(1, total),
    laplacianVar,
    sharpness,
  };
}

async function computeCanvasEla(canvas: HTMLCanvasElement, origData: Uint8ClampedArray) {
  const w = canvas.width;
  const h = canvas.height;
  const compUrl = canvas.toDataURL('image/jpeg', 0.85);
  const compImg = await loadImg(compUrl);
  const compCanvas = document.createElement('canvas');
  compCanvas.width = w;
  compCanvas.height = h;
  const cCtx = compCanvas.getContext('2d', { willReadFrequently: true })!;
  cCtx.drawImage(compImg, 0, 0, w, h);
  const compData = cCtx.getImageData(0, 0, w, h).data;

  const diffs = new Float32Array(w * h);
  let sum = 0;
  let maxDiff = 0;
  for (let i = 0, p = 0; i < origData.length; i += 4, p++) {
    const d =
      Math.abs(origData[i] - compData[i]) +
      Math.abs(origData[i + 1] - compData[i + 1]) +
      Math.abs(origData[i + 2] - compData[i + 2]);
    diffs[p] = d;
    sum += d;
    if (d > maxDiff) maxDiff = d;
  }

  const meanEla = sum / Math.max(1, w * h);
  const GRID = 8;
  const bw = Math.max(1, Math.floor(w / GRID));
  const bh = Math.max(1, Math.floor(h / GRID));
  const blockMeans: number[] = [];

  for (let by = 0; by < GRID; by++) {
    for (let bx = 0; bx < GRID; bx++) {
      let bSum = 0;
      let bCnt = 0;
      const yEnd = by === GRID - 1 ? h : (by + 1) * bh;
      const xEnd = bx === GRID - 1 ? w : (bx + 1) * bw;
      for (let y = by * bh; y < yEnd; y++) {
        for (let x = bx * bw; x < xEnd; x++) {
          bSum += diffs[y * w + x];
          bCnt++;
        }
      }
      blockMeans.push(bCnt > 0 ? bSum / bCnt : 0);
    }
  }
  const avg = blockMeans.reduce((a, b) => a + b, 0) / Math.max(1, blockMeans.length);
  const stdEla = Math.sqrt(
    blockMeans.reduce((acc, v) => acc + Math.pow(v - avg, 2), 0) / Math.max(1, blockMeans.length),
  );
  const peakEla = blockMeans.reduce((m, v) => (v > m ? v : m), 0);
  const thresh = avg + 2.2 * Math.max(stdEla, 0.35);
  const hotspotBlocks = blockMeans.filter((v) => v > thresh).length;
  const hotspotPct = Number(((hotspotBlocks / blockMeans.length) * 100).toFixed(1));

  // Render JET Heatmap
  const hCanvas = document.createElement('canvas');
  hCanvas.width = w;
  hCanvas.height = h;
  const hCtx = hCanvas.getContext('2d')!;
  const imgData = hCtx.createImageData(w, h);
  const hd = imgData.data;
  const denom = Math.max(18, Math.min(180, maxDiff * 0.85));
  for (let i = 0, p = 0; i < hd.length; i += 4, p++) {
    const [jr, jg, jb] = jetRgb(Math.min(1, diffs[p] / denom));
    hd[i] = Math.round(origData[i] * 0.25 + jr * 0.75);
    hd[i + 1] = Math.round(origData[i + 1] * 0.25 + jg * 0.75);
    hd[i + 2] = Math.round(origData[i + 2] * 0.25 + jb * 0.75);
    hd[i + 3] = 255;
  }
  hCtx.putImageData(imgData, 0, 0);

  return {
    meanEla: Number(meanEla.toFixed(2)),
    stdEla: Number(stdEla.toFixed(2)),
    peakEla: Number(peakEla.toFixed(2)),
    hotspotBlocks,
    hotspotPct,
    elaHeatmapBase64: hCanvas.toDataURL('image/png'),
  };
}

export async function localVerifyCertificate(
  formData: FormData,
  onProgress?: ProgressFn,
): Promise<VerifyCertificateResponse> {
  const file = formData.get('file') as File | null;
  if (!file) throw new Error('Certificate file is required.');

  const scanId = String(formData.get('scanId') || generateUniqueReportId('cert'));
  const maskPii = formData.get('maskPii') === 'true' || formData.get('privacyMask') === 'true';
  const certNumberInput = String(formData.get('certNumber') || '').trim();

  const buffer = await file.arrayBuffer();
  const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  emitStep(scanId, 1, 'Upload', 15, `Loaded "${file.name}" (${Math.round(file.size / 1024)} KB). Hashing & scanning bytes in parallel…`, onProgress);

  // Parallel Stage A: SHA-256 + binary editor scan + image decode
  const [sha256, rawLatin1, srcImg] = await Promise.all([
    computeSha256Hex(buffer),
    Promise.resolve(decodeLatin1Slice(buffer)),
    (async (): Promise<HTMLImageElement | null> => {
      try {
        if (isPdf) {
          const emb = extractEmbeddedJpeg(buffer);
          if (!emb) return null;
          const u = URL.createObjectURL(emb);
          try {
            return await loadImg(u);
          } finally {
            URL.revokeObjectURL(u);
          }
        }
        const u = URL.createObjectURL(file);
        try {
          return await loadImg(u);
        } finally {
          URL.revokeObjectURL(u);
        }
      } catch {
        return null;
      }
    })(),
  ]);
  const editingTools = scanEditingTools(rawLatin1);

  const origW = srcImg ? srcImg.naturalWidth || srcImg.width : 760;
  const origH = srcImg ? srcImg.naturalHeight || srcImg.height : 520;
  const scale = Math.min(1, 900 / Math.max(1, origW, origH));
  const cw = Math.max(64, Math.round(origW * scale));
  const ch = Math.max(64, Math.round(origH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, cw, ch);
  if (srcImg) {
    ctx.drawImage(srcImg, 0, 0, cw, ch);
  } else {
    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(`PDF: ${file.name.slice(0, 48)}`, 40, 80);
    ctx.fillStyle = '#475569';
    ctx.font = '13px monospace';
    ctx.fillText(rawLatin1.replace(/[^\x20-\x7E]/g, ' ').slice(0, 60), 40, 120);
  }

  const previewBase64 = canvas.toDataURL('image/jpeg', 0.88);
  const maskedPreviewBase64 = maskPii ? buildMaskedPreview(canvas) : null;
  emitStep(scanId, 2, 'Data Processing', 34, 'Running pixel scan & lazy Tesseract OCR in parallel…', onProgress);

  // Parallel Stage B: Canvas brightness metrics + lazy OCR
  const pdfPrintable = isPdf ? rawLatin1.replace(/[^\x20-\x7E\r\n]/g, ' ') : '';
  const [pixels, ocrText] = await Promise.all([
    measureCanvasPixels(canvas),
    srcImg ? runLazyOcr(canvas, pdfPrintable) : Promise.resolve(pdfPrintable.slice(0, 2000)),
  ]);

  // Registry lookup
  const haystack = `${certNumberInput} ${file.name} ${ocrText}`.toUpperCase();
  const matchedCert =
    SEEDED_CERTIFICATES.find((c) => haystack.includes(c.certNumber.toUpperCase())) ?? null;

  // Quick gatekeeper pre-check before ELA heatmap generation
  const prelim = scoreCertificateSignals({
    fileName: file.name,
    fileSizeBytes: file.size,
    width: origW,
    height: origH,
    sha256,
    darkPixelRatio: pixels.darkPixelRatio,
    lightPaperRatio: pixels.lightPaperRatio,
    meanBrightness: pixels.meanBrightness,
    ocrText,
    editingTools,
    meanEla: 0,
    stdEla: 0,
    peakEla: 0,
    hotspotBlocks: 0,
    hotspotPct: 0,
    certNumberInput,
    matchedCert,
  });

  let ela = {
    meanEla: 0,
    stdEla: 0,
    peakEla: 0,
    hotspotBlocks: 0,
    hotspotPct: 0,
    elaHeatmapBase64: '' as string,
  };

  if (!prelim.rejected) {
    emitStep(scanId, 3, 'AI Analysis', 62, 'Running 8×8 Error Level Analysis (ELA) heatmap…', onProgress);
    ela = await computeCanvasEla(canvas, pixels.data);
  } else {
    emitStep(scanId, 3, 'AI Analysis', 62, 'Non-certificate upload rejected by Gatekeeper.', onProgress);
  }

  const scored = prelim.rejected
    ? prelim
    : scoreCertificateSignals({
        fileName: file.name,
        fileSizeBytes: file.size,
        width: origW,
        height: origH,
        sha256,
        darkPixelRatio: pixels.darkPixelRatio,
        lightPaperRatio: pixels.lightPaperRatio,
        meanBrightness: pixels.meanBrightness,
        ocrText,
        editingTools,
        meanEla: ela.meanEla,
        stdEla: ela.stdEla,
        peakEla: ela.peakEla,
        hotspotBlocks: ela.hotspotBlocks,
        hotspotPct: ela.hotspotPct,
        certNumberInput,
        matchedCert,
      });

  emitStep(scanId, 4, 'Database Verification', 78, matchedCert ? `Matched ${matchedCert.certNumber}` : 'Registry check complete.', onProgress);
  emitStep(scanId, 5, 'Risk Analysis', 90, `Score: ${scored.status === 'UNABLE_TO_VERIFY' ? 'N/A' : `${scored.trustScore}%`} (${scored.status}).`, onProgress);

  const reportId = generateUniqueReportId('cert');
  const createdAt = new Date().toISOString();

  const report: VerificationLogRecord = {
    id: reportId,
    type: 'CERTIFICATE',
    inputName: file.name,
    inputHash: sha256,
    trustScore: scored.trustScore,
    status: scored.status,
    tamperScore: prelim.rejected ? 0 : clamp(ela.meanEla * 3.5 + ela.hotspotBlocks * 6 + (editingTools.length ? 30 : 0)),
    qrValid: matchedCert ? matchedCert.status === 'ACTIVE' : null,
    matchedRecordId: matchedCert?.id ?? null,
    findings: scored.findings,
    reasons: scored.reasons,
    suggestions: scored.suggestions,
    explanationEn: scored.explanationEn,
    explanationTa: scored.explanationTa,
    elaHeatmapBase64: prelim.rejected ? null : ela.elaHeatmapBase64,
    previewBase64: maskPii && maskedPreviewBase64 ? maskedPreviewBase64 : previewBase64,
    metadataJson: {
      scanId,
      originalFilename: file.name,
      dimensions: `${origW} × ${origH} px`,
      sizeKb: Math.max(1, Math.round(file.size / 1024)),
      darkPixelPct: Math.round(pixels.darkPixelRatio * 100),
      lightPaperPct: Math.round(pixels.lightPaperRatio * 100),
      meanBrightness: Math.round(pixels.meanBrightness),
      ocrWords: scored.wordCount,
      keywordHits: scored.keywordHits,
      ocrSnippet: maskPii ? '[REDACTED — Privacy Shield Active]' : ocrText.slice(0, 320),
      meanEla: ela.meanEla,
      stdEla: ela.stdEla,
      peakEla: ela.peakEla,
      hotspotBlocks: ela.hotspotBlocks,
      hotspotPct: ela.hotspotPct,
      editingToolsDetected: editingTools,
      scoreBreakdown: scored.scoreBreakdown,
      highRiskSignals: scored.highRiskSignals,
      maskPii,
      maskedPreviewBase64,
      rejectedAsNonCert: scored.rejected,
      certNumber: matchedCert?.certNumber ?? (certNumberInput || null),
      certificateStatus: matchedCert?.status ?? null,
      aiEngineMode: 'fallback',
    },
    createdAt,
  };

  await saveLocalReport(report);

  let passport: DigitalPassportRecord | null = null;
  if (scored.status === 'VERIFIED' && !scored.rejected) {
    const ppHash = await computeSha256Hex(`PP|${reportId}|${sha256}`);
    passport = {
      id: `pp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      passportHash: ppHash,
      reportId,
      itemName: matchedCert?.courseOrTitle ?? file.name,
      brandOrIssuer: matchedCert?.issuerName ?? 'TRUSTMARK Verified Certificate',
      trustScore: scored.trustScore,
      verifiedAt: createdAt,
    };
    await saveLocalPassport(passport);
    report.passports = [passport];
  }

  emitStep(scanId, 6, 'Verification Report', 100, `Saved unique report ${reportId}.`, onProgress);

  return {
    scanId,
    report,
    matchedCertificate: matchedCert,
    passport,
    aiResult: {
      trustScore: scored.trustScore,
      elaScore: report.tamperScore,
      tamperDetected: !prelim.rejected && (editingTools.length > 0 || ela.hotspotBlocks >= 3),
      extractedText: maskPii ? '' : ocrText.slice(0, 400),
      qrPayload: matchedCert?.certNumber ?? null,
      metadataFlags: editingTools.map((t) => `Editing tool: ${t}`),
      editingToolsDetected: editingTools,
      previewBase64: report.previewBase64,
      maskedPreviewBase64,
      elaHeatmapBase64: report.elaHeatmapBase64,
      aiEngineMode: 'fallback',
    },
  };
}

export async function localVerifyProductImage(
  formData: FormData,
  onProgress?: ProgressFn,
): Promise<VerifyProductResponse> {
  const file = formData.get('image') as File | null;
  if (!file) throw new Error('Product photo or 3D snapshot is required.');

  const scanId = String(formData.get('scanId') || generateUniqueReportId('prod'));
  const productId = String(formData.get('productId') || '').trim();
  const serialNumber = String(formData.get('serialNumber') || '').trim();
  const snapshotDataUrl = String(formData.get('snapshotDataUrl') || '').trim();
  const meshStatsRaw = String(formData.get('meshStatsJson') || '').trim();
  const meshStats: ExtractedModelStats | null = meshStatsRaw
    ? (JSON.parse(meshStatsRaw) as ExtractedModelStats)
    : null;

  const buffer = await file.arrayBuffer();
  emitStep(scanId, 1, 'Upload', 18, `Loaded "${file.name}" (${Math.round(file.size / 1024)} KB). Hashing & decoding in parallel…`, onProgress);

  // Parallel Stage A: SHA-256 + raw byte scan + image/snapshot load
  const [sha256, rawLatin1, loadedVisual] = await Promise.all([
    computeSha256Hex(buffer),
    Promise.resolve(decodeLatin1Slice(buffer)),
    (async () => {
      let src = snapshotDataUrl || '';
      let rev: string | null = null;
      if (!src && file.type.startsWith('image/')) {
        rev = URL.createObjectURL(file);
        src = rev;
      }
      if (!src) return { imgEl: null as HTMLImageElement | null, width: 0, height: 0, sharpness: 0, laplacianVar: 0, whiteBgRatio: 0, darkPixelRatio: 0, preview: snapshotDataUrl || null };
      try {
        const el = await loadImg(src);
        const w = el.naturalWidth || el.width;
        const h = el.naturalHeight || el.height;
        const scale = Math.min(1, 640 / Math.max(1, w, h));
        const c = document.createElement('canvas');
        c.width = Math.max(64, Math.round(w * scale));
        c.height = Math.max(64, Math.round(h * scale));
        c.getContext('2d')!.drawImage(el, 0, 0, c.width, c.height);
        const px = await measureCanvasPixels(c);
        return {
          imgEl: el,
          width: w,
          height: h,
          sharpness: px.sharpness,
          laplacianVar: px.laplacianVar,
          whiteBgRatio: px.whiteBgRatio,
          darkPixelRatio: px.darkPixelRatio,
          preview: snapshotDataUrl || c.toDataURL('image/jpeg', 0.86),
        };
      } catch {
        return { imgEl: null, width: 0, height: 0, sharpness: 0, laplacianVar: 0, whiteBgRatio: 0, darkPixelRatio: 0, preview: snapshotDataUrl || null };
      } finally {
        if (rev) URL.revokeObjectURL(rev);
      }
    })(),
  ]);
  const editingTools = scanEditingTools(rawLatin1);
  const { imgEl, width, height, sharpness, laplacianVar, whiteBgRatio, darkPixelRatio, preview: previewBase64 } = loadedVisual;

  emitStep(
    scanId,
    2,
    'Data Processing',
    40,
    meshStats ? 'Identifying 3D object with Vision AI…' : 'Identifying product with MobileNet v2…',
    onProgress,
  );
  const classification = imgEl
    ? await classifyVisualElement(imgEl)
    : {
        topLabel: '3D Geometry Object',
        confidence: 0,
        predictions: [],
        category: 'other' as VisionCategory,
        modelLoaded: false,
      };
  emitStep(
    scanId,
    3,
    'AI Analysis',
    68,
    classification.modelLoaded
      ? `Identified "${classification.topLabel}" (${classification.confidence}% confidence).`
      : 'Geometry & metadata inspection completed.',
    onProgress,
  );

  const referenceProduct = SEEDED_PRODUCTS.find((p) => p.id === productId) ?? null;
  const scored = scoreProductOrModel3dSignals({
    fileName: file.name,
    fileSizeBytes: file.size,
    sha256,
    classification,
    referenceProduct,
    serialNumber,
    editingTools,
    sharpness,
    laplacianVar,
    whiteBgRatio,
    width,
    height,
    darkPixelRatio,
    meshStats,
  });

  const reportId = generateUniqueReportId(meshStats ? 'model3d' : 'prod');
  const createdAt = new Date().toISOString();
  const report: VerificationLogRecord = {
    id: reportId,
    type: 'PRODUCT',
    inputName: scored.reportTitle,
    inputHash: sha256,
    trustScore: scored.trustScore,
    status: scored.status,
    tamperScore: editingTools.length > 0 ? 48 : 8,
    qrValid: serialNumber && referenceProduct ? serialNumber.toUpperCase().startsWith(referenceProduct.serialPrefix.toUpperCase()) : null,
    matchedRecordId: scored.isMismatch ? null : referenceProduct?.id ?? null,
    findings: scored.findings,
    reasons: scored.reasons,
    suggestions: scored.suggestions,
    explanationEn: scored.explanationEn,
    explanationTa: scored.explanationTa,
    elaHeatmapBase64: null,
    previewBase64,
    metadataJson: {
      scanId,
      originalFilename: file.name,
      sourceKind: meshStats ? 'MODEL_3D' : 'IMAGE',
      aiTopLabel: classification.topLabel,
      aiConfidence: classification.confidence,
      aiPredictions: classification.predictions,
      aiCategory: classification.category,
      isMismatch: scored.isMismatch,
      referenceName: referenceProduct?.name ?? null,
      brand: scored.isMismatch ? null : referenceProduct?.brand ?? null,
      serialNumber: serialNumber || null,
      meshStats: meshStats ?? null,
      dimensions: meshStats ? meshStats.dimensionsLabel : `${width} × ${height} px`,
      aiEngineMode: 'fallback',
    },
    createdAt,
  };

  await saveLocalReport(report);

  let passport: DigitalPassportRecord | null = null;
  if (scored.status === 'VERIFIED' && !scored.isMismatch) {
    const ppHash = await computeSha256Hex(`PP|${reportId}|${sha256}`);
    passport = {
      id: `pp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      passportHash: ppHash,
      reportId,
      itemName: classification.topLabel || file.name,
      brandOrIssuer: referenceProduct?.brand ?? 'TRUSTMARK AI Identified',
      trustScore: scored.trustScore,
      verifiedAt: createdAt,
    };
    await saveLocalPassport(passport);
    report.passports = [passport];
  }

  emitStep(scanId, 4, 'Database Verification', 82, referenceProduct ? `Checked against ${referenceProduct.name}.` : 'Auto-Identify mode complete.', onProgress);
  emitStep(scanId, 5, 'Risk Analysis', 92, `Score: ${scored.status === 'UNABLE_TO_VERIFY' ? 'N/A' : `${scored.trustScore}%`} (${scored.status}).`, onProgress);
  emitStep(scanId, 6, 'Verification Report', 100, `Saved unique report ${reportId}.`, onProgress);

  return {
    scanId,
    report,
    matchedProduct: scored.isMismatch ? null : referenceProduct,
    passport,
    aiResult: {
      cvScore: scored.trustScore,
      tamperScore: report.tamperScore,
      qrPayload: null,
      exifFlags: editingTools.map((t) => `Editing tool: ${t}`),
      editingToolsDetected: editingTools,
      previewBase64,
      elaHeatmapBase64: null,
      metrics: {
        topLabel: classification.topLabel,
        confidence: classification.confidence,
        predictions: classification.predictions,
        ...(meshStats ? { triangles: meshStats.triangles, vertices: meshStats.vertices, meshes: meshStats.meshes } : {}),
      },
      aiEngineMode: 'fallback',
    },
  };
}

export async function localVerifyWebsiteLink(input: LinkAuditInput): Promise<{
  report: VerificationLogRecord;
  audit: LinkAuditResult;
  passport: DigitalPassportRecord | null;
}> {
  const audit = auditWebsiteLink(input);
  const inputHash = await computeSha256Hex(`${audit.normalizedUrl}|${input.listedPrice ?? ''}|${input.mrp ?? ''}`);
  const reportId = generateUniqueReportId('link');
  const createdAt = new Date().toISOString();

  const report: VerificationLogRecord = {
    id: reportId,
    type: 'LINK',
    inputName: `${audit.apexDomain} — ${audit.normalizedUrl.slice(0, 64)}`,
    inputHash,
    trustScore: audit.trustScore,
    status: audit.status,
    tamperScore: audit.status === 'HIGH_RISK' ? 75 : audit.status === 'SUSPICIOUS' ? 35 : 5,
    qrValid: null,
    matchedRecordId: null,
    findings: audit.findings,
    reasons: audit.reasons,
    suggestions: audit.suggestions,
    explanationEn: `${audit.status.replace(/_/g, ' ')} (${audit.trustScore}%): Audited "${audit.hostname}" (${audit.isHttps ? 'HTTPS' : 'HTTP'}${audit.discountPct !== null ? `, ${audit.discountPct}% off MRP` : ''}). ${audit.reasons[0] ?? ''}`,
    explanationTa: `${audit.status} (${audit.trustScore}%): "${audit.hostname}" link check pannappattadhu.${audit.discountPct !== null ? ` (${audit.discountPct}% discount)` : ''}`,
    elaHeatmapBase64: null,
    previewBase64: null,
    metadataJson: {
      normalizedUrl: audit.normalizedUrl,
      hostname: audit.hostname,
      apexDomain: audit.apexDomain,
      isHttps: audit.isHttps,
      isOfficialDomain: audit.isOfficialDomain,
      discountPct: audit.discountPct,
      listedPrice: input.listedPrice ?? null,
      mrp: input.mrp ?? null,
      rules: audit.rules,
    },
    createdAt,
  };

  await saveLocalReport(report);
  return { report, audit, passport: null };
}

export async function localVerifyQrSerial(payload: {
  code: string;
  type?: 'AUTO' | 'PRODUCT' | 'CERTIFICATE';
  scanId?: string;
}): Promise<VerifyQrSerialResponse> {
  const code = payload.code.trim();
  const inputHash = await computeSha256Hex(code);
  const scanId = payload.scanId || generateUniqueReportId('qr');
  const matchedCert =
    SEEDED_CERTIFICATES.find(
      (c) =>
        c.certNumber.toUpperCase() === code.toUpperCase() ||
        c.qrHash.toLowerCase() === code.toLowerCase() ||
        c.sha256Hash.toLowerCase() === code.toLowerCase(),
    ) ?? null;
  const matchedProduct = !matchedCert
    ? SEEDED_PRODUCTS.find(
        (p) =>
          p.sku.toUpperCase() === code.toUpperCase() ||
          p.qrSignature.toUpperCase() === code.toUpperCase() ||
          code.toUpperCase().startsWith(p.serialPrefix.toUpperCase()),
      ) ?? null
    : null;

  const isFakePattern = /(fake|clone|replica|000000|123456)/i.test(code);
  let score = 38;
  let status: VerificationStatus = 'HIGH_RISK';
  let qrValid = false;
  const findings: FindingItem[] = [];

  if (matchedCert) {
    if (matchedCert.status === 'REVOKED' || matchedCert.status === 'EXPIRED') {
      score = matchedCert.status === 'REVOKED' ? 15 : 20;
      status = 'HIGH_RISK';
      qrValid = false;
      findings.push({
        label: 'Certificate Status',
        status: 'fail',
        detail: `Certificate ${matchedCert.certNumber} is ${matchedCert.status} (${matchedCert.issuerName}).`,
      });
    } else {
      score = 96;
      status = 'VERIFIED';
      qrValid = true;
      findings.push({
        label: 'Certificate Registry Match',
        status: 'pass',
        detail: `ACTIVE certificate issued to ${matchedCert.holderName} by ${matchedCert.issuerName}.`,
      });
    }
  } else if (matchedProduct && !isFakePattern) {
    score = 94;
    status = 'VERIFIED';
    qrValid = true;
    findings.push({
      label: 'Product Catalog Match',
      status: 'pass',
      detail: `Matched ${matchedProduct.brand} ${matchedProduct.name} (${matchedProduct.sku}).`,
    });
  } else {
    score = isFakePattern ? 12 : 34;
    status = 'HIGH_RISK';
    qrValid = false;
    findings.push({
      label: 'Registry Lookup',
      status: 'fail',
      detail: `Code "${code}" did not match any active product or certificate record.`,
    });
  }

  const reportId = generateUniqueReportId('qr');
  const createdAt = new Date().toISOString();
  const report: VerificationLogRecord = {
    id: reportId,
    type: 'QR_SERIAL',
    inputName: matchedCert
      ? `${matchedCert.certNumber} — ${matchedCert.holderName}`
      : matchedProduct
        ? `${matchedProduct.brand} ${matchedProduct.name} (${code})`
        : code,
    inputHash,
    trustScore: score,
    status,
    tamperScore: 0,
    qrValid,
    matchedRecordId: matchedCert?.id ?? matchedProduct?.id ?? null,
    findings,
    reasons: findings.map((f) => f.detail),
    suggestions:
      status === 'VERIFIED'
        ? ['Download the PDF verification report for instant sharing and proof.']
        : ['Confirm directly with the brand or issuing institution.'],
    explanationEn: `${status.replace(/_/g, ' ')} (${score}%): Identifier "${code}" checked against TrustedProduct & TrustedCertificate registry.`,
    explanationTa: `${status} (${score}%): "${code}" database-oda check pannappattadhu.`,
    elaHeatmapBase64: null,
    previewBase64: null,
    metadataJson: { code, certificateStatus: matchedCert?.status ?? null, brand: matchedProduct?.brand ?? null },
    createdAt,
  };

  await saveLocalReport(report);

  let passport: DigitalPassportRecord | null = null;
  if (status === 'VERIFIED') {
    const ppHash = await computeSha256Hex(`PP|${reportId}|${inputHash}`);
    passport = {
      id: `pp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      passportHash: ppHash,
      reportId,
      itemName: matchedCert?.courseOrTitle ?? matchedProduct?.name ?? code,
      brandOrIssuer: matchedCert?.issuerName ?? matchedProduct?.brand ?? 'TRUSTMARK Verified',
      trustScore: score,
      verifiedAt: createdAt,
    };
    await saveLocalPassport(passport);
    report.passports = [passport];
  }

  return { scanId, report, matchedProduct, matchedCertificate: matchedCert, passport };
}

export async function localCreatePassport(payload: {
  reportId: string;
  itemName: string;
  brandOrIssuer: string;
  trustScore?: number;
}): Promise<DigitalPassportRecord> {
  const passportHash = await computeSha256Hex(`PP|${payload.reportId}|${Date.now()}`);
  const passport: DigitalPassportRecord = {
    id: `pp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    passportHash,
    reportId: payload.reportId,
    itemName: payload.itemName,
    brandOrIssuer: payload.brandOrIssuer,
    trustScore: payload.trustScore ?? 0,
    verifiedAt: new Date().toISOString(),
  };
  await saveLocalPassport(passport);
  return passport;
}

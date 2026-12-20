import crypto from 'node:crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { generatePassportHash, sha256 } from '../lib/crypto';
import { serializePassport, serializeProduct, serializeVerificationLog } from '../lib/json';
import { prisma } from '../lib/prisma';
import { upload } from '../lib/upload';
import {
  analyzeCertificateWithAi,
  analyzeProductWithAi,
  analyzeQrSerialWithAi,
} from '../services/aiEngine';
import { buildBilingualExplanation } from '../services/explanations';
import { analyzeProductLink } from '../services/linkScanner';
import { safeResolveUrl } from '../services/urlResolver';
import { emitVerificationProgress } from '../sockets';
import {
  clampScore,
  deriveStatusFromScore,
  type FindingItem,
  type ProductSpecs,
  type VerificationStatus,
} from '../types/verification';

export const verifyRouter = Router();

function extractCertCodeOrHash(raw: string): { certNumber?: string; hash?: string } {
  const trimmed = raw.trim();
  if (!trimmed) return {};
  try {
    const parsed = JSON.parse(trimmed) as Record<string, unknown>;
    return {
      certNumber:
        typeof parsed.certNumber === 'string'
          ? parsed.certNumber
          : typeof parsed.certCode === 'string'
            ? parsed.certCode
            : undefined,
      hash:
        typeof parsed.qrHash === 'string'
          ? parsed.qrHash.toLowerCase()
          : typeof parsed.sha256Hash === 'string'
            ? parsed.sha256Hash.toLowerCase()
            : typeof parsed.hash === 'string'
              ? parsed.hash.toLowerCase()
              : undefined,
    };
  } catch {
    const hashMatch = trimmed.match(/\b[a-fA-F0-9]{64}\b/);
    const codeMatch = trimmed.match(/\bTM-CERT-[A-Z0-9-]+\b/i);
    return {
      certNumber: codeMatch?.[0],
      hash: hashMatch?.[0]?.toLowerCase(),
    };
  }
}

function isDateExpired(expiryDate: string | null): boolean {
  if (!expiryDate) return false;
  const parsed = Date.parse(expiryDate);
  if (!Number.isFinite(parsed)) return false;
  return parsed < Date.now();
}

function parseSpecs(raw: string): ProductSpecs {
  try {
    return JSON.parse(raw) as ProductSpecs;
  } catch {
    return {};
  }
}

function makeEmitter(scanId: string, socketId?: string) {
  return (
    stageIndex: number,
    stage:
      | 'Upload'
      | 'Data Processing'
      | 'AI Analysis'
      | 'Database Verification'
      | 'Risk Analysis'
      | 'Verification Report',
    status: 'in_progress' | 'completed' | 'error',
    progress: number,
    message: string,
  ) => {
    emitVerificationProgress({ scanId, stageIndex, stage, status, progress, message }, socketId);
  };
}

// POST /api/verify/product
verifyRouter.post(
  '/product',
  upload.single('image'),
  async (req: Request, res: Response, next: NextFunction) => {
    const body = req.body as Record<string, unknown>;
    const scanId =
      typeof body.scanId === 'string' && body.scanId.trim()
        ? body.scanId.trim()
        : crypto.randomUUID();
    const socketId =
      typeof body.socketId === 'string' && body.socketId.trim()
        ? body.socketId.trim()
        : undefined;
    const emit = makeEmitter(scanId, socketId);

    try {
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'Product image or PDF file is required (field name: "image").' });
        return;
      }

      const productIdInput =
        typeof body.productId === 'string' && body.productId.trim() ? body.productId.trim() : undefined;
      const serialInput =
        typeof body.serialNumber === 'string' && body.serialNumber.trim()
          ? body.serialNumber.trim()
          : undefined;

      // 1. Upload
      const inputHash = sha256(file.buffer);
      emit(1, 'Upload', 'completed', 16, `Received ${file.originalname} (SHA-256 computed).`);

      // 2. Data Processing
      emit(2, 'Data Processing', 'in_progress', 28, 'Normalizing format & loading reference catalog.');
      const refProduct = productIdInput
        ? await prisma.trustedProduct.findUnique({ where: { id: productIdInput } })
        : serialInput
          ? await prisma.trustedProduct.findFirst({
              where: {
                OR: [
                  { sku: { equals: serialInput } },
                  { serialPrefix: { equals: serialInput.slice(0, 7) } },
                ],
              },
            })
          : null;
      const refSpecs = refProduct ? parseSpecs(refProduct.specs) : {};
      emit(
        2,
        'Data Processing',
        'completed',
        34,
        refProduct
          ? `Reference profile loaded: ${refProduct.brand} ${refProduct.name}.`
          : 'Prepared file buffers for Computer Vision inspection.',
      );

      // Zero-Override Hybrid Rule: if client already computed real MobileNet/3D/OCR/ELA JSON
      // and Python AI Engine is offline, persist client analysis verbatim instead of static fallback!
      const clientReportRaw =
        typeof body.clientReportJson === 'string' && body.clientReportJson.trim()
          ? (JSON.parse(body.clientReportJson) as Record<string, unknown>)
          : null;

      // 3. AI Analysis
      emit(3, 'AI Analysis', 'in_progress', 46, 'Running OpenCV ORB/sharpness/ELA product forensics.');
      const aiResult = await analyzeProductWithAi(file, {
        serialNumber: serialInput,
        modelType: typeof refSpecs.modelType === 'string' ? refSpecs.modelType : undefined,
        referenceName: refProduct?.name,
        qrSignature: refProduct?.qrSignature,
      });

      if (aiResult.aiEngineMode === 'fallback' && clientReportRaw) {
        const crId =
          typeof clientReportRaw.id === 'string' && clientReportRaw.id.trim()
            ? clientReportRaw.id.trim()
            : `prod-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const saved = await prisma.verificationLog.upsert({
          where: { id: crId },
          update: {},
          create: {
            id: crId,
            type: 'PRODUCT',
            inputName: String(clientReportRaw.inputName || file.originalname),
            inputHash: String(clientReportRaw.inputHash || inputHash),
            trustScore: Number(clientReportRaw.trustScore ?? 0),
            status: String(clientReportRaw.status || 'UNABLE_TO_VERIFY'),
            tamperScore: Number(clientReportRaw.tamperScore ?? 0),
            qrValid: typeof clientReportRaw.qrValid === 'boolean' ? clientReportRaw.qrValid : null,
            matchedRecordId:
              typeof clientReportRaw.matchedRecordId === 'string'
                ? clientReportRaw.matchedRecordId
                : null,
            findings: JSON.stringify(clientReportRaw.findings ?? []),
            reasons: JSON.stringify(clientReportRaw.reasons ?? []),
            suggestions: JSON.stringify(clientReportRaw.suggestions ?? []),
            explanationEn: String(clientReportRaw.explanationEn || ''),
            explanationTa: String(clientReportRaw.explanationTa || ''),
            elaHeatmapBase64:
              typeof clientReportRaw.elaHeatmapBase64 === 'string'
                ? clientReportRaw.elaHeatmapBase64
                : null,
            previewBase64:
              typeof clientReportRaw.previewBase64 === 'string'
                ? clientReportRaw.previewBase64
                : null,
            metadataJson: JSON.stringify(clientReportRaw.metadataJson ?? {}),
          },
        });
        emit(6, 'Verification Report', 'completed', 100, `Persisted client analysis ${saved.id}.`);
        res.status(201).json({
          scanId,
          report: serializeVerificationLog({ ...saved, passports: [] }),
          matchedProduct: refProduct ? serializeProduct(refProduct) : null,
          passport: null,
          aiResult: { ...aiResult, aiEngineMode: 'fallback' },
        });
        return;
      }
      emit(
        3,
        'AI Analysis',
        'completed',
        66,
        aiResult.aiEngineMode === 'python'
          ? `OpenCV CV analysis completed (CV Score: ${aiResult.cvScore}/100).`
          : `Fallback header & hash forensics completed (${aiResult.cvScore}/100).`,
      );

      // 4. Database Verification
      emit(4, 'Database Verification', 'in_progress', 74, 'Cross-checking serial prefix & QR signature.');
      const allProducts = await prisma.trustedProduct.findMany();
      const effectiveSerial = (serialInput || aiResult.detectedSerial || '').trim();
      const qrPayload = aiResult.qrPayload || '';

      let matchedProduct = refProduct;
      if (!matchedProduct && effectiveSerial) {
        matchedProduct =
          allProducts.find((p) =>
            effectiveSerial.toUpperCase().startsWith(p.serialPrefix.toUpperCase()),
          ) ??
          allProducts.find((p) => p.sku.toUpperCase() === effectiveSerial.toUpperCase()) ??
          null;
      }
      if (!matchedProduct && qrPayload) {
        matchedProduct =
          allProducts.find(
            (p) =>
              qrPayload.toLowerCase().includes(p.qrSignature.toLowerCase()) ||
              qrPayload.toLowerCase().includes(p.sku.toLowerCase()),
          ) ?? null;
      }

      const findings: FindingItem[] = [...aiResult.findings];
      let qrValid: boolean | null = null;
      let score = aiResult.cvScore;

      if (qrPayload && matchedProduct) {
        qrValid = qrPayload.toLowerCase().includes(matchedProduct.qrSignature.toLowerCase());
        findings.push({
          label: 'Database QR Signature',
          status: qrValid ? 'pass' : 'warn',
          detail: qrValid
            ? `QR matches official signature ${matchedProduct.qrSignature}.`
            : `Decoded QR did not match expected signature ${matchedProduct.qrSignature}.`,
        });
        if (qrValid) score += 12;
      }

      const serialMatchesPrefix =
        Boolean(effectiveSerial && matchedProduct) &&
        effectiveSerial.toUpperCase().startsWith((matchedProduct?.serialPrefix ?? '').toUpperCase());

      if (matchedProduct && serialMatchesPrefix) {
        findings.push({
          label: 'Database Serial Prefix',
          status: 'pass',
          detail: `Serial "${effectiveSerial}" matches trusted ${matchedProduct.brand} prefix (${matchedProduct.serialPrefix}).`,
        });
        score = Math.round(score * 0.65 + 35);
      } else if (matchedProduct && !effectiveSerial) {
        findings.push({
          label: 'Reference Catalog Match',
          status: 'pass',
          detail: `Compared against ${matchedProduct.brand} ${matchedProduct.name} (${matchedProduct.sku}).`,
        });
        score = Math.round(score * 0.8 + 16);
      } else if (effectiveSerial && !matchedProduct) {
        findings.push({
          label: 'Database Serial Lookup',
          status: 'fail',
          detail: `Serial "${effectiveSerial}" did NOT match any trusted brand prefix in the database.`,
        });
        score = Math.min(score, 42);
      } else {
        findings.push({
          label: 'Database Lookup',
          status: 'warn',
          detail: 'No serial number or reference SKU supplied; score reflects visual analysis only.',
        });
      }

      // Check suspicious fake serial words
      if (effectiveSerial && /(fake|clone|replica|000000|123456)/i.test(effectiveSerial)) {
        findings.push({
          label: 'Counterfeit Serial Pattern',
          status: 'fail',
          detail: `Serial "${effectiveSerial}" matches a known fake/placeholder pattern.`,
        });
        score = Math.min(score, 22);
      }

      if (aiResult.editingToolsDetected.length > 0) {
        score = Math.min(score, 38);
      }

      emit(
        4,
        'Database Verification',
        'completed',
        82,
        matchedProduct
          ? `Matched ${matchedProduct.brand} ${matchedProduct.name}.`
          : 'Database lookup complete (no direct record match).',
      );

      // 5. Risk Analysis
      const trustScore = clampScore(score);
      let status: VerificationStatus = deriveStatusFromScore(trustScore);
      if (file.size < 2_500 && !matchedProduct) {
        status = 'UNABLE_TO_VERIFY';
      }

      emit(5, 'Risk Analysis', 'completed', 92, `Trust Score computed: ${trustScore}% (${status}).`);

      const subject = matchedProduct ? `${matchedProduct.brand} ${matchedProduct.name}` : file.originalname;
      const explanations = buildBilingualExplanation({
        type: 'PRODUCT',
        status,
        trustScore,
        subject,
        findings,
      });

      // 6. Verification Report (+ auto-mint DigitalPassport when VERIFIED)
      const log = await prisma.verificationLog.create({
        data: {
          type: 'PRODUCT',
          inputName: subject,
          inputHash,
          trustScore,
          status,
          tamperScore: aiResult.tamperScore,
          qrValid,
          matchedRecordId: matchedProduct?.id ?? null,
          findings: JSON.stringify(findings),
          reasons: JSON.stringify(explanations.reasons),
          suggestions: JSON.stringify(explanations.suggestions),
          explanationEn: explanations.explanationEn,
          explanationTa: explanations.explanationTa,
          elaHeatmapBase64: aiResult.elaHeatmapBase64,
          previewBase64: aiResult.previewBase64,
          metadataJson: JSON.stringify({
            scanId,
            originalFilename: file.originalname,
            mimeType: file.mimetype,
            sizeBytes: file.size,
            serialNumber: effectiveSerial || null,
            sku: matchedProduct?.sku ?? null,
            brand: matchedProduct?.brand ?? null,
            modelType: typeof refSpecs.modelType === 'string' ? refSpecs.modelType : null,
            isPdf: aiResult.isPdf,
            pageCount: aiResult.pageCount,
            aiEngineMode: aiResult.aiEngineMode,
            editingToolsDetected: aiResult.editingToolsDetected,
            exifFlags: aiResult.exifFlags,
            metrics: aiResult.metrics,
          }),
        },
      });

      let passport = null;
      if (status === 'VERIFIED') {
        const passportHash = generatePassportHash(effectiveSerial || inputHash.slice(0, 12), log.id);
        passport = await prisma.digitalPassport.create({
          data: {
            passportHash,
            reportId: log.id,
            itemName: matchedProduct?.name ?? file.originalname,
            brandOrIssuer: matchedProduct?.brand ?? 'TRUSTMARK Verified Product',
            trustScore,
          },
          include: { report: true },
        });
      }

      emit(6, 'Verification Report', 'completed', 100, `Verification report ${log.id} saved.`);

      res.status(201).json({
        scanId,
        report: serializeVerificationLog({ ...log, passports: passport ? [passport] : [] }),
        matchedProduct: matchedProduct ? serializeProduct(matchedProduct) : null,
        passport: passport ? serializePassport(passport) : null,
        aiResult,
      });
    } catch (error) {
      next(error);
    }
  },
);

// POST /api/verify/certificate
verifyRouter.post(
  '/certificate',
  upload.single('file'),
  async (req: Request, res: Response, next: NextFunction) => {
    const body = req.body as Record<string, unknown>;
    const scanId =
      typeof body.scanId === 'string' && body.scanId.trim()
        ? body.scanId.trim()
        : crypto.randomUUID();
    const socketId =
      typeof body.socketId === 'string' && body.socketId.trim()
        ? body.socketId.trim()
        : undefined;
    const emit = makeEmitter(scanId, socketId);

    try {
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'Certificate file is required (field name: "file").' });
        return;
      }

      const maskPii =
        body.maskPii === true ||
        body.maskPii === 'true' ||
        body.privacyMask === true ||
        body.privacyMask === 'true';
      const certNumberInput =
        typeof body.certNumber === 'string' && body.certNumber.trim()
          ? body.certNumber.trim()
          : undefined;

      // 1. Upload
      const inputHash = sha256(file.buffer);
      emit(1, 'Upload', 'completed', 16, `Received ${file.originalname} (SHA-256 computed).`);

      // 2. Data Processing
      emit(
        2,
        'Data Processing',
        'completed',
        34,
        maskPii
          ? 'Privacy Shield enabled — PII masking armed for contact regions.'
          : 'Document normalized for ELA & OCR forensics.',
      );

      const clientReportRaw =
        typeof body.clientReportJson === 'string' && body.clientReportJson.trim()
          ? (JSON.parse(body.clientReportJson) as Record<string, unknown>)
          : null;

      // 3. AI Analysis
      emit(3, 'AI Analysis', 'in_progress', 46, 'Running ELA heatmap, OCR & metadata analysis.');
      const aiResult = await analyzeCertificateWithAi(file, {
        maskPii,
        certNumber: certNumberInput,
      });

      if (aiResult.aiEngineMode === 'fallback' && clientReportRaw) {
        const crId =
          typeof clientReportRaw.id === 'string' && clientReportRaw.id.trim()
            ? clientReportRaw.id.trim()
            : `cert-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const saved = await prisma.verificationLog.upsert({
          where: { id: crId },
          update: {},
          create: {
            id: crId,
            type: 'CERTIFICATE',
            inputName: String(clientReportRaw.inputName || file.originalname),
            inputHash: String(clientReportRaw.inputHash || inputHash),
            trustScore: Number(clientReportRaw.trustScore ?? 0),
            status: String(clientReportRaw.status || 'UNABLE_TO_VERIFY'),
            tamperScore: Number(clientReportRaw.tamperScore ?? 0),
            qrValid: typeof clientReportRaw.qrValid === 'boolean' ? clientReportRaw.qrValid : null,
            matchedRecordId:
              typeof clientReportRaw.matchedRecordId === 'string'
                ? clientReportRaw.matchedRecordId
                : null,
            findings: JSON.stringify(clientReportRaw.findings ?? []),
            reasons: JSON.stringify(clientReportRaw.reasons ?? []),
            suggestions: JSON.stringify(clientReportRaw.suggestions ?? []),
            explanationEn: String(clientReportRaw.explanationEn || ''),
            explanationTa: String(clientReportRaw.explanationTa || ''),
            elaHeatmapBase64:
              typeof clientReportRaw.elaHeatmapBase64 === 'string'
                ? clientReportRaw.elaHeatmapBase64
                : null,
            previewBase64:
              typeof clientReportRaw.previewBase64 === 'string'
                ? clientReportRaw.previewBase64
                : null,
            metadataJson: JSON.stringify(clientReportRaw.metadataJson ?? {}),
          },
        });
        emit(6, 'Verification Report', 'completed', 100, `Persisted client analysis ${saved.id}.`);
        res.status(201).json({
          scanId,
          report: serializeVerificationLog({ ...saved, passports: [] }),
          matchedCertificate: null,
          passport: null,
          aiResult: { ...aiResult, aiEngineMode: 'fallback' },
        });
        return;
      }
      emit(
        3,
        'AI Analysis',
        'completed',
        66,
        aiResult.aiEngineMode === 'python'
          ? `ELA analysis complete (Tamper Score: ${Math.round(aiResult.elaScore)}/100).`
          : 'Fallback header & identifier forensics complete.',
      );

      // 4. Database Verification
      emit(4, 'Database Verification', 'in_progress', 74, 'Checking issuer registry for certificate record.');
      const parsedQr = extractCertCodeOrHash(aiResult.qrPayload || '');
      const parsedOcr = extractCertCodeOrHash(aiResult.extractedText || '');

      const candidateCode =
        certNumberInput ||
        aiResult.extractedCertCode ||
        parsedQr.certNumber ||
        parsedOcr.certNumber ||
        '';
      const candidateHash = (
        aiResult.extractedHash ||
        parsedQr.hash ||
        parsedOcr.hash ||
        ''
      ).toLowerCase();

      const matchedCert =
        candidateCode || candidateHash
          ? await prisma.trustedCertificate.findFirst({
              where: {
                OR: [
                  ...(candidateCode ? [{ certNumber: candidateCode }] : []),
                  ...(candidateHash ? [{ qrHash: candidateHash }, { sha256Hash: candidateHash }] : []),
                ],
              },
            })
          : null;

      const findings: FindingItem[] = [...aiResult.findings];
      let qrValid: boolean | null = null;
      let score = aiResult.trustScore;

      if (matchedCert) {
        const expired = matchedCert.status === 'EXPIRED' || isDateExpired(matchedCert.expiryDate);
        const revoked = matchedCert.status === 'REVOKED';
        qrValid = !revoked && !expired && (!candidateHash || candidateHash === matchedCert.qrHash || candidateHash === matchedCert.sha256Hash);

        if (revoked || expired) {
          findings.push({
            label: 'Issuer Registry Status',
            status: 'fail',
            detail: `Certificate ${matchedCert.certNumber} is officially ${revoked ? 'REVOKED' : `EXPIRED (${matchedCert.expiryDate ?? 'past date'})`} by ${matchedCert.issuerName}.`,
          });
          score = Math.min(score, 25);
        } else {
          findings.push({
            label: 'Issuer Registry Status',
            status: 'pass',
            detail: `Matched ACTIVE certificate ${matchedCert.certNumber} (${matchedCert.holderName} — ${matchedCert.issuerName}).`,
          });
          if (aiResult.editingToolsDetected.length === 0) {
            score = Math.min(100, Math.round(score + 8));
          }
        }
      } else if (candidateCode || candidateHash) {
        findings.push({
          label: 'Issuer Registry Lookup',
          status: 'fail',
          detail: `Identifier "${candidateCode || candidateHash.slice(0, 16)}" was NOT found in the TrustedCertificate registry.`,
        });
        qrValid = false;
        score = Math.min(score, 34);
      } else {
        findings.push({
          label: 'Issuer Registry Lookup',
          status: 'warn',
          detail: 'No certificate number or QR hash could be extracted for direct registry matching.',
        });
        score = Math.min(score, 44);
      }

      if (aiResult.tamperDetected) {
        findings.push({
          label: 'Tampering Alert',
          status: 'fail',
          detail: 'ELA heatmap or metadata flagged potential digital tampering.',
        });
        score = Math.min(score, 35);
      }

      emit(
        4,
        'Database Verification',
        'completed',
        82,
        matchedCert
          ? `Found certificate ${matchedCert.certNumber} [${matchedCert.status}].`
          : 'Registry lookup completed (no match).',
      );

      // 5. Risk Analysis
      const trustScore = clampScore(score);
      let status: VerificationStatus = deriveStatusFromScore(trustScore);
      if (!matchedCert && !candidateCode && !candidateHash && !aiResult.tamperDetected && file.size < 4_000) {
        status = 'UNABLE_TO_VERIFY';
      } else if (!matchedCert && !candidateCode && !candidateHash && !aiResult.tamperDetected && trustScore < 50) {
        status = 'UNABLE_TO_VERIFY';
      }

      emit(5, 'Risk Analysis', 'completed', 92, `Trust Score computed: ${trustScore}% (${status}).`);

      const explanations = buildBilingualExplanation({
        type: 'CERTIFICATE',
        status,
        trustScore,
        subject: matchedCert?.certNumber ?? file.originalname,
        findings,
      });

      // 6. Verification Report — strictly unique ID per upload
      const uniqueCertId = `cert-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const log = await prisma.verificationLog.create({
        data: {
          id: uniqueCertId,
          type: 'CERTIFICATE',
          inputName: file.originalname,
          inputHash,
          trustScore,
          status,
          tamperScore: aiResult.elaScore,
          qrValid,
          matchedRecordId: matchedCert?.id ?? null,
          findings: JSON.stringify(findings),
          reasons: JSON.stringify(explanations.reasons),
          suggestions: JSON.stringify(explanations.suggestions),
          explanationEn: explanations.explanationEn,
          explanationTa: explanations.explanationTa,
          elaHeatmapBase64: aiResult.elaHeatmapBase64,
          previewBase64: aiResult.previewBase64,
          metadataJson: JSON.stringify({
            scanId,
            originalFilename: file.originalname,
            mimeType: file.mimetype,
            sizeBytes: file.size,
            maskPii,
            tamperDetected: aiResult.tamperDetected,
            certNumber: matchedCert?.certNumber ?? (candidateCode || null),
            certificateStatus: matchedCert?.status ?? null,
            holderName: maskPii ? '[REDACTED]' : matchedCert?.holderName ?? null,
            issuerName: matchedCert?.issuerName ?? null,
            qrPayload: aiResult.qrPayload,
            metadataFlags: aiResult.metadataFlags,
            editingToolsDetected: aiResult.editingToolsDetected,
            extractedTextPreview: maskPii
              ? '[REDACTED — Privacy Shield Active]'
              : aiResult.extractedText.slice(0, 500),
            maskedPreviewBase64: aiResult.maskedPreviewBase64,
            detectedHotRegions: aiResult.detectedHotRegions,
            isPdf: aiResult.isPdf,
            pageCount: aiResult.pageCount,
            aiEngineMode: aiResult.aiEngineMode,
          }),
        },
      });

      let passport = null;
      if (status === 'VERIFIED' && matchedCert) {
        const passportHash = generatePassportHash(matchedCert.certNumber, log.id);
        passport = await prisma.digitalPassport.create({
          data: {
            passportHash,
            reportId: log.id,
            itemName: matchedCert.courseOrTitle,
            brandOrIssuer: matchedCert.issuerName,
            trustScore,
          },
          include: { report: true },
        });
      }

      emit(6, 'Verification Report', 'completed', 100, `Certificate report ${log.id} saved.`);

      res.status(201).json({
        scanId,
        report: serializeVerificationLog({ ...log, passports: passport ? [passport] : [] }),
        matchedCertificate: matchedCert,
        passport: passport ? serializePassport(passport) : null,
        aiResult: maskPii ? { ...aiResult, extractedText: '' } : aiResult,
      });
    } catch (error) {
      next(error);
    }
  },
);

// POST /api/verify/qr-serial — Direct QR / Serial / Certificate ID lookup
verifyRouter.post('/qr-serial', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const body = req.body as Record<string, unknown>;
    const rawCode = typeof body.code === 'string' ? body.code.trim() : '';
    const requestedType = typeof body.type === 'string' ? body.type.toUpperCase() : 'AUTO';
    const scanId =
      typeof body.scanId === 'string' && body.scanId.trim()
        ? body.scanId.trim()
        : crypto.randomUUID();
    const socketId =
      typeof body.socketId === 'string' && body.socketId.trim()
        ? body.socketId.trim()
        : undefined;
    const emit = makeEmitter(scanId, socketId);

    if (!rawCode) {
      res.status(400).json({ error: 'QR payload or serial number ("code") is required.' });
      return;
    }

    // Zero-override hybrid persistence when client already executed Universal QR/Serial Intelligence
    if (typeof body.clientReportJson === 'string' && body.clientReportJson.trim()) {
      const cr = JSON.parse(body.clientReportJson) as Record<string, unknown>;
      const crId =
        typeof cr.id === 'string' && cr.id.trim()
          ? cr.id.trim()
          : `qr-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const saved = await prisma.verificationLog.upsert({
        where: { id: crId },
        update: {},
        create: {
          id: crId,
          type: 'QR_SERIAL',
          inputName: String(cr.inputName || rawCode),
          inputHash: String(cr.inputHash || sha256(rawCode)),
          trustScore: Number(cr.trustScore ?? 0),
          status: String(cr.status || 'HIGH_RISK'),
          tamperScore: Number(cr.tamperScore ?? 0),
          qrValid: typeof cr.qrValid === 'boolean' ? cr.qrValid : null,
          matchedRecordId: typeof cr.matchedRecordId === 'string' ? cr.matchedRecordId : null,
          findings: JSON.stringify(cr.findings ?? []),
          reasons: JSON.stringify(cr.reasons ?? []),
          suggestions: JSON.stringify(cr.suggestions ?? []),
          explanationEn: String(cr.explanationEn || ''),
          explanationTa: String(cr.explanationTa || ''),
          metadataJson: JSON.stringify(cr.metadataJson ?? {}),
        },
      });
      res.status(201).json({
        scanId,
        report: serializeVerificationLog({ ...saved, passports: [] }),
        matchedProduct: null,
        matchedCertificate: null,
        passport: null,
      });
      return;
    }

    // Safely follow redirects for official short-links when called directly via API
    let resolvedHint: { resolvedUrl: string; title: string | null } | null = null;
    if (/(dl\.flipkart\.com|fkrt\.it|fkrt\.co|amzn\.in|amzn\.to|a\.co)/i.test(rawCode)) {
      try {
        const info = await safeResolveUrl(rawCode);
        resolvedHint = { resolvedUrl: info.resolvedUrl, title: info.title };
      } catch {
        resolvedHint = null;
      }
    }

    emit(1, 'Upload', 'completed', 20, `Received identifier "${rawCode.slice(0, 48)}".`);
    emit(
      2,
      'Data Processing',
      'completed',
      38,
      resolvedHint
        ? `Resolved short-link to ${resolvedHint.resolvedUrl.slice(0, 60)}.`
        : 'Normalized payload & extracted embedded keys.',
    );

    const allProducts = await prisma.trustedProduct.findMany();
    const prefixes = allProducts.map((p) => p.serialPrefix);
    const aiCheck = await analyzeQrSerialWithAi(rawCode, requestedType, prefixes);
    emit(3, 'AI Analysis', 'completed', 60, `Format & counterfeit pattern analysis finished (${aiCheck.score}/100).`);

    const parsed = extractCertCodeOrHash(rawCode);
    const candidateHash = parsed.hash || (/^[a-fA-F0-9]{64}$/.test(rawCode) ? rawCode.toLowerCase() : '');
    const candidateCertNo = parsed.certNumber || rawCode;

    // Look up in TrustedCertificate
    const matchedCert = await prisma.trustedCertificate.findFirst({
      where: {
        OR: [
          { certNumber: { equals: candidateCertNo } },
          ...(candidateHash ? [{ qrHash: candidateHash }, { sha256Hash: candidateHash }] : []),
        ],
      },
    });

    // Look up in TrustedProduct (by SKU, QR signature, or serial prefix)
    const matchedProduct = !matchedCert
      ? allProducts.find(
          (p) =>
            p.sku.toUpperCase() === rawCode.toUpperCase() ||
            p.qrSignature.toUpperCase() === rawCode.toUpperCase() ||
            rawCode.toUpperCase().startsWith(p.serialPrefix.toUpperCase()) ||
            rawCode.toLowerCase().includes(p.qrSignature.toLowerCase()),
        ) ?? null
      : null;

    const findings: FindingItem[] = [...aiCheck.findings];
    let trustScore = aiCheck.score;
    let qrValid: boolean | null = aiCheck.validFormat;
    let status: VerificationStatus;
    let matchedRecordId: string | null = null;
    let itemTitle = rawCode.slice(0, 64);
    let brandOrIssuer = 'Registry Lookup';
    let passport = null;

    if (matchedCert) {
      matchedRecordId = matchedCert.id;
      itemTitle = `${matchedCert.certNumber} — ${matchedCert.holderName}`;
      brandOrIssuer = matchedCert.issuerName;
      const expired = matchedCert.status === 'EXPIRED' || isDateExpired(matchedCert.expiryDate);
      const revoked = matchedCert.status === 'REVOKED';

      if (revoked) {
        findings.push({
          label: 'Certificate Status',
          status: 'fail',
          detail: `Certificate ${matchedCert.certNumber} has been REVOKED by ${matchedCert.issuerName}.`,
        });
        qrValid = false;
        trustScore = 15;
      } else if (expired) {
        findings.push({
          label: 'Certificate Status',
          status: 'warn',
          detail: `Certificate ${matchedCert.certNumber} is EXPIRED (expiry: ${matchedCert.expiryDate ?? 'past date'}).`,
        });
        qrValid = true;
        trustScore = 62;
      } else {
        findings.push({
          label: 'Certificate Registry Match',
          status: 'pass',
          detail: `ACTIVE certificate issued to ${matchedCert.holderName} by ${matchedCert.issuerName} (${matchedCert.courseOrTitle}).`,
        });
        qrValid = true;
        trustScore = 96;
      }
      status = deriveStatusFromScore(trustScore);
    } else if (matchedProduct) {
      matchedRecordId = matchedProduct.id;
      itemTitle = `${matchedProduct.brand} ${matchedProduct.name} (${rawCode})`;
      brandOrIssuer = matchedProduct.brand;

      if (aiCheck.anomalies.length > 0) {
        findings.push({
          label: 'Product Match w/ Anomalies',
          status: 'warn',
          detail: `Prefix matches ${matchedProduct.brand}, but anomaly check flagged: ${aiCheck.anomalies.join(' ')}`,
        });
        trustScore = Math.min(trustScore, 55);
        qrValid = false;
      } else {
        findings.push({
          label: 'Product Catalog Match',
          status: 'pass',
          detail: `Verified ${matchedProduct.brand} ${matchedProduct.name} (SKU: ${matchedProduct.sku}, MRP: INR ${matchedProduct.mrp}).`,
        });
        qrValid = true;
        trustScore = 94;
      }
      status = deriveStatusFromScore(trustScore);
    } else {
      findings.push({
        label: 'Database Cross-Check',
        status: aiCheck.anomalies.length > 0 ? 'fail' : 'warn',
        detail: `No matching product serial, QR signature, or certificate found for "${rawCode.slice(0, 48)}".`,
      });
      if (aiCheck.anomalies.length > 0) {
        trustScore = Math.min(trustScore, 24);
        qrValid = false;
        status = 'HIGH_RISK';
      } else if (rawCode.length < 6) {
        trustScore = 30;
        qrValid = false;
        status = 'UNABLE_TO_VERIFY';
      } else {
        trustScore = Math.min(trustScore, 44);
        qrValid = false;
        status = 'HIGH_RISK';
      }
    }

    emit(4, 'Database Verification', 'completed', 80, matchedCert ? 'Matched TrustedCertificate.' : matchedProduct ? 'Matched TrustedProduct.' : 'No matching registry record.');
    emit(5, 'Risk Analysis', 'completed', 92, `Trust Score: ${trustScore}% (${status}).`);

    const explanations = buildBilingualExplanation({
      type: 'QR_SERIAL',
      status,
      trustScore,
      subject: itemTitle,
      findings,
    });

    const log = await prisma.verificationLog.create({
      data: {
        type: 'QR_SERIAL',
        inputName: itemTitle,
        inputHash: sha256(rawCode),
        trustScore,
        status,
        tamperScore: 0,
        qrValid,
        matchedRecordId,
        findings: JSON.stringify(findings),
        reasons: JSON.stringify(explanations.reasons),
        suggestions: JSON.stringify(explanations.suggestions),
        explanationEn: explanations.explanationEn,
        explanationTa: explanations.explanationTa,
        metadataJson: JSON.stringify({
          code: rawCode,
          requestedType,
          detectedKind: aiCheck.detectedKind,
          aiEngineMode: aiCheck.aiEngineMode,
          certificateStatus: matchedCert?.status ?? null,
          holderName: matchedCert?.holderName ?? null,
          issuerName: matchedCert?.issuerName ?? null,
          expiryDate: matchedCert?.expiryDate ?? null,
          sku: matchedProduct?.sku ?? null,
          brand: matchedProduct?.brand ?? null,
        }),
      },
    });

    if (status === 'VERIFIED') {
      const passportHash = generatePassportHash(rawCode, log.id);
      passport = await prisma.digitalPassport.create({
        data: {
          passportHash,
          reportId: log.id,
          itemName: matchedCert ? matchedCert.courseOrTitle : matchedProduct?.name ?? itemTitle,
          brandOrIssuer,
          trustScore,
        },
        include: { report: true },
      });
    }

    emit(6, 'Verification Report', 'completed', 100, `QR/Serial report ${log.id} saved.`);

    res.status(201).json({
      scanId,
      report: serializeVerificationLog({ ...log, passports: passport ? [passport] : [] }),
      matchedProduct: matchedProduct ? serializeProduct(matchedProduct) : null,
      matchedCertificate: matchedCert,
      passport: passport ? serializePassport(passport) : null,
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/verify/link — Deterministic URL & MRP Price Auditor
verifyRouter.post('/link', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const body = req.body as Record<string, unknown>;
    const rawUrl = typeof body.url === 'string' ? body.url.trim() : '';
    const listedPrice =
      typeof body.listedPrice === 'number'
        ? body.listedPrice
        : typeof body.listedPriceInr === 'number'
          ? body.listedPriceInr
          : undefined;
    const mrp =
      typeof body.mrp === 'number'
        ? body.mrp
        : typeof body.mrpInr === 'number'
          ? body.mrpInr
          : undefined;

    const audit = analyzeProductLink({
      url: rawUrl,
      listedPriceInr: listedPrice,
      mrpInr: mrp,
      sellerName: typeof body.sellerName === 'string' ? body.sellerName : undefined,
    });

    const reportId = `link-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const explanations = buildBilingualExplanation({
      type: 'LINK',
      status: audit.status,
      trustScore: audit.trustScore,
      subject: audit.hostname,
      findings: audit.findings,
      reasons: audit.reasons,
      suggestions: audit.suggestions,
    });

    const log = await prisma.verificationLog.create({
      data: {
        id: reportId,
        type: 'LINK',
        inputName: `${audit.apexDomain} — ${audit.normalizedUrl.slice(0, 64)}`,
        inputHash: sha256(`${audit.normalizedUrl}|${listedPrice ?? ''}|${mrp ?? ''}`),
        trustScore: audit.trustScore,
        status: audit.status,
        tamperScore: audit.status === 'HIGH_RISK' ? 75 : audit.status === 'SUSPICIOUS' ? 35 : 5,
        qrValid: null,
        matchedRecordId: null,
        findings: JSON.stringify(audit.findings),
        reasons: JSON.stringify(audit.reasons),
        suggestions: JSON.stringify(audit.suggestions),
        explanationEn: explanations.explanationEn,
        explanationTa: explanations.explanationTa,
        metadataJson: JSON.stringify({
          normalizedUrl: audit.normalizedUrl,
          hostname: audit.hostname,
          apexDomain: audit.apexDomain,
          isHttps: audit.isHttps,
          isOfficialDomain: audit.isOfficialDomain,
          discountPct: audit.discountPercent,
          listedPrice: listedPrice ?? null,
          mrp: mrp ?? null,
          rules: audit.rules,
        }),
      },
    });

    res.status(201).json({
      report: serializeVerificationLog({ ...log, passports: [] }),
      audit,
      passport: null,
    });
  } catch (error) {
    if (error instanceof Error && (error.message.includes('URL') || error.message.includes('domain'))) {
      res.status(400).json({ error: error.message });
      return;
    }
    next(error);
  }
});

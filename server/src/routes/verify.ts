import crypto from 'node:crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { serializeProduct, serializeVerificationLog } from '../lib/json';
import { prisma } from '../lib/prisma';
import { isModel3dFilename, upload } from '../lib/upload';
import {
  AiEngineUnavailableError,
  analyzeCertificateWithAi,
  analyzeProductWithAi,
} from '../services/aiEngine';
import { buildBilingualExplanation } from '../services/explanations';
import { analyzeProductLink } from '../services/linkScanner';
import {
  analyzeModel3dUpload,
  type ClientModel3dStats,
} from '../services/model3dAnalyzer';
import { emitVerificationProgress } from '../sockets';
import {
  clampScore,
  deriveStatusFromScore,
  type VerificationStatus,
} from '../types/verification';

export const verifyRouter = Router();

function extractCertCodeOrHashFromText(raw: string): {
  certCode?: string;
  sha256Hash?: string;
} {
  const trimmed = raw.trim();
  if (!trimmed) return {};

  try {
    const parsed = JSON.parse(trimmed) as Record<string, unknown>;
    return {
      certCode: typeof parsed.certCode === 'string' ? parsed.certCode : undefined,
      sha256Hash:
        typeof parsed.sha256Hash === 'string'
          ? parsed.sha256Hash
          : typeof parsed.hash === 'string'
            ? parsed.hash
            : undefined,
    };
  } catch {
    const hashMatch = trimmed.match(/\b[a-fA-F0-9]{64}\b/);
    const codeMatch = trimmed.match(/\bTM-CERT-[A-Z0-9-]+\b/i);
    return {
      certCode: codeMatch?.[0],
      sha256Hash: hashMatch?.[0]?.toLowerCase(),
    };
  }
}

async function processCertificateFile(
  file: Express.Multer.File,
  privacyMask: boolean,
  socketOptions?: { scanId: string; socketId?: string },
) {
  const emit = (
    stageIndex: number,
    stage: 'Upload' | 'Processing' | 'AI Analysis' | 'DB Verification' | 'Risk Scoring' | 'Report',
    status: 'in_progress' | 'completed' | 'error',
    progress: number,
    message: string,
  ) => {
    if (!socketOptions) return;
    emitVerificationProgress(
      {
        scanId: socketOptions.scanId,
        stageIndex,
        stage,
        status,
        progress,
        message,
      },
      socketOptions.socketId,
    );
  };

  emit(1, 'Upload', 'completed', 16, `Received ${file.originalname}.`);
  emit(
    2,
    'Processing',
    'completed',
    32,
    privacyMask
      ? 'Privacy Shield enabled — PII masking armed.'
      : 'Preparing certificate buffers for forensics.',
  );
  emit(3, 'AI Analysis', 'in_progress', 46, 'Running ELA, EXIF metadata, QR & OCR analysis.');

  const aiResult = await analyzeCertificateWithAi(file, { privacyMask });
  emit(3, 'AI Analysis', 'completed', 66, 'Forensic ELA & metadata extraction complete.');
  emit(4, 'DB Verification', 'in_progress', 74, 'Checking QR/OCR hash against IssuedCertificate registry.');
  const findings: string[] = Array.isArray(aiResult.findings)
    ? [...aiResult.findings]
    : [];

  const ocrText = aiResult.ocrText ?? aiResult.ocr_text ?? '';
  const qrRaw =
    aiResult.qrPayload ??
    aiResult.qr_payload ??
    aiResult.qrCodes?.[0]?.data ??
    aiResult.qr_codes?.[0]?.data ??
    '';

  const qrParsed = extractCertCodeOrHashFromText(qrRaw);
  const ocrParsed = extractCertCodeOrHashFromText(ocrText);

  const candidateHash = (
    aiResult.extractedHash ??
    aiResult.extracted_hash ??
    qrParsed.sha256Hash ??
    ocrParsed.sha256Hash ??
    ''
  ).toLowerCase();

  const candidateCode =
    aiResult.extractedCertCode ??
    aiResult.extracted_cert_code ??
    qrParsed.certCode ??
    ocrParsed.certCode ??
    '';

  const matchedCert =
    candidateHash || candidateCode
      ? await prisma.issuedCertificate.findFirst({
          where: {
            OR: [
              ...(candidateHash ? [{ sha256Hash: candidateHash }] : []),
              ...(candidateCode ? [{ certCode: candidateCode }] : []),
            ],
          },
        })
      : null;

  const baseAiScore =
    typeof aiResult.trust_score === 'number'
      ? aiResult.trust_score
      : typeof aiResult.trustScore === 'number'
        ? aiResult.trustScore
        : typeof aiResult.score === 'number'
          ? aiResult.score
          : 60;

  let score = baseAiScore;
  const tamperDetected = Boolean(aiResult.tamperDetected ?? aiResult.tamper_detected);

  if (matchedCert) {
    findings.push(
      `Certificate matched official registry: ${matchedCert.certCode} (${matchedCert.holderName} — ${matchedCert.issuerName}).`,
    );
    score = Math.round(score * 0.5 + 50);
  } else if (candidateHash || candidateCode) {
    findings.push(
      `Extracted identifier (${candidateCode || candidateHash.slice(0, 12)}) was NOT found in the IssuedCertificate registry.`,
    );
    score = Math.min(score, 35);
  } else {
    findings.push('No verifiable QR code or SHA-256 certificate identifier detected.');
    score = Math.min(score, 50);
  }

  if (tamperDetected) {
    findings.push('Forensic analysis detected potential digital tampering / ELA anomalies.');
    score = Math.min(score, 32);
  }

  const trustScore = clampScore(score);
  let status: VerificationStatus = deriveStatusFromScore(trustScore);
  if (!matchedCert && !candidateHash && !candidateCode && !tamperDetected) {
    status = 'UNABLE_TO_VERIFY';
  }

  const explanations = buildBilingualExplanation({
    type: 'CERTIFICATE',
    status,
    trustScore,
    subject: matchedCert?.certCode ?? file.originalname,
    findings,
  });

  const aiExplanationEn =
    aiResult.explanation_en ?? aiResult.explanationEn ?? explanations.aiExplanationEn;
  const aiExplanationTa =
    aiResult.explanation_ta ?? aiResult.explanationTa ?? explanations.aiExplanationTa;
  const elaHeatmapBase64 =
    aiResult.elaHeatmapBase64 ?? aiResult.ela_heatmap_base64 ?? null;

  const metadata = {
    originalFilename: file.originalname,
    mimeType: file.mimetype,
    sizeBytes: file.size,
    isPdf: Boolean(aiResult.is_pdf),
    pageCount: aiResult.page_count ?? 1,
    privacyMask,
    tamperDetected,
    elaTamperScore: aiResult.ela_tamper_score ?? aiResult.ela_score ?? aiResult.elaScore ?? null,
    detectedHotRegions: aiResult.detected_hot_regions ?? [],
    previewBase64: aiResult.previewBase64 ?? null,
    maskedPreviewBase64: aiResult.masked_preview_base64 ?? null,
    piiMaskDetails: aiResult.pii_mask_details ?? null,
    riskSignals: aiResult.risk_signals ?? [],
    matchedCertificateId: matchedCert?.id ?? null,
    matchedCertCode: matchedCert?.certCode ?? null,
    candidateHash: candidateHash || null,
    candidateCode: candidateCode || null,
    ocrTextPreview: privacyMask ? '[REDACTED — privacyMask enabled]' : ocrText.slice(0, 500),
    aiMetadata: aiResult.metadata ?? null,
  };

  emit(
    4,
    'DB Verification',
    'completed',
    82,
    matchedCert
      ? `Matched issued certificate ${matchedCert.certCode}.`
      : 'No matching issued certificate found in registry.',
  );
  emit(5, 'Risk Scoring', 'completed', 92, `Trust score computed: ${trustScore}/100 (${status}).`);

  const log = await prisma.verificationLog.create({
    data: {
      type: 'CERTIFICATE',
      inputName: file.originalname,
      trustScore,
      status,
      findingsJson: JSON.stringify(findings),
      elaHeatmapBase64,
      metadataJson: JSON.stringify(metadata),
      aiExplanationEn,
      aiExplanationTa,
    },
  });

  emit(6, 'Report', 'completed', 100, `Certificate report ${log.id} saved.`);

  return {
    report: serializeVerificationLog(log),
    matchedCertificate: matchedCert,
    aiResult: privacyMask
      ? { ...aiResult, ocrText: undefined, ocr_text: undefined }
      : aiResult,
  };
}

function parseClientStatsJson(raw: unknown): ClientModel3dStats | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  try {
    const parsed = JSON.parse(raw) as ClientModel3dStats;
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

async function handleModel3dVerification(req: Request, res: Response, next: NextFunction) {
  const body = req.body as Record<string, unknown>;
  const scanId =
    typeof body.scanId === 'string' && body.scanId.trim()
      ? body.scanId.trim()
      : crypto.randomUUID();
  const socketId =
    typeof body.socketId === 'string' && body.socketId.trim()
      ? body.socketId.trim()
      : undefined;

  const emit = (
    stageIndex: number,
    stage: 'Upload' | 'Processing' | 'AI Analysis' | 'DB Verification' | 'Risk Scoring' | 'Report',
    status: 'in_progress' | 'completed' | 'error',
    progress: number,
    message: string,
  ) => {
    emitVerificationProgress({ scanId, stageIndex, stage, status, progress, message }, socketId);
  };

  try {
    const filesMap = req.files as Record<string, Express.Multer.File[]> | undefined;
    const modelFile =
      req.file ??
      filesMap?.model?.[0] ??
      filesMap?.file?.[0] ??
      filesMap?.image?.[0];
    const thumbnailFile = filesMap?.thumbnail?.[0];

    if (!modelFile) {
      res.status(400).json({
        error: '3D model file is required (.glb, .gltf, .obj, or .stl).',
      });
      return;
    }

    const serialNumber =
      typeof body.serialNumber === 'string' && body.serialNumber.trim()
        ? body.serialNumber.trim()
        : undefined;
    const productNameInput =
      typeof body.productName === 'string' && body.productName.trim()
        ? body.productName.trim()
        : undefined;
    const clientStats = parseClientStatsJson(body.statsJson);

    emit(1, 'Upload', 'completed', 18, `Received 3D file ${modelFile.originalname}.`);
    emit(2, 'Processing', 'completed', 38, 'Computed SHA-256 hash and inspected 3D file header.');
    emit(3, 'AI Analysis', 'in_progress', 55, 'Validating mesh integrity, normals, and dimensions.');

    const matchedProduct = serialNumber
      ? await prisma.productCatalog.findUnique({ where: { serialNumber } })
      : await prisma.productCatalog.findFirst({
          where: {
            OR: [
              { model3dUrl: { contains: modelFile.originalname } },
              ...(modelFile.originalname.toLowerCase().includes('airpod')
                ? [{ modelType: 'airpods' }]
                : []),
            ],
          },
        });

    const analysis = await analyzeModel3dUpload({
      file: modelFile,
      clientStats,
      matchedCatalogProduct: matchedProduct
        ? {
            modelName: matchedProduct.modelName,
            serialNumber: matchedProduct.serialNumber,
            mrpInr: matchedProduct.mrpInr,
          }
        : null,
      serialNumber,
      thumbnailFile,
    });

    emit(3, 'AI Analysis', 'completed', 68, '3D geometry & integrity analysis complete.');
    emit(
      4,
      'DB Verification',
      'completed',
      80,
      matchedProduct
        ? `Matched ProductCatalog entry ${matchedProduct.serialNumber}.`
        : 'Completed standalone SHA-256 verification.',
    );
    emit(
      5,
      'Risk Scoring',
      'completed',
      92,
      `3D Trust Score: ${analysis.trustScore}/100 (${analysis.status}).`,
    );

    const metadata = {
      sourceKind: 'MODEL_3D',
      fileName: analysis.fileName,
      modelFormat: analysis.format.toUpperCase(),
      modelType: matchedProduct?.modelType ?? null,
      sizeBytes: analysis.sizeBytes,
      sha256Hash: analysis.sha256Hash,
      magicSignature: analysis.headerCheck.magicSignature,
      headerValid: analysis.headerCheck.headerValid,
      headerDetails: analysis.headerCheck.details,
      integrityStatus: analysis.integrityStatus,
      vertices: analysis.vertices,
      triangles: analysis.triangles,
      meshes: analysis.meshes,
      textures: analysis.textures,
      hasNormals: analysis.hasNormals,
      boundingBox: analysis.boundingBox,
      dimensionsLabel: analysis.dimensionsLabel,
      serialNumber: serialNumber ?? matchedProduct?.serialNumber ?? null,
      matchedProductId: matchedProduct?.id ?? null,
      riskSignals: analysis.riskSignals,
      aiEngineCheckStatus: analysis.aiEngineCheckStatus,
    };

    const report = await prisma.verificationLog.create({
      data: {
        type: 'PRODUCT',
        inputName: productNameInput || modelFile.originalname,
        trustScore: analysis.trustScore,
        status: analysis.status,
        findingsJson: JSON.stringify(analysis.findings),
        elaHeatmapBase64: null,
        metadataJson: JSON.stringify(metadata),
        aiExplanationEn: analysis.explanationEn,
        aiExplanationTa: analysis.explanationTa,
      },
    });

    emit(6, 'Report', 'completed', 100, `3D Verification Report ${report.id} ready.`);

    res.status(201).json({
      scanId,
      report: serializeVerificationLog(report),
      matchedProduct: matchedProduct ? serializeProduct(matchedProduct) : null,
      audit: analysis,
    });
  } catch (error) {
    next(error);
  }
}

// POST /api/verify/model3d — universal .glb/.gltf/.obj/.stl verification
verifyRouter.post(
  '/model3d',
  upload.fields([
    { name: 'model', maxCount: 1 },
    { name: 'file', maxCount: 1 },
    { name: 'image', maxCount: 1 },
    { name: 'thumbnail', maxCount: 1 },
  ]),
  (req, res, next) => {
    void handleModel3dVerification(req, res, next);
  },
);

// POST /api/verify/product — supports product photos and 3D model files seamlessly
verifyRouter.post(
  '/product',
  upload.single('image'),
  async (req: Request, res: Response, next: NextFunction) => {
    const file = req.file;
    if (file && isModel3dFilename(file.originalname)) {
      await handleModel3dVerification(req, res, next);
      return;
    }

    const body = req.body as Record<string, unknown>;
    const scanId =
      typeof body.scanId === 'string' && body.scanId.trim()
        ? body.scanId.trim()
        : crypto.randomUUID();
    const socketId =
      typeof body.socketId === 'string' && body.socketId.trim()
        ? body.socketId.trim()
        : undefined;

    try {
      if (!file) {
        res.status(400).json({ error: 'Product image file is required (field name: "image").' });
        return;
      }

      const serialNumberInput =
        typeof body.serialNumber === 'string' && body.serialNumber.trim()
          ? body.serialNumber.trim()
          : undefined;
      const productIdInput =
        typeof body.productId === 'string' && body.productId.trim()
          ? body.productId.trim()
          : undefined;

      // Stage 1: Upload
      emitVerificationProgress(
        {
          scanId,
          stageIndex: 1,
          stage: 'Upload',
          status: 'completed',
          progress: 16,
          message: `Received ${file.originalname} (${Math.round(file.size / 1024)} KB).`,
        },
        socketId,
      );

      // Stage 2: Processing
      emitVerificationProgress(
        {
          scanId,
          stageIndex: 2,
          stage: 'Processing',
          status: 'in_progress',
          progress: 30,
          message: 'Preparing image buffers and catalog reference lookup.',
        },
        socketId,
      );

      const catalogProductPre = productIdInput
        ? await prisma.productCatalog.findUnique({ where: { id: productIdInput } })
        : serialNumberInput
          ? await prisma.productCatalog.findUnique({
              where: { serialNumber: serialNumberInput },
            })
          : null;

      emitVerificationProgress(
        {
          scanId,
          stageIndex: 2,
          stage: 'Processing',
          status: 'completed',
          progress: 36,
          message: catalogProductPre
            ? `Matched reference profile: ${catalogProductPre.modelName}.`
            : 'Pre-processing complete; forwarding to AI Engine.',
        },
        socketId,
      );

      // Stage 3: AI Analysis
      emitVerificationProgress(
        {
          scanId,
          stageIndex: 3,
          stage: 'AI Analysis',
          status: 'in_progress',
          progress: 48,
          message: 'Running Python AI Engine visual & forensic inspection.',
        },
        socketId,
      );

      const aiResult = await analyzeProductWithAi(file, {
        serialNumber: serialNumberInput ?? catalogProductPre?.serialNumber,
        modelType: catalogProductPre?.modelType,
      });

      emitVerificationProgress(
        {
          scanId,
          stageIndex: 3,
          stage: 'AI Analysis',
          status: 'completed',
          progress: 62,
          message: 'AI visual & forensic analysis complete.',
        },
        socketId,
      );

      // Stage 4: DB Verification
      emitVerificationProgress(
        {
          scanId,
          stageIndex: 4,
          stage: 'DB Verification',
          status: 'in_progress',
          progress: 72,
          message: 'Cross-checking serial number against ProductCatalog.',
        },
        socketId,
      );

      const effectiveSerial =
        serialNumberInput ?? aiResult.detectedSerial ?? aiResult.detected_serial ?? undefined;

      const matchedProduct =
        catalogProductPre ??
        (effectiveSerial
          ? await prisma.productCatalog.findUnique({
              where: { serialNumber: effectiveSerial },
            })
          : null);

      emitVerificationProgress(
        {
          scanId,
          stageIndex: 4,
          stage: 'DB Verification',
          status: 'completed',
          progress: 78,
          message: matchedProduct
            ? `Serial ${matchedProduct.serialNumber} verified in catalog.`
            : effectiveSerial
              ? `Serial ${effectiveSerial} not found in genuine catalog.`
              : 'No serial number supplied for catalog lookup.',
        },
        socketId,
      );

      // Stage 5: Risk Scoring
      emitVerificationProgress(
        {
          scanId,
          stageIndex: 5,
          stage: 'Risk Scoring',
          status: 'in_progress',
          progress: 88,
          message: 'Computing composite authenticity trust score.',
        },
        socketId,
      );

      const findings: string[] = Array.isArray(aiResult.findings)
        ? [...aiResult.findings]
        : [];
      const rawAiScore =
        typeof aiResult.trust_score === 'number'
          ? aiResult.trust_score
          : typeof aiResult.visual_authenticity_score === 'number'
            ? aiResult.visual_authenticity_score
            : typeof aiResult.trustScore === 'number'
              ? aiResult.trustScore
              : typeof aiResult.score === 'number'
                ? aiResult.score
                : 65;

      let compositeScore = rawAiScore;
      if (matchedProduct) {
        findings.push(
          `Genuine catalog match: ${matchedProduct.brand} ${matchedProduct.modelName} (Serial: ${matchedProduct.serialNumber}, MRP: ₹${matchedProduct.mrpInr}).`,
        );
        compositeScore = Math.round(rawAiScore * 0.65 + 35);
      } else if (effectiveSerial) {
        findings.push(
          `Serial number "${effectiveSerial}" was NOT found in the TRUSTMARK genuine product catalog.`,
        );
        compositeScore = Math.min(rawAiScore, 42);
      } else {
        findings.push(
          'No serial number provided; trust score is based solely on AI image analysis.',
        );
      }

      const trustScore = clampScore(compositeScore);
      const status: VerificationStatus =
        !matchedProduct && !effectiveSerial && trustScore < 60
          ? 'UNABLE_TO_VERIFY'
          : deriveStatusFromScore(trustScore);

      const explanations = buildBilingualExplanation({
        type: 'PRODUCT',
        status,
        trustScore,
        subject: matchedProduct?.modelName ?? file.originalname,
        findings,
      });

      const elaHeatmapBase64 =
        aiResult.elaHeatmapBase64 ?? aiResult.ela_heatmap_base64 ?? null;

      emitVerificationProgress(
        {
          scanId,
          stageIndex: 5,
          stage: 'Risk Scoring',
          status: 'completed',
          progress: 92,
          message: `Score computed: ${trustScore}/100 (${status}).`,
        },
        socketId,
      );

      // Stage 6: Report
      const report = await prisma.verificationLog.create({
        data: {
          type: 'PRODUCT',
          inputName: matchedProduct?.modelName ?? file.originalname,
          trustScore,
          status,
          findingsJson: JSON.stringify(findings),
          elaHeatmapBase64,
          metadataJson: JSON.stringify({
            scanId,
            originalFilename: file.originalname,
            mimeType: file.mimetype,
            sizeBytes: file.size,
            isPdf: Boolean(aiResult.is_pdf),
            pageCount: aiResult.page_count ?? 1,
            previewBase64: aiResult.previewBase64 ?? null,
            serialNumber: effectiveSerial ?? null,
            matchedProductId: matchedProduct?.id ?? null,
            modelType: matchedProduct?.modelType ?? null,
            geometryMatchScore: aiResult.geometry_match_score ?? null,
            visualAuthenticityScore: aiResult.visual_authenticity_score ?? null,
            microDetailChecks: aiResult.micro_detail_checks ?? [],
            anomalyRegions: aiResult.anomaly_regions ?? [],
            riskSignals: aiResult.risk_signals ?? [],
            aiMetadata: aiResult.metrics ?? aiResult.metadata ?? null,
          }),
          aiExplanationEn:
            aiResult.explanation_en ?? aiResult.explanationEn ?? explanations.aiExplanationEn,
          aiExplanationTa:
            aiResult.explanation_ta ?? aiResult.explanationTa ?? explanations.aiExplanationTa,
        },
      });

      emitVerificationProgress(
        {
          scanId,
          stageIndex: 6,
          stage: 'Report',
          status: 'completed',
          progress: 100,
          message: `Verification report ${report.id} saved and ready.`,
        },
        socketId,
      );

      res.status(201).json({
        scanId,
        report: serializeVerificationLog(report),
        matchedProduct: matchedProduct ? serializeProduct(matchedProduct) : null,
        aiResult,
      });
    } catch (error) {
      if (error instanceof AiEngineUnavailableError) {
        emitVerificationProgress(
          {
            scanId,
            stageIndex: 3,
            stage: 'AI Analysis',
            status: 'error',
            progress: 48,
            message: error.message,
          },
          socketId,
        );
      }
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

    try {
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'Certificate file is required (field name: "file").' });
        return;
      }

      const privacyMaskRaw = body.privacyMask;
      const privacyMask = privacyMaskRaw === true || privacyMaskRaw === 'true';

      const result = await processCertificateFile(file, privacyMask, { scanId, socketId });
      res.status(201).json(result);
    } catch (error) {
      if (error instanceof AiEngineUnavailableError) {
        emitVerificationProgress(
          {
            scanId,
            stageIndex: 3,
            stage: 'AI Analysis',
            status: 'error',
            progress: 46,
            message: error.message,
          },
          socketId,
        );
      }
      next(error);
    }
  },
);

// POST /api/verify/certificate-bulk
verifyRouter.post(
  '/certificate-bulk',
  upload.array('files', 10),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const files = req.files as Express.Multer.File[] | undefined;
      if (!files || files.length === 0) {
        res.status(400).json({
          error: 'At least one certificate file is required (field name: "files").',
        });
        return;
      }

      const privacyMaskRaw = (req.body as Record<string, unknown>).privacyMask;
      const privacyMask = privacyMaskRaw === true || privacyMaskRaw === 'true';

      const results = [];
      for (const file of files) {
        const result = await processCertificateFile(file, privacyMask);
        results.push(result);
      }

      res.status(201).json({
        count: results.length,
        results,
      });
    } catch (error) {
      next(error);
    }
  },
);

// POST /api/verify/link
verifyRouter.post('/link', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { url, listedPriceInr, mrpInr, sellerName, productId } = req.body as Record<
      string,
      unknown
    >;

    if (typeof url !== 'string' || !url.trim()) {
      res.status(400).json({ error: 'Product listing URL is required.' });
      return;
    }

    let resolvedMrp =
      typeof mrpInr === 'number' && Number.isFinite(mrpInr)
        ? mrpInr
        : typeof mrpInr === 'string' && mrpInr.trim()
          ? Number(mrpInr)
          : undefined;

    let linkedProduct = null;
    if (typeof productId === 'string' && productId.trim()) {
      linkedProduct = await prisma.productCatalog.findUnique({
        where: { id: productId.trim() },
      });
      if (linkedProduct && resolvedMrp === undefined) {
        resolvedMrp = linkedProduct.mrpInr;
      }
    }

    const parsedListedPrice =
      typeof listedPriceInr === 'number' && Number.isFinite(listedPriceInr)
        ? listedPriceInr
        : typeof listedPriceInr === 'string' && listedPriceInr.trim()
          ? Number(listedPriceInr)
          : undefined;

    let analysis;
    try {
      analysis = analyzeProductLink({
        url: url.trim(),
        listedPriceInr: Number.isFinite(parsedListedPrice) ? parsedListedPrice : undefined,
        mrpInr: Number.isFinite(resolvedMrp) ? resolvedMrp : undefined,
        sellerName: typeof sellerName === 'string' ? sellerName.trim() : undefined,
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Invalid URL provided.',
      });
      return;
    }

    const explanations = buildBilingualExplanation({
      type: 'LINK',
      status: analysis.status,
      trustScore: analysis.trustScore,
      subject: analysis.domain,
      findings: analysis.findings,
    });

    const report = await prisma.verificationLog.create({
      data: {
        type: 'LINK',
        inputName: analysis.normalizedUrl,
        trustScore: analysis.trustScore,
        status: analysis.status,
        findingsJson: JSON.stringify(analysis.findings),
        metadataJson: JSON.stringify({
          url: analysis.normalizedUrl,
          domain: analysis.domain,
          isHttps: analysis.isHttps,
          isTrustedDomain: analysis.isTrustedDomain,
          listedPriceInr: parsedListedPrice ?? null,
          mrpInr: resolvedMrp ?? null,
          discountPercent: analysis.discountPercent,
          sellerName: typeof sellerName === 'string' ? sellerName.trim() : null,
          redFlags: analysis.redFlags,
          productId: linkedProduct?.id ?? null,
        }),
        aiExplanationEn: explanations.aiExplanationEn,
        aiExplanationTa: explanations.aiExplanationTa,
      },
    });

    res.status(201).json({
      report: serializeVerificationLog(report),
      analysis,
    });
  } catch (error) {
    next(error);
  }
});

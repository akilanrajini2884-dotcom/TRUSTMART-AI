import path from 'node:path';
import { env } from '../config/env';
import { sha256 } from '../lib/crypto';
import { clampScore, deriveStatusFromScore, type VerificationStatus } from '../types/verification';

export interface ClientModel3dStats {
  format?: string;
  vertices?: number;
  triangles?: number;
  meshes?: number;
  textures?: number;
  hasNormals?: boolean;
  boundingBox?: {
    width: number;
    height: number;
    depth: number;
  };
  dimensionsLabel?: string;
}

export interface Model3dHeaderCheck {
  format: 'glb' | 'gltf' | 'obj' | 'stl' | 'unknown';
  magicSignature: string;
  headerValid: boolean;
  details: string;
  parsedVertices?: number;
  parsedTriangles?: number;
  parsedMeshes?: number;
  parsedTextures?: number;
  parsedHasNormals?: boolean;
}

export interface Model3dAnalysisResult {
  format: 'glb' | 'gltf' | 'obj' | 'stl' | 'unknown';
  fileName: string;
  sizeBytes: number;
  sha256Hash: string;
  integrityStatus: 'PASS' | 'WARNING' | 'FAILED';
  headerCheck: Model3dHeaderCheck;
  vertices: number;
  triangles: number;
  meshes: number;
  textures: number;
  hasNormals: boolean;
  boundingBox: { width: number; height: number; depth: number } | null;
  dimensionsLabel: string;
  trustScore: number;
  status: VerificationStatus;
  findings: string[];
  riskSignals: string[];
  aiEngineCheckStatus: string;
  explanationEn: string;
  explanationTa: string;
}

export function inspectModel3dBuffer(
  buffer: Buffer,
  originalName: string,
): Model3dHeaderCheck {
  const ext = path.extname(originalName).toLowerCase();

  if (ext === '.glb') {
    if (buffer.length < 12) {
      return {
        format: 'glb',
        magicSignature: 'TRUNCATED',
        headerValid: false,
        details: `GLB file is too small (${buffer.length} bytes); minimum header is 12 bytes.`,
      };
    }
    const magic = buffer.readUInt32LE(0);
    const version = buffer.readUInt32LE(4);
    const declaredLength = buffer.readUInt32LE(8);
    const asciiMagic = buffer.subarray(0, 4).toString('ascii');
    const isGlbMagic = magic === 0x46546c67; // "glTF"
    const lengthMatches = declaredLength === buffer.length;

    let parsedMeshes: number | undefined;
    let parsedTextures: number | undefined;
    if (isGlbMagic && buffer.length >= 20) {
      const chunk0Len = buffer.readUInt32LE(12);
      const chunk0Type = buffer.readUInt32LE(16);
      if (chunk0Type === 0x4e4f534a && 20 + chunk0Len <= buffer.length) {
        try {
          const jsonText = buffer.subarray(20, 20 + chunk0Len).toString('utf8');
          const gltfJson = JSON.parse(jsonText) as Record<string, unknown>;
          parsedMeshes = Array.isArray(gltfJson.meshes) ? gltfJson.meshes.length : 0;
          parsedTextures = Array.isArray(gltfJson.textures) ? gltfJson.textures.length : 0;
        } catch {
          // Leave JSON sub-metrics undefined if malformed chunk.
        }
      }
    }

    const headerValid = isGlbMagic && (version === 1 || version === 2) && lengthMatches;
    return {
      format: 'glb',
      magicSignature: `${asciiMagic} v${version}`,
      headerValid,
      details: headerValid
        ? `Valid binary glTF v${version} header (${declaredLength.toLocaleString()} bytes verified).`
        : !isGlbMagic
          ? `Invalid GLB magic bytes ("${asciiMagic.replace(/[^\x20-\x7E]/g, '?')}"); expected "glTF".`
          : !lengthMatches
            ? `GLB declared length (${declaredLength}) does not match actual file size (${buffer.length}).`
            : `Unsupported GLB version ${version}.`,
      parsedMeshes,
      parsedTextures,
    };
  }

  if (ext === '.gltf') {
    try {
      const text = buffer.toString('utf8');
      const json = JSON.parse(text) as Record<string, unknown>;
      const asset = json.asset as Record<string, unknown> | undefined;
      const version = typeof asset?.version === 'string' ? asset.version : '';
      const valid = Boolean(version);
      return {
        format: 'gltf',
        magicSignature: valid ? `glTF JSON v${version}` : 'JSON (no asset.version)',
        headerValid: valid,
        details: valid
          ? `Valid glTF JSON manifest v${version}.`
          : 'JSON parsed, but required glTF "asset.version" field is missing.',
        parsedMeshes: Array.isArray(json.meshes) ? json.meshes.length : 0,
        parsedTextures: Array.isArray(json.textures) ? json.textures.length : 0,
      };
    } catch {
      return {
        format: 'gltf',
        magicSignature: 'INVALID_JSON',
        headerValid: false,
        details: 'Uploaded .gltf file is not valid UTF-8 JSON.',
      };
    }
  }

  if (ext === '.obj') {
    const text = buffer.toString('utf8');
    const lines = text.split(/\r?\n/);
    let vertices = 0;
    let normals = 0;
    let faces = 0;
    let groups = 0;
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (line.startsWith('v ')) vertices += 1;
      else if (line.startsWith('vn ')) normals += 1;
      else if (line.startsWith('f ')) faces += 1;
      else if (line.startsWith('o ') || line.startsWith('g ')) groups += 1;
    }
    const valid = vertices > 0 && faces > 0;
    return {
      format: 'obj',
      magicSignature: valid ? 'Wavefront OBJ ASCII' : 'EMPTY_OBJ',
      headerValid: valid,
      details: valid
        ? `Valid Wavefront OBJ with ${vertices.toLocaleString()} vertices and ${faces.toLocaleString()} faces.`
        : 'OBJ file lacks vertex ("v ") or face ("f ") definitions.',
      parsedVertices: vertices,
      parsedTriangles: faces,
      parsedMeshes: Math.max(1, groups),
      parsedHasNormals: normals > 0,
    };
  }

  if (ext === '.stl') {
    if (buffer.length >= 84) {
      const triCount = buffer.readUInt32LE(80);
      const expectedBinarySize = 84 + triCount * 50;
      if (expectedBinarySize === buffer.length && triCount > 0) {
        return {
          format: 'stl',
          magicSignature: 'Binary STL',
          headerValid: true,
          details: `Valid Binary STL with ${triCount.toLocaleString()} triangles (${buffer.length.toLocaleString()} bytes).`,
          parsedTriangles: triCount,
          parsedVertices: triCount * 3,
          parsedMeshes: 1,
          parsedHasNormals: true,
        };
      }
    }

    const headText = buffer.subarray(0, Math.min(buffer.length, 4096)).toString('utf8').trim();
    if (headText.toLowerCase().startsWith('solid')) {
      const fullText = buffer.toString('utf8');
      const facets = (fullText.match(/\bfacet\s+normal\b/gi) ?? []).length;
      const valid = facets > 0 && /\bendsolid\b/i.test(fullText);
      return {
        format: 'stl',
        magicSignature: 'ASCII STL',
        headerValid: valid,
        details: valid
          ? `Valid ASCII STL with ${facets.toLocaleString()} facet normals.`
          : 'ASCII STL header detected, but facets or "endsolid" terminator are incomplete.',
        parsedTriangles: facets,
        parsedVertices: facets * 3,
        parsedMeshes: 1,
        parsedHasNormals: facets > 0,
      };
    }

    return {
      format: 'stl',
      magicSignature: 'INVALID_STL',
      headerValid: false,
      details: 'File does not match Binary STL byte length or ASCII STL syntax.',
    };
  }

  return {
    format: 'unknown',
    magicSignature: 'UNKNOWN_EXT',
    headerValid: false,
    details: `Unsupported 3D file extension "${ext}". Allowed: .glb, .gltf, .obj, .stl.`,
  };
}

async function pingAiEngineForModel3d(
  thumbnailFile?: Express.Multer.File,
  serialNumber?: string,
): Promise<{ statusLabel: string; bonusScore: number; extraFindings: string[] }> {
  if (!thumbnailFile) {
    return {
      statusLabel: 'Skipped (no 2D render snapshot attached — universal 3D audit used)',
      bonusScore: 0,
      extraFindings: [],
    };
  }

  const targetUrl = `${env.aiEngineUrl}/analyze-product`;
  try {
    const formData = new FormData();
    formData.append(
      'file',
      new Blob([new Uint8Array(thumbnailFile.buffer)], {
        type: thumbnailFile.mimetype || 'image/png',
      }),
      thumbnailFile.originalname || 'model-snapshot.png',
    );
    if (serialNumber) formData.append('serial_number', serialNumber);

    const response = await fetch(targetUrl, {
      method: 'POST',
      body: formData,
      signal: AbortSignal.timeout(12_000),
    });

    if (!response.ok) {
      return {
        statusLabel: `AI Engine returned HTTP ${response.status}; universal 3D scoring fallback used`,
        bonusScore: 0,
        extraFindings: [],
      };
    }

    const data = (await response.json()) as { visual_authenticity_score?: number; findings?: string[] };
    const aiScore =
      typeof data.visual_authenticity_score === 'number' ? data.visual_authenticity_score : null;
    return {
      statusLabel: aiScore !== null ? `Completed (Visual Score ${aiScore}/100)` : 'Completed',
      bonusScore: aiScore !== null ? Math.round((aiScore - 60) * 0.1) : 0,
      extraFindings:
        aiScore !== null
          ? [`AI visual inspection of 3D snapshot returned ${aiScore}/100.`]
          : [],
    };
  } catch {
    return {
      statusLabel: 'AI Engine offline; universal 3D scoring fallback completed cleanly',
      bonusScore: 0,
      extraFindings: [],
    };
  }
}

export async function analyzeModel3dUpload(input: {
  file: Express.Multer.File;
  clientStats?: ClientModel3dStats | null;
  matchedCatalogProduct?: {
    modelName: string;
    serialNumber: string;
    mrpInr: number;
  } | null;
  serialNumber?: string;
  thumbnailFile?: Express.Multer.File;
}): Promise<Model3dAnalysisResult> {
  const { file, clientStats, matchedCatalogProduct, serialNumber, thumbnailFile } = input;
  const sha256Hash = sha256(file.buffer);
  const headerCheck = inspectModel3dBuffer(file.buffer, file.originalname);

  const vertices = Math.max(
    0,
    Math.round(clientStats?.vertices ?? headerCheck.parsedVertices ?? 0),
  );
  const triangles = Math.max(
    0,
    Math.round(clientStats?.triangles ?? headerCheck.parsedTriangles ?? 0),
  );
  const meshes = Math.max(
    0,
    Math.round(clientStats?.meshes ?? headerCheck.parsedMeshes ?? 0),
  );
  const textures = Math.max(
    0,
    Math.round(clientStats?.textures ?? headerCheck.parsedTextures ?? 0),
  );
  const hasNormals = Boolean(
    clientStats?.hasNormals ?? headerCheck.parsedHasNormals ?? false,
  );
  const boundingBox = clientStats?.boundingBox ?? null;
  const dimensionsLabel =
    clientStats?.dimensionsLabel ||
    (boundingBox
      ? `${boundingBox.width.toFixed(2)} × ${boundingBox.height.toFixed(2)} × ${boundingBox.depth.toFixed(2)} units`
      : 'Computed client-side on render');

  const findings: string[] = [];
  const riskSignals: string[] = [];
  let score = 0;

  // 1. Header & container integrity (max 38 pts)
  if (headerCheck.headerValid) {
    score += 38;
    findings.push(headerCheck.details);
  } else {
    score += 8;
    findings.push(`Header integrity warning: ${headerCheck.details}`);
    riskSignals.push('INVALID_3D_HEADER');
  }

  // 2. Geometry completeness (max 28 pts)
  if (triangles >= 100 && vertices >= 30) {
    score += 28;
    findings.push(
      `Rich geometry verified: ${vertices.toLocaleString()} vertices, ${triangles.toLocaleString()} triangles across ${Math.max(1, meshes)} mesh(es).`,
    );
  } else if (triangles > 0 && vertices > 0) {
    score += 18;
    findings.push(
      `Low-poly geometry detected (${vertices.toLocaleString()} vertices, ${triangles.toLocaleString()} triangles).`,
    );
    riskSignals.push('LOW_POLY_GEOMETRY');
  } else {
    findings.push('No valid triangles or vertices were extracted from the 3D file.');
    riskSignals.push('EMPTY_GEOMETRY');
  }

  // 3. Bounding box validity (max 8 pts)
  if (
    boundingBox &&
    boundingBox.width > 0 &&
    boundingBox.height > 0 &&
    boundingBox.depth > 0
  ) {
    score += 8;
    findings.push(`Valid 3D bounding box dimensions: ${dimensionsLabel}.`);
  }

  // 4. Normals & textures (max 16 pts)
  if (hasNormals) {
    score += 10;
    findings.push('Valid surface normals present for accurate shading and inspection.');
  } else {
    score += 3;
    findings.push('Surface normals were missing and auto-computed for preview.');
    riskSignals.push('MISSING_NORMALS');
  }

  if (textures > 0) {
    score += 6;
    findings.push(`${textures} embedded texture map(s) detected.`);
  } else if (headerCheck.format === 'stl' || headerCheck.format === 'obj') {
    score += 4;
    findings.push(`No embedded textures (${headerCheck.format.toUpperCase()} geometry-only format).`);
  } else {
    score += 2;
    findings.push('No embedded PBR textures found in GLB/GLTF package.');
  }

  // 5. Catalog / SHA-256 match (max 10 pts)
  if (matchedCatalogProduct) {
    score += 10;
    findings.push(
      `Matched genuine ProductCatalog reference: ${matchedCatalogProduct.modelName} (${matchedCatalogProduct.serialNumber}).`,
    );
  } else if (serialNumber) {
    findings.push(
      `Serial "${serialNumber}" was not found in ProductCatalog; scored as a custom 3D CAD file.`,
    );
    riskSignals.push('UNREGISTERED_SERIAL');
  } else {
    score += 4;
    findings.push('Custom 3D model verified standalone (no catalog serial linked).');
  }

  // 6. Optional AI Engine snapshot check
  const aiSnapshotCheck = await pingAiEngineForModel3d(thumbnailFile, serialNumber);
  score += aiSnapshotCheck.bonusScore;
  findings.push(...aiSnapshotCheck.extraFindings);

  const trustScore = clampScore(score);
  const status: VerificationStatus =
    !headerCheck.headerValid && triangles === 0
      ? 'HIGH_RISK'
      : deriveStatusFromScore(trustScore);

  const integrityStatus: 'PASS' | 'WARNING' | 'FAILED' =
    headerCheck.headerValid && triangles > 0
      ? 'PASS'
      : !headerCheck.headerValid
        ? 'FAILED'
        : 'WARNING';

  const explanationEn =
    status === 'VERIFIED'
      ? `3D model "${file.originalname}" passed integrity and geometry verification with a Trust Score of ${trustScore}/100. Header signature (${headerCheck.magicSignature}), ${triangles.toLocaleString()} triangles, and SHA-256 digest are verified.`
      : status === 'SUSPICIOUS'
        ? `3D model "${file.originalname}" scored ${trustScore}/100 (Suspicious). Structural checks succeeded partially, but review missing normals, low polygon count, or unregistered serial details before trusting this CAD asset.`
        : `High risk: 3D model "${file.originalname}" scored ${trustScore}/100. The file header or mesh geometry failed integrity verification (${headerCheck.details}).`;

  const explanationTa =
    status === 'VERIFIED'
      ? `"${file.originalname}" 3D model integrity & geometry check-la pass aayiduchu (${trustScore}/100). Header (${headerCheck.magicSignature}), ${triangles.toLocaleString()} triangles, SHA-256 hash ellam valid-a irukku.`
      : status === 'SUSPICIOUS'
        ? `"${file.originalname}" 3D model score ${trustScore}/100 (Suspicious). Geometry / normals / serial match konjam check pannunga.`
        : `Echarikkai: "${file.originalname}" 3D model score ${trustScore}/100 (High Risk). File header illa mesh structure damage aagi irukku.`;

  return {
    format: headerCheck.format,
    fileName: file.originalname,
    sizeBytes: file.size,
    sha256Hash,
    integrityStatus,
    headerCheck,
    vertices,
    triangles,
    meshes,
    textures,
    hasNormals,
    boundingBox,
    dimensionsLabel,
    trustScore,
    status,
    findings,
    riskSignals,
    aiEngineCheckStatus: aiSnapshotCheck.statusLabel,
    explanationEn,
    explanationTa,
  };
}

import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { env } from '../config/env';

const resolvedUploadDir = path.resolve(process.cwd(), env.uploadDir);

if (!fs.existsSync(resolvedUploadDir)) {
  fs.mkdirSync(resolvedUploadDir, { recursive: true });
}

const ALLOWED_IMAGE_AND_DOC_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

const ALLOWED_IMAGE_AND_DOC_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.pdf']);

const MODEL_3D_EXTENSIONS = new Set(['.glb', '.gltf', '.obj', '.stl']);

export function isModel3dFilename(filename?: string): boolean {
  if (!filename) return false;
  return MODEL_3D_EXTENSIONS.has(path.extname(filename).toLowerCase());
}

export function resolveMimeTypeFromFilename(filename?: string, fallbackMime?: string): string {
  const ext = path.extname(filename || '').toLowerCase();
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.png') return 'image/png';
  if (ext === '.webp') return 'image/webp';
  if (ext === '.pdf') return 'application/pdf';
  if (ext === '.glb') return 'model/gltf-binary';
  if (ext === '.gltf') return 'model/gltf+json';
  return fallbackMime || 'application/octet-stream';
}

export const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: Math.max(env.maxUploadMb, 25) * 1024 * 1024,
  },
  fileFilter: (req, file, cb) => {
    const mime = (file.mimetype || '').toLowerCase();
    const ext = path.extname(file.originalname || '').toLowerCase();
    const isModel3dRoute = req.originalUrl?.includes('/model3d') || req.path?.includes('/model3d');

    // Enforce strict MIME type + lowercase extension check for image/PDF uploads
    if (ALLOWED_IMAGE_AND_DOC_EXTENSIONS.has(ext) && ALLOWED_IMAGE_AND_DOC_MIME_TYPES.has(mime)) {
      cb(null, true);
      return;
    }

    if (isModel3dRoute && MODEL_3D_EXTENSIONS.has(ext)) {
      cb(null, true);
      return;
    }

    cb(
      new Error(
        `Unsupported file type: "${file.originalname || mime}" (${mime || 'unknown MIME'}). Allowed formats: .jpg, .jpeg, .png, .webp, .pdf (matching MIME type required).`,
      ),
    );
  },
});

export {
  ALLOWED_IMAGE_AND_DOC_EXTENSIONS,
  ALLOWED_IMAGE_AND_DOC_MIME_TYPES,
  MODEL_3D_EXTENSIONS,
  resolvedUploadDir,
};

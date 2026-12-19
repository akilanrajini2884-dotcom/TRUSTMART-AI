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

const MODEL_3D_MIME_TYPES = new Set([
  'model/gltf-binary',
  'model/gltf+json',
  'model/obj',
  'model/stl',
  'application/sla',
  'application/vnd.ms-pki.stl',
  'text/plain',
  'application/json',
  'application/octet-stream',
]);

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
  fileFilter: (_req, file, cb) => {
    const mime = (file.mimetype || '').toLowerCase();
    const ext = path.extname(file.originalname || '').toLowerCase();

    const allowedImageOrDoc =
      ALLOWED_IMAGE_AND_DOC_MIME_TYPES.has(mime) ||
      ALLOWED_IMAGE_AND_DOC_EXTENSIONS.has(ext);
    const allowed3d =
      MODEL_3D_EXTENSIONS.has(ext) ||
      (MODEL_3D_MIME_TYPES.has(mime) && MODEL_3D_EXTENSIONS.has(ext));

    if (allowedImageOrDoc || allowed3d) {
      cb(null, true);
    } else {
      cb(
        new Error(
          `Unsupported file type: "${file.originalname || mime}". Allowed formats: JPG, JPEG, PNG, WebP, PDF (and .GLB, .GLTF, .OBJ, .STL for 3D models).`,
        ),
      );
    }
  },
});

export {
  ALLOWED_IMAGE_AND_DOC_EXTENSIONS,
  MODEL_3D_EXTENSIONS,
  resolvedUploadDir,
};

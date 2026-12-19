import { Router, type NextFunction, type Request, type Response } from 'express';
import { serializeProduct } from '../lib/json';
import { prisma } from '../lib/prisma';
import type { ProductHotspot } from '../types/verification';

export const productsRouter = Router();

function isValidHotspot(value: unknown): value is ProductHotspot {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === 'string' &&
    typeof candidate.label === 'string' &&
    typeof candidate.checkTip === 'string' &&
    Array.isArray(candidate.position) &&
    candidate.position.length === 3 &&
    candidate.position.every((coord) => typeof coord === 'number' && Number.isFinite(coord))
  );
}

productsRouter.get('/', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const products = await prisma.productCatalog.findMany({
      orderBy: { createdAt: 'desc' },
    });
    res.json({ products: products.map(serializeProduct), count: products.length });
  } catch (error) {
    next(error);
  }
});

productsRouter.post('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const {
      brand,
      modelName,
      category,
      serialNumber,
      mrpInr,
      modelType,
      model3dUrl,
      hotspotsJson,
      hotspots,
      referenceNotes,
    } = req.body as Record<string, unknown>;

    if (
      typeof brand !== 'string' ||
      !brand.trim() ||
      typeof modelName !== 'string' ||
      !modelName.trim() ||
      typeof category !== 'string' ||
      !category.trim() ||
      typeof serialNumber !== 'string' ||
      !serialNumber.trim() ||
      typeof modelType !== 'string' ||
      !modelType.trim()
    ) {
      res.status(400).json({
        error: 'brand, modelName, category, serialNumber, and modelType are required.',
      });
      return;
    }

    const parsedMrp = Number(mrpInr);
    if (!Number.isFinite(parsedMrp) || parsedMrp <= 0) {
      res.status(400).json({ error: 'mrpInr must be a positive number.' });
      return;
    }

    const rawHotspots = hotspotsJson ?? hotspots ?? [];
    if (!Array.isArray(rawHotspots) || !rawHotspots.every(isValidHotspot)) {
      res.status(400).json({
        error:
          'hotspotsJson must be an array of { id, label, position: [x, y, z], checkTip } objects.',
      });
      return;
    }

    const created = await prisma.productCatalog.create({
      data: {
        brand: brand.trim(),
        modelName: modelName.trim(),
        category: category.trim(),
        serialNumber: serialNumber.trim(),
        mrpInr: Math.round(parsedMrp),
        modelType: modelType.trim(),
        model3dUrl: typeof model3dUrl === 'string' && model3dUrl.trim() ? model3dUrl.trim() : null,
        hotspotsJson: JSON.stringify(rawHotspots),
        referenceNotes:
          typeof referenceNotes === 'string' && referenceNotes.trim()
            ? referenceNotes.trim()
            : null,
      },
    });

    res.status(201).json({ product: serializeProduct(created) });
  } catch (error) {
    next(error);
  }
});

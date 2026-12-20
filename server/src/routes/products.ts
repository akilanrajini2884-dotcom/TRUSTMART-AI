import { Router, type NextFunction, type Request, type Response } from 'express';
import { sha256 } from '../lib/crypto';
import { serializeProduct } from '../lib/json';
import { prisma } from '../lib/prisma';

export const productsRouter = Router();

productsRouter.get('/', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const products = await prisma.trustedProduct.findMany({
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
      sku,
      name,
      brand,
      category,
      serialPrefix,
      qrSignature,
      referenceImageUrl,
      mrp,
      specs,
    } = req.body as Record<string, unknown>;

    if (
      typeof sku !== 'string' ||
      !sku.trim() ||
      typeof name !== 'string' ||
      !name.trim() ||
      typeof brand !== 'string' ||
      !brand.trim() ||
      typeof category !== 'string' ||
      !category.trim() ||
      typeof serialPrefix !== 'string' ||
      !serialPrefix.trim() ||
      typeof qrSignature !== 'string' ||
      !qrSignature.trim()
    ) {
      res.status(400).json({
        error: 'sku, name, brand, category, serialPrefix, and qrSignature are required.',
      });
      return;
    }

    const parsedMrp = Number(mrp);
    if (!Number.isFinite(parsedMrp) || parsedMrp <= 0) {
      res.status(400).json({ error: 'mrp must be a positive number.' });
      return;
    }

    const referenceHash = sha256(`${brand.trim()}|${name.trim()}|${sku.trim()}|${serialPrefix.trim()}`);
    const created = await prisma.trustedProduct.create({
      data: {
        sku: sku.trim(),
        name: name.trim(),
        brand: brand.trim(),
        category: category.trim(),
        serialPrefix: serialPrefix.trim(),
        qrSignature: qrSignature.trim(),
        referenceImageUrl:
          typeof referenceImageUrl === 'string' && referenceImageUrl.trim()
            ? referenceImageUrl.trim()
            : null,
        referenceHash,
        mrp: parsedMrp,
        specs: typeof specs === 'string' ? specs : JSON.stringify(specs ?? {}),
      },
    });

    res.status(201).json({ product: serializeProduct(created) });
  } catch (error) {
    next(error);
  }
});

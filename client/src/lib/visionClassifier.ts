export type VisionCategory =
  | 'electronics'
  | 'audio'
  | 'footwear'
  | 'wearable'
  | 'vehicle'
  | 'packaging'
  | 'furniture'
  | 'other';

export interface VisionPrediction {
  label: string;
  confidence: number;
}

export interface VisionClassification {
  topLabel: string;
  confidence: number;
  categoryConfidence?: number;
  predictions: VisionPrediction[];
  category: VisionCategory;
  modelLoaded: boolean;
}

type MobileNetModel = {
  classify: (
    img: HTMLImageElement | HTMLCanvasElement | HTMLVideoElement | ImageData,
    topk?: number,
  ) => Promise<Array<{ className: string; probability: number }>>;
  infer: (
    img: HTMLImageElement | HTMLCanvasElement | HTMLVideoElement | ImageData,
    embedding?: boolean,
  ) => {
    dataSync: () => Float32Array | Int32Array | Uint8Array;
    dispose?: () => void;
    shape?: number[];
  };
};

type TfModule = typeof import('@tensorflow/tfjs');

let cachedModel: MobileNetModel | null = null;
let cachedTf: TfModule | null = null;
let loadPromise: Promise<{ tf: TfModule; model: MobileNetModel } | null> | null = null;

function cleanLabel(raw: string): string {
  const first = raw.split(',')[0]?.trim() || raw.trim();
  return first.replace(/\b\w/g, (c) => c.toUpperCase());
}

export function mapLabelToCategory(label: string): VisionCategory {
  const l = label.toLowerCase();
  if (
    /(headphone|earphone|earbud|speaker|microphone|ipod|airpod|audio|headset|radio|boombox)/.test(l)
  ) {
    return 'audio';
  }
  if (/(shoe|sneaker|boot|sandal|clog|loafer|running|footwear|slipper|sock)/.test(l)) {
    return 'footwear';
  }
  if (/(watch|smartwatch|timepiece|stopwatch|bracelet|necklace|ring|sunglass|eyeglass|belt|hat|cap|backpack|bag)/.test(l)) {
    return 'wearable';
  }
  if (
    /(laptop|computer|monitor|screen|keyboard|mouse|phone|cellular|tablet|camera|lens|tv|television|remote|modem|router|console|joystick|printer|hard disc|usb|power|charger)/.test(
      l,
    )
  ) {
    return 'electronics';
  }
  if (
    /(car|sedan|coupe|suv|jeep|truck|van|bus|bicycle|bike|motorcycle|scooter|moped|ambulance|taxi|cab|wheel|tire|aircraft|airplane|boat|ship|train|locomotive|racing|sports car|convertible|minivan|pickup|trailer|kart)/.test(
      l,
    )
  ) {
    return 'vehicle';
  }
  if (/(box|carton|packet|bottle|can|jar|jug|cup|mug|envelope|binder|bag|pack|vase|container)/.test(l)) {
    return 'packaging';
  }
  if (/(chair|table|desk|sofa|couch|bed|lamp|stool|cabinet|bookshelf|bench|wardrobe|chest)/.test(l)) {
    return 'furniture';
  }
  return 'other';
}

export function mapReferenceToCategory(refName: string): VisionCategory {
  return mapLabelToCategory(refName);
}

/**
 * Check whether an AI-detected label/category clearly mismatches a user-selected reference product.
 */
export function evaluateReferenceMismatch(
  detectedLabel: string,
  detectedCategory: VisionCategory,
  referenceName: string,
): { isMismatch: boolean; reason: string | null } {
  const refLower = referenceName.toLowerCase();
  const detLower = detectedLabel.toLowerCase();
  const refCat = mapReferenceToCategory(referenceName);

  // Direct keyword match -> compatible
  if (
    (refLower.includes('airpod') && /(ear|audio|pod|case|mouse|soap|whistle|headset|ipod)/.test(detLower)) ||
    (refLower.includes('nike') && /(shoe|sneaker|running|loafer|boot|clog|sandal)/.test(detLower)) ||
    (refLower.includes('watch') && /(watch|clock|dial|stopwatch|digital)/.test(detLower)) ||
    (refLower.includes('sony') && /(headphone|headset|earphone|audio|microphone|helmet|speaker)/.test(detLower))
  ) {
    return { isMismatch: false, reason: null };
  }

  // Strongly different broad categories -> CRITICAL OBJECT MISMATCH
  if (refCat !== 'other' && detectedCategory !== 'other' && refCat !== detectedCategory) {
    return {
      isMismatch: true,
      reason: `AI identified "${detectedLabel}" (${detectedCategory}), which does not match "${referenceName}" (${refCat}).`,
    };
  }

  // Vehicle / furniture / bottle vs specific brand electronics
  if (
    refCat === 'audio' &&
    /(vehicle|footwear|furniture|animal|food|plant)/.test(detectedCategory)
  ) {
    return {
      isMismatch: true,
      reason: `AI identified "${detectedLabel}", which does not match "${referenceName}".`,
    };
  }

  return { isMismatch: false, reason: null };
}

export async function getMobileNetAndTf(): Promise<{ tf: TfModule; model: MobileNetModel } | null> {
  if (cachedModel && cachedTf) return { tf: cachedTf, model: cachedModel };
  if (loadPromise) return loadPromise;

  loadPromise = (async () => {
    try {
      const tf = await import('@tensorflow/tfjs');
      await tf.ready();
      const mobilenet = await import('@tensorflow-models/mobilenet');
      const model = (await mobilenet.load({ version: 2, alpha: 0.5 })) as unknown as MobileNetModel;
      cachedTf = tf;
      cachedModel = model;
      return { tf, model };
    } catch {
      loadPromise = null;
      return null;
    }
  })();

  return loadPromise;
}

async function getMobileNet(): Promise<MobileNetModel | null> {
  const loaded = await getMobileNetAndTf();
  return loaded?.model ?? null;
}

/**
 * Lazy-load MobileNet v2 (alpha 0.5) and classify an HTMLImageElement or HTMLCanvasElement.
 * Cached in memory after first load so subsequent scans run near-instantly.
 */
export async function classifyVisualElement(
  source: HTMLImageElement | HTMLCanvasElement,
): Promise<VisionClassification> {
  const model = await getMobileNet();
  if (!model) {
    return {
      topLabel: 'Unclassified Object',
      confidence: 0,
      predictions: [],
      category: 'other',
      modelLoaded: false,
    };
  }

  try {
    const raw = await model.classify(source, 3);
    const predictions: VisionPrediction[] = raw.map((p) => ({
      label: cleanLabel(p.className),
      confidence: Math.max(0, Math.min(100, Math.round(p.probability * 100))),
    }));
    const top = predictions[0] ?? { label: 'Unclassified Object', confidence: 0 };
    const topCategory = mapLabelToCategory(raw[0]?.className || top.label);
    const categoryConfidence =
      topCategory === 'other'
        ? top.confidence
        : Math.min(
            100,
            raw.reduce((sum, p, idx) => {
              const cat = mapLabelToCategory(p.className);
              return cat === topCategory ? sum + (predictions[idx]?.confidence ?? 0) : sum;
            }, 0),
          );
    return {
      topLabel: top.label,
      confidence: top.confidence,
      categoryConfidence,
      predictions,
      category: topCategory,
      modelLoaded: true,
    };
  } catch {
    return {
      topLabel: 'Unclassified Object',
      confidence: 0,
      predictions: [],
      category: 'other',
      modelLoaded: false,
    };
  }
}

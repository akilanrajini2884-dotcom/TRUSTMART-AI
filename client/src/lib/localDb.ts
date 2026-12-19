import type {
  DigitalPassportRecord,
  ProductRecord,
  VerificationLogDetail,
} from '../services/api';
import { DEFAULT_HOTSPOTS } from '../components/Viewer3D';

const DB_NAME = 'trustmark_ai_db';
const DB_VERSION = 1;
const STORE_REPORTS = 'reports';
const STORE_PASSPORTS = 'passports';
const FALLBACK_REPORTS_KEY = 'trustmark_ai_fallback_reports';
const FALLBACK_PASSPORTS_KEY = 'trustmark_ai_fallback_passports';

export const SEEDED_PRODUCTS: ProductRecord[] = [
  {
    id: 'prod-airpods-pro-2',
    brand: 'Apple',
    modelName: 'Apple AirPods Pro (2nd Gen)',
    category: 'Audio & Wearables',
    serialNumber: 'AP-IND-2026-9901',
    mrpInr: 24900,
    modelType: 'airpods',
    model3dUrl: null,
    hotspotsJson: DEFAULT_HOTSPOTS.airpods,
    referenceNotes:
      '2nd Gen MagSafe (USB-C) India retail unit. Verify matching serial numbers on outer box, inside case lid, and iOS Bluetooth info.',
    createdAt: '2026-01-10T09:00:00.000Z',
  },
  {
    id: 'prod-nike-af1-low',
    brand: 'Nike',
    modelName: 'Nike Air Force 1 Low',
    category: 'Footwear',
    serialNumber: 'NK-AF1-2026-4421',
    mrpInr: 7495,
    modelType: 'sneaker',
    model3dUrl: null,
    hotspotsJson: DEFAULT_HOTSPOTS.sneaker,
    referenceNotes:
      'Classic Triple White CW2288-111 specification. Inspect sole AIR embossing sharpness and clean midsole paint transition.',
    createdAt: '2026-01-12T09:00:00.000Z',
  },
  {
    id: 'prod-watch-ultra-2',
    brand: 'Apple',
    modelName: 'Apple Watch Ultra 2',
    category: 'Smartwatches',
    serialNumber: 'AW-ULT-2026-7782',
    mrpInr: 89900,
    modelType: 'smartwatch',
    model3dUrl: null,
    hotspotsJson: DEFAULT_HOTSPOTS.smartwatch,
    referenceNotes:
      '49mm Natural Titanium case with sapphire crystal front. Confirm etched serial number inside the lower band slot.',
    createdAt: '2026-01-15T09:00:00.000Z',
  },
];

function createSeedHeatmapDataUrl(): string {
  if (typeof document === 'undefined') return '';
  try {
    const c = document.createElement('canvas');
    c.width = 480;
    c.height = 300;
    const ctx = c.getContext('2d');
    if (!ctx) return '';
    ctx.fillStyle = '#081b4d';
    ctx.fillRect(0, 0, 480, 300);

    // Low-error blue border & document texture
    ctx.strokeStyle = '#06b6d4';
    ctx.lineWidth = 3;
    ctx.strokeRect(20, 20, 440, 260);
    ctx.fillStyle = '#1e3a8a';
    for (let i = 0; i < 6; i++) {
      ctx.fillRect(42, 54 + i * 32, 220 + (i % 3) * 55, 10);
    }

    // Highlighted tampered region (red/yellow ELA cluster)
    const grad = ctx.createRadialGradient(190, 126, 8, 190, 126, 86);
    grad.addColorStop(0, 'rgba(239, 68, 68, 0.95)');
    grad.addColorStop(0.45, 'rgba(245, 158, 11, 0.85)');
    grad.addColorStop(0.8, 'rgba(16, 185, 129, 0.35)');
    grad.addColorStop(1, 'rgba(8, 27, 77, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(90, 60, 210, 130);

    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2;
    ctx.strokeRect(112, 92, 162, 60);
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 12px monospace';
    ctx.fillText('ELA HOTSPOT: ALTERED TEXT', 112, 84);
    return c.toDataURL('image/png');
  } catch {
    return '';
  }
}

function buildSeedRecords(): {
  reports: VerificationLogDetail[];
  passports: DigitalPassportRecord[];
} {
  const now = Date.now();
  const airpodsPassportHash =
    'a7f3c91d48e20b6f5c3e12ab94f08d6e3c7b19a4f82e5d0c71b3e9a24f6c8d12';

  const airpodsReport: VerificationLogDetail = {
    id: 'tm-seed-airpods-01',
    type: 'PRODUCT',
    inputName: 'Apple AirPods Pro (2nd Gen) — 3D Twin Audit',
    trustScore: 96,
    status: 'VERIFIED',
    findingsJson: [
      'Serial AP-IND-2026-9901 matched Apple India retail specification in reference registry.',
      'MagSafe charging case lid seam tolerance and anodized hinge geometry align with CAD baseline.',
      'USB-C port chamfer, speaker grille symmetry, and front LED diffuser passed visual check.',
      'Digital Product Passport minted for tamper-proof ownership and resale verification.',
    ],
    elaHeatmapBase64: null,
    metadataJson: {
      sourceKind: 'MODEL_3D',
      modelType: 'airpods',
      modelFormat: 'GLB',
      serialNumber: 'AP-IND-2026-9901',
      integrityStatus: 'PASS',
      magicSignature: 'glTF v2',
      headerValid: true,
      vertices: 14820,
      triangles: 28640,
      meshes: 8,
      textures: 3,
      hasNormals: true,
      dimensionsLabel: '60.6 × 45.2 × 21.7 mm',
      sizeBytes: 1843200,
      sha256Hash: airpodsPassportHash,
      engine: 'TRUSTMARK Browser Engine',
    },
    aiExplanationEn:
      'This AirPods Pro (2nd Gen) passed 3D reference tolerance checks and matched serial AP-IND-2026-9901. The lid hinge, LED diffuser, and USB-C cutout match genuine CAD proportions. Safe to buy or resell with its Digital Passport.',
    aiExplanationTa:
      'Indha AirPods Pro (2nd Gen) 3D CAD check-la pass aagiduchu. Serial AP-IND-2026-9901 genuine registry-la match aagudhu. Hinge, LED dot, USB-C cutout ellam original maariye irukku. Safe-aa vaangalaam.',
    createdAt: new Date(now - 1000 * 60 * 35).toISOString(),
  };

  const airpodsPassport: DigitalPassportRecord = {
    id: 'pp-seed-airpods-01',
    passportHash: airpodsPassportHash,
    verificationLogId: airpodsReport.id,
    productName: 'Apple AirPods Pro (2nd Gen)',
    serialNumber: 'AP-IND-2026-9901',
    ownerName: 'TRUSTMARK Verified Owner',
    issuedAt: new Date(now - 1000 * 60 * 34).toISOString(),
    isActive: true,
    verificationLog: airpodsReport,
  };
  airpodsReport.passports = [airpodsPassport];

  const certReport: VerificationLogDetail = {
    id: 'tm-seed-cert-02',
    type: 'CERTIFICATE',
    inputName: 'Course_Completion_Certificate_Sample.jpg',
    trustScore: 54,
    status: 'SUSPICIOUS',
    findingsJson: [
      'ELA analysis flagged elevated compression error cluster around the holder name banner.',
      'Software metadata indicates potential export from a design editor (non-camera source).',
      'SHA-256 hash did not match any pre-seeded issued certificate code in local registry.',
      'Privacy Shield blurred contact footer regions before rendering this preview.',
    ],
    elaHeatmapBase64: createSeedHeatmapDataUrl() || null,
    metadataJson: {
      format: 'JPEG',
      elaTamperScore: 62,
      tamperDetected: true,
      privacyMaskApplied: true,
      editingToolsDetected: ['Canva / Editor Signature (Simulated Sample)'],
      sha256Hash: '3b90e41f8c2a6d5e10b7c4a98f1d2e3c4b5a6f7e8d9c0b1a2f3e4d5c6b7a8901',
      engine: 'TRUSTMARK Browser ELA Engine',
    },
    aiExplanationEn:
      'Error Level Analysis found a bright compression mismatch over the name area, which often happens when text is replaced and re-saved. Double-check this certificate directly with the issuing organization before accepting it.',
    aiExplanationTa:
      'Indha certificate-la name irukura edathula bright ELA color patch theriyudhu — text edit panni re-save panna ipdi varum. Accept panradhuku munnadi issuer-kitta direct-aa confirm pannunga.',
    createdAt: new Date(now - 1000 * 60 * 60 * 4).toISOString(),
  };

  const linkReport: VerificationLogDetail = {
    id: 'tm-seed-link-03',
    type: 'LINK',
    inputName: 'http://apple-mega-sale.xyz/airpods-pro-90off-clone',
    trustScore: 18,
    status: 'HIGH_RISK',
    findingsJson: [
      'Unsecured HTTP connection — missing HTTPS encryption puts payment details at risk.',
      'Suspicious high-risk TLD (.xyz) combined with brand impersonation keyword "apple".',
      'Unrealistic 90% discount vs ₹24,900 MRP strongly indicates a counterfeit clone offer.',
      'Seller is not listed among authorized marketplace storefronts.',
    ],
    elaHeatmapBase64: null,
    metadataJson: {
      domain: 'apple-mega-sale.xyz',
      isHttps: false,
      isTrustedDomain: false,
      discountPercent: 90,
      listedPriceInr: 2499,
      mrpInr: 24900,
      sellerName: 'MegaSale Unverified Store',
      engine: 'TRUSTMARK Browser Risk Engine',
    },
    aiExplanationEn:
      'High scam risk: this site lacks HTTPS, uses a suspicious .xyz domain pretending to be Apple, and offers AirPods Pro at 90% off MRP. Do not enter payment info or UPI details here.',
    aiExplanationTa:
      'Periya scam risk: indha site-la HTTPS security illa, .xyz domain-la Apple pera use pannirukanga, 90% discount kudukkuranga. Indha link-la payment or UPI details kudukkaadheenga.',
    createdAt: new Date(now - 1000 * 60 * 60 * 14).toISOString(),
  };

  return {
    reports: [airpodsReport, certReport, linkReport],
    passports: [airpodsPassport],
  };
}

let dbPromise: Promise<IDBDatabase | null> | null = null;
let memoryReports: VerificationLogDetail[] = [];
let memoryPassports: DigitalPassportRecord[] = [];
let seedInitialized = false;

function readFallback<T>(key: string, fallback: T[]): T[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as T[];
    return Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function writeFallback<T>(key: string, items: T[]): void {
  try {
    localStorage.setItem(key, JSON.stringify(items));
  } catch {
    // Ignore quota limits in restricted/private mode; memory copy remains valid.
  }
}

function openDatabase(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_REPORTS)) {
          const reportStore = db.createObjectStore(STORE_REPORTS, { keyPath: 'id' });
          reportStore.createIndex('createdAt', 'createdAt', { unique: false });
          reportStore.createIndex('type', 'type', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_PASSPORTS)) {
          const passportStore = db.createObjectStore(STORE_PASSPORTS, { keyPath: 'passportHash' });
          passportStore.createIndex('issuedAt', 'issuedAt', { unique: false });
        }
      };

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });

  return dbPromise;
}

function idbGetAll<T>(db: IDBDatabase, storeName: string): Promise<T[]> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.getAll();
    req.onsuccess = () => resolve((req.result as T[]) ?? []);
    req.onerror = () => reject(req.error);
  });
}

function idbGet<T>(db: IDBDatabase, storeName: string, key: string): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

function idbPut<T>(db: IDBDatabase, storeName: string, value: T): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    store.put(value);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function idbClear(db: IDBDatabase, storeName: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    store.clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function ensureLocalDbSeeded(): Promise<void> {
  if (seedInitialized) return;
  const db = await openDatabase();

  if (db) {
    try {
      const existing = await idbGetAll<VerificationLogDetail>(db, STORE_REPORTS);
      if (existing.length === 0) {
        const seed = buildSeedRecords();
        for (const r of seed.reports) {
          await idbPut(db, STORE_REPORTS, r);
        }
        for (const p of seed.passports) {
          await idbPut(db, STORE_PASSPORTS, p);
        }
      }
      seedInitialized = true;
      return;
    } catch {
      // Fall through to memory/localStorage fallback.
    }
  }

  memoryReports = readFallback<VerificationLogDetail>(FALLBACK_REPORTS_KEY, []);
  memoryPassports = readFallback<DigitalPassportRecord>(FALLBACK_PASSPORTS_KEY, []);
  if (memoryReports.length === 0) {
    const seed = buildSeedRecords();
    memoryReports = seed.reports;
    memoryPassports = seed.passports;
    writeFallback(FALLBACK_REPORTS_KEY, memoryReports);
    writeFallback(FALLBACK_PASSPORTS_KEY, memoryPassports);
  }
  seedInitialized = true;
}

export async function dbSaveReport(report: VerificationLogDetail): Promise<void> {
  await ensureLocalDbSeeded();
  const db = await openDatabase();
  if (db) {
    try {
      await idbPut(db, STORE_REPORTS, report);
      return;
    } catch {
      // Fallback below
    }
  }
  memoryReports = [report, ...memoryReports.filter((r) => r.id !== report.id)];
  writeFallback(FALLBACK_REPORTS_KEY, memoryReports);
}

export async function dbListReports(limit = 50): Promise<VerificationLogDetail[]> {
  await ensureLocalDbSeeded();
  const db = await openDatabase();
  let items: VerificationLogDetail[] = [];
  if (db) {
    try {
      items = await idbGetAll<VerificationLogDetail>(db, STORE_REPORTS);
    } catch {
      items = memoryReports;
    }
  } else {
    items = memoryReports;
  }
  return items
    .slice()
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .slice(0, limit);
}

export async function dbGetReport(id: string): Promise<VerificationLogDetail | null> {
  await ensureLocalDbSeeded();
  if (id === 'demo' || id === 'latest') {
    const all = await dbListReports(1);
    return all[0] ?? null;
  }

  const db = await openDatabase();
  if (db) {
    try {
      const found = await idbGet<VerificationLogDetail>(db, STORE_REPORTS, id);
      if (found) return found;
    } catch {
      // Fallback below
    }
  }
  return memoryReports.find((r) => r.id === id) ?? null;
}

export async function dbSavePassport(passport: DigitalPassportRecord): Promise<void> {
  await ensureLocalDbSeeded();
  const db = await openDatabase();
  if (db) {
    try {
      await idbPut(db, STORE_PASSPORTS, passport);
      return;
    } catch {
      // Fallback below
    }
  }
  memoryPassports = [
    passport,
    ...memoryPassports.filter((p) => p.passportHash !== passport.passportHash),
  ];
  writeFallback(FALLBACK_PASSPORTS_KEY, memoryPassports);
}

export async function dbListPassports(): Promise<DigitalPassportRecord[]> {
  await ensureLocalDbSeeded();
  const db = await openDatabase();
  let items: DigitalPassportRecord[] = [];
  if (db) {
    try {
      items = await idbGetAll<DigitalPassportRecord>(db, STORE_PASSPORTS);
    } catch {
      items = memoryPassports;
    }
  } else {
    items = memoryPassports;
  }
  return items.slice().sort((a, b) => Date.parse(b.issuedAt) - Date.parse(a.issuedAt));
}

export async function dbGetPassport(hash: string): Promise<DigitalPassportRecord | null> {
  await ensureLocalDbSeeded();
  if (hash === 'demo' || hash === 'demo-hash' || hash === 'latest') {
    const all = await dbListPassports();
    return all[0] ?? null;
  }

  const db = await openDatabase();
  if (db) {
    try {
      const found = await idbGet<DigitalPassportRecord>(db, STORE_PASSPORTS, hash);
      if (found) return found;
    } catch {
      // Fallback below
    }
  }
  return memoryPassports.find((p) => p.passportHash === hash) ?? null;
}

export async function dbClearAndReseed(): Promise<void> {
  const db = await openDatabase();
  if (db) {
    try {
      await idbClear(db, STORE_REPORTS);
      await idbClear(db, STORE_PASSPORTS);
    } catch {
      // Ignore and reset fallback below
    }
  }
  memoryReports = [];
  memoryPassports = [];
  writeFallback(FALLBACK_REPORTS_KEY, []);
  writeFallback(FALLBACK_PASSPORTS_KEY, []);
  seedInitialized = false;
  await ensureLocalDbSeeded();
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('trustmark-db-updated'));
  }
}

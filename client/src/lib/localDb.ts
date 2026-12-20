import type {
  DashboardStats,
  DigitalPassportRecord,
  TrustedCertificateRecord,
  TrustedProductRecord,
  VerificationLogRecord,
} from '../services/api';

const DB_NAME = 'trustmark_ai_v2';
const DB_VERSION = 1;
const STORE_REPORTS = 'reports';
const STORE_PASSPORTS = 'passports';
const FALLBACK_REPORTS_KEY = 'trustmark_v2_reports';
const FALLBACK_PASSPORTS_KEY = 'trustmark_v2_passports';

export const SEEDED_PRODUCTS: TrustedProductRecord[] = [
  {
    id: 'prod-ap-pro2',
    sku: 'SKU-AP-PRO2-2026',
    name: 'Apple AirPods Pro 2',
    brand: 'Apple',
    category: 'Audio & Wearables',
    serialPrefix: 'AP-IND-',
    qrSignature: 'TM-QR-AP2-9901',
    referenceImageUrl: null,
    referenceHash: '9f8e7d6c5b4a3928172635445566778899aabbccddeeff001122334455667788',
    mrp: 24900,
    specs: {
      modelType: 'airpods',
      sampleSerial: 'AP-IND-2026-9901',
      modelNumber: 'MTJV3HN/A',
      connector: 'USB-C MagSafe Case',
    },
    createdAt: '2026-01-10T09:00:00.000Z',
  },
  {
    id: 'prod-nk-af1',
    sku: 'SKU-NK-AF1-2026',
    name: 'Nike Air Force 1',
    brand: 'Nike',
    category: 'Footwear',
    serialPrefix: 'NK-AF1-',
    qrSignature: 'TM-QR-AF1-4421',
    referenceImageUrl: null,
    referenceHash: '8e7d6c5b4a3928172635445566778899aabbccddeeff00112233445566778899',
    mrp: 7495,
    specs: {
      modelType: 'sneaker',
      sampleSerial: 'NK-AF1-2026-4421',
      styleCode: 'CW2288-111',
    },
    createdAt: '2026-01-12T09:00:00.000Z',
  },
  {
    id: 'prod-aw-ult2',
    sku: 'SKU-AW-ULT2-2026',
    name: 'Apple Watch Ultra 2',
    brand: 'Apple',
    category: 'Smartwatches',
    serialPrefix: 'AW-ULT-',
    qrSignature: 'TM-QR-AWU2-7782',
    referenceImageUrl: null,
    referenceHash: '7d6c5b4a3928172635445566778899aabbccddeeff00112233445566778899aa',
    mrp: 89900,
    specs: {
      modelType: 'smartwatch',
      sampleSerial: 'AW-ULT-2026-7782',
      caseSize: '49mm Natural Titanium',
    },
    createdAt: '2026-01-15T09:00:00.000Z',
  },
  {
    id: 'prod-sn-xm5',
    sku: 'SKU-SN-XM5-2026',
    name: 'Sony WH-1000XM5',
    brand: 'Sony',
    category: 'Audio & Wearables',
    serialPrefix: 'SN-XM5-',
    qrSignature: 'TM-QR-XM5-3318',
    referenceImageUrl: null,
    referenceHash: '6c5b4a3928172635445566778899aabbccddeeff00112233445566778899aabb',
    mrp: 29990,
    specs: {
      modelType: 'shield',
      sampleSerial: 'SN-XM5-2026-3318',
      driver: '30mm Carbon Fiber Composite',
    },
    createdAt: '2026-01-18T09:00:00.000Z',
  },
];

export const SEEDED_CERTIFICATES: TrustedCertificateRecord[] = [
  {
    id: 'cert-rec-1001',
    certNumber: 'TM-CERT-2026-1001',
    qrHash: '3a1f7c8e9b2d4e5f60718293a4b5c6d7e8f90123456789abcdef0123456789ab',
    holderName: 'Arjun Karthik',
    issuerName: 'Trustmark Verification Academy',
    courseOrTitle: 'Certified Digital Forensics & Anti-Counterfeit Specialist',
    issueDate: '2026-08-15',
    expiryDate: '2028-08-15',
    status: 'ACTIVE',
    sha256Hash: '1f2e3d4c5b6a79880716253445566778899aabbccddeeff0011223344556677',
    createdAt: '2026-08-15T10:00:00.000Z',
  },
  {
    id: 'cert-rec-1002',
    certNumber: 'TM-CERT-2026-1002',
    qrHash: '4b2e8d9f0c3a5f6e718293a4b5c6d7e8f90123456789abcdef0123456789abcd',
    holderName: 'Priya Sundaram',
    issuerName: 'Indian Institute of Supply Chain Integrity',
    courseOrTitle: 'Enterprise Product Authenticity & Supply Chain Auditing',
    issueDate: '2026-10-02',
    expiryDate: '2029-10-02',
    status: 'ACTIVE',
    sha256Hash: '2a3b4c5d6e7f8091a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d5e6f70819',
    createdAt: '2026-10-02T10:00:00.000Z',
  },
  {
    id: 'cert-rec-1003',
    certNumber: 'TM-CERT-2026-1003',
    qrHash: '5c3f9e0a1d4b607f8293a4b5c6d7e8f90123456789abcdef0123456789abcdef',
    holderName: 'Karthik Raja',
    issuerName: 'Anna University AI Forensics Lab',
    courseOrTitle: 'Applied Computer Vision & Document Tamper Analysis',
    issueDate: '2026-06-20',
    expiryDate: null,
    status: 'ACTIVE',
    sha256Hash: '3b4c5d6e7f8091a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d5e6f708192a',
    createdAt: '2026-06-20T10:00:00.000Z',
  },
  {
    id: 'cert-rec-0891',
    certNumber: 'TM-CERT-2024-0891',
    qrHash: '6d40af1b2e5c718093a4b5c6d7e8f90123456789abcdef0123456789abcdef01',
    holderName: 'Vikram Subramanian',
    issuerName: 'National Skill Certification Board',
    courseOrTitle: 'Industrial Quality & Barcode Compliance Intern',
    issueDate: '2024-01-10',
    expiryDate: '2025-12-31',
    status: 'EXPIRED',
    sha256Hash: '4c5d6e7f8091a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d5e6f708192a3b',
    createdAt: '2024-01-10T10:00:00.000Z',
  },
  {
    id: 'cert-rec-0404',
    certNumber: 'TM-CERT-2025-0404',
    qrHash: '7e51b02c3f6d8291a4b5c6d7e8f90123456789abcdef0123456789abcdef0123',
    holderName: 'Rohan Mehta',
    issuerName: 'Global Tech Verification Institute',
    courseOrTitle: 'Full-Stack Security Engineering Fellowship',
    issueDate: '2025-04-04',
    expiryDate: '2027-04-04',
    status: 'REVOKED',
    sha256Hash: '5d6e7f8091a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d5e6f708192a3b4c',
    createdAt: '2025-04-04T10:00:00.000Z',
  },
];

function buildInitialReports(): VerificationLogRecord[] {
  const now = Date.now();
  return [
    {
      id: 'seed-log-verified',
      type: 'PRODUCT',
      inputName: 'Apple AirPods Pro 2 (AP-IND-2026-9901)',
      inputHash: 'a94a8fe5ccb19ba61c4c0873d391e987982fbbd3e1c9d0a1f2e3d4c5b6a79801',
      trustScore: 95,
      status: 'VERIFIED',
      tamperScore: 9.2,
      qrValid: true,
      matchedRecordId: 'prod-ap-pro2',
      findings: [
        {
          label: 'Database Serial Match',
          status: 'pass',
          detail: 'Serial AP-IND-2026-9901 matches trusted Apple prefix AP-IND-.',
        },
        {
          label: 'ELA Compression Analysis',
          status: 'pass',
          detail: 'Low global compression error (9.2/100) with zero spliced label regions.',
        },
      ],
      reasons: ['Serial prefix and SKU match the official Apple catalog record.'],
      suggestions: ['Keep your Digital Trust Passport QR code for future resale proof.'],
      explanationEn:
        'Verified & Authentic (95%): Apple AirPods Pro 2 passed serial prefix matching and low-variance ELA analysis.',
      explanationTa:
        'Nalla result! Apple AirPods Pro 2 verified (95%). Serial AP-IND-2026-9901 official record-oda match aagudhu.',
      elaHeatmapBase64: null,
      previewBase64: null,
      metadataJson: { isSample: true, brand: 'Apple', serialNumber: 'AP-IND-2026-9901' },
      createdAt: new Date(now - 1000 * 60 * 60 * 24).toISOString(),
    },
    {
      id: 'seed-log-revoked',
      type: 'QR_SERIAL',
      inputName: 'TM-CERT-2025-0404 — Rohan Mehta',
      inputHash: 'c0535e4be2b79ffd93291305436bf889314e4a3faec05ecffcbb7df31ad9e51a',
      trustScore: 15,
      status: 'HIGH_RISK',
      tamperScore: 0,
      qrValid: false,
      matchedRecordId: 'cert-rec-0404',
      findings: [
        {
          label: 'Issuer Registry Status',
          status: 'fail',
          detail: 'Certificate TM-CERT-2025-0404 is marked REVOKED by Global Tech Verification Institute.',
        },
      ],
      reasons: ['Certificate TM-CERT-2025-0404 has been officially revoked.'],
      suggestions: ['Do NOT accept this credential; contact the issuer directly.'],
      explanationEn:
        'High Risk (15%): Certificate TM-CERT-2025-0404 is officially REVOKED in the issuer registry.',
      explanationTa:
        'Echarikkai! Indha certificate TM-CERT-2025-0404 REVOKE pannappattadhu (15%). Accept pannadheenga.',
      elaHeatmapBase64: null,
      previewBase64: null,
      metadataJson: { isSample: true, certNumber: 'TM-CERT-2025-0404', certificateStatus: 'REVOKED' },
      createdAt: new Date(now - 1000 * 60 * 60 * 8).toISOString(),
    },
  ];
}

function buildInitialPassports(): DigitalPassportRecord[] {
  return [
    {
      id: 'pp-seed-airpods',
      passportHash: 'e68a463693298ea5c0b9f4e2a1d3c5b7e9f0123456789abcdef0123456789abc',
      reportId: 'seed-log-verified',
      itemName: 'Apple AirPods Pro 2',
      brandOrIssuer: 'Apple',
      trustScore: 95,
      verifiedAt: new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString(),
    },
  ];
}

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_REPORTS)) {
          const store = db.createObjectStore(STORE_REPORTS, { keyPath: 'id' });
          store.createIndex('createdAt', 'createdAt', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_PASSPORTS)) {
          db.createObjectStore(STORE_PASSPORTS, { keyPath: 'passportHash' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

function readFallback<T>(key: string): T[] {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T[]) : [];
  } catch {
    return [];
  }
}

function writeFallback<T>(key: string, items: T[]): void {
  try {
    localStorage.setItem(key, JSON.stringify(items.slice(0, 25)));
  } catch {
    // Ignore storage quota errors (e.g., large base64 images)
  }
}

function notifyDbUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('trustmark-db-updated'));
  }
}

async function ensureSeeded(db: IDBDatabase): Promise<void> {
  const count = await new Promise<number>((resolve) => {
    const tx = db.transaction(STORE_REPORTS, 'readonly');
    const req = tx.objectStore(STORE_REPORTS).count();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(0);
  });

  if (count === 0) {
    const reports = buildInitialReports();
    const passports = buildInitialPassports();
    await new Promise<void>((resolve) => {
      const tx = db.transaction([STORE_REPORTS, STORE_PASSPORTS], 'readwrite');
      const rStore = tx.objectStore(STORE_REPORTS);
      const pStore = tx.objectStore(STORE_PASSPORTS);
      reports.forEach((r) => rStore.put(r));
      passports.forEach((p) => pStore.put(p));
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  }
}

export async function saveLocalReport(report: VerificationLogRecord): Promise<VerificationLogRecord> {
  const db = await openDb();
  if (db) {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_REPORTS, 'readwrite');
      tx.objectStore(STORE_REPORTS).put(report);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } else {
    const list = readFallback<VerificationLogRecord>(FALLBACK_REPORTS_KEY).filter(
      (r) => r.id !== report.id,
    );
    writeFallback(FALLBACK_REPORTS_KEY, [report, ...list]);
  }
  notifyDbUpdated();
  return report;
}

export async function listLocalReports(params?: {
  type?: string;
  search?: string;
}): Promise<VerificationLogRecord[]> {
  let reports: VerificationLogRecord[] = [];
  const db = await openDb();
  if (db) {
    await ensureSeeded(db);
    reports = await new Promise<VerificationLogRecord[]>((resolve) => {
      const tx = db.transaction(STORE_REPORTS, 'readonly');
      const req = tx.objectStore(STORE_REPORTS).getAll();
      req.onsuccess = () => resolve((req.result as VerificationLogRecord[]) ?? []);
      req.onerror = () => resolve([]);
    });
  } else {
    reports = readFallback<VerificationLogRecord>(FALLBACK_REPORTS_KEY);
    if (reports.length === 0) {
      reports = buildInitialReports();
      writeFallback(FALLBACK_REPORTS_KEY, reports);
    }
  }

  reports.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

  const filterType = params?.type?.toUpperCase().trim();
  const q = params?.search?.toLowerCase().trim();

  return reports
    .filter((r) => (!filterType || filterType === 'ALL' ? true : r.type === filterType))
    .filter((r) =>
      !q
        ? true
        : r.inputName.toLowerCase().includes(q) ||
          r.id.toLowerCase().includes(q) ||
          r.status.toLowerCase().includes(q) ||
          (r.inputHash || '').toLowerCase().includes(q),
    )
    .slice(0, 30);
}

export async function getLocalReport(id: string): Promise<VerificationLogRecord | null> {
  const cleanId = (id || '').trim();
  if (!cleanId) return null;

  if (cleanId === 'latest' || cleanId === 'demo') {
    const all = await listLocalReports();
    return all[0] ?? null;
  }

  const db = await openDb();
  if (db) {
    await ensureSeeded(db);
    const found = await new Promise<VerificationLogRecord | null>((resolve) => {
      const tx = db.transaction(STORE_REPORTS, 'readonly');
      const req = tx.objectStore(STORE_REPORTS).get(cleanId);
      req.onsuccess = () => resolve((req.result as VerificationLogRecord) ?? null);
      req.onerror = () => resolve(null);
    });
    if (found) {
      const passports = await listLocalPassports();
      return {
        ...found,
        passports: passports.filter((p) => p.reportId === found.id),
      };
    }
    return null;
  }

  const all = readFallback<VerificationLogRecord>(FALLBACK_REPORTS_KEY);
  return all.find((r) => r.id === cleanId) ?? null;
}

export async function saveLocalPassport(
  passport: DigitalPassportRecord,
): Promise<DigitalPassportRecord> {
  const db = await openDb();
  if (db) {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_PASSPORTS, 'readwrite');
      tx.objectStore(STORE_PASSPORTS).put(passport);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } else {
    const list = readFallback<DigitalPassportRecord>(FALLBACK_PASSPORTS_KEY).filter(
      (p) => p.passportHash !== passport.passportHash,
    );
    writeFallback(FALLBACK_PASSPORTS_KEY, [passport, ...list]);
  }
  notifyDbUpdated();
  return passport;
}

export async function listLocalPassports(): Promise<DigitalPassportRecord[]> {
  let list: DigitalPassportRecord[] = [];
  const db = await openDb();
  if (db) {
    await ensureSeeded(db);
    list = await new Promise<DigitalPassportRecord[]>((resolve) => {
      const tx = db.transaction(STORE_PASSPORTS, 'readonly');
      const req = tx.objectStore(STORE_PASSPORTS).getAll();
      req.onsuccess = () => resolve((req.result as DigitalPassportRecord[]) ?? []);
      req.onerror = () => resolve([]);
    });
  } else {
    list = readFallback<DigitalPassportRecord>(FALLBACK_PASSPORTS_KEY);
    if (list.length === 0) {
      list = buildInitialPassports();
      writeFallback(FALLBACK_PASSPORTS_KEY, list);
    }
  }
  list.sort((a, b) => Date.parse(b.verifiedAt) - Date.parse(a.verifiedAt));
  return list;
}

export async function getLocalPassport(hash: string): Promise<DigitalPassportRecord | null> {
  const list = await listLocalPassports();
  if (hash === 'latest' || hash === 'demo' || hash === 'demo-hash') {
    return list[0] ?? null;
  }
  return list.find((p) => p.passportHash === hash) ?? null;
}

export async function getLocalStats(): Promise<DashboardStats> {
  const [reports, passports] = await Promise.all([listLocalReports(), listLocalPassports()]);
  const totalScans = reports.length;
  const verifiedCount = reports.filter((r) => r.status === 'VERIFIED').length;
  const suspiciousCount = reports.filter((r) => r.status === 'SUSPICIOUS').length;
  const highRiskCount = reports.filter((r) => r.status === 'HIGH_RISK').length;
  const unableToVerifyCount = reports.filter((r) => r.status === 'UNABLE_TO_VERIFY').length;
  const tamperChecks = reports.filter((r) => r.type === 'CERTIFICATE').length;
  const avgTrustScore =
    totalScans > 0 ? Math.round(reports.reduce((acc, r) => acc + r.trustScore, 0) / totalScans) : 0;

  return {
    totalScans,
    verifiedCount,
    suspiciousCount,
    highRiskCount,
    unableToVerifyCount,
    tamperChecks,
    avgTrustScore,
    totalProducts: SEEDED_PRODUCTS.length,
    totalCertificates: SEEDED_CERTIFICATES.length,
    totalPassports: passports.length,
  };
}

export async function dbClearAndReseed(): Promise<void> {
  const db = await openDb();
  if (db) {
    await new Promise<void>((resolve) => {
      const tx = db.transaction([STORE_REPORTS, STORE_PASSPORTS], 'readwrite');
      tx.objectStore(STORE_REPORTS).clear();
      tx.objectStore(STORE_PASSPORTS).clear();
      const rStore = tx.objectStore(STORE_REPORTS);
      const pStore = tx.objectStore(STORE_PASSPORTS);
      buildInitialReports().forEach((r) => rStore.put(r));
      buildInitialPassports().forEach((p) => pStore.put(p));
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } else {
    writeFallback(FALLBACK_REPORTS_KEY, buildInitialReports());
    writeFallback(FALLBACK_PASSPORTS_KEY, buildInitialPassports());
  }
  notifyDbUpdated();
}

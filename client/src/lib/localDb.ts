import type {
  DashboardStats,
  DigitalPassportRecord,
  TrustedCertificateRecord,
  TrustedProductRecord,
  VerificationLogRecord,
} from '../services/api';

const DB_NAME = 'trustmark_ai_db';
const DB_VERSION = 3;

const STORE_PRODUCTS = 'trusted_products';
const STORE_CERTIFICATES = 'trusted_certificates';
const STORE_REPORTS = 'reports';
const STORE_PASSPORTS = 'passports';
const STORE_CUSTOM_REFS = 'custom_references';

const FALLBACK_REPORTS_KEY = 'trustmark_v3_reports';
const FALLBACK_PASSPORTS_KEY = 'trustmark_v3_passports';
const FALLBACK_CUSTOM_REFS_KEY = 'trustmark_v3_custom_refs';
const REPORTS_CLEARED_KEY = 'trustmark_reports_cleared';

export interface CustomReferenceRecord {
  id: string;
  name: string;
  brand: string;
  category: string;
  imageBase64: string;
  notes: string;
  createdAt: string;
}

export interface RichProductRecord extends TrustedProductRecord {
  asin?: string;
  flipkartPid?: string;
  officialDomain?: string;
  aliases?: string[];
}

export function normalizeToken(raw: string): string {
  return (raw || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

export const SEEDED_PRODUCTS: RichProductRecord[] = [
  {
    id: 'prod-ap-pro2',
    sku: 'SKU-AP-PRO2-2026',
    name: 'Apple AirPods Pro 2',
    brand: 'Apple',
    category: 'Audio & Wearables',
    serialPrefix: 'AP-IND-',
    qrSignature: 'TM-QR-AP2-9901',
    asin: 'B0CHWRXH8B',
    flipkartPid: 'ACCGH2345',
    officialDomain: 'apple.com',
    aliases: ['airpods pro', 'airpods pro 2nd gen', 'airpods pro 2nd generation', 'mtjv3hn'],
    referenceImageUrl: null,
    referenceHash: '9f8e7d6c5b4a3928172635445566778899aabbccddeeff001122334455667788',
    mrp: 24900,
    specs: { modelType: 'airpods', sampleSerial: 'AP-IND-2026-9901', modelNumber: 'MTJV3HN/A' },
    createdAt: '2026-01-10T09:00:00.000Z',
  },
  {
    id: 'prod-iphone-16-pro',
    sku: 'SKU-AP-IP16P-2026',
    name: 'Apple iPhone 16 Pro',
    brand: 'Apple',
    category: 'Smartphones',
    serialPrefix: 'IP16-IND-',
    qrSignature: 'TM-QR-IP16P-1601',
    asin: 'B0DGJ8Z5H3',
    flipkartPid: 'MOBH4DQFX9',
    officialDomain: 'apple.com',
    aliases: ['iphone 16 pro', 'iphone16pro', 'a3293'],
    referenceImageUrl: null,
    referenceHash: '1a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d5e6f708192a3b4c5d6e7f809',
    mrp: 119900,
    specs: { modelType: 'shield', sampleSerial: 'IP16-IND-2026-1601', storage: '128GB Natural Titanium' },
    createdAt: '2026-01-11T09:00:00.000Z',
  },
  {
    id: 'prod-iphone-15',
    sku: 'SKU-AP-IP15-2026',
    name: 'Apple iPhone 15',
    brand: 'Apple',
    category: 'Smartphones',
    serialPrefix: 'IP15-IND-',
    qrSignature: 'TM-QR-IP15-1501',
    asin: 'B0CHX1W1XY',
    flipkartPid: 'MOBGTAGPTB',
    officialDomain: 'apple.com',
    aliases: ['iphone 15', 'iphone15', 'mtp03hn'],
    referenceImageUrl: null,
    referenceHash: '2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d5e6f708192a3b4c5d6e7f8092',
    mrp: 69900,
    specs: { modelType: 'shield', sampleSerial: 'IP15-IND-2026-1501', storage: '128GB Black' },
    createdAt: '2026-01-11T12:00:00.000Z',
  },
  {
    id: 'prod-aw-ult2',
    sku: 'SKU-AW-ULT2-2026',
    name: 'Apple Watch Ultra 2',
    brand: 'Apple',
    category: 'Smartwatches',
    serialPrefix: 'AW-ULT-',
    qrSignature: 'TM-QR-AWU2-7782',
    asin: 'B0CHX6N9R2',
    flipkartPid: 'SMWGT7782U',
    officialDomain: 'apple.com',
    aliases: ['apple watch ultra 2', 'watch ultra 2', '49mm titanium'],
    referenceImageUrl: null,
    referenceHash: '7d6c5b4a3928172635445566778899aabbccddeeff00112233445566778899aa',
    mrp: 89900,
    specs: { modelType: 'smartwatch', sampleSerial: 'AW-ULT-2026-7782', caseSize: '49mm Natural Titanium' },
    createdAt: '2026-01-12T09:00:00.000Z',
  },
  {
    id: 'prod-macbook-air-m3',
    sku: 'SKU-AP-MBAM3-2026',
    name: 'Apple MacBook Air M3',
    brand: 'Apple',
    category: 'Laptops',
    serialPrefix: 'MBA-M3-',
    qrSignature: 'TM-QR-MBAM3-8801',
    asin: 'B0CX23V2ZK',
    flipkartPid: 'COMGZ8801M',
    officialDomain: 'apple.com',
    aliases: ['macbook air m3', 'macbook air 13'],
    referenceImageUrl: null,
    referenceHash: '3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d5e6f708192a3b4c5d6e7f8092a3b',
    mrp: 114900,
    specs: { modelType: 'shield', sampleSerial: 'MBA-M3-2026-8801', chip: 'Apple M3' },
    createdAt: '2026-01-12T15:00:00.000Z',
  },
  {
    id: 'prod-s24-ultra',
    sku: 'SKU-SS-S24U-2026',
    name: 'Samsung Galaxy S24 Ultra',
    brand: 'Samsung',
    category: 'Smartphones',
    serialPrefix: 'SM-S928-',
    qrSignature: 'TM-QR-S24U-2401',
    asin: 'B0CS5XW6TN',
    flipkartPid: 'MOBGX24ULT',
    officialDomain: 'samsung.com',
    aliases: ['galaxy s24 ultra', 's24 ultra', 'samsung s24'],
    referenceImageUrl: null,
    referenceHash: '4d5e6f708192a3b4c5d6e7f8091a2b3c4d5e6f708192a3b4c5d6e7f8092a3b4c',
    mrp: 129999,
    specs: { modelType: 'shield', sampleSerial: 'SM-S928-2026-2401', ram: '12GB / 256GB' },
    createdAt: '2026-01-13T09:00:00.000Z',
  },
  {
    id: 'prod-nk-af1',
    sku: 'SKU-NK-AF1-2026',
    name: 'Nike Air Force 1',
    brand: 'Nike',
    category: 'Footwear',
    serialPrefix: 'NK-AF1-',
    qrSignature: 'TM-QR-AF1-4421',
    asin: 'B07F8AF1CW',
    flipkartPid: 'SHOGZ4421N',
    officialDomain: 'nike.com',
    aliases: ['air force 1', 'af1', 'cw2288-111', 'nike air force'],
    referenceImageUrl: null,
    referenceHash: '8e7d6c5b4a3928172635445566778899aabbccddeeff00112233445566778899',
    mrp: 7495,
    specs: { modelType: 'sneaker', sampleSerial: 'NK-AF1-2026-4421', styleCode: 'CW2288-111' },
    createdAt: '2026-01-14T09:00:00.000Z',
  },
  {
    id: 'prod-ad-ub',
    sku: 'SKU-AD-UBL-2026',
    name: 'Adidas Ultraboost Light',
    brand: 'Adidas',
    category: 'Footwear',
    serialPrefix: 'AD-UBL-',
    qrSignature: 'TM-QR-UBL-5510',
    asin: 'B0BQX5510A',
    flipkartPid: 'SHOGY5510D',
    officialDomain: 'adidas.co.in',
    aliases: ['ultraboost', 'ultraboost light', 'adidas running'],
    referenceImageUrl: null,
    referenceHash: '5e6f708192a3b4c5d6e7f8091a2b3c4d5e6f708192a3b4c5d6e7f8092a3b4c5d',
    mrp: 18999,
    specs: { modelType: 'sneaker', sampleSerial: 'AD-UBL-2026-5510', style: 'HQ6351' },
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
    asin: 'B09XS7JWHH',
    flipkartPid: 'ACCGH3318S',
    officialDomain: 'sony.co.in',
    aliases: ['wh-1000xm5', 'wh1000xm5', 'sony xm5', 'sony headphones'],
    referenceImageUrl: null,
    referenceHash: '6c5b4a3928172635445566778899aabbccddeeff00112233445566778899aabb',
    mrp: 29990,
    specs: { modelType: 'shield', sampleSerial: 'SN-XM5-2026-3318', driver: '30mm Carbon Fiber' },
    createdAt: '2026-01-16T09:00:00.000Z',
  },
  {
    id: 'prod-boat-141',
    sku: 'SKU-BT-AD141-2026',
    name: 'boAt Airdopes 141',
    brand: 'boAt',
    category: 'Audio & Wearables',
    serialPrefix: 'BT-141-',
    qrSignature: 'TM-QR-BT141-1410',
    asin: 'B09N3ZNHTY',
    flipkartPid: 'ACCG9141BT',
    officialDomain: 'boat-lifestyle.com',
    aliases: ['airdopes 141', 'boat airdopes', 'airdopes'],
    referenceImageUrl: null,
    referenceHash: '6f708192a3b4c5d6e7f8091a2b3c4d5e6f708192a3b4c5d6e7f8092a3b4c5d6e',
    mrp: 4490,
    specs: { modelType: 'airpods', sampleSerial: 'BT-141-2026-1410', playback: '42H' },
    createdAt: '2026-01-17T09:00:00.000Z',
  },
  {
    id: 'prod-jbl-flip6',
    sku: 'SKU-JBL-FL6-2026',
    name: 'JBL Flip 6',
    brand: 'JBL',
    category: 'Audio & Wearables',
    serialPrefix: 'JBL-FL6-',
    qrSignature: 'TM-QR-FL6-6601',
    asin: 'B09GJVTRNZ',
    flipkartPid: 'ACCGJ6601B',
    officialDomain: 'jbl.com',
    aliases: ['jbl flip 6', 'flip 6', 'jbl speaker'],
    referenceImageUrl: null,
    referenceHash: '708192a3b4c5d6e7f8091a2b3c4d5e6f708192a3b4c5d6e7f8092a3b4c5d6e7f',
    mrp: 13999,
    specs: { modelType: 'shield', sampleSerial: 'JBL-FL6-2026-6601', rating: 'IP67' },
    createdAt: '2026-01-18T09:00:00.000Z',
  },
  {
    id: 'prod-casio-2100',
    sku: 'SKU-CS-GA2100-2026',
    name: 'Casio G-Shock GA-2100',
    brand: 'Casio',
    category: 'Smartwatches',
    serialPrefix: 'CS-2100-',
    qrSignature: 'TM-QR-GA21-2100',
    asin: 'B07V4F5G8K',
    flipkartPid: 'WATF2100GS',
    officialDomain: 'casio.com',
    aliases: ['g-shock', 'ga-2100', 'casioak', 'gshock'],
    referenceImageUrl: null,
    referenceHash: '8192a3b4c5d6e7f8091a2b3c4d5e6f708192a3b4c5d6e7f8092a3b4c5d6e7f80',
    mrp: 9195,
    specs: { modelType: 'smartwatch', sampleSerial: 'CS-2100-2026-2100', case: 'Carbon Core Guard' },
    createdAt: '2026-01-19T09:00:00.000Z',
  },
  {
    id: 'prod-dyson-airwrap',
    sku: 'SKU-DY-AW-2026',
    name: 'Dyson Airwrap Multi-Styler',
    brand: 'Dyson',
    category: 'Personal Care',
    serialPrefix: 'DY-AW-',
    qrSignature: 'TM-QR-DYAW-9001',
    asin: 'B0B5N9001D',
    flipkartPid: 'HSYGZ9001D',
    officialDomain: 'dyson.in',
    aliases: ['dyson airwrap', 'airwrap complete', 'multi styler'],
    referenceImageUrl: null,
    referenceHash: '92a3b4c5d6e7f8091a2b3c4d5e6f708192a3b4c5d6e7f8092a3b4c5d6e7f8091',
    mrp: 49900,
    specs: { modelType: 'shield', sampleSerial: 'DY-AW-2026-9001', wattage: '1300W' },
    createdAt: '2026-01-20T09:00:00.000Z',
  },
  {
    id: 'prod-oneplus-12',
    sku: 'SKU-OP-12-2026',
    name: 'OnePlus 12',
    brand: 'OnePlus',
    category: 'Smartphones',
    serialPrefix: 'OP-12-',
    qrSignature: 'TM-QR-OP12-1201',
    asin: 'B0CQYNM3ZF',
    flipkartPid: 'MOBGX12OPX',
    officialDomain: 'oneplus.in',
    aliases: ['oneplus 12', 'op12', 'cph2573'],
    referenceImageUrl: null,
    referenceHash: 'a3b4c5d6e7f8091a2b3c4d5e6f708192a3b4c5d6e7f8092a3b4c5d6e7f8092a3',
    mrp: 64999,
    specs: { modelType: 'shield', sampleSerial: 'OP-12-2026-1201', chip: 'Snapdragon 8 Gen 3' },
    createdAt: '2026-01-21T09:00:00.000Z',
  },
  {
    id: 'prod-puma-nitro',
    sku: 'SKU-PM-VN3-2026',
    name: 'Puma Velocity Nitro 3',
    brand: 'Puma',
    category: 'Footwear',
    serialPrefix: 'PM-VN3-',
    qrSignature: 'TM-QR-PMV3-3302',
    asin: 'B0CQV3302P',
    flipkartPid: 'SHOHP3302N',
    officialDomain: 'puma.com',
    aliases: ['velocity nitro 3', 'puma nitro'],
    referenceImageUrl: null,
    referenceHash: 'b4c5d6e7f8091a2b3c4d5e6f708192a3b4c5d6e7f8092a3b4c5d6e7f8092a3b4',
    mrp: 12999,
    specs: { modelType: 'sneaker', sampleSerial: 'PM-VN3-2026-3302', foam: 'NITRO' },
    createdAt: '2026-01-22T09:00:00.000Z',
  },
  {
    id: 'prod-canon-r50',
    sku: 'SKU-CN-R50-2026',
    name: 'Canon EOS R50',
    brand: 'Canon',
    category: 'Cameras',
    serialPrefix: 'CN-R50-',
    qrSignature: 'TM-QR-R50-5050',
    asin: 'B0BTT5050C',
    flipkartPid: 'CAMGZ5050C',
    officialDomain: 'in.canon',
    aliases: ['eos r50', 'canon r50', 'mirrorless r50'],
    referenceImageUrl: null,
    referenceHash: 'c5d6e7f8091a2b3c4d5e6f708192a3b4c5d6e7f8092a3b4c5d6e7f8092a3b4c5',
    mrp: 75995,
    specs: { modelType: 'shield', sampleSerial: 'CN-R50-2026-5050', sensor: '24.2MP APS-C' },
    createdAt: '2026-01-23T09:00:00.000Z',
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
    id: 'cert-rec-1004',
    certNumber: 'NPTEL-2026-CS-4412',
    qrHash: '6d40af1b2e5c718093a4b5c6d7e8f90123456789abcdef0123456789abcde001',
    holderName: 'Divya Krishnan',
    issuerName: 'IIT Madras — NPTEL',
    courseOrTitle: 'Deep Learning for Computer Vision (Elite + Gold)',
    issueDate: '2026-05-12',
    expiryDate: null,
    status: 'ACTIVE',
    sha256Hash: '8a9b0c1d2e3f4051627384950617283940516273849506172839405162738495',
    createdAt: '2026-05-12T10:00:00.000Z',
  },
  {
    id: 'cert-rec-1005',
    certNumber: 'AU-DEG-2026-7821',
    qrHash: '7e51b02c3f6d8291a4b5c6d7e8f90123456789abcdef0123456789abcde002',
    holderName: 'Santhosh Kumar',
    issuerName: 'Anna University, Chennai',
    courseOrTitle: 'B.E. Computer Science and Engineering',
    issueDate: '2026-04-30',
    expiryDate: null,
    status: 'ACTIVE',
    sha256Hash: '9b0c1d2e3f405162738495061728394051627384950617283940516273849506',
    createdAt: '2026-04-30T10:00:00.000Z',
  },
  {
    id: 'cert-rec-1006',
    certNumber: 'DL-GOV-2026-9920',
    qrHash: '8f62c13d407e93a2b5c6d7e8f90123456789abcdef0123456789abcde003',
    holderName: 'Meena Lakshmi',
    issuerName: 'DigiLocker National Credential Registry',
    courseOrTitle: 'Digital Identity & Cyber Hygiene Certification',
    issueDate: '2026-03-18',
    expiryDate: '2029-03-18',
    status: 'ACTIVE',
    sha256Hash: '0c1d2e3f40516273849506172839405162738495061728394051627384950617',
    createdAt: '2026-03-18T10:00:00.000Z',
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
  {
    id: 'cert-rec-0999',
    certNumber: 'FAKE-UNI-2025-0999',
    qrHash: '9f01b22c3f6d8291a4b5c6d7e8f90123456789abcdef0123456789abcdef0999',
    holderName: 'Revoked Demo Holder',
    issuerName: 'Unverified Online Academy',
    courseOrTitle: 'Software Engineering Diploma (Revoked)',
    issueDate: '2025-01-01',
    expiryDate: '2026-01-01',
    status: 'REVOKED',
    sha256Hash: '6e7f8091a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d5e6f708192a3b4c5d',
    createdAt: '2025-01-01T10:00:00.000Z',
  },
];

/* ---------------------- In-Memory LRU Read Cache (<5ms) ------------------- */
class LruCache<V> {
  private map = new Map<string, V>();
  constructor(private maxEntries = 80) {}

  get(key: string): V | undefined {
    const val = this.map.get(key);
    if (val !== undefined) {
      this.map.delete(key);
      this.map.set(key, val);
    }
    return val;
  }

  set(key: string, val: V): void {
    if (this.map.has(key)) this.map.delete(key);
    this.map.set(key, val);
    if (this.map.size > this.maxEntries) {
      const oldest = this.map.keys().next().value;
      if (oldest !== undefined) this.map.delete(oldest);
    }
  }

  delete(key: string): void {
    this.map.delete(key);
  }

  clear(): void {
    this.map.clear();
  }
}

const reportCache = new LruCache<VerificationLogRecord>(60);
const passportCache = new LruCache<DigitalPassportRecord>(40);
let productsCache: RichProductRecord[] | null = null;
let certsCache: TrustedCertificateRecord[] | null = null;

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
      tamperScore: 8,
      qrValid: true,
      matchedRecordId: 'prod-ap-pro2',
      findings: [
        {
          label: 'Database Serial Match',
          status: 'pass',
          detail: 'Serial AP-IND-2026-9901 matches trusted Apple prefix AP-IND-.',
        },
      ],
      reasons: ['Serial prefix and SKU match the official Apple catalog record.'],
      suggestions: ['Download the PDF verification report for warranty and resale proof.'],
      explanationEn: 'Verified & Authentic (95%): Apple AirPods Pro 2 matched official catalog.',
      explanationTa: 'Nalla result! Apple AirPods Pro 2 verified (95%).',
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
      trustScore: 10,
      status: 'HIGH_RISK',
      tamperScore: 0,
      qrValid: false,
      matchedRecordId: 'cert-rec-0404',
      findings: [
        {
          label: 'Issuer Registry Status',
          status: 'fail',
          detail: 'Certificate TM-CERT-2025-0404 is marked REVOKED.',
        },
      ],
      reasons: ['Certificate TM-CERT-2025-0404 has been officially revoked.'],
      suggestions: ['Do NOT accept this credential; contact the issuer directly.'],
      explanationEn: 'High Risk (10%): Certificate TM-CERT-2025-0404 is REVOKED.',
      explanationTa: 'Echarikkai! Indha certificate REVOKE pannappattadhu (10%).',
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

const IDB_TIMEOUT_MS = 1500;
let dbPromise: Promise<IDBDatabase | null> | null = null;
let seedPromise: Promise<void> | null = null;
let seedDone = false;
let memoryReports: VerificationLogRecord[] | null = null;
let memoryPassports: DigitalPassportRecord[] | null = null;
let memoryCustomRefs: CustomReferenceRecord[] | null = null;

function withTimeout<T>(promise: Promise<T>, fallback: T, ms = IDB_TIMEOUT_MS): Promise<T> {
  return new Promise((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(fallback);
      }
    }, ms);
    promise
      .then((value) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(value);
        }
      })
      .catch(() => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(fallback);
        }
      });
  });
}

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    let settled = false;
    const finish = (db: IDBDatabase | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(db);
    };

    const timer = setTimeout(() => {
      finish(null);
    }, IDB_TIMEOUT_MS);

    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;

        if (!db.objectStoreNames.contains(STORE_PRODUCTS)) {
          const ps = db.createObjectStore(STORE_PRODUCTS, { keyPath: 'id' });
          ps.createIndex('sku', 'sku', { unique: true });
          ps.createIndex('brand', 'brand', { unique: false });
          ps.createIndex('serialPrefix', 'serialPrefix', { unique: false });
          ps.createIndex('asin', 'asin', { unique: false });
          ps.createIndex('flipkartPid', 'flipkartPid', { unique: false });
        }

        if (!db.objectStoreNames.contains(STORE_CERTIFICATES)) {
          const cs = db.createObjectStore(STORE_CERTIFICATES, { keyPath: 'id' });
          cs.createIndex('certNumber', 'certNumber', { unique: true });
          cs.createIndex('qrHash', 'qrHash', { unique: true });
          cs.createIndex('sha256Hash', 'sha256Hash', { unique: false });
        }

        if (!db.objectStoreNames.contains(STORE_REPORTS)) {
          const rs = db.createObjectStore(STORE_REPORTS, { keyPath: 'id' });
          rs.createIndex('createdAt', 'createdAt', { unique: false });
          rs.createIndex('type', 'type', { unique: false });
          rs.createIndex('status', 'status', { unique: false });
          rs.createIndex('inputHash', 'inputHash', { unique: false });
        }

        if (!db.objectStoreNames.contains(STORE_PASSPORTS)) {
          const pps = db.createObjectStore(STORE_PASSPORTS, { keyPath: 'passportHash' });
          pps.createIndex('issuedAt', 'verifiedAt', { unique: false });
        }

        if (!db.objectStoreNames.contains(STORE_CUSTOM_REFS)) {
          const crs = db.createObjectStore(STORE_CUSTOM_REFS, { keyPath: 'id' });
          crs.createIndex('createdAt', 'createdAt', { unique: false });
        }
      };
      req.onsuccess = () => {
        if (settled) {
          req.result.close();
          return;
        }
        finish(req.result);
      };
      req.onerror = () => finish(null);
      req.onblocked = () => finish(null);
    } catch {
      finish(null);
    }
  });
  return dbPromise;
}

function ensureSeeded(db: IDBDatabase): Promise<void> {
  if (seedDone) return Promise.resolve();
  if (seedPromise) return seedPromise;

  const task = (async () => {
    const prodCount = await withTimeout(
      new Promise<number>((resolve) => {
        try {
          const tx = db.transaction(STORE_PRODUCTS, 'readonly');
          const req = tx.objectStore(STORE_PRODUCTS).count();
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => resolve(0);
        } catch {
          resolve(0);
        }
      }),
      0,
    );

    if (prodCount < SEEDED_PRODUCTS.length) {
      await withTimeout(
        new Promise<void>((resolve) => {
          try {
            const tx = db.transaction([STORE_PRODUCTS, STORE_CERTIFICATES], 'readwrite');
            const pStore = tx.objectStore(STORE_PRODUCTS);
            const cStore = tx.objectStore(STORE_CERTIFICATES);
            SEEDED_PRODUCTS.forEach((p) => pStore.put(p));
            SEEDED_CERTIFICATES.forEach((c) => cStore.put(c));
            tx.oncomplete = () => resolve();
            tx.onerror = () => resolve();
          } catch {
            resolve();
          }
        }),
        undefined,
      );
    }

    const reportCount = await withTimeout(
      new Promise<number>((resolve) => {
        try {
          const tx = db.transaction(STORE_REPORTS, 'readonly');
          const req = tx.objectStore(STORE_REPORTS).count();
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => resolve(0);
        } catch {
          resolve(0);
        }
      }),
      0,
    );

    const clearedByUser = (() => {
      try {
        return localStorage.getItem(REPORTS_CLEARED_KEY) === '1';
      } catch {
        return false;
      }
    })();

    if (reportCount === 0 && !clearedByUser) {
      await withTimeout(
        new Promise<void>((resolve) => {
          try {
            const tx = db.transaction([STORE_REPORTS, STORE_PASSPORTS], 'readwrite');
            const rStore = tx.objectStore(STORE_REPORTS);
            const ppStore = tx.objectStore(STORE_PASSPORTS);
            buildInitialReports().forEach((r) => rStore.put(r));
            buildInitialPassports().forEach((p) => ppStore.put(p));
            tx.oncomplete = () => resolve();
            tx.onerror = () => resolve();
          } catch {
            resolve();
          }
        }),
        undefined,
      );
    }

    seedDone = true;
  })();

  seedPromise = withTimeout(task, undefined, IDB_TIMEOUT_MS).finally(() => {
    if (!seedDone) seedPromise = null;
  });
  return seedPromise;
}

function readFallback<T>(key: string): T[] {
  try {
    const raw = localStorage.getItem(key);
    if (raw) return JSON.parse(raw) as T[];
  } catch {
    // Ignore storage access errors (private browsing / restricted WebView)
  }
  if (key === FALLBACK_REPORTS_KEY && memoryReports) return memoryReports as unknown as T[];
  if (key === FALLBACK_PASSPORTS_KEY && memoryPassports) return memoryPassports as unknown as T[];
  if (key === FALLBACK_CUSTOM_REFS_KEY && memoryCustomRefs) return memoryCustomRefs as unknown as T[];
  return [];
}

function writeFallback<T>(key: string, items: T[]): void {
  const sliced = items.slice(0, 30);
  if (key === FALLBACK_REPORTS_KEY) {
    memoryReports = sliced as unknown as VerificationLogRecord[];
  } else if (key === FALLBACK_PASSPORTS_KEY) {
    memoryPassports = sliced as unknown as DigitalPassportRecord[];
  } else if (key === FALLBACK_CUSTOM_REFS_KEY) {
    memoryCustomRefs = sliced as unknown as CustomReferenceRecord[];
  }
  try {
    localStorage.setItem(key, JSON.stringify(sliced));
  } catch {
    // Ignore storage quota restrictions
  }
}

function notifyDbUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('trustmark-db-updated'));
  }
}

/** Kick off IndexedDB seeding asynchronously without blocking initial UI render. */
function warmDbInBackground(): void {
  if (seedDone) return;
  void openDb().then((db) => {
    if (db) void ensureSeeded(db);
  });
}

export async function listTrustedProducts(): Promise<RichProductRecord[]> {
  if (productsCache) return productsCache;
  // Return seeded catalog immediately so mobile screens never stall waiting on IndexedDB
  productsCache = SEEDED_PRODUCTS;
  warmDbInBackground();
  return productsCache;
}

export async function listTrustedCertificates(): Promise<TrustedCertificateRecord[]> {
  if (certsCache) return certsCache;
  certsCache = SEEDED_CERTIFICATES;
  warmDbInBackground();
  return certsCache;
}

/**
 * Fast exact + normalized fuzzy product lookup across SKU, serialPrefix, ASIN, Flipkart PID, and title tokens.
 */
export function matchProductSync(
  query: { code?: string; asin?: string; flipkartPid?: string; title?: string },
  products: RichProductRecord[] = productsCache ?? SEEDED_PRODUCTS,
): RichProductRecord | null {
  const codeNorm = normalizeToken(query.code || '');
  const asinUp = (query.asin || '').toUpperCase().trim();
  const pidUp = (query.flipkartPid || '').toUpperCase().trim();
  const titleLow = (query.title || '').toLowerCase();

  for (const p of products) {
    if (asinUp && p.asin && p.asin.toUpperCase() === asinUp) return p;
    if (pidUp && p.flipkartPid && p.flipkartPid.toUpperCase() === pidUp) return p;
    if (codeNorm) {
      if (normalizeToken(p.sku) === codeNorm) return p;
      if (normalizeToken(p.qrSignature) === codeNorm) return p;
      const prefixNorm = normalizeToken(p.serialPrefix);
      if (prefixNorm && codeNorm.startsWith(prefixNorm)) return p;
    }
  }

  // Fuzzy title / alias token match
  if (titleLow || query.code) {
    const hay = `${titleLow} ${(query.code || '').toLowerCase()}`;
    const hayNorm = normalizeToken(hay);
    for (const p of products) {
      if (hayNorm.includes(normalizeToken(p.name))) return p;
      if (p.aliases?.some((a) => hay.includes(a.toLowerCase()) || hayNorm.includes(normalizeToken(a)))) {
        return p;
      }
    }
  }

  return null;
}

export function matchCertificateSync(
  query: string,
  certs: TrustedCertificateRecord[] = certsCache ?? SEEDED_CERTIFICATES,
): TrustedCertificateRecord | null {
  const cleaned = (query || '').trim();
  if (!cleaned) return null;
  const lower = cleaned.toLowerCase();
  const norm = normalizeToken(cleaned);

  return (
    certs.find(
      (c) =>
        c.certNumber.toLowerCase() === lower ||
        normalizeToken(c.certNumber) === norm ||
        c.qrHash.toLowerCase() === lower ||
        c.sha256Hash.toLowerCase() === lower ||
        lower.includes(c.certNumber.toLowerCase()),
    ) ?? null
  );
}

export async function saveLocalReport(report: VerificationLogRecord): Promise<VerificationLogRecord> {
  try {
    localStorage.removeItem(REPORTS_CLEARED_KEY);
  } catch {
    // Ignore storage restrictions
  }
  reportCache.set(report.id, report);
  const db = await openDb();
  if (db) {
    await withTimeout(
      new Promise<void>((resolve) => {
        try {
          const tx = db.transaction(STORE_REPORTS, 'readwrite');
          tx.objectStore(STORE_REPORTS).put(report);
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        } catch {
          resolve();
        }
      }),
      undefined,
    );
  }
  // Also mirror to lightweight fallback when DB is unavailable
  if (!db) {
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
    reports = await withTimeout(
      new Promise<VerificationLogRecord[]>((resolve) => {
        try {
          const tx = db.transaction(STORE_REPORTS, 'readonly');
          const req = tx.objectStore(STORE_REPORTS).getAll();
          req.onsuccess = () => resolve((req.result as VerificationLogRecord[]) ?? []);
          req.onerror = () => resolve([]);
        } catch {
          resolve([]);
        }
      }),
      [],
    );
  }
  if (!db || reports.length === 0) {
    const clearedByUser = (() => {
      try {
        return localStorage.getItem(REPORTS_CLEARED_KEY) === '1';
      } catch {
        return false;
      }
    })();
    const fallback = readFallback<VerificationLogRecord>(FALLBACK_REPORTS_KEY);
    if (fallback.length > 0) {
      reports = fallback;
    } else if (!db && !clearedByUser) {
      reports = buildInitialReports();
      writeFallback(FALLBACK_REPORTS_KEY, reports);
    }
  }

  reports.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  reports.slice(0, 20).forEach((r) => reportCache.set(r.id, r));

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

  const cached = reportCache.get(cleanId);
  if (cached) return cached;

  const db = await openDb();
  if (db) {
    await ensureSeeded(db);
    const found = await withTimeout(
      new Promise<VerificationLogRecord | null>((resolve) => {
        try {
          const tx = db.transaction(STORE_REPORTS, 'readonly');
          const req = tx.objectStore(STORE_REPORTS).get(cleanId);
          req.onsuccess = () => resolve((req.result as VerificationLogRecord) ?? null);
          req.onerror = () => resolve(null);
        } catch {
          resolve(null);
        }
      }),
      null,
    );
    if (found) {
      const passports = await listLocalPassports();
      const enriched = { ...found, passports: passports.filter((p) => p.reportId === found.id) };
      reportCache.set(cleanId, enriched);
      return enriched;
    }
    return null;
  }

  const all = readFallback<VerificationLogRecord>(FALLBACK_REPORTS_KEY);
  return all.find((r) => r.id === cleanId) ?? null;
}

export async function deleteReport(id: string): Promise<void> {
  const cleanId = (id || '').trim();
  if (!cleanId) return;
  reportCache.delete(cleanId);

  const db = await openDb();
  if (db && db.objectStoreNames.contains(STORE_REPORTS)) {
    await withTimeout(
      new Promise<void>((resolve) => {
        try {
          const tx = db.transaction(STORE_REPORTS, 'readwrite');
          tx.objectStore(STORE_REPORTS).delete(cleanId);
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        } catch {
          resolve();
        }
      }),
      undefined,
    );
  }
  // Keep fallback/memory mirror in sync cleanly
  const next = readFallback<VerificationLogRecord>(FALLBACK_REPORTS_KEY).filter(
    (r) => r.id !== cleanId,
  );
  writeFallback(FALLBACK_REPORTS_KEY, next);
  notifyDbUpdated();
}

export async function clearAllReports(): Promise<void> {
  reportCache.clear();
  memoryReports = [];
  try {
    localStorage.setItem(REPORTS_CLEARED_KEY, '1');
    localStorage.setItem(FALLBACK_REPORTS_KEY, '[]');
  } catch {
    // Ignore storage quota / private mode restrictions
  }

  const db = await openDb();
  if (db && db.objectStoreNames.contains(STORE_REPORTS)) {
    await withTimeout(
      new Promise<void>((resolve) => {
        try {
          const tx = db.transaction(STORE_REPORTS, 'readwrite');
          tx.objectStore(STORE_REPORTS).clear();
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        } catch {
          resolve();
        }
      }),
      undefined,
    );
  }
  notifyDbUpdated();
}

export async function saveLocalPassport(
  passport: DigitalPassportRecord,
): Promise<DigitalPassportRecord> {
  passportCache.set(passport.passportHash, passport);
  const db = await openDb();
  if (db) {
    await withTimeout(
      new Promise<void>((resolve) => {
        try {
          const tx = db.transaction(STORE_PASSPORTS, 'readwrite');
          tx.objectStore(STORE_PASSPORTS).put(passport);
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        } catch {
          resolve();
        }
      }),
      undefined,
    );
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
    list = await withTimeout(
      new Promise<DigitalPassportRecord[]>((resolve) => {
        try {
          const tx = db.transaction(STORE_PASSPORTS, 'readonly');
          const req = tx.objectStore(STORE_PASSPORTS).getAll();
          req.onsuccess = () => resolve((req.result as DigitalPassportRecord[]) ?? []);
          req.onerror = () => resolve([]);
        } catch {
          resolve([]);
        }
      }),
      [],
    );
  }
  if (!db || list.length === 0) {
    const fallback = readFallback<DigitalPassportRecord>(FALLBACK_PASSPORTS_KEY);
    if (fallback.length > 0) {
      list = fallback;
    } else if (!db) {
      list = buildInitialPassports();
      writeFallback(FALLBACK_PASSPORTS_KEY, list);
    }
  }
  list.sort((a, b) => Date.parse(b.verifiedAt) - Date.parse(a.verifiedAt));
  return list;
}

export async function getLocalPassport(hash: string): Promise<DigitalPassportRecord | null> {
  if (hash !== 'latest' && hash !== 'demo' && hash !== 'demo-hash') {
    const cached = passportCache.get(hash);
    if (cached) return cached;
  }
  const list = await listLocalPassports();
  if (hash === 'latest' || hash === 'demo' || hash === 'demo-hash') {
    return list[0] ?? null;
  }
  return list.find((p) => p.passportHash === hash) ?? null;
}

export async function getLocalStats(): Promise<DashboardStats> {
  const [reports, passports, products, certs] = await Promise.all([
    listLocalReports(),
    listLocalPassports(),
    listTrustedProducts(),
    listTrustedCertificates(),
  ]);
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
    totalProducts: products.length,
    totalCertificates: certs.length,
    totalPassports: passports.length,
  };
}

export async function dbClearAndReseed(): Promise<void> {
  try {
    localStorage.removeItem(REPORTS_CLEARED_KEY);
  } catch {
    // Ignore storage restrictions
  }
  reportCache.clear();
  passportCache.clear();
  productsCache = null;
  certsCache = null;

  const db = await openDb();
  if (db) {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(
        [STORE_PRODUCTS, STORE_CERTIFICATES, STORE_REPORTS, STORE_PASSPORTS],
        'readwrite',
      );
      tx.objectStore(STORE_PRODUCTS).clear();
      tx.objectStore(STORE_CERTIFICATES).clear();
      tx.objectStore(STORE_REPORTS).clear();
      tx.objectStore(STORE_PASSPORTS).clear();
      SEEDED_PRODUCTS.forEach((p) => tx.objectStore(STORE_PRODUCTS).put(p));
      SEEDED_CERTIFICATES.forEach((c) => tx.objectStore(STORE_CERTIFICATES).put(c));
      buildInitialReports().forEach((r) => tx.objectStore(STORE_REPORTS).put(r));
      buildInitialPassports().forEach((p) => tx.objectStore(STORE_PASSPORTS).put(p));
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } else {
    writeFallback(FALLBACK_REPORTS_KEY, buildInitialReports());
    writeFallback(FALLBACK_PASSPORTS_KEY, buildInitialPassports());
  }
  notifyDbUpdated();
}

/* --------------------- Custom Reference Vault (max 600px JPEG) ------------- */

export async function compressReferenceImage(source: File | string): Promise<string> {
  let srcUrl = '';
  let revokeUrl = false;
  if (typeof source === 'string') {
    srcUrl = source;
  } else {
    srcUrl = URL.createObjectURL(source);
    revokeUrl = true;
  }

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.crossOrigin = 'anonymous';
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode reference image.'));
      el.src = srcUrl;
    });
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    const scale = Math.min(1, 600 / Math.max(1, w, h));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(64, Math.round(w * scale));
    canvas.height = Math.max(64, Math.round(h * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable.');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.82);
  } finally {
    if (revokeUrl) URL.revokeObjectURL(srcUrl);
  }
}

export async function saveCustomReference(input: {
  id?: string;
  name: string;
  brand: string;
  category?: string;
  imageSource: File | string;
  notes?: string;
}): Promise<CustomReferenceRecord> {
  const imageBase64 = await compressReferenceImage(input.imageSource);
  const record: CustomReferenceRecord = {
    id: input.id || `ref-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: input.name.trim() || 'Saved Reference',
    brand: input.brand.trim() || 'Custom',
    category: (input.category || 'other').trim(),
    imageBase64,
    notes: (input.notes || '').trim(),
    createdAt: new Date().toISOString(),
  };

  const db = await openDb();
  if (db && db.objectStoreNames.contains(STORE_CUSTOM_REFS)) {
    await withTimeout(
      new Promise<void>((resolve) => {
        try {
          const tx = db.transaction(STORE_CUSTOM_REFS, 'readwrite');
          tx.objectStore(STORE_CUSTOM_REFS).put(record);
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        } catch {
          resolve();
        }
      }),
      undefined,
    );
  } else {
    const existing = readFallback<CustomReferenceRecord>(FALLBACK_CUSTOM_REFS_KEY).filter(
      (r) => r.id !== record.id,
    );
    writeFallback(FALLBACK_CUSTOM_REFS_KEY, [record, ...existing]);
  }
  notifyDbUpdated();
  return record;
}

export async function getCustomReferences(): Promise<CustomReferenceRecord[]> {
  let list: CustomReferenceRecord[] = [];
  const db = await openDb();
  if (db && db.objectStoreNames.contains(STORE_CUSTOM_REFS)) {
    list = await withTimeout(
      new Promise<CustomReferenceRecord[]>((resolve) => {
        try {
          const tx = db.transaction(STORE_CUSTOM_REFS, 'readonly');
          const req = tx.objectStore(STORE_CUSTOM_REFS).getAll();
          req.onsuccess = () => resolve((req.result as CustomReferenceRecord[]) ?? []);
          req.onerror = () => resolve([]);
        } catch {
          resolve([]);
        }
      }),
      [],
    );
  } else {
    list = readFallback<CustomReferenceRecord>(FALLBACK_CUSTOM_REFS_KEY);
  }
  list.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  return list;
}

export async function deleteCustomReference(id: string): Promise<void> {
  const db = await openDb();
  if (db && db.objectStoreNames.contains(STORE_CUSTOM_REFS)) {
    await withTimeout(
      new Promise<void>((resolve) => {
        try {
          const tx = db.transaction(STORE_CUSTOM_REFS, 'readwrite');
          tx.objectStore(STORE_CUSTOM_REFS).delete(id);
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        } catch {
          resolve();
        }
      }),
      undefined,
    );
  } else {
    const next = readFallback<CustomReferenceRecord>(FALLBACK_CUSTOM_REFS_KEY).filter(
      (r) => r.id !== id,
    );
    writeFallback(FALLBACK_CUSTOM_REFS_KEY, next);
  }
  notifyDbUpdated();
}

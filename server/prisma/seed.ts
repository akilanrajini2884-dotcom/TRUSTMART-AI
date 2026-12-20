import 'dotenv/config';
import crypto from 'node:crypto';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

function sha256(input: string): string {
  return crypto.createHash('sha256').update(input).digest('hex');
}

function computeCertHash(
  certNumber: string,
  holderName: string,
  issuerName: string,
  issueDate: string,
): string {
  return sha256(`${certNumber}|${holderName}|${issuerName}|${issueDate}`);
}

const TRUSTED_PRODUCTS = [
  {
    sku: 'SKU-AP-PRO2-2026',
    name: 'Apple AirPods Pro 2',
    brand: 'Apple',
    category: 'Audio & Wearables',
    serialPrefix: 'AP-IND-',
    qrSignature: 'TM-QR-AP2-9901',
    referenceImageUrl: null,
    referenceHash: sha256('Apple|AirPods Pro 2|SKU-AP-PRO2-2026|AP-IND-'),
    mrp: 24900,
    specs: {
      modelType: 'airpods',
      sampleSerial: 'AP-IND-2026-9901',
      modelNumber: 'MTJV3HN/A',
      connector: 'USB-C MagSafe Case',
      warrantyMonths: 12,
      referenceNotes:
        '2nd Gen MagSafe (USB-C) retail unit. Confirm matching serial number on box label, inside lid, and iOS Bluetooth settings.',
      hotspots: [
        {
          id: 'ap-hinge',
          label: 'MagSafe Charging Case Hinge',
          position: [0, 0.35, -0.48],
          checkTip: 'Precision anodized aluminum hinge with zero seam wobble.',
        },
        {
          id: 'ap-led',
          label: 'Front Status LED Diffuser',
          position: [0, 0.1, 0.52],
          checkTip: 'Flush shell diffuser with even glow and zero pinhole bleed.',
        },
        {
          id: 'ap-engraving',
          label: 'Lid Interior Regulatory Print',
          position: [0, 0.62, -0.05],
          checkTip: 'Crisp micro-etched serial number matching outer retail box.',
        },
        {
          id: 'ap-speaker',
          label: 'Bottom Speaker Grille & USB-C Port',
          position: [0.22, -0.52, 0.08],
          checkTip: 'Symmetrical speaker cutouts and chamfered USB-C collar.',
        },
      ],
    },
  },
  {
    sku: 'SKU-NK-AF1-2026',
    name: 'Nike Air Force 1',
    brand: 'Nike',
    category: 'Footwear',
    serialPrefix: 'NK-AF1-',
    qrSignature: 'TM-QR-AF1-4421',
    referenceImageUrl: null,
    referenceHash: sha256('Nike|Air Force 1|SKU-NK-AF1-2026|NK-AF1-'),
    mrp: 7495,
    specs: {
      modelType: 'sneaker',
      sampleSerial: 'NK-AF1-2026-4421',
      styleCode: 'CW2288-111',
      colorway: 'Triple White',
      material: 'Full-Grain Tumbled Leather',
      referenceNotes:
        'Verify clean midsole AIR embossing, evenly spaced toe-box perforations, and symmetrical heel embroidery.',
      hotspots: [
        {
          id: 'nk-swoosh',
          label: 'Lateral Swoosh Stitching',
          position: [0.46, 0.12, 0.1],
          checkTip: 'Uniform stitch density along Swoosh curve with zero loose threads.',
        },
        {
          id: 'nk-toebox',
          label: 'Toe Box Perforation Pattern',
          position: [0, -0.1, 0.78],
          checkTip: 'Crisp, evenly spaced radial perforations punched through leather.',
        },
        {
          id: 'nk-heel',
          label: 'Heel Tab Embroidered Logo',
          position: [0, 0.28, -0.76],
          checkTip: 'Balanced "NIKE AIR" letter spacing flush with heel counter.',
        },
        {
          id: 'nk-tongue',
          label: 'Tongue Size Tag & Barcode',
          position: [0, 0.56, 0.15],
          checkTip: 'Sharp kerning, factory code alignment, and valid UPC barcode.',
        },
      ],
    },
  },
  {
    sku: 'SKU-AW-ULT2-2026',
    name: 'Apple Watch Ultra 2',
    brand: 'Apple',
    category: 'Smartwatches',
    serialPrefix: 'AW-ULT-',
    qrSignature: 'TM-QR-AWU2-7782',
    referenceImageUrl: null,
    referenceHash: sha256('Apple|Watch Ultra 2|SKU-AW-ULT2-2026|AW-ULT-'),
    mrp: 89900,
    specs: {
      modelType: 'smartwatch',
      sampleSerial: 'AW-ULT-2026-7782',
      caseSize: '49mm Natural Titanium',
      crystal: 'Flat Sapphire Crystal',
      waterResistance: '100m / EN13319',
      referenceNotes:
        'Check CNC-machined titanium crown guard, International Orange recessed ring, and flush ceramic back screws.',
      hotspots: [
        {
          id: 'aw-crown',
          label: 'Digital Crown Orange Ring & Guard',
          position: [0.56, 0.12, 0.04],
          checkTip: 'Precision titanium crown guard with crisp orange groove.',
        },
        {
          id: 'aw-action',
          label: 'Left Action Button & Siren Grille',
          position: [-0.54, 0.02, 0.08],
          checkTip: 'Matte anodized orange button flatness and clean dual siren vents.',
        },
        {
          id: 'aw-bezel',
          label: 'Raised Titanium Bezel & Sapphire Crystal',
          position: [0, 0.42, 0.32],
          checkTip: 'Even bezel lip with zero adhesive gap at corners.',
        },
        {
          id: 'aw-back',
          label: 'Ceramic Sensor Back & Pentalobe Screws',
          position: [0, -0.05, -0.42],
          checkTip: 'Four flush titanium screws and crisp circular engraving.',
        },
      ],
    },
  },
  {
    sku: 'SKU-SN-XM5-2026',
    name: 'Sony WH-1000XM5',
    brand: 'Sony',
    category: 'Audio & Wearables',
    serialPrefix: 'SN-XM5-',
    qrSignature: 'TM-QR-XM5-3318',
    referenceImageUrl: null,
    referenceHash: sha256('Sony|WH-1000XM5|SKU-SN-XM5-2026|SN-XM5-'),
    mrp: 29990,
    specs: {
      modelType: 'shield',
      sampleSerial: 'SN-XM5-2026-3318',
      driver: '30mm Carbon Fiber Composite',
      anc: 'Dual Processor V1 + QN1',
      warrantyMonths: 12,
      referenceNotes:
        'Verify matte soft-fit leather headband seam, crisp copper-toned Sony wordmark, and serial sticker under left earcup.',
      hotspots: [
        {
          id: 'sn-logo',
          label: 'Copper-Toned Sony Wordmark',
          position: [0.42, 0.3, 0.0],
          checkTip: 'Subtle metallic recessed print with crisp font edges.',
        },
        {
          id: 'sn-slider',
          label: 'Stepless Headband Slider',
          position: [-0.42, 0.25, 0.0],
          checkTip: 'Smooth frictionless cylindrical adjustment stem with zero wobble.',
        },
        {
          id: 'sn-mic',
          label: 'Beamforming Mic Grille Ring',
          position: [0.0, -0.1, 0.45],
          checkTip: 'Fine laser-cut mesh concentric around earcup seam.',
        },
        {
          id: 'sn-serial',
          label: 'Left Earcup Serial Label',
          position: [-0.25, -0.35, -0.25],
          checkTip: 'Verify printed serial matches Sony India warranty card.',
        },
      ],
    },
  },
];

const TRUSTED_CERTIFICATES = [
  {
    certNumber: 'TM-CERT-2026-1001',
    holderName: 'Arjun Karthik',
    issuerName: 'Trustmark Verification Academy',
    courseOrTitle: 'Certified Digital Forensics & Anti-Counterfeit Specialist',
    issueDate: '2026-08-15',
    expiryDate: '2028-08-15',
    status: 'ACTIVE',
  },
  {
    certNumber: 'TM-CERT-2026-1002',
    holderName: 'Priya Sundaram',
    issuerName: 'Indian Institute of Supply Chain Integrity',
    courseOrTitle: 'Enterprise Product Authenticity & Supply Chain Auditing',
    issueDate: '2026-10-02',
    expiryDate: '2029-10-02',
    status: 'ACTIVE',
  },
  {
    certNumber: 'TM-CERT-2026-1003',
    holderName: 'Karthik Raja',
    issuerName: 'Anna University AI Forensics Lab',
    courseOrTitle: 'Applied Computer Vision & Document Tamper Analysis',
    issueDate: '2026-06-20',
    expiryDate: null,
    status: 'ACTIVE',
  },
  {
    certNumber: 'TM-CERT-2024-0891',
    holderName: 'Vikram Subramanian',
    issuerName: 'National Skill Certification Board',
    courseOrTitle: 'Industrial Quality & Barcode Compliance Intern',
    issueDate: '2024-01-10',
    expiryDate: '2025-12-31',
    status: 'EXPIRED',
  },
  {
    certNumber: 'TM-CERT-2025-0404',
    holderName: 'Rohan Mehta',
    issuerName: 'Global Tech Verification Institute',
    courseOrTitle: 'Full-Stack Security Engineering Fellowship',
    issueDate: '2025-04-04',
    expiryDate: '2027-04-04',
    status: 'REVOKED',
  },
];

async function main() {
  console.log('[seed] Seeding TrustedProduct catalog...');
  const productMap = new Map<string, string>();
  for (const product of TRUSTED_PRODUCTS) {
    const record = await prisma.trustedProduct.upsert({
      where: { sku: product.sku },
      update: {
        name: product.name,
        brand: product.brand,
        category: product.category,
        serialPrefix: product.serialPrefix,
        qrSignature: product.qrSignature,
        referenceImageUrl: product.referenceImageUrl,
        referenceHash: product.referenceHash,
        mrp: product.mrp,
        specs: JSON.stringify(product.specs),
      },
      create: {
        sku: product.sku,
        name: product.name,
        brand: product.brand,
        category: product.category,
        serialPrefix: product.serialPrefix,
        qrSignature: product.qrSignature,
        referenceImageUrl: product.referenceImageUrl,
        referenceHash: product.referenceHash,
        mrp: product.mrp,
        specs: JSON.stringify(product.specs),
      },
    });
    productMap.set(product.sku, record.id);
    console.log(`  + ${record.name} (${record.sku} / ${record.serialPrefix})`);
  }

  console.log('[seed] Seeding TrustedCertificate registry...');
  const certMap = new Map<string, string>();
  for (const cert of TRUSTED_CERTIFICATES) {
    const sha256Hash = computeCertHash(
      cert.certNumber,
      cert.holderName,
      cert.issuerName,
      cert.issueDate,
    );
    const qrHash = sha256(`QR|${cert.certNumber}|${sha256Hash}`);
    const record = await prisma.trustedCertificate.upsert({
      where: { certNumber: cert.certNumber },
      update: {
        qrHash,
        holderName: cert.holderName,
        issuerName: cert.issuerName,
        courseOrTitle: cert.courseOrTitle,
        issueDate: cert.issueDate,
        expiryDate: cert.expiryDate,
        status: cert.status,
        sha256Hash,
      },
      create: {
        certNumber: cert.certNumber,
        qrHash,
        holderName: cert.holderName,
        issuerName: cert.issuerName,
        courseOrTitle: cert.courseOrTitle,
        issueDate: cert.issueDate,
        expiryDate: cert.expiryDate,
        status: cert.status,
        sha256Hash,
      },
    });
    certMap.set(cert.certNumber, record.id);
    console.log(`  + ${record.certNumber} [${record.status}] — ${record.holderName}`);
  }

  console.log('[seed] Seeding sample VerificationLog records...');
  const verifiedFindings = [
    {
      label: 'Database Serial Match',
      status: 'pass',
      detail: 'Serial AP-IND-2026-9901 matches trusted Apple prefix AP-IND- and SKU-AP-PRO2-2026.',
    },
    {
      label: 'QR Cryptographic Signature',
      status: 'pass',
      detail: 'Embedded signature TM-QR-AP2-9901 verified against manufacturer registry.',
    },
    {
      label: 'Visual & Edge Pattern Check',
      status: 'pass',
      detail: 'ORB keypoint density, focus sharpness, and silhouette ratio passed threshold.',
    },
    {
      label: 'Tamper Detection (ELA)',
      status: 'pass',
      detail: 'Low compression error intensity (9.2/100); no label splicing detected.',
    },
  ];

  const suspiciousFindings = [
    {
      label: 'Database Certificate Lookup',
      status: 'pass',
      detail: 'Certificate TM-CERT-2024-0891 located in National Skill Certification Board registry.',
    },
    {
      label: 'Certificate Validity Window',
      status: 'warn',
      detail: 'Record expired on 2025-12-31. Credential is no longer active.',
    },
    {
      label: 'ELA Compression Variance',
      status: 'warn',
      detail: 'Moderate ELA variance (38.5/100) near date stamp region.',
    },
    {
      label: 'Editing Software Metadata',
      status: 'pass',
      detail: 'No Photoshop or Canva modification signatures detected.',
    },
  ];

  const highRiskFindings = [
    {
      label: 'Registry Match',
      status: 'fail',
      detail: 'Certificate TM-CERT-2025-0404 is marked REVOKED in the official issuer registry.',
    },
    {
      label: 'ELA Tampering Detection',
      status: 'fail',
      detail: 'High localized ELA tamper intensity (78.4/100) detected across holder name & seal.',
    },
    {
      label: 'Metadata Forensics',
      status: 'fail',
      detail: 'PDF/image metadata shows Adobe Photoshop / Canva post-export modification.',
    },
    {
      label: 'QR Code Verification',
      status: 'fail',
      detail: 'QR hash signature does not match active issuer checksum.',
    },
  ];

  const verifiedLog = await prisma.verificationLog.upsert({
    where: { id: 'seed-log-verified' },
    update: {},
    create: {
      id: 'seed-log-verified',
      type: 'PRODUCT',
      inputName: 'Apple AirPods Pro 2 (AP-IND-2026-9901)',
      inputHash: sha256('seed-log-verified|AP-IND-2026-9901'),
      trustScore: 95,
      status: 'VERIFIED',
      tamperScore: 9.2,
      qrValid: true,
      matchedRecordId: productMap.get('SKU-AP-PRO2-2026') ?? null,
      findings: JSON.stringify(verifiedFindings),
      reasons: JSON.stringify([
        'Serial prefix AP-IND- and SKU match the official Apple catalog record.',
        'QR signature matches authentic manufacturer hash with zero tampering.',
        'Surface clarity and compression levels remain uniform across the entire image.',
      ]),
      suggestions: JSON.stringify([
        'Keep your Digital Trust Passport QR code for future resale proof.',
        'Register purchase warranty on Apple India portal using serial AP-IND-2026-9901.',
      ]),
      explanationEn:
        'Verified & Authentic (95%): Apple AirPods Pro 2 passed serial prefix matching, QR signature validation, OpenCV surface sharpness, and low-variance ELA tamper analysis.',
      explanationTa:
        'Nalla result! Indha Apple AirPods Pro 2 verified (95%). Serial number AP-IND-2026-9901, QR signature, matrum image quality ellame authentic-a match aagudhu. Digital Passport save pannikkonga.',
      metadataJson: JSON.stringify({
        isSample: true,
        serialNumber: 'AP-IND-2026-9901',
        sku: 'SKU-AP-PRO2-2026',
        brand: 'Apple',
        modelType: 'airpods',
      }),
      createdAt: new Date(Date.now() - 1000 * 60 * 60 * 24),
    },
  });

  await prisma.verificationLog.upsert({
    where: { id: 'seed-log-suspicious' },
    update: {},
    create: {
      id: 'seed-log-suspicious',
      type: 'CERTIFICATE',
      inputName: 'NSCB_Intern_Cert_Vikram.pdf',
      inputHash: sha256('seed-log-suspicious|TM-CERT-2024-0891'),
      trustScore: 62,
      status: 'SUSPICIOUS',
      tamperScore: 38.5,
      qrValid: true,
      matchedRecordId: certMap.get('TM-CERT-2024-0891') ?? null,
      findings: JSON.stringify(suspiciousFindings),
      reasons: JSON.stringify([
        'Certificate record was found, but its validity period expired on 2025-12-31.',
        'Moderate compression difference detected around the expiry date field.',
      ]),
      suggestions: JSON.stringify([
        'Request a renewed, active certificate directly from National Skill Certification Board.',
        'Manually verify the expiry date before accepting for HR or compliance onboarding.',
      ]),
      explanationEn:
        'Suspicious / Needs Further Check (62%): Certificate TM-CERT-2024-0891 exists in the registry, but it expired on 2025-12-31 and shows moderate ELA compression variance near the date stamp.',
      explanationTa:
        'Sandhegam (62%): Indha certificate TM-CERT-2024-0891 database-la irukku, aana 2025-12-31-oda expire aayiduchu. Date pakkathula light-a compression difference irukku, so issuer kitta renew pannitu confirm pannunga.',
      metadataJson: JSON.stringify({
        isSample: true,
        certNumber: 'TM-CERT-2024-0891',
        certificateStatus: 'EXPIRED',
        issuerName: 'National Skill Certification Board',
      }),
      createdAt: new Date(Date.now() - 1000 * 60 * 60 * 12),
    },
  });

  await prisma.verificationLog.upsert({
    where: { id: 'seed-log-high-risk' },
    update: {},
    create: {
      id: 'seed-log-high-risk',
      type: 'CERTIFICATE',
      inputName: 'GlobalTech_Fellowship_Edited.png',
      inputHash: sha256('seed-log-high-risk|TM-CERT-2025-0404'),
      trustScore: 18,
      status: 'HIGH_RISK',
      tamperScore: 78.4,
      qrValid: false,
      matchedRecordId: certMap.get('TM-CERT-2025-0404') ?? null,
      findings: JSON.stringify(highRiskFindings),
      reasons: JSON.stringify([
        'Issuer registry status for TM-CERT-2025-0404 is REVOKED.',
        'ELA heatmap flagged intense tampering near holder name and authorized seal.',
        'Editing software metadata (Canva / Photoshop) indicates post-issue alteration.',
      ]),
      suggestions: JSON.stringify([
        'Do NOT accept this certificate for employment, admission, or verification.',
        'Download the PDF evidence report and escalate directly to Global Tech Verification Institute.',
      ]),
      explanationEn:
        'High Risk / Likely Fake (18%): Certificate TM-CERT-2025-0404 is officially REVOKED and exhibits strong ELA tampering hotspots alongside editing software signatures.',
      explanationTa:
        'Echarikkai! High Risk (18%): Indha certificate TM-CERT-2025-0404 official-a REVOKE pannappattadhu. Holder name & seal-la Photoshop/Canva edit panna adaiyaalam romba adhigama irukku. Idhai accept pannadheenga.',
      metadataJson: JSON.stringify({
        isSample: true,
        certNumber: 'TM-CERT-2025-0404',
        certificateStatus: 'REVOKED',
        editingToolsDetected: ['Adobe Photoshop', 'Canva'],
      }),
      createdAt: new Date(Date.now() - 1000 * 60 * 60 * 3),
    },
  });

  console.log('[seed] Seeding DigitalPassport records...');
  const certLog = await prisma.verificationLog.upsert({
    where: { id: 'seed-log-cert-verified' },
    update: {},
    create: {
      id: 'seed-log-cert-verified',
      type: 'QR_SERIAL',
      inputName: 'TM-CERT-2026-1001 — Arjun Karthik',
      inputHash: sha256('TM-CERT-2026-1001'),
      trustScore: 98,
      status: 'VERIFIED',
      tamperScore: 0,
      qrValid: true,
      matchedRecordId: certMap.get('TM-CERT-2026-1001') ?? null,
      findings: JSON.stringify([
        {
          label: 'Registry Certificate Match',
          status: 'pass',
          detail: 'Matched ACTIVE record TM-CERT-2026-1001 issued by Trustmark Verification Academy.',
        },
        {
          label: 'QR SHA-256 Checksum',
          status: 'pass',
          detail: 'Cryptographic QR hash matches issued certificate digest.',
        },
        {
          label: 'Expiry & Revocation Status',
          status: 'pass',
          detail: 'Status is ACTIVE and valid until 2028-08-15.',
        },
      ]),
      reasons: JSON.stringify([
        'Certificate number and SHA-256 signature match an ACTIVE issuer record.',
        'Expiry date (2028-08-15) is valid with no revocation flags.',
      ]),
      suggestions: JSON.stringify([
        'Share the Digital Trust Passport link with employers for one-click verification.',
      ]),
      explanationEn:
        'Verified & Authentic (98%): Certificate TM-CERT-2026-1001 issued to Arjun Karthik by Trustmark Verification Academy is ACTIVE and cryptographically valid.',
      explanationTa:
        'Verified (98%): Arjun Karthik peyaril ulla certificate TM-CERT-2026-1001 ACTIVE-a irukku. Trustmark Verification Academy database-oda SHA-256 hash perfect-a match aagudhu.',
      metadataJson: JSON.stringify({
        isSample: true,
        certNumber: 'TM-CERT-2026-1001',
        certificateStatus: 'ACTIVE',
        holderName: 'Arjun Karthik',
        issuerName: 'Trustmark Verification Academy',
      }),
      createdAt: new Date(Date.now() - 1000 * 60 * 60 * 18),
    },
  });

  const passportAirpodsHash = sha256('TRUSTMARK-PASSPORT-AP-IND-2026-9901');
  await prisma.digitalPassport.upsert({
    where: { passportHash: passportAirpodsHash },
    update: {
      reportId: verifiedLog.id,
      itemName: 'Apple AirPods Pro 2',
      brandOrIssuer: 'Apple',
      trustScore: 95,
    },
    create: {
      passportHash: passportAirpodsHash,
      reportId: verifiedLog.id,
      itemName: 'Apple AirPods Pro 2',
      brandOrIssuer: 'Apple',
      trustScore: 95,
      verifiedAt: verifiedLog.createdAt,
    },
  });

  const passportCertHash = sha256('TRUSTMARK-PASSPORT-TM-CERT-2026-1001');
  await prisma.digitalPassport.upsert({
    where: { passportHash: passportCertHash },
    update: {
      reportId: certLog.id,
      itemName: 'Certified Digital Forensics & Anti-Counterfeit Specialist',
      brandOrIssuer: 'Trustmark Verification Academy',
      trustScore: 98,
    },
    create: {
      passportHash: passportCertHash,
      reportId: certLog.id,
      itemName: 'Certified Digital Forensics & Anti-Counterfeit Specialist',
      brandOrIssuer: 'Trustmark Verification Academy',
      trustScore: 98,
      verifiedAt: certLog.createdAt,
    },
  });

  console.log('[seed] Done! Seeded 4 products, 5 certificates, 4 logs, and 2 passports.');
}

main()
  .catch((error) => {
    console.error('[seed] Failed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

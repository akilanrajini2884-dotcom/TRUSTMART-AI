import 'dotenv/config';
import crypto from 'node:crypto';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

function computeCertificateSha256(
  certCode: string,
  holderName: string,
  issuerName: string,
  issueDate: string,
): string {
  return crypto
    .createHash('sha256')
    .update(`${certCode}${holderName}${issuerName}${issueDate}`)
    .digest('hex');
}

const PRODUCTS = [
  {
    brand: 'Apple',
    modelName: 'Apple AirPods Pro (2nd Gen)',
    category: 'Audio & Wearables',
    serialNumber: 'AP-IND-2026-9901',
    mrpInr: 24900,
    modelType: 'airpods',
    model3dUrl: '/models/airpods.glb',
    hotspotsJson: [
      {
        id: 'ap-hinge',
        label: 'MagSafe Charging Case Hinge',
        position: [0, 0.35, -0.48],
        checkTip:
          'Verify precision anodized aluminum hinge with zero seam wobble and crisp metallic finish.',
      },
      {
        id: 'ap-led',
        label: 'Front Status LED Diffuser',
        position: [0, 0.1, 0.52],
        checkTip:
          'Genuine LED sits flush beneath the shell with uniform diffusion and no harsh pinhole bleed.',
      },
      {
        id: 'ap-engraving',
        label: 'Lid Interior Regulatory Print',
        position: [0, 0.62, -0.05],
        checkTip:
          'Check crisp micro-etched serial number matching the box label and Apple India warranty registry.',
      },
      {
        id: 'ap-speaker',
        label: 'Bottom Speaker Grille & USB-C Port',
        position: [0.22, -0.52, 0.08],
        checkTip:
          'Confirm symmetrical speaker cutouts, chamfered USB-C collar, and recessed lanyard loop on the right edge.',
      },
    ],
    referenceNotes:
      '2nd Gen MagSafe (USB-C) India retail unit. Verify matching serial numbers on outer box, inside case lid, and iOS Bluetooth info.',
  },
  {
    brand: 'Nike',
    modelName: 'Nike Air Force 1 Low',
    category: 'Footwear',
    serialNumber: 'NK-AF1-2026-4421',
    mrpInr: 7495,
    modelType: 'sneaker',
    model3dUrl: '/models/sneaker.glb',
    hotspotsJson: [
      {
        id: 'nk-swoosh',
        label: 'Lateral Swoosh Stitching',
        position: [0.46, 0.12, 0.1],
        checkTip:
          'Count uniform stitch density along the Swoosh curve with clean taper points and zero loose threads.',
      },
      {
        id: 'nk-toebox',
        label: 'Toe Box Perforation Pattern',
        position: [0, -0.1, 0.78],
        checkTip:
          'Authentic AF1 features crisp, evenly spaced radial perforations punched cleanly through tumbled leather.',
      },
      {
        id: 'nk-heel',
        label: 'Heel Tab Embroidered Logo',
        position: [0, 0.28, -0.76],
        checkTip:
          'Check symmetrical "NIKE AIR" embroidery, balanced letter spacing, and flush heel counter alignment.',
      },
      {
        id: 'nk-tongue',
        label: 'Tongue Size Tag & Barcode',
        position: [0, 0.56, 0.15],
        checkTip:
          'Verify sharp font kerning, factory code alignment, and valid UPC/EAN barcode under the tongue tag.',
      },
    ],
    referenceNotes:
      'Classic Triple White CW2288-111 specification. Inspect sole AIR embossing sharpness and clean midsole paint transition.',
  },
  {
    brand: 'Apple',
    modelName: 'Apple Watch Ultra 2',
    category: 'Smartwatches',
    serialNumber: 'AW-ULT-2026-7782',
    mrpInr: 89900,
    modelType: 'smartwatch',
    model3dUrl: '/models/smartwatch.glb',
    hotspotsJson: [
      {
        id: 'aw-crown',
        label: 'Digital Crown Orange Ring & Guard',
        position: [0.56, 0.12, 0.04],
        checkTip:
          'Inspect precision CNC-machined titanium crown guard and crisp International Orange recessed groove.',
      },
      {
        id: 'aw-action',
        label: 'Left Action Button & Siren Grille',
        position: [-0.54, 0.02, 0.08],
        checkTip:
          'Verify matte anodized International Orange button flatness and cleanly drilled dual siren vents.',
      },
      {
        id: 'aw-bezel',
        label: 'Raised Titanium Bezel & Sapphire Crystal',
        position: [0, 0.42, 0.32],
        checkTip:
          'Confirm razor-even bezel lip protecting flat sapphire glass with zero adhesive gap at the corners.',
      },
      {
        id: 'aw-back',
        label: 'Ceramic Sensor Back & Pentalobe Screws',
        position: [0, -0.05, -0.42],
        checkTip:
          'Check flush four corner titanium screws, crisp circular engraving, and dark ceramic heart-rate dome.',
      },
    ],
    referenceNotes:
      '49mm Natural Titanium case with sapphire crystal front. Confirm etched serial number inside the lower band slot.',
  },
];

const CERTIFICATES = [
  {
    certCode: 'TM-CERT-2026-1001',
    holderName: 'Arjun Karthik',
    issuerName: 'Trustmark Verification Academy',
    courseOrTitle: 'Certified Digital Forensics & Anti-Counterfeit Specialist',
    issueDate: '2026-08-15',
  },
  {
    certCode: 'TM-CERT-2026-1002',
    holderName: 'Priya Sundaram',
    issuerName: 'Indian Institute of Supply Chain Integrity',
    courseOrTitle: 'Enterprise Product Authenticity & 3D Twin Auditing',
    issueDate: '2026-10-02',
  },
];

async function main() {
  console.log('[seed] Seeding ProductCatalog...');
  for (const product of PRODUCTS) {
    const serializedHotspots = JSON.stringify(product.hotspotsJson);
    await prisma.productCatalog.upsert({
      where: { serialNumber: product.serialNumber },
      update: {
        brand: product.brand,
        modelName: product.modelName,
        category: product.category,
        mrpInr: product.mrpInr,
        modelType: product.modelType,
        model3dUrl: product.model3dUrl,
        hotspotsJson: serializedHotspots,
        referenceNotes: product.referenceNotes,
      },
      create: {
        ...product,
        hotspotsJson: serializedHotspots,
      },
    });
    console.log(`  ✔ ${product.modelName} (${product.serialNumber})`);
  }

  console.log('[seed] Seeding IssuedCertificate...');
  for (const cert of CERTIFICATES) {
    const sha256Hash = computeCertificateSha256(
      cert.certCode,
      cert.holderName,
      cert.issuerName,
      cert.issueDate,
    );
    await prisma.issuedCertificate.upsert({
      where: { certCode: cert.certCode },
      update: {
        holderName: cert.holderName,
        issuerName: cert.issuerName,
        courseOrTitle: cert.courseOrTitle,
        issueDate: cert.issueDate,
        sha256Hash,
      },
      create: {
        ...cert,
        sha256Hash,
      },
    });
    console.log(`  ✔ ${cert.certCode} — ${cert.holderName} (${sha256Hash.slice(0, 12)}...)`);
  }

  console.log('[seed] Done.');
}

main()
  .catch((error) => {
    console.error('[seed] Failed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

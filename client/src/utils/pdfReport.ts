import { jsPDF } from 'jspdf';
import type { VerificationLogRecord } from '../services/api';

function isAsciiPrintable(text: string): boolean {
  return /^[\x20-\x7E\r\n\t]*$/.test(text);
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleString('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  } catch {
    return iso;
  }
}

function getStatusRgb(status: string): [number, number, number] {
  if (status === 'VERIFIED') return [16, 185, 129];
  if (status === 'SUSPICIOUS') return [245, 158, 11];
  if (status === 'HIGH_RISK') return [239, 68, 68];
  return [100, 116, 139];
}

function sanitizeForPdf(text: string): string {
  return text
    .replace(/₹/g, 'INR ')
    .replace(/[^\x20-\x7E\n]/g, '')
    .trim();
}

function detectImageFormat(dataUrl: string): 'PNG' | 'JPEG' | 'WEBP' {
  if (dataUrl.startsWith('data:image/jpeg') || dataUrl.startsWith('data:image/jpg')) return 'JPEG';
  if (dataUrl.startsWith('data:image/webp')) return 'WEBP';
  return 'PNG';
}

function ensurePageSpace(doc: jsPDF, y: number, neededHeight: number): number {
  const pageHeight = doc.internal.pageSize.getHeight();
  if (y + neededHeight > pageHeight - 20) {
    doc.addPage();
    return 20;
  }
  return y;
}

function drawHeaderBanner(doc: jsPDF, title: string, subtitle: string, accentRgb: [number, number, number]) {
  const pageWidth = doc.internal.pageSize.getWidth();
  doc.setFillColor(5, 11, 14);
  doc.rect(0, 0, pageWidth, 34, 'F');

  doc.setFillColor(...accentRgb);
  doc.rect(0, 34, pageWidth, 2, 'F');

  doc.setTextColor(52, 211, 153);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('TRUSTMARK AI', 14, 12);

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.text(title, 14, 21);

  doc.setTextColor(148, 163, 184);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(subtitle, 14, 28);
}

function drawFooters(doc: jsPDF, reportId: string) {
  const totalPages = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.3);
    doc.line(14, pageHeight - 13, pageWidth - 14, pageHeight - 13);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `TRUSTMARK AI Verification Record • Report ID: ${reportId}`,
      14,
      pageHeight - 8,
    );
    doc.text(`Page ${i} of ${totalPages}`, pageWidth - 14, pageHeight - 8, {
      align: 'right',
    });
  }
}

function addSummaryGrid(doc: jsPDF, y: number, report: VerificationLogRecord): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  const statusRgb = getStatusRgb(report.status);

  doc.setFillColor(241, 245, 249);
  doc.roundedRect(14, y, pageWidth - 28, 30, 3, 3, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text('REPORT ID', 19, y + 7);
  doc.text('VERIFICATION TYPE', 84, y + 7);
  doc.text('TIMESTAMP', 132, y + 7);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text(report.id.slice(0, 26), 19, y + 13);
  doc.text(report.type, 84, y + 13);
  doc.text(sanitizeForPdf(formatDate(report.createdAt)), 132, y + 13);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text('SUBJECT / INPUT', 19, y + 21);
  doc.text('TRUST SCORE / VERDICT', 132, y + 21);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text(sanitizeForPdf(report.inputName).slice(0, 56), 19, y + 26.5);

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...statusRgb);
  doc.text(`${report.trustScore}/100  —  ${report.status.replace(/_/g, ' ')}`, 132, y + 26.5);

  return y + 38;
}

function addSectionTitle(doc: jsPDF, y: number, title: string): number {
  const nextY = ensurePageSpace(doc, y, 16);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(title, 14, nextY);
  doc.setDrawColor(16, 185, 129);
  doc.setLineWidth(0.6);
  doc.line(14, nextY + 2, 70, nextY + 2);
  return nextY + 8;
}

function addBulletList(doc: jsPDF, startY: number, items: string[]): number {
  const maxWidth = doc.internal.pageSize.getWidth() - 34;
  let y = startY;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(30, 41, 59);

  if (items.length === 0) {
    doc.text('No anomalies or specific findings recorded.', 18, y);
    return y + 8;
  }

  for (const item of items) {
    const clean = sanitizeForPdf(String(item)) || '(detail recorded)';
    const lines = doc.splitTextToSize(`• ${clean}`, maxWidth) as string[];
    y = ensurePageSpace(doc, y, lines.length * 5 + 3);
    doc.text(lines, 16, y);
    y += lines.length * 5 + 1.5;
  }
  return y + 4;
}

function addHeatmapImageIfPresent(doc: jsPDF, startY: number, heatmapBase64: string | null): number {
  if (!heatmapBase64 || !heatmapBase64.startsWith('data:image/')) {
    return startY;
  }
  let y = addSectionTitle(doc, startY, 'ELA Forensic Tampering Heatmap');
  y = ensurePageSpace(doc, y, 78);
  try {
    const fmt = detectImageFormat(heatmapBase64);
    const imgWidth = doc.internal.pageSize.getWidth() - 28;
    const imgHeight = 72;
    doc.addImage(heatmapBase64, fmt, 14, y, imgWidth, imgHeight, undefined, 'FAST');
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      'Color Legend: Blue/Green = uniform compression | Yellow/Red = elevated compression mismatch / potential edit.',
      14,
      y + imgHeight + 5,
    );
    return y + imgHeight + 12;
  } catch {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text('Heatmap preview could not be embedded in this PDF build.', 14, y + 4);
    return y + 12;
  }
}

export function flattenMetadataRows(metadata: Record<string, unknown> | null): Array<[string, string]> {
  if (!metadata) return [];
  const rows: Array<[string, string]> = [];
  for (const [key, value] of Object.entries(metadata)) {
    if (
      key === 'maskedPreviewBase64' ||
      key === 'elaHeatmapBase64' ||
      key === 'previewBase64'
    ) {
      continue;
    }
    if (value === null || value === undefined) {
      rows.push([key, '—']);
    } else if (typeof value === 'object') {
      const serialized = JSON.stringify(value);
      rows.push([key, serialized.length > 140 ? `${serialized.slice(0, 140)}…` : serialized]);
    } else {
      rows.push([key, String(value)]);
    }
  }
  return rows;
}

export function downloadFullVerificationPdf(report: VerificationLogRecord): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const statusRgb = getStatusRgb(report.status);
  const maxWidth = doc.internal.pageSize.getWidth() - 28;

  drawHeaderBanner(
    doc,
    'Full Verification Report',
    'Verify Authenticity. Detect Fraud. Build Digital Trust.',
    statusRgb,
  );

  let y = addSummaryGrid(doc, 43, report);

  // Plain-Language AI Summary
  y = addSectionTitle(doc, y, 'AI Authenticity Summary');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(30, 41, 59);
  const enLines = doc.splitTextToSize(sanitizeForPdf(report.aiExplanationEn), maxWidth) as string[];
  y = ensurePageSpace(doc, y, enLines.length * 5 + 6);
  doc.text(enLines, 14, y);
  y += enLines.length * 5 + 4;

  if (report.aiExplanationTa && isAsciiPrintable(report.aiExplanationTa)) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    const taLines = doc.splitTextToSize(
      `Tanglish Summary: ${report.aiExplanationTa}`,
      maxWidth,
    ) as string[];
    y = ensurePageSpace(doc, y, taLines.length * 4.8 + 4);
    doc.text(taLines, 14, y);
    y += taLines.length * 4.8 + 6;
  }

  // Findings Checklist
  const findings = Array.isArray(report.findingsJson) ? report.findingsJson.map(String) : [];
  y = addSectionTitle(doc, y, 'Forensic Findings Checklist');
  y = addBulletList(doc, y, findings);

  // Dedicated 3D Model Technical Audit Table (when verifying .GLB/.GLTF/.OBJ/.STL)
  if (report.metadataJson?.sourceKind === 'MODEL_3D') {
    const m = report.metadataJson;
    y = addSectionTitle(doc, y, '3D Model Technical Audit');
    const techRows: Array<[string, string]> = [
      ['Format', String(m.modelFormat ?? '—')],
      ['Vertices', Number(m.vertices ?? 0).toLocaleString()],
      ['Triangles', Number(m.triangles ?? 0).toLocaleString()],
      ['Meshes', String(m.meshes ?? 0)],
      ['Textures', String(m.textures ?? 0)],
      ['Normals', m.hasNormals ? 'Valid' : 'Missing / Auto-computed'],
      ['Dimensions (W x H x D)', String(m.dimensionsLabel ?? '—')],
      ['Header Signature', `${String(m.magicSignature ?? '—')} (${m.headerValid ? 'Valid' : 'Invalid'})`],
      ['Integrity Status', String(m.integrityStatus ?? '—')],
      ['SHA-256 Hash', String(m.sha256Hash ?? '—')],
    ];
    doc.setFontSize(8.5);
    for (const [k, v] of techRows) {
      const valLines = doc.splitTextToSize(sanitizeForPdf(v), maxWidth - 52) as string[];
      y = ensurePageSpace(doc, y, Math.max(6, valLines.length * 4.2 + 2));
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(21, 128, 61);
      doc.text(k, 14, y);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(15, 23, 42);
      doc.text(valLines, 66, y);
      y += Math.max(5.5, valLines.length * 4.2 + 1.5);
    }
    y += 4;
  }

  // ELA Heatmap
  y = addHeatmapImageIfPresent(doc, y, report.elaHeatmapBase64);

  // Metadata Audit Table
  const metaRows = flattenMetadataRows(report.metadataJson);
  if (metaRows.length > 0) {
    y = addSectionTitle(doc, y, 'Metadata Audit Log');
    doc.setFontSize(8.5);
    for (const [k, v] of metaRows.slice(0, 20)) {
      const valLines = doc.splitTextToSize(sanitizeForPdf(v), maxWidth - 52) as string[];
      y = ensurePageSpace(doc, y, Math.max(6, valLines.length * 4.2 + 2));
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(71, 85, 105);
      doc.text(k, 14, y);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(15, 23, 42);
      doc.text(valLines, 66, y);
      y += Math.max(5.5, valLines.length * 4.2 + 1.5);
    }
  }

  drawFooters(doc, report.id);
  doc.save(`trustmark-report-${report.id}.pdf`);
}

export function downloadConsumerEvidencePackPdf(report: VerificationLogRecord): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const maxWidth = doc.internal.pageSize.getWidth() - 28;
  const accentRgb: [number, number, number] =
    report.status === 'HIGH_RISK' ? [239, 68, 68] : [245, 158, 11];

  drawHeaderBanner(
    doc,
    'Refund & Consumer Claim Evidence Pack',
    'Structured Dispute Dossier for Amazon India, Flipkart & National Consumer Helpline (1915)',
    accentRgb,
  );

  let y = addSummaryGrid(doc, 43, report);

  // Alert Callout
  doc.setFillColor(254, 242, 242);
  doc.setDrawColor(...accentRgb);
  doc.setLineWidth(0.5);
  doc.roundedRect(14, y, maxWidth, 16, 2, 2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(153, 27, 27);
  doc.text('DISPUTE DETERMINATION: AUTHENTICITY / INTEGRITY CONCERN FLAGGED', 18, y + 6.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(127, 29, 29);
  doc.text(
    `Automated verification recorded a Trust Score of ${report.trustScore}/100 (${report.status.replace(/_/g, ' ')}).`,
    18,
    y + 12,
  );
  y += 23;

  // Failed Checks & Evidence
  const findings = Array.isArray(report.findingsJson) ? report.findingsJson.map(String) : [];
  y = addSectionTitle(doc, y, 'Failed Authenticity Checks & Risk Signals');
  y = addBulletList(doc, y, findings);

  // Embedded ELA Heatmap
  y = addHeatmapImageIfPresent(doc, y, report.elaHeatmapBase64);

  // Ready-to-Submit Refund / Complaint Template
  y = addSectionTitle(doc, y, 'Ready-to-Submit Refund & Complaint Template');
  y = ensurePageSpace(doc, y, 68);

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(148, 163, 184);
  doc.roundedRect(14, y, maxWidth, 64, 2, 2, 'FD');

  const templateText = [
    `Subject: Request for Full Refund — Suspected Counterfeit / Tampered Item (Ref: ${report.id})`,
    '',
    'To: Grievance Officer / Escalations Team (Amazon India / Flipkart / National Consumer Helpline 1915)',
    '',
    `I am submitting a formal complaint regarding "${sanitizeForPdf(report.inputName)}". Independent`,
    `digital authenticity verification via TRUSTMARK AI on ${sanitizeForPdf(formatDate(report.createdAt))}`,
    `returned a Trust Score of ${report.trustScore}/100 (${report.status.replace(/_/g, ' ')}).`,
    '',
    'Order ID: ______________________   Purchase Date: __________________',
    'Seller Name: ___________________   Amount Paid (INR): ______________',
    'Buyer Name & Contact: ______________________________________________',
    '',
    'Requested Resolution: Immediate full refund, pickup/reversal of suspected item,',
    'and seller compliance review under the Consumer Protection Act, 2019 (India).',
  ];

  doc.setFont('courier', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(15, 23, 42);
  doc.text(templateText, 18, y + 6.5);
  y += 72;

  // Filing Guidance
  y = ensurePageSpace(doc, y, 22);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text('Recommended Filing Channels (India):', 14, y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  doc.text('1. Marketplace A-to-Z / SuperCoin / Return Dispute Desk (attach this PDF).', 14, y + 5.5);
  doc.text('2. National Consumer Helpline (NCH): Call 1915 or submit at https://consumerhelpline.gov.in', 14, y + 10.5);
  doc.text('3. e-Daakhil Online Consumer Commission Portal: https://edaakhil.nic.in', 14, y + 15.5);

  drawFooters(doc, report.id);
  doc.save(`trustmark-evidence-pack-${report.id}.pdf`);
}

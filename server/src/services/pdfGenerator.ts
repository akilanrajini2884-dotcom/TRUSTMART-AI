import PDFDocument from 'pdfkit';
import type { FindingItem } from '../types/verification';

interface PrintableReport {
  id: string;
  type: string;
  inputName: string;
  inputHash: string;
  trustScore: number;
  status: string;
  tamperScore: number;
  qrValid: boolean | null;
  findings: FindingItem[];
  reasons: string[];
  suggestions: string[];
  explanationEn: string;
  explanationTa: string;
  elaHeatmapBase64?: string | null;
  createdAt: Date | string;
}

function getStatusColor(status: string): string {
  if (status === 'VERIFIED') return '#10B981';
  if (status === 'SUSPICIOUS') return '#F59E0B';
  if (status === 'HIGH_RISK') return '#EF4444';
  return '#64748B';
}

function getFindingColor(status: string): string {
  if (status === 'pass') return '#047857';
  if (status === 'warn') return '#B45309';
  return '#B91C1C';
}

function safeText(text: string): string {
  return String(text ?? '')
    .replace(/₹/g, 'INR ')
    .replace(/[^\x20-\x7E\n]/g, '')
    .trim();
}

export function streamVerificationPdf(report: PrintableReport): PDFKit.PDFDocument {
  const doc = new PDFDocument({
    size: 'A4',
    margin: 44,
    info: {
      Title: `TRUSTMARK AI Verification Report — ${report.id}`,
      Author: 'TRUSTMARK AI Digital Trust Platform',
    },
  });

  const pageWidth = doc.page.width;
  const contentWidth = pageWidth - 88;
  const accentHex = getStatusColor(report.status);

  // Header Banner (Deep Obsidian + Cobalt Accent Stripe)
  doc.rect(0, 0, pageWidth, 88).fill('#0F172A');
  doc.rect(0, 88, pageWidth, 4).fill('#2563EB');

  doc.fillColor('#22D3EE').font('Helvetica-Bold').fontSize(10).text('TRUSTMARK AI — DIGITAL TRUST PLATFORM', 44, 24);
  doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(20).text('Verification Audit Report', 44, 40);
  doc
    .fillColor('#94A3B8')
    .font('Helvetica')
    .fontSize(9)
    .text('Verify Authenticity. Detect Fraud. Build Digital Trust.', 44, 65);

  // Trust Score Pill (Top Right)
  doc.roundedRect(pageWidth - 150, 20, 106, 52, 8).fill('#1E293B');
  doc.fillColor(accentHex).font('Helvetica-Bold').fontSize(22).text(`${report.trustScore}%`, pageWidth - 150, 28, {
    width: 106,
    align: 'center',
  });
  doc
    .fillColor('#F8FAFC')
    .font('Helvetica-Bold')
    .fontSize(8)
    .text(report.status.replace(/_/g, ' '), pageWidth - 150, 54, {
      width: 106,
      align: 'center',
    });

  let y = 112;

  // Summary Metadata Card
  doc.roundedRect(44, y, contentWidth, 86, 8).fillAndStroke('#F8FAFC', '#E2E8F0');
  const col1 = 58;
  const col2 = 310;

  doc.fillColor('#64748B').font('Helvetica-Bold').fontSize(8);
  doc.text('REPORT ID', col1, y + 12);
  doc.text('VERIFICATION TYPE', col2, y + 12);
  doc.fillColor('#0F172A').font('Helvetica').fontSize(10);
  doc.text(report.id, col1, y + 23, { width: 235 });
  doc.text(report.type, col2, y + 23);

  doc.fillColor('#64748B').font('Helvetica-Bold').fontSize(8);
  doc.text('SUBMITTED ITEM', col1, y + 42);
  doc.text('TAMPER / QR CHECK', col2, y + 42);
  doc.fillColor('#0F172A').font('Helvetica').fontSize(10);
  doc.text(safeText(report.inputName).slice(0, 42), col1, y + 53, { width: 240 });
  const qrLabel = report.qrValid === true ? 'QR Valid' : report.qrValid === false ? 'QR Invalid' : 'QR Not Present';
  doc.text(`ELA: ${Math.round(report.tamperScore)}/100  |  ${qrLabel}`, col2, y + 53);

  doc.fillColor('#64748B').font('Helvetica-Bold').fontSize(7.5).text('SHA-256 INPUT HASH', col1, y + 69);
  doc
    .fillColor('#1D4ED8')
    .font('Courier')
    .fontSize(7.5)
    .text(report.inputHash || 'N/A', col1 + 92, y + 69, { width: contentWidth - 110 });

  y += 108;

  // Bilingual AI Explanation
  doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(12).text('Executive Summary', 44, y);
  doc.rect(44, y + 16, 48, 2).fill('#2563EB');
  y += 26;

  doc.fillColor('#334155').font('Helvetica').fontSize(9.5).text(safeText(report.explanationEn), 44, y, {
    width: contentWidth,
    lineGap: 2,
  });
  y = doc.y + 8;

  if (report.explanationTa) {
    doc
      .fillColor('#475569')
      .font('Helvetica-Oblique')
      .fontSize(9)
      .text(`Tanglish Summary: ${safeText(report.explanationTa)}`, 44, y, {
        width: contentWidth,
        lineGap: 2,
      });
    y = doc.y + 14;
  }

  // Findings Table
  if (y > 620) {
    doc.addPage();
    y = 48;
  }
  doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(12).text('Forensic Findings Breakdown', 44, y);
  doc.rect(44, y + 16, 48, 2).fill('#2563EB');
  y += 26;

  // Table header
  doc.rect(44, y, contentWidth, 22).fill('#0F172A');
  doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(8);
  doc.text('CHECK', 54, y + 7, { width: 135 });
  doc.text('RESULT', 195, y + 7, { width: 55 });
  doc.text('DETAIL', 255, y + 7, { width: contentWidth - 220 });
  y += 22;

  const findings = report.findings.length > 0
    ? report.findings
    : [{ label: 'Baseline Audit', status: 'warn' as const, detail: 'No detailed checks recorded.' }];

  for (let i = 0; i < findings.length; i++) {
    const f = findings[i];
    const rowDetail = safeText(f.detail);
    const estHeight = Math.max(24, doc.heightOfString(rowDetail, { width: contentWidth - 220 }) + 12);
    if (y + estHeight > doc.page.height - 60) {
      doc.addPage();
      y = 48;
    }

    doc.rect(44, y, contentWidth, estHeight).fill(i % 2 === 0 ? '#FFFFFF' : '#F8FAFC');
    doc.rect(44, y + estHeight - 0.5, contentWidth, 0.5).fill('#E2E8F0');

    doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(8.5).text(safeText(f.label), 54, y + 7, {
      width: 135,
    });
    doc
      .fillColor(getFindingColor(f.status))
      .font('Helvetica-Bold')
      .fontSize(8)
      .text(f.status.toUpperCase(), 195, y + 7, { width: 55 });
    doc.fillColor('#334155').font('Helvetica').fontSize(8.5).text(rowDetail, 255, y + 7, {
      width: contentWidth - 220,
    });
    y += estHeight;
  }

  y += 18;

  // Reasons & Suggestions
  const drawBulletSection = (title: string, items: string[]) => {
    if (!items.length) return;
    if (y > doc.page.height - 100) {
      doc.addPage();
      y = 48;
    }
    doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(11).text(title, 44, y);
    doc.rect(44, y + 15, 42, 2).fill('#06B6D4');
    y += 23;

    doc.fillColor('#334155').font('Helvetica').fontSize(9);
    for (const item of items) {
      const cleaned = `• ${safeText(item)}`;
      const h = doc.heightOfString(cleaned, { width: contentWidth - 8 }) + 4;
      if (y + h > doc.page.height - 56) {
        doc.addPage();
        y = 48;
      }
      doc.text(cleaned, 48, y, { width: contentWidth - 8 });
      y += h + 2;
    }
    y += 10;
  };

  drawBulletSection('Key Reasons', report.reasons);
  drawBulletSection('Actionable Suggestions', report.suggestions);

  // Embedded ELA Heatmap image (when present as base64 PNG/JPEG)
  if (report.elaHeatmapBase64 && report.elaHeatmapBase64.startsWith('data:image/')) {
    const base64Part = report.elaHeatmapBase64.split(',')[1];
    if (base64Part) {
      try {
        const imgBuf = Buffer.from(base64Part, 'base64');
        if (y + 210 > doc.page.height - 56) {
          doc.addPage();
          y = 48;
        }
        doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(11).text('ELA Tampering Heatmap', 44, y);
        doc.rect(44, y + 15, 42, 2).fill('#F59E0B');
        y += 24;
        doc.image(imgBuf, 44, y, { fit: [contentWidth, 180], align: 'center' });
        y += 192;
      } catch {
        // Ignore unembeddable image formats gracefully
      }
    }
  }

  // Footer line
  const footerY = doc.page.height - 34;
  doc.rect(44, footerY - 8, contentWidth, 0.5).fill('#CBD5E1');
  const ts = new Date(report.createdAt).toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  doc
    .fillColor('#64748B')
    .font('Helvetica')
    .fontSize(7.5)
    .text(`TRUSTMARK AI • Report ${report.id} • Generated ${safeText(ts)}`, 44, footerY, {
      width: contentWidth,
      align: 'center',
    });

  doc.end();
  return doc;
}

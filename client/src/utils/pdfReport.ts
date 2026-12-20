import type { VerificationLogRecord } from '../services/api';

function safeText(text: string): string {
  return String(text ?? '')
    .replace(/₹/g, 'INR ')
    .replace(/[^\x20-\x7E\n]/g, '')
    .trim();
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

export async function downloadFullVerificationPdf(report: VerificationLogRecord): Promise<void> {
  // True on-demand dynamic import — jsPDF is NEVER downloaded on initial page load
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const maxWidth = pageWidth - 28;
  const statusRgb = getStatusRgb(report.status);

  const ensureSpace = (y: number, needed: number): number => {
    if (y + needed > doc.internal.pageSize.getHeight() - 18) {
      doc.addPage();
      return 20;
    }
    return y;
  };

  // Header
  doc.setFillColor(17, 24, 39);
  doc.rect(0, 0, pageWidth, 34, 'F');
  doc.setFillColor(163, 230, 53);
  doc.rect(0, 34, pageWidth, 2, 'F');

  doc.setTextColor(190, 242, 100);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('TRUSTMARK AI — DIGITAL TRUST PLATFORM', 14, 12);
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.text('Verification Audit Report', 14, 21);
  doc.setTextColor(148, 163, 184);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text('Verify Authenticity. Detect Fraud. Build Digital Trust.', 14, 28);

  // Score box
  doc.setFillColor(30, 41, 59);
  doc.roundedRect(pageWidth - 52, 8, 38, 19, 3, 3, 'F');
  doc.setTextColor(...statusRgb);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(report.status === 'UNABLE_TO_VERIFY' ? 'N/A' : `${report.trustScore}%`, pageWidth - 33, 17, {
    align: 'center',
  });
  doc.setTextColor(248, 250, 252);
  doc.setFontSize(6.5);
  doc.text(report.status.replace(/_/g, ' '), pageWidth - 33, 23, { align: 'center' });

  let y = 44;

  // Summary block
  doc.setFillColor(249, 250, 251);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(14, y, maxWidth, 30, 2, 2, 'FD');

  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(100, 116, 139);
  doc.text('REPORT ID', 18, y + 6.5);
  doc.text('TYPE', 92, y + 6.5);
  doc.text('TIMESTAMP', 132, y + 6.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(17, 24, 39);
  doc.text(report.id.slice(0, 30), 18, y + 12);
  doc.text(report.type, 92, y + 12);
  doc.text(safeText(formatDate(report.createdAt)), 132, y + 12);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text('ITEM', 18, y + 19.5);
  doc.text('SHA-256 HASH', 92, y + 19.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(17, 24, 39);
  doc.text(safeText(report.inputName).slice(0, 42), 18, y + 25);
  doc.setFont('courier', 'normal');
  doc.setFontSize(6.5);
  doc.setTextColor(101, 163, 13);
  doc.text((report.inputHash || 'N/A').slice(0, 64), 92, y + 25);

  y += 38;

  // Explanation
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(17, 24, 39);
  doc.text('Executive Summary', 14, y);
  y += 6;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(51, 65, 85);
  const enLines = doc.splitTextToSize(safeText(report.explanationEn), maxWidth) as string[];
  doc.text(enLines, 14, y);
  y += enLines.length * 4.5 + 3;

  if (report.explanationTa) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    const taLines = doc.splitTextToSize(
      `Tanglish: ${safeText(report.explanationTa)}`,
      maxWidth,
    ) as string[];
    doc.text(taLines, 14, y);
    y += taLines.length * 4.2 + 5;
  }

  // Findings
  y = ensureSpace(y, 20);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(17, 24, 39);
  doc.text('Forensic Findings', 14, y);
  y += 6;

  for (const f of report.findings) {
    const line = `[${f.status.toUpperCase()}] ${safeText(f.label)}: ${safeText(f.detail)}`;
    const lines = doc.splitTextToSize(line, maxWidth - 4) as string[];
    y = ensureSpace(y, lines.length * 4.5 + 3);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    if (f.status === 'pass') doc.setTextColor(4, 120, 87);
    else if (f.status === 'warn') doc.setTextColor(180, 83, 9);
    else doc.setTextColor(185, 28, 28);
    doc.text(lines, 16, y);
    y += lines.length * 4.5 + 2;
  }

  const writeList = (title: string, items: string[]) => {
    if (!items.length) return;
    y = ensureSpace(y + 4, 18);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(17, 24, 39);
    doc.text(title, 14, y);
    y += 5.5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(51, 65, 85);
    for (const item of items) {
      const lines = doc.splitTextToSize(`• ${safeText(item)}`, maxWidth - 4) as string[];
      y = ensureSpace(y, lines.length * 4.5 + 2);
      doc.text(lines, 16, y);
      y += lines.length * 4.5 + 1.5;
    }
  };

  writeList('Key Reasons', report.reasons);
  writeList('Actionable Suggestions', report.suggestions);

  doc.save(`trustmark-report-${report.id}.pdf`);
}

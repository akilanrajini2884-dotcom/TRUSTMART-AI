function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface PrintableCertificateInput {
  certCode: string;
  holderName: string;
  issuerName: string;
  courseOrTitle: string;
  issueDate: string;
  sha256Hash: string;
  qrCodeDataUrl: string;
}

export function buildPrintableCertificateHtml(data: PrintableCertificateInput): string {
  const safeCode = escapeHtml(data.certCode);
  const safeHolder = escapeHtml(data.holderName);
  const safeIssuer = escapeHtml(data.issuerName);
  const safeTitle = escapeHtml(data.courseOrTitle);
  const safeDate = escapeHtml(data.issueDate);
  const safeHash = escapeHtml(data.sha256Hash);

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>TRUSTMARK AI Certificate — ${safeCode}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: 'Segoe UI', system-ui, -apple-system, sans-serif;
      background: #050B0E;
      color: #F1F5F9;
      display: flex;
      justify-content: center;
      padding: 32px;
    }
    .sheet {
      width: 960px;
      background: linear-gradient(145deg, #071217 0%, #050B0E 100%);
      border: 2px solid #10B981;
      border-radius: 16px;
      padding: 48px;
      box-shadow: 0 0 48px rgba(16, 185, 129, 0.18);
      position: relative;
    }
    .brand {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 1px solid rgba(16, 185, 129, 0.25);
      padding-bottom: 20px;
      margin-bottom: 36px;
    }
    .logo {
      font-size: 24px;
      font-weight: 800;
      letter-spacing: 0.08em;
      color: #34D399;
    }
    .tagline { font-size: 12px; color: #94A3B8; margin-top: 4px; }
    .code {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 13px;
      color: #22D3EE;
      border: 1px solid rgba(6, 182, 212, 0.4);
      padding: 6px 12px;
      border-radius: 999px;
      background: rgba(6, 182, 212, 0.08);
    }
    .subtitle { text-transform: uppercase; letter-spacing: 0.18em; font-size: 12px; color: #34D399; }
    .holder { font-size: 42px; font-weight: 700; margin: 16px 0 12px; color: #FFFFFF; }
    .course { font-size: 22px; color: #E2E8F0; margin-bottom: 24px; }
    .issuer-line { font-size: 15px; color: #94A3B8; margin-bottom: 36px; }
    .issuer-line strong { color: #F8FAFC; }
    .footer {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 24px;
      border-top: 1px solid rgba(16, 185, 129, 0.25);
      padding-top: 24px;
    }
    .hash-label { font-size: 11px; text-transform: uppercase; letter-spacing: 0.1em; color: #94A3B8; }
    .hash {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 12px;
      color: #34D399;
      word-break: break-all;
      margin-top: 6px;
      max-width: 620px;
    }
    .qr {
      background: #FFFFFF;
      padding: 8px;
      border-radius: 8px;
      width: 128px;
      height: 128px;
    }
    .qr img { width: 100%; height: 100%; display: block; }
    @media print {
      body { background: #FFFFFF; padding: 0; }
      .sheet { box-shadow: none; width: 100%; border-radius: 0; }
    }
  </style>
</head>
<body>
  <article class="sheet">
    <div class="brand">
      <div>
        <div class="logo">TRUSTMARK AI</div>
        <div class="tagline">Verify Authenticity. Detect Fraud. Build Digital Trust.</div>
      </div>
      <div class="code">${safeCode}</div>
    </div>

    <div class="subtitle">Cryptographically Verified Certificate</div>
    <h1 class="holder">${safeHolder}</h1>
    <p class="course">${safeTitle}</p>
    <p class="issuer-line">
      Issued by <strong>${safeIssuer}</strong> on <strong>${safeDate}</strong>
    </p>

    <div class="footer">
      <div>
        <div class="hash-label">SHA-256 Authenticity Digest</div>
        <div class="hash">${safeHash}</div>
      </div>
      <div class="qr">
        <img src="${data.qrCodeDataUrl}" alt="Verification QR Code for ${safeCode}" />
      </div>
    </div>
  </article>
</body>
</html>`;
}

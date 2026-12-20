import type { FindingItem, VerificationStatus, VerificationType } from '../types/verification';

interface ExplanationInput {
  type: VerificationType;
  status: VerificationStatus;
  trustScore: number;
  subject: string;
  findings: FindingItem[];
  reasons?: string[];
  suggestions?: string[];
}

export function buildBilingualExplanation(input: ExplanationInput): {
  explanationEn: string;
  explanationTa: string;
  reasons: string[];
  suggestions: string[];
} {
  const subjectLabel = input.subject || 'submitted item';
  const failed = input.findings.filter((f) => f.status === 'fail');
  const warned = input.findings.filter((f) => f.status === 'warn');
  const passed = input.findings.filter((f) => f.status === 'pass');

  const reasons =
    input.reasons && input.reasons.length > 0
      ? input.reasons
      : [
          ...failed.map((f) => `${f.label}: ${f.detail}`),
          ...warned.slice(0, 2).map((f) => `${f.label}: ${f.detail}`),
          ...(failed.length === 0 && warned.length === 0
            ? passed.slice(0, 3).map((f) => `${f.label}: ${f.detail}`)
            : []),
        ];

  let suggestions = input.suggestions && input.suggestions.length > 0 ? input.suggestions : [];
  if (suggestions.length === 0) {
    if (input.status === 'VERIFIED') {
      suggestions = [
        'Save or share the minted Digital Trust Passport QR for future resale or employer verification.',
        'Retain the original invoice or issuer email alongside this verification report.',
      ];
    } else if (input.status === 'SUSPICIOUS') {
      suggestions = [
        'Request the original unaltered file or clearer high-resolution photo showing the serial/QR label.',
        'Cross-check directly with the official brand warranty portal or issuing organization before accepting.',
      ];
    } else if (input.status === 'HIGH_RISK') {
      suggestions = [
        'Do NOT proceed with purchase, payment, or credential acceptance based on this item.',
        'Download the PDF verification report and report suspected fraud or tampering to the issuer/platform.',
      ];
    } else {
      suggestions = [
        'Upload a sharper, uncropped image or original PDF containing a readable QR code or serial number.',
        'Enter the exact serial number or certificate ID manually to run a direct database lookup.',
      ];
    }
  }

  if (input.status === 'VERIFIED') {
    return {
      explanationEn: `Verified & Authentic (${input.trustScore}%): ${input.type} check for "${subjectLabel}" passed all critical integrity, database, and authenticity checks.`,
      explanationTa: `Nalla result! "${subjectLabel}" verified (${input.trustScore}%). Database match, QR/hash check, matrum tamper detection ellame sariya pass aayiduchu.`,
      reasons,
      suggestions,
    };
  }

  if (input.status === 'SUSPICIOUS') {
    return {
      explanationEn: `Suspicious / Needs Further Check (${input.trustScore}%): ${input.type} verification for "${subjectLabel}" detected minor anomalies or missing confirmation data. Perform a manual check before trusting.`,
      explanationTa: `Sandhegam (${input.trustScore}%): "${subjectLabel}" check-la sila chinnadha doubt/warning vandhurukku. Official portal illa issuer kitta oru dhadava confirm pannitu nambunga.`,
      reasons,
      suggestions,
    };
  }

  if (input.status === 'HIGH_RISK') {
    return {
      explanationEn: `High Risk / Likely Fake (${input.trustScore}%): ${input.type} verification for "${subjectLabel}" flagged serious integrity, revocation, or tampering issues. Avoid trusting this item.`,
      explanationTa: `Echarikkai! High Risk (${input.trustScore}%): "${subjectLabel}" fake illa tampered/revoked aaga chance romba adhigam. Idhai accept pannவோ vaangavோ vendaam.`,
      reasons,
      suggestions,
    };
  }

  return {
    explanationEn: `Unable to Verify (${input.trustScore}%): Not enough readable data was found for "${subjectLabel}". Upload a clearer image or supply a valid serial/certificate ID.`,
    explanationTa: `Verify panna mudiyala (${input.trustScore}%): "${subjectLabel}"-la podhumaana clear-ana detail/QR illa. Clear photo illa serial/certificate number kuduthu try pannunga.`,
    reasons,
    suggestions,
  };
}

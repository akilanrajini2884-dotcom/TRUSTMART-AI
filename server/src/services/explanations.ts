import type { VerificationStatus, VerificationType } from '../types/verification';

interface ExplanationInput {
  type: VerificationType;
  status: VerificationStatus;
  trustScore: number;
  subject: string;
  findings: string[];
}

export function buildBilingualExplanation(input: ExplanationInput): {
  aiExplanationEn: string;
  aiExplanationTa: string;
} {
  const topFindingsEn = input.findings.slice(0, 3).join(' ');
  const subjectLabel = input.subject || 'submitted item';

  if (input.status === 'VERIFIED') {
    return {
      aiExplanationEn: `${input.type} verification for "${subjectLabel}" passed with a high trust score of ${input.trustScore}/100. ${
        topFindingsEn || 'No tampering or counterfeit anomalies were detected.'
      }`,
      aiExplanationTa: `"${subjectLabel}" க்கான ${input.type} சரிபார்ப்பு ${input.trustScore}/100 நம்பிக்கை மதிப்பெண்ணுடன் வெற்றிகரமாக உறுதிப்படுத்தப்பட்டது. எந்தவித மாற்றம் அல்லது போலி அறிகுறிகளும் கண்டறியப்படவில்லை.`,
    };
  }

  if (input.status === 'SUSPICIOUS') {
    return {
      aiExplanationEn: `${input.type} verification for "${subjectLabel}" returned a suspicious trust score of ${input.trustScore}/100. Manual inspection is recommended before trusting this item. ${topFindingsEn}`,
      aiExplanationTa: `"${subjectLabel}" க்கான ${input.type} சரிபார்ப்பு ${input.trustScore}/100 என சந்தேகத்திற்குரிய மதிப்பெண்ணை வழங்கியுள்ளது. இதை நம்புவதற்கு முன் நேரில் அல்லது அதிகாரப்பூர்வமாக மீண்டும் சரிபார்க்கவும்.`,
    };
  }

  if (input.status === 'HIGH_RISK') {
    return {
      aiExplanationEn: `Alert: ${input.type} verification for "${subjectLabel}" flagged HIGH RISK with a trust score of ${input.trustScore}/100. Do not proceed with purchase or acceptance without direct issuer confirmation. ${topFindingsEn}`,
      aiExplanationTa: `எச்சரிக்கை: "${subjectLabel}" க்கான ${input.type} சரிபார்ப்பு ${input.trustScore}/100 மதிப்பெண்ணுடன் அதிக ஆபத்து எனக் குறிக்கப்பட்டுள்ளது. அதிகாரப்பூர்வ உறுதிப்படுத்தல் இன்றி இதை வாங்கவோ ஏற்கவோ வேண்டாம்.`,
    };
  }

  return {
    aiExplanationEn: `${input.type} verification for "${subjectLabel}" could not be conclusively verified (score ${input.trustScore}/100). ${
      topFindingsEn || 'Additional reference data is required.'
    }`,
    aiExplanationTa: `"${subjectLabel}" க்கான ${input.type} சரிபார்ப்பை உறுதியாக முடிக்க முடியவில்லை (மதிப்பெண் ${input.trustScore}/100). கூடுதல் அதிகாரப்பூர்வ விவரங்கள் தேவைப்படுகின்றன.`,
  };
}

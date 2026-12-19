import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { QRCodeCanvas } from 'qrcode.react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileWarning,
  Flame,
  Languages,
  Loader2,
  QrCode,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Stamp,
  X,
} from 'lucide-react';
import { TrustGauge, getOfficialStatusMeta } from '../components/TrustGauge';
import { useSettings } from '../context/SettingsContext';
import {
  createPassport,
  extractApiError,
  fetchReportById,
  type ApiDiagnosticError,
  type PassportResponse,
  type VerificationLogDetail,
} from '../services/api';
import {
  downloadConsumerEvidencePackPdf,
  downloadFullVerificationPdf,
  flattenMetadataRows,
} from '../utils/pdfReport';

function formatTimestamp(iso: string): string {
  try {
    return new Date(iso).toLocaleString('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  } catch {
    return iso;
  }
}

export function ReportPage() {
  const { id } = useParams<{ id: string }>();
  const { settings } = useSettings();
  const [report, setReport] = useState<VerificationLogDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiDiagnosticError | null>(null);
  const [explainLang, setExplainLang] = useState<'en' | 'ta'>(settings.defaultLanguage);
  const [copiedId, setCopiedId] = useState(false);

  useEffect(() => {
    setExplainLang(settings.defaultLanguage);
  }, [settings.defaultLanguage]);

  const [showMintModal, setShowMintModal] = useState(false);
  const [mintProductName, setMintProductName] = useState('');
  const [mintSerial, setMintSerial] = useState('');
  const [mintOwner, setMintOwner] = useState('');
  const [minting, setMinting] = useState(false);
  const [mintError, setMintError] = useState<ApiDiagnosticError | null>(null);
  const [mintedPassport, setMintedPassport] = useState<PassportResponse | null>(null);
  const [copiedPassportUrl, setCopiedPassportUrl] = useState(false);

  const [showMaskedPreview, setShowMaskedPreview] = useState(false);

  useEffect(() => {
    if (!id) {
      setError({ message: 'Missing report ID in route.' });
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);
    setError(null);
    setMintedPassport(null);

    fetchReportById(id)
      .then((data) => {
        if (!active) return;
        setReport(data);
        setMintProductName(data.inputName || '');
        const metaSerial =
          typeof data.metadataJson?.serialNumber === 'string'
            ? data.metadataJson.serialNumber
            : typeof data.metadataJson?.matchedCertCode === 'string'
              ? data.metadataJson.matchedCertCode
              : '';
        setMintSerial(metaSerial);
      })
      .catch((err) => {
        if (!active) return;
        setError(extractApiError(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id]);

  const metadataRows = useMemo(
    () => (report ? flattenMetadataRows(report.metadataJson) : []),
    [report],
  );

  const maskedPreviewSrc =
    report && typeof report.metadataJson?.maskedPreviewBase64 === 'string'
      ? report.metadataJson.maskedPreviewBase64
      : null;

  const handleCopyReportId = async () => {
    if (!report) return;
    try {
      await navigator.clipboard.writeText(report.id);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 1800);
    } catch {
      setCopiedId(false);
    }
  };

  const handleMintSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!report) return;
    setMintError(null);
    setMinting(true);

    try {
      const response = await createPassport({
        verificationLogId: report.id,
        productName: mintProductName.trim(),
        serialNumber: mintSerial.trim(),
        ownerName: mintOwner.trim(),
      });
      setMintedPassport(response);
      setShowMintModal(false);
      setReport((prev) =>
        prev
          ? {
              ...prev,
              passports: [response.passport, ...(prev.passports ?? [])],
            }
          : prev,
      );
    } catch (err) {
      setMintError(extractApiError(err));
    } finally {
      setMinting(false);
    }
  };

  const handleCopyPassportUrl = async (hash: string) => {
    const shareUrl = `${window.location.origin}/passport/${hash}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedPassportUrl(true);
      setTimeout(() => setCopiedPassportUrl(false), 1800);
    } catch {
      setCopiedPassportUrl(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[420px] flex-col items-center justify-center gap-3 text-[#64748B]">
        <Loader2 className="h-8 w-8 animate-spin text-[#16A34A]" />
        <p className="font-mono text-xs">Loading forensic verification report…</p>
      </div>
    );
  }

  if (error || !report) {
    return (
      <section className="mx-auto max-w-2xl py-10">
        <div className="saas-card border-red-200 p-8 text-center shadow-md">
          <ShieldAlert className="mx-auto mb-3 h-10 w-10 text-red-600" />
          <h1 className="font-display text-2xl font-extrabold text-[#0F172A]">
            Report Unavailable
          </h1>
          <p className="mt-2 text-sm text-[#475569]">
            {error?.message ?? 'The requested verification report could not be found.'}
          </p>
          <p className="mt-2 font-mono text-[11px] text-[#64748B]">
            Report ID: {id ?? 'unknown'}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link to="/reports" className="saas-btn-primary px-5 py-2 text-xs">
              <ArrowLeft className="h-4 w-4" />
              Browse Reports History
            </Link>
            <Link to="/verify/product" className="saas-btn-secondary px-5 py-2 text-xs">
              Run New Verification
            </Link>
          </div>
        </div>
      </section>
    );
  }

  const statusMeta = getOfficialStatusMeta(report.status);
  const findings = Array.isArray(report.findingsJson) ? report.findingsJson.map(String) : [];
  const isFlagged = report.status === 'HIGH_RISK' || report.status === 'SUSPICIOUS';
  const isVerified = report.status === 'VERIFIED';
  const isSampleReport = report.metadataJson?.isSample === true;
  const isModel3dReport = report.metadataJson?.sourceKind === 'MODEL_3D';
  const model3dSha =
    typeof report.metadataJson?.sha256Hash === 'string'
      ? report.metadataJson.sha256Hash
      : null;
  const integrityStatus =
    typeof report.metadataJson?.integrityStatus === 'string'
      ? report.metadataJson.integrityStatus
      : 'PASS';
  const activePassport = mintedPassport?.passport ?? report.passports?.[0] ?? null;
  const passportShareUrl = activePassport
    ? `${window.location.origin}/passport/${activePassport.passportHash}`
    : null;

  return (
    <div className="space-y-6 pb-12">
      {/* Top Breadcrumb + Action Buttons */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/reports"
              className="inline-flex items-center gap-1 rounded-full border border-[#E2EFE7] bg-white px-3 py-1 text-xs font-medium text-[#475569] shadow-sm hover:border-[#16A34A] hover:text-[#15803D]"
            >
              <ArrowLeft className="h-3 w-3" />
              All Reports
            </Link>
            <span className="mint-pill border border-[#CBEAD6] py-1 font-mono text-[10px]">
              {report.type} REPORT
            </span>
            <button
              type="button"
              onClick={() => void handleCopyReportId()}
              className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-[#EFF6FF] px-3 py-1 font-mono text-[11px] font-medium text-sky-700 hover:bg-sky-100"
            >
              {copiedId ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
              <span>{report.id}</span>
            </button>
          </div>

          <h1 className="break-words font-display text-2xl font-extrabold tracking-tight text-[#0F172A] sm:text-3xl">
            {report.inputName}
          </h1>
          <p className="font-mono text-xs text-[#64748B]">
            Verified on {formatTimestamp(report.createdAt)}
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap gap-2.5">
          {isFlagged && (
            <button
              type="button"
              onClick={() => downloadConsumerEvidencePackPdf(report)}
              className="inline-flex items-center gap-2 rounded-full bg-red-600 px-5 py-2.5 text-xs font-bold text-white shadow-md shadow-red-600/20 transition hover:bg-red-700 sm:text-sm"
            >
              <FileWarning className="h-4 w-4" />
              <span>Generate 1-Click Refund &amp; Claim Evidence Pack (PDF)</span>
            </button>
          )}

          {isVerified && !isSampleReport && (
            <button
              type="button"
              onClick={() => {
                setMintError(null);
                setShowMintModal(true);
              }}
              className="saas-btn-primary px-5 py-2.5 text-xs sm:text-sm"
            >
              <QrCode className="h-4 w-4" />
              <span>Mint Digital Product Passport (QR)</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => downloadFullVerificationPdf(report)}
            className="saas-btn-secondary px-5 py-2.5 text-xs sm:text-sm"
          >
            <Download className="h-4 w-4 text-[#16A34A]" />
            <span>Download Full Report (PDF)</span>
          </button>
        </div>
      </div>

      {/* HERO ROW: TrustGauge + Simple AI Explanation */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="saas-card flex flex-col items-center justify-center p-6 shadow-md shadow-emerald-900/5 lg:col-span-5">
          <TrustGauge
            score={report.trustScore}
            status={report.status}
            size={250}
            subtitle={`${report.type} Trust Score`}
          />
          <p className="mt-4 max-w-xs text-center text-xs text-[#64748B]">
            Verdict:{' '}
            <strong className={statusMeta.textClass}>{statusMeta.label}</strong> — derived from AI
            visual/forensic signals and database registry matching.
          </p>
        </div>

        <div className="saas-card flex flex-col justify-between p-6 lg:col-span-7">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="mint-icon-circle h-10 w-10">
                  <Sparkles className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="font-display text-lg font-bold text-[#0F172A]">
                    Simple AI Explanation
                  </h2>
                  <p className="text-xs text-[#64748B]">
                    Plain-language reason why this item passed or failed — no jargon
                  </p>
                </div>
              </div>

              <div className="inline-flex rounded-full border border-[#E2EFE7] bg-[#F4F9F6] p-1">
                <button
                  type="button"
                  onClick={() => setExplainLang('en')}
                  className={[
                    'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-mono text-xs font-semibold transition',
                    explainLang === 'en'
                      ? 'bg-white text-[#15803D] shadow-sm'
                      : 'text-[#64748B] hover:text-[#0F172A]',
                  ].join(' ')}
                >
                  <Languages className="h-3.5 w-3.5" />
                  English
                </button>
                <button
                  type="button"
                  onClick={() => setExplainLang('ta')}
                  className={[
                    'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-mono text-xs font-semibold transition',
                    explainLang === 'ta'
                      ? 'bg-white text-[#15803D] shadow-sm'
                      : 'text-[#64748B] hover:text-[#0F172A]',
                  ].join(' ')}
                >
                  Tamil / Tanglish
                </button>
              </div>
            </div>

            <div className="rounded-2xl border border-[#E2EFE7] bg-[#F6FBF8] p-5 text-sm leading-relaxed text-[#1E293B] sm:text-base">
              {explainLang === 'en' ? report.aiExplanationEn : report.aiExplanationTa}
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4 text-[11px] text-[#64748B]">
            <span>{findings.length} forensic check finding(s) recorded</span>
            {isFlagged && (
              <span className="font-mono font-semibold text-red-700">
                Eligible for 1-Click Refund Evidence Pack
              </span>
            )}
          </div>
        </div>
      </div>

      {/* MINTED DIGITAL PASSPORT BANNER */}
      {activePassport && passportShareUrl && (
        <section className="saas-card-elevated border-[#CBEAD6] bg-gradient-to-r from-[#F0FDF4] via-white to-[#F6FBF8] p-6">
          <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
            <div className="min-w-0 flex-1 space-y-2">
              <div className="mint-pill border border-[#CBEAD6] font-mono text-[10px] uppercase">
                <Stamp className="h-3.5 w-3.5 text-[#16A34A]" />
                Digital Product Passport Active
              </div>
              <h2 className="font-display text-xl font-extrabold text-[#0F172A]">
                {activePassport.productName}
              </h2>
              <p className="text-xs text-[#475569]">
                Owner: <strong className="text-[#0F172A]">{activePassport.ownerName}</strong> · Serial:{' '}
                <span className="font-mono font-semibold text-[#15803D]">
                  {activePassport.serialNumber}
                </span>
              </p>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <code className="max-w-full truncate rounded-lg border border-[#E2EFE7] bg-white px-3 py-1.5 font-mono text-[11px] text-[#15803D]">
                  {passportShareUrl}
                </code>
                <button
                  type="button"
                  onClick={() => void handleCopyPassportUrl(activePassport.passportHash)}
                  className="saas-btn-secondary px-3 py-1.5 text-xs"
                >
                  {copiedPassportUrl ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedPassportUrl ? 'Copied' : 'Copy URL'}
                </button>
                <Link
                  to={`/passport/${activePassport.passportHash}`}
                  className="saas-btn-primary px-4 py-1.5 text-xs"
                >
                  <span>Open Public Passport</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>

            <div className="shrink-0 rounded-2xl border border-[#E2EFE7] bg-white p-2.5 shadow-md">
              <QRCodeCanvas
                value={passportShareUrl}
                size={108}
                level="H"
                fgColor="#0F172A"
                bgColor="#FFFFFF"
              />
            </div>
          </div>
        </section>
      )}

      {/* FINDINGS + ELA HEATMAP */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div
          className={`saas-card p-6 ${report.elaHeatmapBase64 ? 'lg:col-span-6' : 'lg:col-span-12'}`}
        >
          <h2 className="mb-4 font-display text-lg font-bold text-[#0F172A]">
            Forensic Findings Checklist
          </h2>
          {findings.length === 0 ? (
            <p className="text-sm text-[#64748B]">No findings recorded for this report.</p>
          ) : (
            <ul className="space-y-2.5">
              {findings.map((item, idx) => {
                const looksWarning = /not found|high|risk|tamper|missing|mismatch|editing|alert|scam|anomaly|unverified|insecure|fake/i.test(
                  item,
                );
                return (
                  <li
                    key={idx}
                    className={[
                      'flex items-start gap-3 rounded-xl border p-3.5 text-xs sm:text-sm',
                      looksWarning
                        ? 'border-amber-200 bg-[#FFFBEB] text-amber-900'
                        : 'border-emerald-200 bg-[#ECFDF5] text-[#0F172A]',
                    ].join(' ')}
                  >
                    {looksWarning ? (
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                    ) : (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#16A34A]" />
                    )}
                    <span>{item}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {report.elaHeatmapBase64 && (
          <div className="saas-card p-6 lg:col-span-6">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Flame className="h-4 w-4 text-amber-600" />
                <h2 className="font-display text-lg font-bold text-[#0F172A]">
                  {showMaskedPreview ? 'Privacy-Masked Preview' : 'ELA Forensic Heatmap'}
                </h2>
              </div>
              {maskedPreviewSrc && (
                <button
                  type="button"
                  onClick={() => setShowMaskedPreview((prev) => !prev)}
                  className="rounded-full border border-[#CBEAD6] bg-[#E6F7EC] px-3 py-1 font-mono text-[10px] font-semibold text-[#15803D] hover:bg-[#DCF5E4]"
                >
                  {showMaskedPreview ? 'Show ELA Heatmap' : 'Show Masked Preview'}
                </button>
              )}
            </div>
            <div className="overflow-hidden rounded-2xl border border-[#DCEBE1] bg-slate-900">
              <img
                src={
                  showMaskedPreview && maskedPreviewSrc
                    ? maskedPreviewSrc
                    : report.elaHeatmapBase64
                }
                alt="ELA Tampering Heatmap"
                className="max-h-[340px] w-full object-contain"
              />
            </div>
            <p className="mt-2.5 text-[11px] text-[#64748B]">
              Bright yellow/red clusters highlight localized JPEG error differences indicating potential digital editing or splicing.
            </p>
          </div>
        )}
      </div>

      {/* 3D MODEL TECHNICAL AUDIT TABLE (for universal .GLB/.GLTF/.OBJ/.STL uploads) */}
      {isModel3dReport && report.metadataJson && (
        <section className="saas-card p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-[#0F172A]">
                3D Model Technical Audit
              </h2>
              <p className="text-xs text-[#64748B]">
                Live Three.js geometry extraction paired with server SHA-256 &amp; binary header inspection
              </p>
            </div>
            <span
              className={[
                'inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1 font-mono text-xs font-bold uppercase',
                integrityStatus === 'PASS'
                  ? 'border-emerald-200 bg-[#ECFDF5] text-[#15803D]'
                  : integrityStatus === 'WARNING'
                    ? 'border-amber-200 bg-[#FFFBEB] text-amber-800'
                    : 'border-red-200 bg-[#FEF2F2] text-red-700',
              ].join(' ')}
            >
              {integrityStatus === 'PASS' ? (
                <CheckCircle2 className="h-3.5 w-3.5" />
              ) : (
                <AlertTriangle className="h-3.5 w-3.5" />
              )}
              Integrity: {integrityStatus}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {[
              { label: 'Vertices', value: Number(report.metadataJson.vertices ?? 0).toLocaleString(), cls: 'bg-[#ECFDF5] text-[#15803D]' },
              { label: 'Triangles', value: Number(report.metadataJson.triangles ?? 0).toLocaleString(), cls: 'bg-[#EFF6FF] text-sky-700' },
              { label: 'Meshes', value: String(report.metadataJson.meshes ?? 0), cls: 'bg-[#F5F3FF] text-violet-700' },
              { label: 'Textures', value: String(report.metadataJson.textures ?? 0), cls: 'bg-[#FFFBEB] text-amber-800' },
              {
                label: 'Normals',
                value: report.metadataJson.hasNormals ? 'Valid' : 'Missing',
                cls: report.metadataJson.hasNormals
                  ? 'bg-[#ECFDF5] text-[#15803D]'
                  : 'bg-[#FFFBEB] text-amber-800',
              },
              { label: 'Format', value: String(report.metadataJson.modelFormat ?? '3D'), cls: 'bg-[#F4F9F6] text-[#0F172A]' },
            ].map((item) => (
              <div key={item.label} className={`rounded-2xl border border-[#E2EFE7] p-3 text-center ${item.cls}`}>
                <div className="font-mono text-base font-extrabold text-[#0F172A]">
                  {item.value}
                </div>
                <div className="mt-0.5 font-mono text-[10px] font-semibold uppercase">
                  {item.label}
                </div>
              </div>
            ))}
          </div>

          <div className="mt-4 overflow-x-auto rounded-2xl border border-[#E2EFE7]">
            <table className="w-full min-w-[540px] text-left text-xs">
              <tbody className="divide-y divide-slate-100 bg-white">
                <tr>
                  <td className="w-56 bg-[#F4F9F6] px-4 py-2.5 font-mono font-semibold text-[#15803D]">
                    Dimensions (W × H × D)
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[#0F172A]">
                    {String(report.metadataJson.dimensionsLabel ?? '—')}
                  </td>
                </tr>
                <tr>
                  <td className="bg-[#F4F9F6] px-4 py-2.5 font-mono font-semibold text-[#15803D]">
                    File Header Signature
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[#0F172A]">
                    {String(report.metadataJson.magicSignature ?? '—')} (
                    {report.metadataJson.headerValid ? 'Valid' : 'Invalid'})
                  </td>
                </tr>
                <tr>
                  <td className="bg-[#F4F9F6] px-4 py-2.5 font-mono font-semibold text-[#15803D]">
                    File Size
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[#0F172A]">
                    {Math.round(Number(report.metadataJson.sizeBytes ?? 0) / 1024).toLocaleString()} KB
                  </td>
                </tr>
                {model3dSha && (
                  <tr>
                    <td className="bg-[#F4F9F6] px-4 py-2.5 font-mono font-semibold text-[#15803D]">
                      SHA-256 Digest
                    </td>
                    <td className="break-all px-4 py-2.5 font-mono text-[11px] text-[#0F172A]">
                      {model3dSha}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* METADATA AUDIT TABLE */}
      <section className="saas-card p-6">
        <h2 className="mb-4 font-display text-lg font-bold text-[#0F172A]">
          Metadata Audit Table
        </h2>
        {metadataRows.length === 0 ? (
          <p className="text-sm text-[#64748B]">No additional metadata stored.</p>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-[#E2EFE7]">
            <table className="w-full min-w-[540px] text-left text-xs">
              <thead className="border-b border-[#E2EFE7] bg-[#F4F9F6] font-mono text-[10px] uppercase tracking-wider text-[#64748B]">
                <tr>
                  <th className="w-56 px-4 py-3">Audit Field</th>
                  <th className="px-4 py-3">Recorded Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {metadataRows.map(([key, value]) => (
                  <tr key={key} className="hover:bg-[#F6FBF8]">
                    <td className="px-4 py-2.5 font-mono font-semibold text-[#15803D]">{key}</td>
                    <td className="break-all px-4 py-2.5 font-mono text-[11px] text-[#334155]">
                      {value}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* MINT PASSPORT MODAL */}
      {showMintModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="mint-passport-title"
        >
          <div className="saas-card-elevated w-full max-w-md p-6">
            <div className="mb-4 flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="mint-icon-circle h-9 w-9">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <h3 id="mint-passport-title" className="font-display text-lg font-bold text-[#0F172A]">
                  Mint Digital Product Passport
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowMintModal(false)}
                aria-label="Close modal"
                className="rounded-lg p-1 text-[#64748B] hover:bg-slate-100 hover:text-[#0F172A]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleMintSubmit} className="space-y-3">
              <label className="block space-y-1">
                <span className="font-mono text-[10px] font-semibold uppercase text-[#64748B]">
                  Product / Asset Name
                </span>
                <input
                  required
                  type="text"
                  value={mintProductName}
                  onChange={(e) => setMintProductName(e.target.value)}
                  className="saas-input"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-mono text-[10px] font-semibold uppercase text-[#64748B]">
                  Serial Number / Identifier
                </span>
                <input
                  required
                  type="text"
                  value={mintSerial}
                  onChange={(e) => setMintSerial(e.target.value)}
                  placeholder="AP-IND-2026-9901"
                  className="saas-input font-mono"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-mono text-[10px] font-semibold uppercase text-[#64748B]">
                  Registered Owner Name
                </span>
                <input
                  required
                  type="text"
                  value={mintOwner}
                  onChange={(e) => setMintOwner(e.target.value)}
                  placeholder="e.g., Karthik Raja"
                  className="saas-input"
                />
              </label>

              {mintError && (
                <div className="rounded-xl border border-red-200 bg-[#FEF2F2] p-2.5 text-xs text-red-700">
                  {mintError.message}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowMintModal(false)}
                  className="saas-btn-secondary px-4 py-2 text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={minting}
                  className="saas-btn-primary px-5 py-2 text-xs"
                >
                  {minting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <QrCode className="h-3.5 w-3.5" />
                  )}
                  <span>Mint QR Passport</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default ReportPage;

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
      <div className="flex min-h-[420px] flex-col items-center justify-center gap-3 text-[#64748B] dark:text-[#94A3B8]">
        <Loader2 className="h-8 w-8 animate-spin text-[#2563EB] dark:text-[#22D3EE]" />
        <p className="font-mono text-xs">Loading forensic verification report…</p>
      </div>
    );
  }

  if (error || !report) {
    return (
      <section className="mx-auto max-w-2xl py-10">
        <div className="saas-card border-rose-200 p-8 text-center dark:border-rose-500/30">
          <ShieldAlert className="mx-auto mb-3 h-10 w-10 text-[#EF4444]" />
          <h1 className="font-display text-2xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            Report Unavailable
          </h1>
          <p className="mt-2 text-sm text-[#475569] dark:text-[#94A3B8]">
            {error?.message ?? 'The requested verification report could not be found.'}
          </p>
          <p className="mt-2 font-mono text-[11px] text-[#64748B] dark:text-[#94A3B8]">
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
              className="inline-flex items-center gap-1 rounded-full border border-[#E2E8F0] bg-white px-3 py-1 text-xs font-medium text-[#475569] shadow-sm hover:border-[#2563EB] hover:text-[#2563EB] dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#22D3EE]"
            >
              <ArrowLeft className="h-3 w-3" />
              All Reports
            </Link>
            <span className="cobalt-pill py-1 font-mono text-[10px]">
              {report.type} REPORT
            </span>
            <button
              type="button"
              onClick={() => void handleCopyReportId()}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-slate-50 px-3 py-1 font-mono text-[11px] font-medium text-[#475569] hover:border-[#2563EB]/40 hover:text-[#2563EB] dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#94A3B8]"
            >
              {copiedId ? <Check className="h-3 w-3 text-[#10B981]" /> : <Copy className="h-3 w-3" />}
              <span>{report.id}</span>
            </button>
          </div>

          <h1 className="break-words font-display text-2xl font-extrabold tracking-tight text-[#0F172A] dark:text-[#F8FAFC] sm:text-3xl">
            {report.inputName}
          </h1>
          <p className="font-mono text-xs text-[#64748B] dark:text-[#94A3B8]">
            Verified on {formatTimestamp(report.createdAt)}
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap gap-2.5">
          {isFlagged && (
            <button
              type="button"
              onClick={() => downloadConsumerEvidencePackPdf(report)}
              className="inline-flex items-center gap-2 rounded-full bg-[#EF4444] px-5 py-2.5 text-xs font-bold text-white shadow-md shadow-rose-500/25 transition hover:bg-rose-600 sm:text-sm"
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
              className="saas-btn-cobalt px-5 py-2.5 text-xs sm:text-sm"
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
            <Download className="h-4 w-4 text-[#2563EB] dark:text-[#22D3EE]" />
            <span>Download Full Report (PDF)</span>
          </button>
        </div>
      </div>

      {/* HERO ROW: TrustGauge + Simple AI Explanation */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="saas-card flex flex-col items-center justify-center p-6 lg:col-span-5">
          <TrustGauge
            score={report.trustScore}
            status={report.status}
            size={215}
            subtitle={`${report.type} Score`}
          />
          <p className="mt-4 max-w-xs text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
            Verdict:{' '}
            <strong className={statusMeta.textClass}>{statusMeta.label}</strong> — derived from AI
            visual/forensic signals and database registry matching.
          </p>
        </div>

        {/* AI Insight Explanation Panel with Cobalt Header */}
        <div className="saas-card flex flex-col justify-between overflow-hidden lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] bg-gradient-to-r from-blue-50/80 via-white to-cyan-50/60 px-6 py-4 dark:border-[#1E293B] dark:from-blue-500/15 dark:via-[#0F172A] dark:to-cyan-500/10">
            <div className="flex items-center gap-3">
              <div className="cobalt-icon-circle h-10 w-10 rounded-xl">
                <Sparkles className="h-4 w-4" />
              </div>
              <div>
                <h2 className="font-display text-lg font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  Simple AI Explanation
                </h2>
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                  Plain-language reason why this item passed or failed — no jargon
                </p>
              </div>
            </div>

            <div className="inline-flex rounded-full border border-[#E2E8F0] bg-white p-1 dark:border-[#1E293B] dark:bg-[#070B14]">
              <button
                type="button"
                onClick={() => setExplainLang('en')}
                className={[
                  'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-mono text-xs font-semibold transition',
                  explainLang === 'en'
                    ? 'bg-[#2563EB] text-white shadow-sm'
                    : 'text-[#64748B] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]',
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
                    ? 'bg-[#2563EB] text-white shadow-sm'
                    : 'text-[#64748B] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]',
                ].join(' ')}
              >
                Tamil / Tanglish
              </button>
            </div>
          </div>

          <div className="flex-1 p-6">
            <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-5 text-sm leading-relaxed text-[#0F172A] dark:border-[#1E293B] dark:bg-[#070B14] dark:text-[#F8FAFC] sm:text-base">
              {explainLang === 'en' ? report.aiExplanationEn : report.aiExplanationTa}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] px-6 py-3.5 text-[11px] text-[#64748B] dark:border-[#1E293B] dark:text-[#94A3B8]">
            <span>{findings.length} forensic check finding(s) recorded</span>
            {isFlagged && (
              <span className="font-mono font-semibold text-rose-600 dark:text-rose-400">
                Eligible for 1-Click Refund Evidence Pack
              </span>
            )}
          </div>
        </div>
      </div>

      {/* MINTED DIGITAL PASSPORT BANNER */}
      {activePassport && passportShareUrl && (
        <section className="saas-card-elevated border-blue-200 bg-gradient-to-r from-blue-50/70 via-white to-cyan-50/60 p-6 dark:border-blue-500/35 dark:from-blue-500/15 dark:via-[#0F172A] dark:to-cyan-500/10">
          <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
            <div className="min-w-0 flex-1 space-y-2">
              <div className="status-verified inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[10px] font-bold uppercase">
                <Stamp className="h-3.5 w-3.5" />
                Digital Product Passport Active
              </div>
              <h2 className="font-display text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {activePassport.productName}
              </h2>
              <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
                Owner: <strong className="text-[#0F172A] dark:text-[#F8FAFC]">{activePassport.ownerName}</strong> · Serial:{' '}
                <span className="font-mono font-semibold text-[#2563EB] dark:text-[#22D3EE]">
                  {activePassport.serialNumber}
                </span>
              </p>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <code className="max-w-full truncate rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 font-mono text-[11px] text-[#1D4ED8] dark:border-[#1E293B] dark:bg-[#070B14] dark:text-[#60A5FA]">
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

            <div className="shrink-0 rounded-2xl border border-[#E2E8F0] bg-white p-2.5 shadow-md">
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
          <h2 className="mb-4 font-display text-lg font-bold text-[#0F172A] dark:text-[#F8FAFC]">
            Forensic Findings Checklist
          </h2>
          {findings.length === 0 ? (
            <p className="text-sm text-[#64748B] dark:text-[#94A3B8]">
              No findings recorded for this report.
            </p>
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
                        ? 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200'
                        : 'border-emerald-200 bg-emerald-50 text-[#0F172A] dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-100',
                    ].join(' ')}
                  >
                    {looksWarning ? (
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#F59E0B]" />
                    ) : (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#10B981]" />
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
                <Flame className="h-4 w-4 text-[#F59E0B]" />
                <h2 className="font-display text-lg font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {showMaskedPreview ? 'Privacy-Masked Preview' : 'ELA Forensic Heatmap'}
                </h2>
              </div>
              {maskedPreviewSrc && (
                <button
                  type="button"
                  onClick={() => setShowMaskedPreview((prev) => !prev)}
                  className="cobalt-pill py-1 font-mono text-[10px]"
                >
                  {showMaskedPreview ? 'Show ELA Heatmap' : 'Show Masked Preview'}
                </button>
              )}
            </div>
            <div className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-[#0B1220] dark:border-[#1E293B]">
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
            <p className="mt-2.5 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
              Bright yellow/red clusters highlight localized JPEG error differences indicating potential digital editing or splicing.
            </p>
          </div>
        )}
      </div>

      {/* 3D MODEL TECHNICAL AUDIT TABLE */}
      {isModel3dReport && report.metadataJson && (
        <section className="saas-card p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                3D Model Technical Audit
              </h2>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                Live Three.js geometry extraction paired with server SHA-256 &amp; binary header inspection
              </p>
            </div>
            <span
              className={[
                'inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1 font-mono text-xs font-bold uppercase',
                integrityStatus === 'PASS'
                  ? 'status-verified'
                  : integrityStatus === 'WARNING'
                    ? 'status-suspicious'
                    : 'status-high-risk',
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
              { label: 'Vertices', value: Number(report.metadataJson.vertices ?? 0).toLocaleString() },
              { label: 'Triangles', value: Number(report.metadataJson.triangles ?? 0).toLocaleString() },
              { label: 'Meshes', value: String(report.metadataJson.meshes ?? 0) },
              { label: 'Textures', value: String(report.metadataJson.textures ?? 0) },
              { label: 'Normals', value: report.metadataJson.hasNormals ? 'Valid' : 'Missing' },
              { label: 'Format', value: String(report.metadataJson.modelFormat ?? '3D') },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-center dark:border-[#1E293B] dark:bg-[#070B14]"
              >
                <div className="font-mono text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {item.value}
                </div>
                <div className="mt-0.5 font-mono text-[10px] font-semibold uppercase text-[#2563EB] dark:text-[#22D3EE]">
                  {item.label}
                </div>
              </div>
            ))}
          </div>

          <div className="mt-4 overflow-x-auto rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B]">
            <table className="w-full min-w-[540px] text-left text-xs">
              <tbody className="divide-y divide-slate-100 bg-white dark:divide-[#1E293B] dark:bg-[#0F172A]">
                <tr>
                  <td className="w-56 bg-[#F8FAFC] px-4 py-2.5 font-mono font-semibold text-[#2563EB] dark:bg-[#070B14] dark:text-[#60A5FA]">
                    Dimensions (W × H × D)
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[#0F172A] dark:text-[#F8FAFC]">
                    {String(report.metadataJson.dimensionsLabel ?? '—')}
                  </td>
                </tr>
                <tr>
                  <td className="bg-[#F8FAFC] px-4 py-2.5 font-mono font-semibold text-[#2563EB] dark:bg-[#070B14] dark:text-[#60A5FA]">
                    File Header Signature
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[#0F172A] dark:text-[#F8FAFC]">
                    {String(report.metadataJson.magicSignature ?? '—')} (
                    {report.metadataJson.headerValid ? 'Valid' : 'Invalid'})
                  </td>
                </tr>
                <tr>
                  <td className="bg-[#F8FAFC] px-4 py-2.5 font-mono font-semibold text-[#2563EB] dark:bg-[#070B14] dark:text-[#60A5FA]">
                    File Size
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[#0F172A] dark:text-[#F8FAFC]">
                    {Math.round(Number(report.metadataJson.sizeBytes ?? 0) / 1024).toLocaleString()} KB
                  </td>
                </tr>
                {model3dSha && (
                  <tr>
                    <td className="bg-[#F8FAFC] px-4 py-2.5 font-mono font-semibold text-[#2563EB] dark:bg-[#070B14] dark:text-[#60A5FA]">
                      SHA-256 Digest
                    </td>
                    <td className="break-all px-4 py-2.5 font-mono text-[11px] text-[#0F172A] dark:text-[#F8FAFC]">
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
        <h2 className="mb-4 font-display text-lg font-bold text-[#0F172A] dark:text-[#F8FAFC]">
          Metadata Audit Table
        </h2>
        {metadataRows.length === 0 ? (
          <p className="text-sm text-[#64748B] dark:text-[#94A3B8]">
            No additional metadata stored.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B]">
            <table className="w-full min-w-[540px] text-left text-xs">
              <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] font-mono text-[10px] uppercase tracking-wider text-[#64748B] dark:border-[#1E293B] dark:bg-[#070B14] dark:text-[#94A3B8]">
                <tr>
                  <th className="w-56 px-4 py-3">Audit Field</th>
                  <th className="px-4 py-3">Recorded Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white dark:divide-[#1E293B] dark:bg-[#0F172A]">
                {metadataRows.map(([key, value]) => (
                  <tr key={key} className="hover:bg-slate-50/80 dark:hover:bg-[#1E293B]/45">
                    <td className="px-4 py-2.5 font-mono font-semibold text-[#2563EB] dark:text-[#60A5FA]">
                      {key}
                    </td>
                    <td className="break-all px-4 py-2.5 font-mono text-[11px] text-[#334155] dark:text-slate-300">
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#070B14]/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="mint-passport-title"
        >
          <div className="saas-card-elevated w-full max-w-md p-6">
            <div className="mb-4 flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="cobalt-icon-circle h-9 w-9 rounded-xl">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <h3
                  id="mint-passport-title"
                  className="font-display text-lg font-bold text-[#0F172A] dark:text-[#F8FAFC]"
                >
                  Mint Digital Product Passport
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowMintModal(false)}
                aria-label="Close modal"
                className="rounded-lg p-1 text-[#64748B] hover:bg-slate-100 hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:bg-[#1E293B] dark:hover:text-[#F8FAFC]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleMintSubmit} className="space-y-3">
              <label className="block space-y-1">
                <span className="font-mono text-[10px] font-semibold uppercase text-[#64748B] dark:text-[#94A3B8]">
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
                <span className="font-mono text-[10px] font-semibold uppercase text-[#64748B] dark:text-[#94A3B8]">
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
                <span className="font-mono text-[10px] font-semibold uppercase text-[#64748B] dark:text-[#94A3B8]">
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
                <div className="status-high-risk rounded-xl border p-2.5 text-xs">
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
                  className="saas-btn-cobalt px-5 py-2 text-xs"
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

import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Languages,
  Lightbulb,
  Loader2,
  ShieldAlert,
  Trash2,
  XCircle,
} from 'lucide-react';
import { HeatmapCompare } from '../components/HeatmapCompare';
import { TrustGauge, getOfficialStatusMeta } from '../components/TrustGauge';
import { useSettings } from '../context/SettingsContext';
import { deleteReport } from '../lib/localDb';
import {
  downloadReportPdfBlob,
  extractApiError,
  fetchReportById,
  type ApiDiagnosticError,
  type VerificationLogRecord,
} from '../services/api';
import { downloadFullVerificationPdf } from '../utils/pdfReport';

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
  const navigate = useNavigate();
  const { settings } = useSettings();
  const [report, setReport] = useState<VerificationLogRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiDiagnosticError | null>(null);
  const [explainLang, setExplainLang] = useState<'en' | 'ta'>(settings.defaultLanguage);
  const [compareView, setCompareView] = useState<'side' | 'overlay'>('side');
  const [copiedId, setCopiedId] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  useEffect(() => {
    setExplainLang(settings.defaultLanguage);
  }, [settings.defaultLanguage]);

  useEffect(() => {
    if (!id) {
      setReport(null);
      setError({ message: 'Missing report ID in route.' });
      setLoading(false);
      return;
    }
    let active = true;
    // Immediately clear previous report state when switching /report/:id
    setReport(null);
    setError(null);
    setLoading(true);
    fetchReportById(id)
      .then((data) => {
        if (!active) return;
        setReport(data);
      })
      .catch((err) => {
        if (active) setError(extractApiError(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  const handleCopyId = async () => {
    if (!report) return;
    try {
      await navigator.clipboard.writeText(report.id);
      setCopiedId(true);
      window.setTimeout(() => setCopiedId(false), 1800);
    } catch {
      setCopiedId(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (!report) return;
    setDownloadingPdf(true);
    try {
      const blob = await downloadReportPdfBlob(report.id);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `trustmark-report-${report.id}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      // Seamless client-side lazy jsPDF fallback if server PDF stream is unavailable
      await downloadFullVerificationPdf(report);
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleDelete = async () => {
    if (!report) return;
    if (!window.confirm('Delete this verification report permanently?')) return;
    await deleteReport(report.id);
    navigate('/reports', { replace: true });
  };

  if (loading) {
    return (
      <div className="flex min-h-[420px] flex-col items-center justify-center gap-3 text-[#64748B] dark:text-[#94A3B8]">
        <Loader2 className="h-8 w-8 animate-spin text-[#65A30D] dark:text-[#A3E635]" />
        <p className="font-mono text-xs">Loading detailed verification report…</p>
      </div>
    );
  }

  if (error || !report) {
    return (
      <section className="mx-auto max-w-xl py-10">
        <div className="saas-card border-rose-200 p-8 text-center dark:border-rose-500/30">
          <ShieldAlert className="mx-auto mb-3 h-10 w-10 text-[#EF4444]" />
          <h1 className="font-display text-xl font-extrabold text-[#1E293B] dark:text-[#F8FAFC]">
            Report Unavailable
          </h1>
          <p className="mt-2 text-xs text-[#475569] dark:text-[#94A3B8]">
            {error?.message ?? 'Report could not be found.'}
          </p>
          <Link to="/reports" className="saas-btn-primary mt-5 px-5 py-2 text-xs">
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Reports
          </Link>
        </div>
      </section>
    );
  }

  const statusMeta = getOfficialStatusMeta(report.status);
  const originalPreview =
    report.previewBase64 ||
    (typeof report.metadataJson?.maskedPreviewBase64 === 'string'
      ? report.metadataJson.maskedPreviewBase64
      : '');

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/reports"
              className="inline-flex items-center gap-1 rounded-full border border-slate-200/80 bg-white px-3 py-1 text-xs font-medium text-[#475569] shadow-sm hover:border-[#84CC16] hover:text-[#65A30D] dark:border-slate-800 dark:bg-[#131A22] dark:text-[#94A3B8]"
            >
              <ArrowLeft className="h-3 w-3" />
              All Reports
            </Link>
            <span className="cobalt-pill py-1 font-mono text-[10px]">{report.type} REPORT</span>
            <button
              type="button"
              onClick={() => void handleCopyId()}
              className="inline-flex items-center gap-1 rounded-full border border-slate-200/80 bg-slate-50 px-3 py-1 font-mono text-[11px] text-[#475569] dark:border-slate-800 dark:bg-[#131A22] dark:text-[#94A3B8]"
            >
              {copiedId ? <Check className="h-3 w-3 text-[#10B981]" /> : <Copy className="h-3 w-3" />}
              <span>{report.id}</span>
            </button>
          </div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#1E293B] dark:text-[#F8FAFC] sm:text-3xl">
            {report.inputName}
          </h1>
          <p className="font-mono text-[11px] text-[#64748B] dark:text-[#94A3B8]">
            Verified {formatTimestamp(report.createdAt)} · SHA-256: {(report.inputHash || 'N/A').slice(0, 24)}…
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={downloadingPdf}
            onClick={() => void handleDownloadPdf()}
            className="saas-btn-cobalt px-5 py-2.5 text-xs"
          >
            {downloadingPdf ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            <span>Download PDF Report</span>
          </button>
          <button
            type="button"
            onClick={() => void handleDelete()}
            aria-label="Delete report"
            title="Delete report"
            className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-300 dark:hover:bg-rose-500/25"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Delete Report</span>
          </button>
        </div>
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Trust Score Gauge */}
        <div className="saas-card flex flex-col items-center justify-center p-6 lg:col-span-4">
          <TrustGauge score={report.trustScore} status={report.status} size={210} subtitle="Trust Score" />
          <div className="mt-5 grid w-full grid-cols-2 gap-2 text-center text-[11px]">
            <div className="rounded-2xl border border-slate-200/80 bg-[#F9FAFB] p-2.5 dark:border-slate-800 dark:bg-[#0B0F14]">
              <div className="font-mono text-[10px] uppercase text-[#64748B]">ELA Tamper</div>
              <div className="mt-0.5 font-display text-lg font-extrabold text-[#1E293B] dark:text-[#F8FAFC]">
                {Math.round(report.tamperScore)}/100
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-[#F9FAFB] p-2.5 dark:border-slate-800 dark:bg-[#0B0F14]">
              <div className="font-mono text-[10px] uppercase text-[#64748B]">QR / Hash</div>
              <div className={`mt-0.5 font-display text-lg font-extrabold ${statusMeta.textClass}`}>
                {report.qrValid === true ? 'Valid' : report.qrValid === false ? 'Invalid' : 'N/A'}
              </div>
            </div>
          </div>
        </div>

        {/* Explanation + Reasons & Suggestions */}
        <div className="space-y-4 lg:col-span-8">
          <div className="saas-card space-y-3 p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Languages className="h-4 w-4 text-[#65A30D] dark:text-[#A3E635]" />
                <h2 className="font-display text-base font-bold text-[#1E293B] dark:text-[#F8FAFC]">
                  AI Authenticity Explanation
                </h2>
              </div>
              <div className="flex gap-1 rounded-full bg-slate-100 p-0.5 dark:bg-[#0B0F14]">
                <button
                  type="button"
                  onClick={() => setExplainLang('en')}
                  className={[
                    'rounded-full px-3 py-1 text-[11px] font-semibold transition',
                    explainLang === 'en'
                      ? 'bg-[#A3E635] text-[#111827]'
                      : 'text-[#64748B] dark:text-[#94A3B8]',
                  ].join(' ')}
                >
                  English
                </button>
                <button
                  type="button"
                  onClick={() => setExplainLang('ta')}
                  className={[
                    'rounded-full px-3 py-1 text-[11px] font-semibold transition',
                    explainLang === 'ta'
                      ? 'bg-[#A3E635] text-[#111827]'
                      : 'text-[#64748B] dark:text-[#94A3B8]',
                  ].join(' ')}
                >
                  Romanized Tamil
                </button>
              </div>
            </div>
            <p className="text-sm leading-relaxed text-[#334155] dark:text-slate-200">
              {explainLang === 'ta' ? report.explanationTa : report.explanationEn}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="saas-card space-y-2.5 p-5">
              <h3 className="flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-[#65A30D] dark:text-[#A3E635]">
                <AlertTriangle className="h-3.5 w-3.5" />
                <span>Key Reasons</span>
              </h3>
              <ul className="space-y-1.5 text-xs leading-relaxed text-[#334155] dark:text-slate-300">
                {(report.reasons.length ? report.reasons : ['See forensic checks below.']).map(
                  (r, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#84CC16] dark:bg-[#A3E635]" />
                      <span>{r}</span>
                    </li>
                  ),
                )}
              </ul>
            </div>

            <div className="saas-card space-y-2.5 p-5">
              <h3 className="flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-[#65A30D]">
                <Lightbulb className="h-3.5 w-3.5" />
                <span>Actionable Suggestions</span>
              </h3>
              <ul className="space-y-1.5 text-xs leading-relaxed text-[#334155] dark:text-slate-300">
                {(report.suggestions.length
                  ? report.suggestions
                  : ['Keep a copy of this report for your records.']
                ).map((s, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#10B981]" />
                    <span>{s}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>

      {/* Reference Comparison Visual Diff (when sourceKind === 'REFERENCE_COMPARE') */}
      {report.metadataJson?.sourceKind === 'REFERENCE_COMPARE' &&
        typeof report.metadataJson.originalPreviewBase64 === 'string' &&
        typeof report.metadataJson.suspectPreviewBase64 === 'string' && (
          <div className="saas-card space-y-5 p-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#65A30D] dark:text-[#A3E635]">
                  Original vs Suspect Reference Comparison
                </h2>
                <p className="text-xs text-[#64748B] dark:text-slate-400">
                  Amber = moderate deviation · Crimson = major structural mismatch
                </p>
              </div>
              <div className="inline-flex rounded-full border border-slate-200 bg-[#F9FAFB] p-1 dark:border-slate-800 dark:bg-[#0B0F14]">
                <button
                  type="button"
                  onClick={() => setCompareView('side')}
                  className={[
                    'rounded-full px-3.5 py-1.5 text-xs font-semibold transition',
                    compareView === 'side'
                      ? 'bg-[#A3E635] text-[#111827]'
                      : 'text-[#475569] dark:text-slate-400',
                  ].join(' ')}
                >
                  Side-by-Side
                </button>
                <button
                  type="button"
                  onClick={() => setCompareView('overlay')}
                  className={[
                    'rounded-full px-3.5 py-1.5 text-xs font-semibold transition',
                    compareView === 'overlay'
                      ? 'bg-[#A3E635] text-[#111827]'
                      : 'text-[#475569] dark:text-slate-400',
                  ].join(' ')}
                >
                  Anomaly Overlay
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                { label: 'AI Feature Match', value: Number(report.metadataJson.embeddingScore ?? 0) },
                { label: 'Color & Finish', value: Number(report.metadataJson.colorScore ?? 0) },
                { label: 'Edge & Structure', value: Number(report.metadataJson.structureScore ?? 0) },
                { label: 'Category Match', value: Number(report.metadataJson.categoryScore ?? 0) },
              ].map((m) => (
                <div
                  key={m.label}
                  className="rounded-2xl border border-slate-200/80 bg-[#F9FAFB] p-3 text-center dark:border-slate-800 dark:bg-[#0B0F14]"
                >
                  <div className="font-mono text-[10px] uppercase text-[#64748B]">{m.label}</div>
                  <div className="mt-0.5 font-display text-lg font-extrabold text-[#1E293B] dark:text-[#F8FAFC]">
                    {m.value}%
                  </div>
                </div>
              ))}
            </div>

            {compareView === 'side' ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5 text-center">
                  <span className="inline-block rounded-full bg-emerald-50 px-3 py-0.5 font-mono text-[10px] font-bold uppercase text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300">
                    Official Reference
                  </span>
                  <img
                    src={report.metadataJson.originalPreviewBase64}
                    alt="Official reference"
                    className="mx-auto max-h-72 rounded-2xl border border-slate-200 bg-white object-contain dark:border-slate-800"
                  />
                </div>
                <div className="space-y-1.5 text-center">
                  <span className="inline-block rounded-full bg-slate-100 px-3 py-0.5 font-mono text-[10px] font-bold uppercase text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    Suspect Photo
                  </span>
                  <img
                    src={report.metadataJson.suspectPreviewBase64}
                    alt="Suspect photo"
                    className="mx-auto max-h-72 rounded-2xl border border-slate-200 bg-white object-contain dark:border-slate-800"
                  />
                </div>
              </div>
            ) : (
              <img
                src={String(report.metadataJson.diffOverlayBase64 || report.elaHeatmapBase64 || report.metadataJson.suspectPreviewBase64)}
                alt="4x4 anomaly highlight overlay"
                className="mx-auto max-h-80 rounded-2xl border border-slate-200 bg-white object-contain dark:border-slate-800"
              />
            )}
          </div>
        )}

      {/* Captured Photo / 3D WebGL Snapshot Preview (when no ELA heatmap is shown) */}
      {report.metadataJson?.sourceKind !== 'REFERENCE_COMPARE' && originalPreview && !report.elaHeatmapBase64 && (
        <div className="saas-card space-y-2 p-6">
          <h2 className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#65A30D] dark:text-[#A3E635]">
            {report.metadataJson?.sourceKind === 'MODEL_3D'
              ? 'Captured 3D WebGL Snapshot'
              : 'Submitted Image Preview'}
          </h2>
          <img
            src={originalPreview}
            alt={report.inputName}
            className="mx-auto max-h-80 rounded-2xl border border-slate-200/80 bg-[#0B1220] object-contain dark:border-slate-800"
          />
        </div>
      )}

      {/* ELA Heatmap Comparison (when available, non-compare reports) */}
      {report.metadataJson?.sourceKind !== 'REFERENCE_COMPARE' && originalPreview && report.elaHeatmapBase64 && (
        <div className="saas-card p-6">
          <HeatmapCompare
            originalSrc={originalPreview}
            heatmapSrc={report.elaHeatmapBase64}
            originalLabel="Original / Masked"
            heatmapLabel="ELA Tampering Heatmap"
          />
        </div>
      )}

      {/* Breakdown Table of Checks */}
      <div className="saas-card overflow-hidden">
        <div className="border-b border-slate-200/80 px-6 py-4 dark:border-slate-800">
          <h2 className="font-display text-base font-bold text-[#1E293B] dark:text-[#F8FAFC]">
            Detailed Check Breakdown (Pattern · Database · Tampering · QR/Serial)
          </h2>
        </div>
        <div className="divide-y divide-slate-100 dark:divide-[#1E293B]">
          {report.findings.map((f, idx) => (
            <div key={idx} className="flex flex-col gap-2 px-6 py-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                {f.status === 'pass' ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#10B981]" />
                ) : f.status === 'warn' ? (
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#F59E0B]" />
                ) : (
                  <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#EF4444]" />
                )}
                <div>
                  <div className="text-sm font-bold text-[#1E293B] dark:text-[#F8FAFC]">{f.label}</div>
                  <div className="text-xs text-[#475569] dark:text-[#94A3B8]">{f.detail}</div>
                </div>
              </div>
              <span
                className={[
                  'w-fit shrink-0 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase',
                  f.status === 'pass'
                    ? 'status-verified'
                    : f.status === 'warn'
                      ? 'status-suspicious'
                      : 'status-high-risk',
                ].join(' ')}
              >
                {f.status}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default ReportPage;

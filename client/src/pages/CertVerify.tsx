import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  EyeOff,
  FileSearch,
  Loader2,
  Lock,
  ShieldCheck,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import { HeatmapCompare } from '../components/HeatmapCompare';
import {
  PipelineStepper,
  applyProgressEvent,
  createInitialPipeline,
} from '../components/PipelineStepper';
import { TrustGauge } from '../components/TrustGauge';
import { useSettings } from '../context/SettingsContext';
import {
  extractApiError,
  verifyCertificateFile,
  type ApiDiagnosticError,
  type VerifyCertificateResponse,
} from '../services/api';
import { getSocket, type VerificationProgressEvent } from '../services/socket';

export function CertVerify() {
  const navigate = useNavigate();
  const { settings } = useSettings();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [maskPii, setMaskPii] = useState(settings.privacyShieldDefault);
  const [certNumber, setCertNumber] = useState('');
  const [dragActive, setDragActive] = useState(false);

  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [steps, setSteps] = useState(createInitialPipeline);
  const [result, setResult] = useState<VerifyCertificateResponse | null>(null);
  const [error, setError] = useState<ApiDiagnosticError | null>(null);

  useEffect(() => {
    setMaskPii(settings.privacyShieldDefault);
  }, [settings.privacyShieldDefault]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const acceptFile = (incoming: File | null) => {
    setError(null);
    setResult(null);
    setProgress(0);
    setSteps(createInitialPipeline());
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    if (!incoming) {
      setFile(null);
      setPreviewUrl(null);
      return;
    }
    setFile(incoming);
    if (incoming.type.startsWith('image/')) {
      setPreviewUrl(URL.createObjectURL(incoming));
    } else {
      setPreviewUrl(null);
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    acceptFile(e.target.files?.[0] ?? null);
    e.target.value = '';
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    acceptFile(e.dataTransfer.files?.[0] ?? null);
  };

  const handleAnalyze = async () => {
    if (!file) {
      setError({ message: 'Please upload a certificate image or PDF first.' });
      return;
    }

    // Clear all previous result, preview, heatmap & pipeline state so stale data is NEVER displayed
    setError(null);
    setResult(null);
    setLoading(true);
    setProgress(5);
    setSteps(createInitialPipeline());

    const scanId = `cert-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const socket = getSocket();
    socket.emit('verification:subscribe', scanId);

    const onProgress = (event: VerificationProgressEvent) => {
      if (event.scanId !== scanId) return;
      setProgress(event.progress);
      setSteps((prev) => applyProgressEvent(prev, event));
    };
    socket.on('verification:progress', onProgress);

    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('maskPii', maskPii ? 'true' : 'false');
      if (certNumber.trim()) formData.append('certNumber', certNumber.trim());
      formData.append('scanId', scanId);
      if (socket.id) formData.append('socketId', socket.id);

      const response = await verifyCertificateFile(formData, onProgress);
      setResult(response);
      setProgress(100);
      window.dispatchEvent(new CustomEvent('trustmark-db-updated'));
      if (settings.autoNavigateToReport) {
        navigate(`/report/${response.report.id}`);
      }
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      socket.off('verification:progress', onProgress);
      socket.emit('verification:unsubscribe', scanId);
      setLoading(false);
    }
  };

  const originalDisplaySrc =
    result?.aiResult.maskedPreviewBase64 ||
    result?.aiResult.previewBase64 ||
    result?.report.previewBase64 ||
    previewUrl ||
    '';
  const heatmapSrc = result?.report.elaHeatmapBase64 || result?.aiResult.elaHeatmapBase64 || '';

  return (
    <div className="space-y-6 pb-10">
      <div>
        <span className="cobalt-pill">
          <FileSearch className="h-3.5 w-3.5 text-[#65A30D] dark:text-[#A3E635]" />
          <span>ELA Tampering Forensics</span>
        </span>
        <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-[#1E293B] dark:text-[#F8FAFC]">
          Certificate &amp; Tampering Forensics
        </h1>
        <p className="mt-1 text-sm text-[#475569] dark:text-[#94A3B8]">
          Detect edited names, altered signatures, Canva/Photoshop metadata, and revoked credentials
          with interactive Error Level Analysis (ELA) heatmaps.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Upload + Privacy Shield Controls */}
        <div className="space-y-4 lg:col-span-5">
          <div className="saas-card space-y-4 p-5 sm:p-6">
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label
                  htmlFor="cert-id-input"
                  className="text-xs font-bold uppercase tracking-wider text-[#65A30D] dark:text-[#A3E635]"
                >
                  Certificate / QR ID (Optional)
                </label>
                <div className="flex gap-2 font-mono text-[10px]">
                  <button
                    type="button"
                    onClick={() => setCertNumber('TM-CERT-2026-1001')}
                    className="font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
                  >
                    Active
                  </button>
                  <button
                    type="button"
                    onClick={() => setCertNumber('TM-CERT-2024-0891')}
                    className="font-semibold text-amber-600 hover:underline dark:text-amber-400"
                  >
                    Expired
                  </button>
                  <button
                    type="button"
                    onClick={() => setCertNumber('TM-CERT-2025-0404')}
                    className="font-semibold text-rose-600 hover:underline dark:text-rose-400"
                  >
                    Revoked
                  </button>
                </div>
              </div>
              <input
                id="cert-id-input"
                type="text"
                value={certNumber}
                onChange={(e) => setCertNumber(e.target.value)}
                placeholder="e.g. TM-CERT-2026-1001"
                className="saas-input font-mono text-xs"
              />
            </div>

            {/* Privacy Shield Toggle */}
            <div className="flex items-start justify-between gap-3 rounded-2xl border border-[#D9F99D] bg-[#ECFCCB]/70 p-3.5 dark:border-[#A3E635]/30 dark:bg-[#ECFCCB]0/10">
              <div className="flex items-start gap-2.5">
                {maskPii ? (
                  <EyeOff className="mt-0.5 h-4 w-4 shrink-0 text-[#65A30D] dark:text-[#A3E635]" />
                ) : (
                  <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#64748B]" />
                )}
                <div>
                  <div className="text-xs font-bold text-[#1E293B] dark:text-[#F8FAFC]">
                    Privacy Shield (Auto-PII Masking)
                  </div>
                  <p className="mt-0.5 text-[11px] leading-snug text-[#475569] dark:text-[#94A3B8]">
                    Blur emails, phone numbers &amp; contact bands inside the returned preview.
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={maskPii}
                aria-label="Toggle Privacy Shield Auto-PII Masking"
                onClick={() => setMaskPii((p) => !p)}
                className={[
                  'relative h-5 w-9 shrink-0 rounded-full transition-colors',
                  maskPii ? 'bg-[#84CC16]' : 'bg-slate-300 dark:bg-slate-700',
                ].join(' ')}
              >
                <span
                  className={[
                    'absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform',
                    maskPii ? 'left-0.5 translate-x-4' : 'left-0.5 translate-x-0',
                  ].join(' ')}
                />
              </button>
            </div>

            {/* Dropzone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={[
                'flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-6 text-center transition',
                dragActive
                  ? 'border-[#84CC16] bg-[#ECFCCB]/70 dark:bg-[#ECFCCB]0/10'
                  : 'border-slate-300 bg-[#F9FAFB] hover:border-[#84CC16]/60 dark:border-slate-800 dark:bg-[#0B0F14]',
              ].join(' ')}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf"
                onChange={handleFileChange}
                className="hidden"
              />

              {file ? (
                <div className="w-full space-y-3">
                  {previewUrl ? (
                    <img
                      src={previewUrl}
                      alt="Certificate preview"
                      className="mx-auto max-h-44 rounded-xl border border-slate-200/80 object-contain dark:border-slate-800"
                    />
                  ) : (
                    <FileSearch className="mx-auto h-10 w-10 text-[#65A30D]" />
                  )}
                  <div className="flex items-center justify-center gap-2 text-xs font-semibold text-[#1E293B] dark:text-[#F8FAFC]">
                    <span className="truncate">{file.name}</span>
                    <span className="font-mono text-[10px] text-[#64748B]">
                      ({Math.round(file.size / 1024)} KB)
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        acceptFile(null);
                      }}
                      className="rounded-lg p-1 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/15"
                      aria-label="Remove file"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="cobalt-icon-circle mb-3 h-12 w-12">
                    <Upload className="h-6 w-6" />
                  </div>
                  <p className="text-sm font-bold text-[#1E293B] dark:text-[#F8FAFC]">
                    Drop certificate image or PDF
                  </p>
                  <p className="mt-1 text-xs text-[#64748B] dark:text-[#94A3B8]">
                    .JPG, .PNG, .WebP, .PDF (rendered at 200 DPI via PyMuPDF)
                  </p>
                </>
              )}
            </div>

            <button
              type="button"
              disabled={loading || !file}
              onClick={() => void handleAnalyze()}
              className="saas-btn-cobalt w-full py-3"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Running ELA Forensics…</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="h-4 w-4" />
                  <span>Analyze Certificate</span>
                </>
              )}
            </button>

            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                {error.message}
              </div>
            )}
          </div>
        </div>

        {/* Right: Pipeline + ELA Heatmap Slide Viewer + Result */}
        <div className="space-y-4 lg:col-span-7">
          {(loading || result) && <PipelineStepper steps={steps} progress={progress} />}

          {result ? (
            <div className="space-y-4">
              {/* Verdict Summary */}
              <div className="saas-card flex flex-col items-center gap-4 p-6 sm:flex-row">
                <TrustGauge
                  score={result.report.trustScore}
                  status={result.report.status}
                  size={168}
                  subtitle="Trust Score"
                />
                <div className="flex-1 space-y-2 text-center sm:text-left">
                  <div className="flex flex-wrap justify-center gap-2 sm:justify-start">
                    {result.report.status === 'UNABLE_TO_VERIFY' ? (
                      <span className="rounded-full border border-slate-300 bg-slate-100 px-3 py-0.5 font-mono text-[10px] font-bold uppercase text-[#64748B] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        N/A — NOT A CERTIFICATE
                      </span>
                    ) : (
                      <span className="cobalt-pill py-0.5 font-mono text-[10px]">
                        ELA Tamper: {Math.round(result.aiResult.elaScore)}/100
                      </span>
                    )}
                    {typeof result.report.metadataJson?.darkPixelPct === 'number' && (
                      <span className="rounded-full border border-slate-200/80 bg-slate-50 px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#475569] dark:border-slate-800 dark:bg-[#0B0F14] dark:text-[#94A3B8]">
                        Dark: {String(result.report.metadataJson.darkPixelPct)}% · Light: {String(result.report.metadataJson.lightPaperPct ?? 0)}%
                      </span>
                    )}
                    {typeof result.report.metadataJson?.ocrWords === 'number' && (
                      <span className="rounded-full border border-slate-200/80 bg-slate-50 px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#475569] dark:border-slate-800 dark:bg-[#0B0F14] dark:text-[#94A3B8]">
                        OCR Words: {String(result.report.metadataJson.ocrWords)}
                      </span>
                    )}
                  </div>
                  <h2 className="font-display text-lg font-extrabold text-[#1E293B] dark:text-[#F8FAFC]">
                    {result.report.inputName}
                  </h2>
                  <p className="text-xs leading-relaxed text-[#475569] dark:text-[#94A3B8]">
                    {result.report.explanationEn}
                  </p>
                  <div className="flex flex-wrap justify-center gap-2 pt-2 sm:justify-start">
                    <Link
                      to={`/report/${result.report.id}`}
                      className="saas-btn-primary px-4 py-2 text-xs"
                    >
                      <span>Open Full Report</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              </div>

              {/* Interactive Before/After Slide Compare */}
              {originalDisplaySrc && heatmapSrc && (
                <div className="saas-card p-5">
                  <HeatmapCompare
                    originalSrc={originalDisplaySrc}
                    heatmapSrc={heatmapSrc}
                    originalLabel={maskPii ? 'Privacy-Masked Original' : 'Original Certificate'}
                    heatmapLabel="ELA Tampering Heatmap"
                  />
                </div>
              )}

              {/* Transparent Score Breakdown (+/-) */}
              {Array.isArray(result.report.metadataJson?.scoreBreakdown) &&
                (result.report.metadataJson!.scoreBreakdown as Array<{ label: string; points: number; detail: string }>).length > 0 && (
                  <div className="saas-card space-y-2.5 p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#65A30D] dark:text-[#A3E635]">
                        Score Adjustment Breakdown (+ / −)
                      </h3>
                      <span className="font-mono text-[10px] text-[#64748B] dark:text-slate-400">
                        HIGH_RISK requires ≥2 independent signals or revoked record
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      {(result.report.metadataJson!.scoreBreakdown as Array<{ label: string; points: number; detail: string }>).map(
                        (item, idx) => (
                          <div
                            key={idx}
                            className="flex items-start justify-between gap-3 rounded-xl border border-slate-200/80 bg-[#F9FAFB] px-3 py-2 text-xs dark:border-slate-800 dark:bg-[#0B0F14]"
                          >
                            <div className="min-w-0">
                              <div className="font-bold text-[#1E293B] dark:text-[#F8FAFC]">
                                {item.label}
                              </div>
                              <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                                {item.detail}
                              </div>
                            </div>
                            <span
                              className={[
                                'shrink-0 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-bold',
                                item.points > 0
                                  ? 'status-verified'
                                  : item.points < 0
                                    ? item.points <= -20
                                      ? 'status-high-risk'
                                      : 'status-suspicious'
                                    : 'border-slate-200 bg-slate-100 text-[#475569] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
                              ].join(' ')}
                            >
                              {item.points > 0 ? `+${item.points}` : `${item.points}`}
                            </span>
                          </div>
                        ),
                      )}
                    </div>
                  </div>
                )}

              {/* Findings */}
              <div className="saas-card space-y-2 p-5">
                <h3 className="mb-2 font-mono text-[11px] font-bold uppercase tracking-wider text-[#65A30D] dark:text-[#A3E635]">
                  Forensic Checks
                </h3>
                {result.report.findings.map((f, idx) => (
                  <div
                    key={idx}
                    className="flex items-start gap-2.5 rounded-xl border border-slate-200/80 bg-[#F9FAFB] p-2.5 text-xs dark:border-slate-800 dark:bg-[#0B0F14]"
                  >
                    {f.status === 'pass' ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#10B981]" />
                    ) : f.status === 'warn' ? (
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#F59E0B]" />
                    ) : (
                      <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#EF4444]" />
                    )}
                    <div>
                      <div className="font-bold text-[#1E293B] dark:text-[#F8FAFC]">{f.label}</div>
                      <div className="text-[#475569] dark:text-[#94A3B8]">{f.detail}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="saas-card flex min-h-[320px] flex-col items-center justify-center p-8 text-center">
              <div className="cobalt-icon-circle mb-3 h-14 w-14">
                <FileSearch className="h-7 w-7" />
              </div>
              <h2 className="font-display text-lg font-bold text-[#1E293B] dark:text-[#F8FAFC]">
                Original vs. ELA Heatmap Ready
              </h2>
              <p className="mt-2 max-w-md text-xs leading-relaxed text-[#64748B] dark:text-[#94A3B8]">
                Upload a certificate image or PDF to inspect re-compression anomalies using an
                interactive slide-compare ELA heatmap, font alignment checks, metadata scanning, and
                registry verification.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default CertVerify;

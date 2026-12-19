import { useCallback, useEffect, useRef, useState, type DragEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Database,
  Download,
  ExternalLink,
  EyeOff,
  FileSearch,
  FileSpreadsheet,
  Files,
  Flame,
  Hash,
  Loader2,
  Lock,
  QrCode,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { DemoModeDrawer } from '../components/DemoModeDrawer';
import { HeatmapCompare } from '../components/HeatmapCompare';
import { useSettings } from '../context/SettingsContext';
import {
  extractApiError,
  verifyCertificateFile,
  verifyCertificatesBulk,
  type ApiDiagnosticError,
  type BulkCertificateResponse,
  type VerificationStatus,
  type VerifyCertificateResponse,
} from '../services/api';
import { getSocket, type VerificationProgressEvent } from '../services/socket';

type StageState = 'pending' | 'in_progress' | 'completed' | 'error';

interface PipelineStep {
  index: number;
  label: string;
  icon: typeof Upload;
  status: StageState;
  message: string;
}

const INITIAL_PIPELINE: PipelineStep[] = [
  { index: 1, label: 'Upload', icon: Upload, status: 'pending', message: 'Waiting for file' },
  { index: 2, label: 'Privacy & Prep', icon: Lock, status: 'pending', message: 'Queued' },
  { index: 3, label: 'ELA Forensics', icon: Cpu, status: 'pending', message: 'Queued' },
  { index: 4, label: 'DB Hash Check', icon: Database, status: 'pending', message: 'Queued' },
  { index: 5, label: 'Risk Scoring', icon: Sparkles, status: 'pending', message: 'Queued' },
  { index: 6, label: 'Report Saved', icon: FileSearch, status: 'pending', message: 'Queued' },
];

function getStatusMeta(status: VerificationStatus) {
  switch (status) {
    case 'VERIFIED':
      return {
        label: 'VERIFIED',
        badge: 'border-emerald-200 bg-[#ECFDF5] text-[#15803D]',
        bar: 'bg-gradient-to-r from-[#16A34A] to-[#22C55E]',
      };
    case 'SUSPICIOUS':
      return {
        label: 'SUSPICIOUS',
        badge: 'border-amber-200 bg-[#FFFBEB] text-amber-800',
        bar: 'bg-gradient-to-r from-amber-500 to-yellow-400',
      };
    case 'HIGH_RISK':
      return {
        label: 'HIGH RISK / TAMPERED',
        badge: 'border-red-200 bg-[#FEF2F2] text-red-700',
        bar: 'bg-gradient-to-r from-red-600 to-rose-400',
      };
    case 'UNABLE_TO_VERIFY':
    default:
      return {
        label: 'UNABLE TO VERIFY',
        badge: 'border-slate-200 bg-slate-100 text-slate-600',
        bar: 'bg-slate-400',
      };
  }
}

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function extractHolderName(item: VerifyCertificateResponse): string {
  if (item.matchedCertificate?.holderName) {
    return item.matchedCertificate.holderName;
  }
  if (item.aiResult?.ocr_summary?.holder_name_hint) {
    return item.aiResult.ocr_summary.holder_name_hint;
  }
  if (item.aiResult?.privacy_mask_applied) {
    return 'Masked (Privacy Shield)';
  }
  return 'Not detected';
}

export function CertVerify() {
  const navigate = useNavigate();
  const { settings } = useSettings();
  const [activeTab, setActiveTab] = useState<'single' | 'bulk'>('single');
  const [privacyMask, setPrivacyMask] = useState(settings.privacyShieldDefault);

  useEffect(() => {
    setPrivacyMask(settings.privacyShieldDefault);
  }, [settings.privacyShieldDefault]);

  const [singleFile, setSingleFile] = useState<File | null>(null);
  const [singlePreviewUrl, setSinglePreviewUrl] = useState<string | null>(null);
  const [isDraggingSingle, setIsDraggingSingle] = useState(false);
  const [singleLoading, setSingleLoading] = useState(false);
  const [singleError, setSingleError] = useState<ApiDiagnosticError | null>(null);
  const [singleResult, setSingleResult] = useState<VerifyCertificateResponse | null>(null);
  const [explainLang, setExplainLang] = useState<'en' | 'ta'>('en');
  const singleInputRef = useRef<HTMLInputElement | null>(null);

  const [socketConnected, setSocketConnected] = useState(false);
  const [pipeline, setPipeline] = useState<PipelineStep[]>(INITIAL_PIPELINE);
  const [overallProgress, setOverallProgress] = useState(0);
  const activeScanIdRef = useRef<string | null>(null);

  const [bulkFiles, setBulkFiles] = useState<File[]>([]);
  const [isDraggingBulk, setIsDraggingBulk] = useState(false);
  const [bulkLoading, setBulkLoading] = useState(false);
  const [bulkError, setBulkError] = useState<ApiDiagnosticError | null>(null);
  const [bulkResult, setBulkResult] = useState<BulkCertificateResponse | null>(null);
  const bulkInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const socket = getSocket();
    const onConnect = () => setSocketConnected(true);
    const onDisconnect = () => setSocketConnected(false);
    const onProgress = (event: VerificationProgressEvent) => {
      if (activeScanIdRef.current && event.scanId !== activeScanIdRef.current) return;
      setOverallProgress((prev) => Math.max(prev, event.progress));
      setPipeline((prev) =>
        prev.map((step) => {
          if (step.index < event.stageIndex) {
            return step.status === 'error' ? step : { ...step, status: 'completed' };
          }
          if (step.index === event.stageIndex) {
            return { ...step, status: event.status, message: event.message };
          }
          return step;
        }),
      );
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('verification:progress', onProgress);

    if (!socket.connected) {
      socket.connect();
    } else {
      setSocketConnected(true);
    }

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('verification:progress', onProgress);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (singlePreviewUrl) URL.revokeObjectURL(singlePreviewUrl);
    };
  }, [singlePreviewUrl]);

  const isSupportedCertFile = (file: File) => {
    const ext = file.name.toLowerCase();
    return (
      file.type === 'image/jpeg' ||
      file.type === 'image/jpg' ||
      file.type === 'image/png' ||
      file.type === 'image/webp' ||
      file.type === 'application/pdf' ||
      /\.(jpe?g|png|webp|pdf)$/.test(ext)
    );
  };

  const isPdfFile = (file: File | null) =>
    Boolean(file && (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')));

  const attachSingleFile = useCallback(
    (file: File) => {
      if (!isSupportedCertFile(file)) {
        setSingleError({
          message: 'Please upload a .JPG, .JPEG, .PNG, .WebP, or .PDF certificate file.',
        });
        return;
      }
      if (singlePreviewUrl) URL.revokeObjectURL(singlePreviewUrl);
      setSingleFile(file);
      setSinglePreviewUrl(URL.createObjectURL(file));
      setSingleError(null);
      setSingleResult(null);
      setPipeline(INITIAL_PIPELINE);
      setOverallProgress(0);
    },
    [singlePreviewUrl],
  );

  const handleSingleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingSingle(false);
    const file = e.dataTransfer.files?.[0];
    if (file) attachSingleFile(file);
  };

  const handleSingleVerify = async () => {
    if (!singleFile) {
      setSingleError({ message: 'Please attach a certificate image before running forensics.' });
      return;
    }

    const scanId =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `cert-${Date.now()}`;
    activeScanIdRef.current = scanId;

    setSingleLoading(true);
    setSingleError(null);
    setSingleResult(null);
    setOverallProgress(10);
    setPipeline(
      INITIAL_PIPELINE.map((step) =>
        step.index === 1
          ? { ...step, status: 'in_progress', message: 'Uploading certificate…' }
          : { ...step, status: 'pending', message: 'Queued' },
      ),
    );

    const socket = getSocket();
    if (socket.connected) {
      socket.emit('verification:subscribe', scanId);
    }

    try {
      const formData = new FormData();
      formData.append('file', singleFile);
      formData.append('privacyMask', String(privacyMask));
      formData.append('scanId', scanId);
      if (socket.connected && socket.id) {
        formData.append('socketId', socket.id);
      }

      const result = await verifyCertificateFile(formData);
      setSingleResult(result);
      setOverallProgress(100);
      setPipeline((prev) =>
        prev.map((step) =>
          step.status === 'pending' || step.status === 'in_progress'
            ? {
                ...step,
                status: 'completed',
                message: step.index === 6 ? `Saved (${result.report.id.slice(0, 8)})` : 'Completed',
              }
            : step,
        ),
      );
      if (settings.autoNavigateToReport) {
        navigate(`/report/${result.report.id}`);
      }
    } catch (error) {
      const diag = extractApiError(error);
      setSingleError(diag);
      setPipeline((prev) =>
        prev.map((step) =>
          step.index === 3
            ? {
                ...step,
                status: 'error',
                message: diag.code === 'AI_ENGINE_OFFLINE' ? 'AI Engine offline' : diag.message,
              }
            : step.status === 'in_progress'
              ? { ...step, status: 'error', message: 'Halted' }
              : step,
        ),
      );
    } finally {
      if (socket.connected) {
        socket.emit('verification:unsubscribe', scanId);
      }
      setSingleLoading(false);
    }
  };

  const appendBulkFiles = (fileList: FileList | null) => {
    if (!fileList) return;
    const incoming = Array.from(fileList).filter(isSupportedCertFile);
    if (incoming.length === 0) {
      setBulkError({
        message: 'Bulk verification accepts .JPG, .JPEG, .PNG, .WebP, or .PDF certificate files.',
      });
      return;
    }
    setBulkError(null);
    setBulkFiles((prev) => {
      const existing = new Set(prev.map((f) => `${f.name}-${f.size}`));
      const uniqueNew = incoming.filter((f) => !existing.has(`${f.name}-${f.size}`));
      return [...prev, ...uniqueNew].slice(0, 10);
    });
  };

  const handleBulkVerify = async () => {
    if (bulkFiles.length === 0) {
      setBulkError({ message: 'Add at least one certificate image to run bulk verification.' });
      return;
    }
    setBulkLoading(true);
    setBulkError(null);
    setBulkResult(null);

    try {
      const formData = new FormData();
      bulkFiles.forEach((file) => formData.append('files', file));
      formData.append('privacyMask', String(privacyMask));
      const result = await verifyCertificatesBulk(formData);
      setBulkResult(result);
    } catch (error) {
      setBulkError(extractApiError(error));
    } finally {
      setBulkLoading(false);
    }
  };

  const handleExportCsv = () => {
    if (!bulkResult || bulkResult.results.length === 0) return;
    const headers = [
      'File Name',
      'Extracted Holder',
      'Matched Cert Code',
      'Trust Score',
      'Status',
      'ELA Tamper Score',
      'Report ID',
    ];
    const rows = bulkResult.results.map((item) => [
      item.report.inputName,
      extractHolderName(item),
      item.matchedCertificate?.certCode ?? item.aiResult.extracted_cert_code ?? '',
      item.report.trustScore,
      item.report.status,
      item.aiResult.ela_tamper_score ?? '',
      item.report.id,
    ]);
    const csv = [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `trustmark-bulk-verification-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const singleStatusMeta = singleResult ? getStatusMeta(singleResult.report.status) : null;
  const originalDisplaySrc =
    singleResult?.aiResult.masked_preview_base64 ??
    singleResult?.aiResult.previewBase64 ??
    (singleFile && !isPdfFile(singleFile) ? singlePreviewUrl : '') ??
    '';
  const heatmapDisplaySrc =
    singleResult?.report.elaHeatmapBase64 ?? singleResult?.aiResult.ela_heatmap_base64 ?? '';

  const bulkSummary = bulkResult
    ? {
        total: bulkResult.results.length,
        verified: bulkResult.results.filter((r) => r.report.status === 'VERIFIED').length,
        suspicious: bulkResult.results.filter((r) => r.report.status === 'SUSPICIOUS').length,
        highRisk: bulkResult.results.filter((r) => r.report.status === 'HIGH_RISK').length,
      }
    : null;

  return (
    <div className="space-y-6 pb-10">
      {/* Header + Privacy Shield Switch */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <span className="mint-pill border border-[#CBEAD6]">
            <FileSearch className="h-3.5 w-3.5 text-[#16A34A]" />
            <span>Certificate Forensics</span>
          </span>
          <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-[#0F172A]">
            Certificate Forensics &amp; Bulk Verification
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Detect altered pixels via Error Level Analysis (ELA), check EXIF editing signatures, and verify SHA-256 QR seals.
          </p>
        </div>

        {/* Pastel Green Privacy Shield Toggle Bar */}
        <div className="flex items-center justify-between gap-4 rounded-2xl border border-[#CBEAD6] bg-[#E6F7EC] px-4 py-3 shadow-sm sm:min-w-[350px]">
          <div className="flex items-start gap-2.5">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-[#16A34A] shadow-sm">
              <EyeOff className="h-4 w-4" />
            </div>
            <div>
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#0F172A]">
                <span>Privacy Shield</span>
                <span className="rounded-full bg-white px-2 py-0.5 font-mono text-[9px] font-bold text-[#15803D]">
                  {privacyMask ? 'ON' : 'OFF'}
                </span>
              </div>
              <p className="text-[11px] text-[#334155]">
                Auto-PII Masking — personal data is blurred before display.
              </p>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={privacyMask}
            aria-label="Toggle Privacy Shield Auto-PII Masking"
            onClick={() => setPrivacyMask((prev) => !prev)}
            className={[
              'relative h-6 w-11 shrink-0 rounded-full border transition',
              privacyMask
                ? 'border-[#16A34A] bg-[#16A34A]'
                : 'border-slate-300 bg-white',
            ].join(' ')}
          >
            <span
              className={[
                'absolute top-0.5 h-4 w-4 rounded-full shadow transition-all',
                privacyMask ? 'left-5 bg-white' : 'left-0.5 bg-slate-400',
              ].join(' ')}
            />
          </button>
        </div>
      </div>

      {/* Mode Tabs */}
      <div className="inline-flex rounded-full border border-[#E2EFE7] bg-[#F4F9F6] p-1">
        <button
          type="button"
          onClick={() => setActiveTab('single')}
          className={[
            'inline-flex items-center gap-2 rounded-full px-5 py-2 text-sm font-semibold transition',
            activeTab === 'single'
              ? 'bg-white text-[#15803D] shadow-sm'
              : 'text-[#475569] hover:text-[#0F172A]',
          ].join(' ')}
        >
          <FileSearch className="h-4 w-4" />
          <span>Single Certificate Forensics</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('bulk')}
          className={[
            'inline-flex items-center gap-2 rounded-full px-5 py-2 text-sm font-semibold transition',
            activeTab === 'bulk'
              ? 'bg-white text-[#15803D] shadow-sm'
              : 'text-[#475569] hover:text-[#0F172A]',
          ].join(' ')}
        >
          <Files className="h-4 w-4" />
          <span>Bulk HR / College Check</span>
        </button>
      </div>

      {/* TAB 1: SINGLE CERTIFICATE FORENSICS */}
      {activeTab === 'single' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Upload Card */}
            <div className="saas-card p-5 shadow-md shadow-emerald-900/5 lg:col-span-5">
              <input
                ref={singleInputRef}
                type="file"
                accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) attachSingleFile(file);
                }}
                className="hidden"
              />

              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-display text-base font-bold text-[#0F172A]">
                  Upload Certificate
                </h2>
                <span className="flex items-center gap-1.5 font-mono text-[10px] font-semibold">
                  {socketConnected ? (
                    <>
                      <Wifi className="h-3 w-3 text-[#16A34A]" />
                      <span className="text-[#15803D]">Live Socket</span>
                    </>
                  ) : (
                    <>
                      <WifiOff className="h-3 w-3 text-slate-400" />
                      <span className="text-[#64748B]">Standby</span>
                    </>
                  )}
                </span>
              </div>

              {!singleFile ? (
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => singleInputRef.current?.click()}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') singleInputRef.current?.click();
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDraggingSingle(true);
                  }}
                  onDragLeave={() => setIsDraggingSingle(false)}
                  onDrop={handleSingleDrop}
                  className={[
                    'flex h-[240px] cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-6 text-center transition',
                    isDraggingSingle
                      ? 'border-[#16A34A] bg-[#E6F7EC]'
                      : 'border-[#B9E4C9] bg-[#F6FBF8] hover:border-[#16A34A] hover:bg-[#ECFDF5]',
                  ].join(' ')}
                >
                  <div className="mint-icon-circle mb-3 h-12 w-12">
                    <Upload className="h-5 w-5" />
                  </div>
                  <p className="text-sm font-bold text-[#0F172A]">
                    Drag &amp; drop certificate image or PDF
                  </p>
                  <p className="mt-1 text-xs text-[#64748B]">
                    Supports JPG, JPEG, PNG (incl. transparent), WebP, and PDF (up to 25 MB)
                  </p>
                </div>
              ) : (
                <div className="overflow-hidden rounded-2xl border border-[#DCEBE1] bg-[#F4F9F6]">
                  {singleResult?.aiResult.previewBase64 && isPdfFile(singleFile) ? (
                    <img
                      src={singleResult.aiResult.previewBase64}
                      alt="Rendered PDF certificate page 1"
                      className="h-[220px] w-full object-contain bg-white"
                    />
                  ) : isPdfFile(singleFile) && singlePreviewUrl ? (
                    <div className="space-y-2 bg-white p-2.5">
                      <div className="flex items-center justify-between px-1">
                        <span className="rounded-full bg-[#FEF2F2] px-2.5 py-0.5 font-mono text-[10px] font-bold text-red-700 border border-red-200">
                          PDF DOCUMENT
                        </span>
                        <span className="font-mono text-[10px] text-[#64748B]">
                          Page 1 auto-rendered on analyze
                        </span>
                      </div>
                      <iframe
                        src={singlePreviewUrl}
                        title={singleFile.name}
                        className="h-[190px] w-full rounded-xl border border-[#E2EFE7] bg-[#F8FAFC]"
                      />
                    </div>
                  ) : singlePreviewUrl ? (
                    <img
                      src={singlePreviewUrl}
                      alt="Uploaded certificate preview"
                      className="h-[220px] w-full object-contain bg-white"
                    />
                  ) : null}
                  <div className="flex items-center justify-between border-t border-[#E2EFE7] bg-white px-3.5 py-2.5 text-xs">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-[#0F172A]">{singleFile.name}</p>
                      <p className="font-mono text-[10px] text-[#64748B]">
                        {Math.round(singleFile.size / 1024)} KB
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (singlePreviewUrl) URL.revokeObjectURL(singlePreviewUrl);
                        setSingleFile(null);
                        setSinglePreviewUrl(null);
                        setSingleResult(null);
                        setSingleError(null);
                        setPipeline(INITIAL_PIPELINE);
                        setOverallProgress(0);
                        if (singleInputRef.current) singleInputRef.current.value = '';
                      }}
                      aria-label="Remove certificate file"
                      className="rounded-lg border border-red-200 bg-[#FEF2F2] p-1.5 text-red-600 hover:bg-red-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}

              {privacyMask && (
                <div className="mt-3 flex items-center gap-2 rounded-xl border border-[#CBEAD6] bg-[#F0FDF4] px-3 py-2 text-[11px] font-medium text-[#15803D]">
                  <Lock className="h-3.5 w-3.5 shrink-0 text-[#16A34A]" />
                  <span>
                    Privacy Shield active: email, phone &amp; contact bands are blurred in previews.
                  </span>
                </div>
              )}

              <button
                type="button"
                disabled={singleLoading || !singleFile}
                onClick={() => void handleSingleVerify()}
                className="saas-btn-primary mt-4 w-full py-3"
              >
                {singleLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Running ELA &amp; Hash Forensics…</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-4 w-4" />
                    <span>Analyze Certificate</span>
                  </>
                )}
              </button>

              {singleError && (
                <div className="mt-4 rounded-xl border border-red-200 bg-[#FEF2F2] p-3.5 text-xs text-red-800">
                  <div className="flex items-start gap-2">
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                    <div className="space-y-1">
                      <p className="font-bold">
                        {singleError.code === 'AI_ENGINE_OFFLINE'
                          ? 'Python AI Engine Offline (HTTP 503)'
                          : 'Forensic Check Error'}
                      </p>
                      <p>{singleError.message}</p>
                      {singleError.hint && <p className="text-red-700">{singleError.hint}</p>}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Right: Live Pipeline + Heatmap Slider */}
            <div className="flex flex-col gap-5 lg:col-span-7">
              <div className="saas-card p-5">
                <div className="mb-3 flex items-center justify-between">
                  <span className="font-display text-sm font-bold text-[#0F172A]">
                    Live Forensic Pipeline
                  </span>
                  <span className="rounded-full bg-[#E6F7EC] px-2.5 py-0.5 font-mono text-xs font-bold text-[#15803D]">
                    {overallProgress}%
                  </span>
                </div>
                <div className="mb-4 h-1.5 w-full overflow-hidden rounded-full bg-[#E2EFE7]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#16A34A] to-[#22C55E] transition-all duration-500"
                    style={{ width: `${overallProgress}%` }}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
                  {pipeline.map((step) => {
                    const Icon = step.icon;
                    const cls =
                      step.status === 'completed'
                        ? 'border-emerald-200 bg-[#ECFDF5] text-[#15803D]'
                        : step.status === 'in_progress'
                          ? 'border-[#16A34A] bg-white text-[#15803D] shadow-sm'
                          : step.status === 'error'
                            ? 'border-red-300 bg-[#FEF2F2] text-[#DC2626]'
                            : 'border-[#E2EFE7] bg-[#F4F9F6] text-[#64748B]';
                    return (
                      <div key={step.index} className={`rounded-xl border p-2.5 ${cls}`}>
                        <div className="mb-1 flex items-center justify-between">
                          <span className="font-mono text-[9px] font-bold">0{step.index}</span>
                          {step.status === 'completed' ? (
                            <CheckCircle2 className="h-3.5 w-3.5 text-[#16A34A]" />
                          ) : step.status === 'in_progress' ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#16A34A]" />
                          ) : step.status === 'error' ? (
                            <AlertTriangle className="h-3.5 w-3.5 text-[#DC2626]" />
                          ) : (
                            <Icon className="h-3.5 w-3.5 opacity-55" />
                          )}
                        </div>
                        <div className="truncate text-[10px] font-bold text-[#0F172A]">
                          {step.label}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="saas-card p-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Flame className="h-4 w-4 text-amber-600" />
                    <h2 className="font-display text-sm font-bold text-[#0F172A]">
                      Original vs. ELA Tampering Heatmap
                    </h2>
                  </div>
                  {singleResult && (
                    <span className="rounded-full border border-amber-200 bg-[#FFFBEB] px-3 py-0.5 font-mono text-[11px] font-semibold text-amber-800">
                      ELA Score: {singleResult.aiResult.ela_tamper_score ?? 0}/100 ·{' '}
                      {singleResult.aiResult.detected_hot_regions?.length ?? 0} hot zones
                    </span>
                  )}
                </div>

                {singleResult && originalDisplaySrc && heatmapDisplaySrc ? (
                  <HeatmapCompare
                    originalSrc={originalDisplaySrc}
                    heatmapSrc={heatmapDisplaySrc}
                    originalLabel={
                      singleResult.aiResult.privacy_mask_applied
                        ? 'PII-Masked Preview'
                        : 'Original Image'
                    }
                    heatmapLabel="ELA Tampering Heatmap"
                  />
                ) : (
                  <div className="flex h-[260px] flex-col items-center justify-center rounded-2xl border border-dashed border-[#CBEAD6] bg-[#F6FBF8] p-6 text-center">
                    <div className="mint-icon-circle mb-3 h-12 w-12">
                      <Flame className="h-5 w-5" />
                    </div>
                    <p className="text-sm font-semibold text-[#0F172A]">
                      Slide-compare view activates after forensic analysis
                    </p>
                    <p className="mt-1 max-w-sm text-xs text-[#64748B]">
                      Edited text, pasted signatures, and spliced logos glow bright yellow/red in the JET heatmap.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* RESULT: VERDICT + METADATA & QR HASH BREAKDOWN */}
          {singleResult && singleStatusMeta && (
            <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="saas-card-elevated space-y-4 p-6 lg:col-span-7">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1.5">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1 font-mono text-xs font-bold ${singleStatusMeta.badge}`}
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      {singleStatusMeta.label}
                    </span>
                    <h3 className="font-display text-xl font-extrabold text-[#0F172A]">
                      {singleResult.report.inputName}
                    </h3>
                  </div>
                  <div className="text-right">
                    <div className="font-mono text-[10px] uppercase text-[#64748B]">Trust Score</div>
                    <div className="font-display text-3xl font-extrabold text-[#0F172A]">
                      {singleResult.report.trustScore}
                      <span className="text-sm font-medium text-[#64748B]">/100</span>
                    </div>
                  </div>
                </div>

                <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#E2EFE7]">
                  <div
                    className={`h-full rounded-full ${singleStatusMeta.bar}`}
                    style={{ width: `${singleResult.report.trustScore}%` }}
                  />
                </div>

                <div className="space-y-1.5 text-xs">
                  {(Array.isArray(singleResult.report.findingsJson)
                    ? singleResult.report.findingsJson
                    : []
                  ).map((reason, idx) => (
                    <div key={idx} className="flex items-start gap-2 text-[#334155]">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#16A34A]" />
                      <span>{reason}</span>
                    </div>
                  ))}
                </div>

                <div className="rounded-2xl border border-[#E2EFE7] bg-[#F4F9F6] p-4">
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#15803D]">
                      Plain-Language Explanation
                    </span>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() => setExplainLang('en')}
                        className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-semibold ${
                          explainLang === 'en'
                            ? 'bg-[#16A34A] text-white'
                            : 'border border-[#E2EFE7] bg-white text-[#475569]'
                        }`}
                      >
                        English
                      </button>
                      <button
                        type="button"
                        onClick={() => setExplainLang('ta')}
                        className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-semibold ${
                          explainLang === 'ta'
                            ? 'bg-[#16A34A] text-white'
                            : 'border border-[#E2EFE7] bg-white text-[#475569]'
                        }`}
                      >
                        Tanglish / TA
                      </button>
                    </div>
                  </div>
                  <p className="text-xs leading-relaxed text-[#334155]">
                    {explainLang === 'en'
                      ? singleResult.report.aiExplanationEn
                      : singleResult.report.aiExplanationTa}
                  </p>
                </div>

                <div className="flex items-center justify-between border-t border-slate-100 pt-3">
                  <span className="font-mono text-[11px] text-[#64748B]">
                    ID: {singleResult.report.id}
                  </span>
                  <Link
                    to={`/report/${singleResult.report.id}`}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#15803D] hover:underline"
                  >
                    <span>Open Evidence Pack</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>

              {/* Metadata & QR Hash Breakdown */}
              <div className="saas-card space-y-4 p-6 lg:col-span-5">
                <h3 className="flex items-center gap-2 font-display text-base font-bold text-[#0F172A]">
                  <QrCode className="h-4 w-4 text-[#16A34A]" />
                  <span>Metadata &amp; QR Hash Breakdown</span>
                </h3>

                <div
                  className={[
                    'rounded-xl border p-3.5 text-xs',
                    singleResult.matchedCertificate
                      ? 'border-emerald-200 bg-[#ECFDF5] text-[#15803D]'
                      : 'border-amber-200 bg-[#FFFBEB] text-amber-800',
                  ].join(' ')}
                >
                  <div className="font-mono text-[10px] font-bold uppercase tracking-wider">
                    Official Registry Match
                  </div>
                  {singleResult.matchedCertificate ? (
                    <div className="mt-1 space-y-0.5 text-[#0F172A]">
                      <div className="font-bold">
                        {singleResult.matchedCertificate.holderName}
                      </div>
                      <div className="text-[11px] font-medium text-[#15803D]">
                        {singleResult.matchedCertificate.certCode} ·{' '}
                        {singleResult.matchedCertificate.issuerName}
                      </div>
                    </div>
                  ) : (
                    <div className="mt-1">
                      No matching entry found in `IssuedCertificate` database.
                    </div>
                  )}
                </div>

                <div className="space-y-2 rounded-xl border border-[#E2EFE7] bg-[#F4F9F6] p-3.5 text-xs">
                  <div className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase text-[#64748B]">
                    <Hash className="h-3 w-3 text-[#16A34A]" />
                    <span>Extracted Identifier</span>
                  </div>
                  <div className="font-mono text-[11px] text-[#0F172A]">
                    Code:{' '}
                    <span className="font-semibold text-[#15803D]">
                      {singleResult.aiResult.extracted_cert_code ?? 'None detected'}
                    </span>
                  </div>
                  <div className="break-all font-mono text-[10px] text-[#475569]">
                    SHA-256: {singleResult.aiResult.extracted_hash ?? 'None detected'}
                  </div>
                </div>

                <div className="space-y-2 rounded-xl border border-[#E2EFE7] bg-[#F4F9F6] p-3.5 text-xs">
                  <div className="font-mono text-[10px] font-semibold uppercase text-[#64748B]">
                    EXIF / Editing Signatures
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(singleResult.aiResult.metadata?.editing_tools_detected ?? []).length > 0 ? (
                      singleResult.aiResult.metadata?.editing_tools_detected?.map((tool) => (
                        <span
                          key={tool}
                          className="rounded-full border border-red-200 bg-[#FEF2F2] px-2.5 py-0.5 font-mono text-[10px] font-semibold text-red-700"
                        >
                          {tool}
                        </span>
                      ))
                    ) : (
                      <span className="rounded-full border border-emerald-200 bg-[#ECFDF5] px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[#15803D]">
                        No editing tool signatures
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-[#475569]">
                    Camera Headers:{' '}
                    <strong className="text-[#0F172A]">
                      {singleResult.aiResult.metadata?.missing_camera_headers
                        ? 'Missing (possible export/screenshot)'
                        : 'Present'}
                    </strong>
                  </div>
                  <div className="text-[11px] text-[#475569]">
                    Resolution:{' '}
                    <strong className="font-mono text-[#0F172A]">
                      {singleResult.aiResult.metadata?.width ?? '—'}×
                      {singleResult.aiResult.metadata?.height ?? '—'} (
                      {singleResult.aiResult.metadata?.format ?? 'IMG'})
                    </strong>
                  </div>
                </div>
              </div>
            </section>
          )}
        </div>
      )}

      {/* TAB 2: BULK HR / COLLEGE VERIFICATION */}
      {activeTab === 'bulk' && (
        <div className="space-y-6">
          <div className="saas-card p-6 shadow-md shadow-emerald-900/5">
            <input
              ref={bulkInputRef}
              type="file"
              multiple
              accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf"
              onChange={(e) => appendBulkFiles(e.target.files)}
              className="hidden"
            />
            <div
              role="button"
              tabIndex={0}
              onClick={() => bulkInputRef.current?.click()}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') bulkInputRef.current?.click();
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingBulk(true);
              }}
              onDragLeave={() => setIsDraggingBulk(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDraggingBulk(false);
                appendBulkFiles(e.dataTransfer.files);
              }}
              className={[
                'flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-10 text-center transition',
                isDraggingBulk
                  ? 'border-[#16A34A] bg-[#E6F7EC]'
                  : 'border-[#B9E4C9] bg-[#F6FBF8] hover:border-[#16A34A] hover:bg-[#ECFDF5]',
              ].join(' ')}
            >
              <div className="mint-icon-circle mb-3 h-14 w-14">
                <FileSpreadsheet className="h-7 w-7" />
              </div>
              <p className="text-sm font-bold text-[#0F172A]">
                Drop up to 10 certificate images or PDFs for batch verification
              </p>
              <p className="mt-1 text-xs text-[#64748B]">
                Built for HR onboarding &amp; university admission teams · Privacy Shield{' '}
                {privacyMask ? 'enabled' : 'disabled'}
              </p>
            </div>

            {bulkFiles.length > 0 && (
              <div className="mt-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-[#15803D]">
                    {bulkFiles.length} file(s) queued
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setBulkFiles([]);
                      setBulkResult(null);
                      if (bulkInputRef.current) bulkInputRef.current.value = '';
                    }}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#64748B] hover:text-red-600"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Clear list
                  </button>
                </div>

                <div className="flex flex-wrap gap-2">
                  {bulkFiles.map((file, idx) => (
                    <span
                      key={`${file.name}-${idx}`}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#CBEAD6] bg-[#F4F9F6] px-3 py-1 text-xs font-medium text-[#0F172A]"
                    >
                      <span className="max-w-[180px] truncate">{file.name}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setBulkFiles((prev) => prev.filter((_, i) => i !== idx))
                        }
                        aria-label={`Remove ${file.name}`}
                        className="text-slate-400 hover:text-red-600"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>

                <button
                  type="button"
                  disabled={bulkLoading}
                  onClick={() => void handleBulkVerify()}
                  className="saas-btn-primary px-6 py-2.5"
                >
                  {bulkLoading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Verifying {bulkFiles.length} Certificates…</span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="h-4 w-4" />
                      <span>Run Bulk Verification</span>
                    </>
                  )}
                </button>
              </div>
            )}

            {bulkError && (
              <div className="mt-4 rounded-xl border border-red-200 bg-[#FEF2F2] p-3.5 text-xs text-red-800">
                <div className="flex items-start gap-2">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                  <div>
                    <p className="font-bold">{bulkError.message}</p>
                    {bulkError.hint && <p className="mt-1 text-red-700">{bulkError.hint}</p>}
                  </div>
                </div>
              </div>
            )}
          </div>

          {bulkResult && bulkSummary && (
            <div className="saas-card space-y-5 p-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {[
                    { label: 'Total', value: bulkSummary.total, cls: 'border-slate-200 bg-[#F4F9F6] text-[#0F172A]' },
                    { label: 'Verified', value: bulkSummary.verified, cls: 'border-emerald-200 bg-[#ECFDF5] text-[#15803D]' },
                    { label: 'Suspicious', value: bulkSummary.suspicious, cls: 'border-amber-200 bg-[#FFFBEB] text-amber-800' },
                    { label: 'High Risk', value: bulkSummary.highRisk, cls: 'border-red-200 bg-[#FEF2F2] text-red-700' },
                  ].map((stat) => (
                    <div key={stat.label} className={`rounded-2xl border px-4 py-2.5 text-center ${stat.cls}`}>
                      <div className="font-display text-xl font-extrabold">{stat.value}</div>
                      <div className="font-mono text-[10px] font-semibold uppercase">{stat.label}</div>
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="saas-btn-secondary px-4 py-2.5 text-xs"
                >
                  <Download className="h-4 w-4 text-[#16A34A]" />
                  <span>Export CSV Summary</span>
                </button>
              </div>

              <div className="overflow-x-auto rounded-2xl border border-[#E2EFE7]">
                <table className="w-full min-w-[640px] text-left text-xs">
                  <thead className="border-b border-[#E2EFE7] bg-[#F4F9F6] font-mono text-[10px] uppercase tracking-wider text-[#64748B]">
                    <tr>
                      <th className="px-4 py-3">File Name</th>
                      <th className="px-4 py-3">Extracted Holder</th>
                      <th className="px-4 py-3">Trust Score</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Quick Report</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {bulkResult.results.map((item) => {
                      const meta = getStatusMeta(item.report.status);
                      return (
                        <tr key={item.report.id} className="hover:bg-[#F6FBF8]">
                          <td className="px-4 py-3 font-semibold text-[#0F172A]">
                            {item.report.inputName}
                          </td>
                          <td className="px-4 py-3 text-[#475569]">
                            {extractHolderName(item)}
                          </td>
                          <td className="px-4 py-3 font-mono font-bold text-[#0F172A]">
                            {item.report.trustScore}/100
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-bold ${meta.badge}`}
                            >
                              {meta.label}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <Link
                              to={`/report/${item.report.id}`}
                              className="inline-flex items-center gap-1 rounded-full border border-[#CBEAD6] bg-[#E6F7EC] px-3 py-1 font-semibold text-[#15803D] hover:bg-[#DCF5E4]"
                            >
                              <span>View</span>
                              <ExternalLink className="h-3 w-3" />
                            </Link>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      <DemoModeDrawer
        context="certificate"
        onLoadCertificateScenario={({ file }) => {
          setActiveTab('single');
          attachSingleFile(file);
        }}
      />
    </div>
  );
}

export default CertVerify;

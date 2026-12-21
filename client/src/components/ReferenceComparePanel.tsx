import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  BookmarkPlus,
  Camera,
  CheckCircle2,
  Columns2,
  Layers,
  Loader2,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import { TrustGauge } from './TrustGauge';
import { useSettings } from '../context/SettingsContext';
import {
  deleteCustomReference,
  getCustomReferences,
  saveCustomReference,
  type CustomReferenceRecord,
} from '../lib/localDb';
import {
  compareOriginalVsSuspect,
  type ReferenceComparisonResult,
} from '../lib/referenceCompare';

function MetricBar({ label, value }: { label: string; value: number }) {
  const barClass =
    value >= 80
      ? 'bg-gradient-to-r from-[#84CC16] to-[#10B981]'
      : value >= 60
        ? 'bg-gradient-to-r from-[#F59E0B] to-[#FBBF24]'
        : 'bg-gradient-to-r from-[#EF4444] to-[#F43F5E]';

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs font-semibold">
        <span className="text-[#334155] dark:text-slate-200">{label}</span>
        <span className="font-mono font-bold text-[#1E293B] dark:text-[#F8FAFC]">{value}%</span>
      </div>
      <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-800">
        <div
          className={`h-full rounded-full transition-all duration-500 ${barClass}`}
          style={{ width: `${Math.max(2, Math.min(100, value))}%` }}
        />
      </div>
    </div>
  );
}

export function ReferenceComparePanel() {
  const navigate = useNavigate();
  const { settings } = useSettings();
  const origInputRef = useRef<HTMLInputElement | null>(null);
  const suspectInputRef = useRef<HTMLInputElement | null>(null);
  const suspectCameraRef = useRef<HTMLInputElement | null>(null);

  const [vault, setVault] = useState<CustomReferenceRecord[]>([]);
  const [selectedVaultId, setSelectedVaultId] = useState<string | null>(null);

  const [origFile, setOrigFile] = useState<File | null>(null);
  const [origPreview, setOrigPreview] = useState<string | null>(null);
  const [origObjectUrl, setOrigObjectUrl] = useState<string | null>(null);
  const [origLabel, setOrigLabel] = useState('');

  const [suspectFile, setSuspectFile] = useState<File | null>(null);
  const [suspectPreview, setSuspectPreview] = useState<string | null>(null);

  const [showSaveForm, setShowSaveForm] = useState(false);
  const [saveName, setSaveName] = useState('');
  const [saveBrand, setSaveBrand] = useState('');
  const [savingVault, setSavingVault] = useState(false);
  const [vaultToast, setVaultToast] = useState<string | null>(null);

  const [comparing, setComparing] = useState(false);
  const [stepLabel, setStepLabel] = useState('');
  const [stepProgress, setStepProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ReferenceComparisonResult | null>(null);
  const [diffView, setDiffView] = useState<'side' | 'overlay'>('side');

  const refreshVault = async () => {
    try {
      const list = await getCustomReferences();
      setVault(list);
    } catch {
      setVault([]);
    }
  };

  useEffect(() => {
    void refreshVault();
  }, []);

  useEffect(() => {
    return () => {
      if (origObjectUrl) URL.revokeObjectURL(origObjectUrl);
    };
  }, [origObjectUrl]);

  useEffect(() => {
    return () => {
      if (suspectPreview) URL.revokeObjectURL(suspectPreview);
    };
  }, [suspectPreview]);

  const clearResult = () => {
    setResult(null);
    setError(null);
    setStepProgress(0);
    setStepLabel('');
  };

  const handleOrigUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    e.target.value = '';
    if (!file) return;
    clearResult();
    setSelectedVaultId(null);
    if (origObjectUrl) URL.revokeObjectURL(origObjectUrl);
    const url = URL.createObjectURL(file);
    setOrigObjectUrl(url);
    setOrigFile(file);
    setOrigPreview(url);
    const baseName = file.name.replace(/\.[^.]+$/, '');
    setOrigLabel(baseName);
    setSaveName(baseName);
  };

  const handlePickVault = (ref: CustomReferenceRecord) => {
    clearResult();
    if (origObjectUrl) {
      URL.revokeObjectURL(origObjectUrl);
      setOrigObjectUrl(null);
    }
    setOrigFile(null);
    setSelectedVaultId(ref.id);
    setOrigPreview(ref.imageBase64);
    setOrigLabel(`${ref.brand} ${ref.name}`.trim());
    setShowSaveForm(false);
  };

  const handleDeleteVault = async (id: string) => {
    await deleteCustomReference(id);
    if (selectedVaultId === id) {
      setSelectedVaultId(null);
      setOrigPreview(null);
      setOrigLabel('');
    }
    void refreshVault();
  };

  const handleSaveToVault = async () => {
    if (!origFile && !origPreview) return;
    if (!saveName.trim()) {
      setError('Enter a product name before saving to your Reference Vault.');
      return;
    }
    setSavingVault(true);
    setError(null);
    try {
      const saved = await saveCustomReference({
        name: saveName.trim(),
        brand: saveBrand.trim() || 'Custom',
        imageSource: origFile ?? origPreview!,
      });
      await refreshVault();
      setSelectedVaultId(saved.id);
      setOrigLabel(`${saved.brand} ${saved.name}`.trim());
      setShowSaveForm(false);
      setSaveName('');
      setSaveBrand('');
      setVaultToast(`Saved "${saved.name}" to Reference Vault`);
      window.setTimeout(() => setVaultToast(null), 2800);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save reference image.');
    } finally {
      setSavingVault(false);
    }
  };

  const handleSuspectUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    e.target.value = '';
    if (!file) return;
    clearResult();
    if (suspectPreview) URL.revokeObjectURL(suspectPreview);
    setSuspectFile(file);
    setSuspectPreview(URL.createObjectURL(file));
  };

  const handleCompare = async () => {
    const originalSource = origFile ?? origPreview;
    if (!originalSource) {
      setError('Upload or select an Official / Original Reference photo first.');
      return;
    }
    if (!suspectFile) {
      setError('Upload or capture a Suspect / Buyer photo to compare.');
      return;
    }

    setComparing(true);
    setError(null);
    setResult(null);
    setStepProgress(8);
    setStepLabel('Preparing images…');

    try {
      const res = await compareOriginalVsSuspect({
        originalSource,
        originalLabel: origLabel || 'Original Reference',
        suspectFile,
        onProgress: (label, progress) => {
          setStepLabel(label);
          setStepProgress(progress);
        },
      });
      setResult(res);
      setDiffView(res.mismatchZonesCount > 0 ? 'overlay' : 'side');
      window.dispatchEvent(new CustomEvent('trustmark-db-updated'));
      if (settings.autoNavigateToReport) {
        navigate(`/report/${res.report.id}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Visual comparison failed.');
    } finally {
      setComparing(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* My Reference Vault */}
      {vault.length > 0 && (
        <div className="saas-card space-y-2.5 p-4">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#65A30D] dark:text-[#A3E635]">
              My Reference Vault ({vault.length})
            </span>
            <span className="text-[11px] text-[#64748B] dark:text-slate-400">
              Tap a saved official item to load
            </span>
          </div>
          <div className="flex gap-2.5 overflow-x-auto pb-1">
            {vault.map((ref) => {
              const active = selectedVaultId === ref.id;
              return (
                <div
                  key={ref.id}
                  onClick={() => handlePickVault(ref)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => e.key === 'Enter' && handlePickVault(ref)}
                  className={[
                    'group relative flex shrink-0 cursor-pointer items-center gap-2.5 rounded-2xl border p-2 pr-8 transition',
                    active
                      ? 'border-[#84CC16] bg-[#ECFCCB]/80 dark:border-[#A3E635] dark:bg-[#A3E635]/15'
                      : 'border-slate-200 bg-[#F9FAFB] hover:border-[#BEF264] dark:border-slate-800 dark:bg-[#0B0F14]',
                  ].join(' ')}
                >
                  <img
                    src={ref.imageBase64}
                    alt={ref.name}
                    className="h-10 w-10 rounded-xl border border-slate-200 bg-white object-cover dark:border-slate-700"
                  />
                  <div className="max-w-[130px]">
                    <div className="truncate text-xs font-bold text-[#1E293B] dark:text-[#F8FAFC]">
                      {ref.name}
                    </div>
                    <div className="truncate text-[10px] font-medium text-[#64748B] dark:text-slate-400">
                      {ref.brand}
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label={`Delete saved reference ${ref.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleDeleteVault(ref.id);
                    }}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/15"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Dual Dropzones */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Left: Original / Official Reference */}
        <div className="saas-card flex flex-col gap-3.5 p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-extrabold text-[#1E293B] dark:text-[#F8FAFC]">
              1. Official / Original Reference
            </h2>
            {origPreview && (
              <button
                type="button"
                onClick={() => {
                  clearResult();
                  setOrigFile(null);
                  setOrigPreview(null);
                  setSelectedVaultId(null);
                  setOrigLabel('');
                  setShowSaveForm(false);
                }}
                className="rounded-lg p-1 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/15"
                aria-label="Clear original reference"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>

          <input
            ref={origInputRef}
            type="file"
            accept="image/*"
            onChange={handleOrigUpload}
            className="hidden"
          />

          <div
            onClick={() => origInputRef.current?.click()}
            className="flex min-h-[210px] cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-[#F9FAFB] p-4 text-center transition hover:border-[#84CC16] dark:border-slate-800 dark:bg-[#0B0F14]"
          >
            {origPreview ? (
              <div className="space-y-2">
                <img
                  src={origPreview}
                  alt="Original reference preview"
                  className="mx-auto max-h-44 rounded-xl border border-slate-200 bg-white object-contain dark:border-slate-700"
                />
                <div className="text-xs font-semibold text-[#1E293B] dark:text-[#F8FAFC]">
                  {origLabel || origFile?.name || 'Original Reference'}
                </div>
              </div>
            ) : (
              <>
                <div className="cobalt-icon-circle mb-2.5 h-11 w-11">
                  <Upload className="h-5 w-5" />
                </div>
                <p className="text-sm font-bold text-[#1E293B] dark:text-[#F8FAFC]">
                  Upload Official Product Photo
                </p>
                <p className="mt-1 text-xs text-[#64748B] dark:text-slate-400">
                  From brand website, verified store, or your vault
                </p>
              </>
            )}
          </div>

          {origFile && !selectedVaultId && (
            <div className="space-y-2">
              {!showSaveForm ? (
                <button
                  type="button"
                  onClick={() => setShowSaveForm(true)}
                  className="saas-btn-secondary w-full py-2 text-xs"
                >
                  <BookmarkPlus className="h-3.5 w-3.5 text-[#65A30D] dark:text-[#A3E635]" />
                  <span>Save to Reference Vault</span>
                </button>
              ) : (
                <div className="space-y-2 rounded-2xl border border-[#D9F99D] bg-[#ECFCCB]/40 p-3 dark:border-[#A3E635]/30 dark:bg-[#A3E635]/10">
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <input
                      type="text"
                      value={saveName}
                      onChange={(e) => setSaveName(e.target.value)}
                      placeholder="Product Name (e.g. AirPods Pro 2)"
                      className="saas-input py-2 text-xs"
                    />
                    <input
                      type="text"
                      value={saveBrand}
                      onChange={(e) => setSaveBrand(e.target.value)}
                      placeholder="Brand (e.g. Apple)"
                      className="saas-input py-2 text-xs"
                    />
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={savingVault}
                      onClick={() => void handleSaveToVault()}
                      className="saas-btn-lime flex-1 py-2 text-xs"
                    >
                      {savingVault ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <BookmarkPlus className="h-3.5 w-3.5" />}
                      <span>Save Reference</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowSaveForm(false)}
                      className="saas-btn-secondary py-2 text-xs"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {vaultToast && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
              {vaultToast}
            </div>
          )}
        </div>

        {/* Right: Suspect / Buyer Photo */}
        <div className="saas-card flex flex-col gap-3.5 p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-extrabold text-[#1E293B] dark:text-[#F8FAFC]">
              2. Suspect / Buyer Photo
            </h2>
            {suspectPreview && (
              <button
                type="button"
                onClick={() => {
                  clearResult();
                  setSuspectFile(null);
                  if (suspectPreview) URL.revokeObjectURL(suspectPreview);
                  setSuspectPreview(null);
                }}
                className="rounded-lg p-1 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/15"
                aria-label="Clear suspect photo"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>

          <input
            ref={suspectInputRef}
            type="file"
            accept="image/*"
            onChange={handleSuspectUpload}
            className="hidden"
          />
          <input
            ref={suspectCameraRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleSuspectUpload}
            className="hidden"
          />

          <div
            onClick={() => suspectInputRef.current?.click()}
            className="flex min-h-[210px] cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-[#F9FAFB] p-4 text-center transition hover:border-[#84CC16] dark:border-slate-800 dark:bg-[#0B0F14]"
          >
            {suspectPreview && suspectFile ? (
              <div className="space-y-2">
                <img
                  src={suspectPreview}
                  alt="Suspect photo preview"
                  className="mx-auto max-h-44 rounded-xl border border-slate-200 bg-white object-contain dark:border-slate-700"
                />
                <div className="text-xs font-semibold text-[#1E293B] dark:text-[#F8FAFC]">
                  {suspectFile.name}{' '}
                  <span className="font-mono text-[10px] text-[#64748B]">
                    ({Math.max(1, Math.round(suspectFile.size / 1024))} KB)
                  </span>
                </div>
              </div>
            ) : (
              <>
                <div className="cobalt-icon-circle mb-2.5 h-11 w-11">
                  <Camera className="h-5 w-5" />
                </div>
                <p className="text-sm font-bold text-[#1E293B] dark:text-[#F8FAFC]">
                  Upload Seller Photo or Snap in Hand
                </p>
                <p className="mt-1 text-xs text-[#64748B] dark:text-slate-400">
                  We compare deep features, color finish &amp; 4×4 edge structure
                </p>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => suspectCameraRef.current?.click()}
            className="saas-btn-secondary w-full py-2 text-xs"
          >
            <Camera className="h-3.5 w-3.5 text-[#65A30D] dark:text-[#A3E635]" />
            <span>Camera Capture</span>
          </button>
        </div>
      </div>

      {/* Primary Action Bar */}
      <div className="saas-card space-y-3 p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="text-xs text-[#475569] dark:text-slate-300">
            <strong className="text-[#1E293B] dark:text-[#F8FAFC]">On-Device AI Comparison:</strong>{' '}
            1024-dim MobileNet embeddings (45%) + HSV finish (20%) + 4×4 Sobel edges (20%) + category overlap (15%).
          </div>
          <button
            type="button"
            disabled={comparing || !origPreview || !suspectFile}
            onClick={() => void handleCompare()}
            className="saas-btn-lime shrink-0 px-6 py-3 text-sm"
          >
            {comparing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Analyzing…</span>
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                <span>Compare Original vs Suspect</span>
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </div>

        {(comparing || (stepProgress > 0 && !result)) && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-semibold text-[#65A30D] dark:text-[#A3E635]">
              <span>{stepLabel || 'Comparing…'}</span>
              <span className="font-mono">{stepProgress}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#C4F936] to-[#84CC16] transition-all duration-300"
                style={{ width: `${stepProgress}%` }}
              />
            </div>
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
            {error}
          </div>
        )}
      </div>

      {/* Result Panel */}
      {result && (
        <div className="space-y-5">
          <div className="saas-card space-y-5 p-6">
            {result.exactDuplicate && (
              <div className="flex items-start gap-2.5 rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#F59E0B]" />
                <span>
                  <strong>Exact Duplicate File Detected (Same Image Uploaded Twice):</strong> SHA-256 bytes match identically. Upload a separate photo of the physical item for an authentic check.
                </span>
              </div>
            )}

            {result.zeroCategoryOverlap && result.rawCosine < 0.55 && (
              <div className="flex items-start gap-2.5 rounded-2xl border border-rose-300 bg-rose-50 p-3.5 text-xs text-rose-800 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-200">
                <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[#EF4444]" />
                <span>
                  <strong>Completely Different Product / Counterfeit Mismatch:</strong> Original (
                  {result.origPredictions[0]?.label || 'Unknown'}) and Suspect (
                  {result.suspectPredictions[0]?.label || 'Unknown'}) share zero top-3 categories.
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="flex flex-col items-center justify-center lg:col-span-4">
                <TrustGauge
                  score={result.report.trustScore}
                  status={result.report.status}
                  size={185}
                  subtitle="Authenticity Match"
                />
              </div>

              <div className="space-y-4 lg:col-span-8">
                <div>
                  <h3 className="font-display text-xl font-extrabold text-[#1E293B] dark:text-[#F8FAFC]">
                    {result.verdictHeadline}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#475569] dark:text-slate-300">
                    {settings.defaultLanguage === 'ta'
                      ? result.report.explanationTa
                      : result.report.explanationEn}
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <MetricBar label="Deep AI Feature Match" value={result.embeddingScore} />
                  <MetricBar label="Color & Finish Match" value={result.colorScore} />
                  <MetricBar label="Edge & Detail Fidelity" value={result.structureScore} />
                  <MetricBar label="Category Alignment" value={result.categoryScore} />
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  <Link
                    to={`/report/${result.report.id}`}
                    className="saas-btn-primary px-5 py-2 text-xs"
                  >
                    <span>View Full Report</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                  <span className="inline-flex items-center rounded-full border border-slate-200 bg-[#F9FAFB] px-3 py-1.5 font-mono text-[11px] font-semibold text-[#475569] dark:border-slate-800 dark:bg-[#0B0F14] dark:text-slate-300">
                    Flagged Zones: {result.mismatchZonesCount}/16
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Interactive Visual Diff Card */}
          <div className="saas-card space-y-4 p-5 sm:p-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="font-display text-base font-extrabold text-[#1E293B] dark:text-[#F8FAFC]">
                  Visual Difference Inspection
                </h3>
                <p className="text-xs text-[#64748B] dark:text-slate-400">
                  Amber = moderate variation · Crimson = major structural mismatch
                </p>
              </div>
              <div className="inline-flex rounded-full border border-slate-200 bg-[#F9FAFB] p-1 dark:border-slate-800 dark:bg-[#0B0F14]">
                <button
                  type="button"
                  onClick={() => setDiffView('side')}
                  className={[
                    'inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition',
                    diffView === 'side'
                      ? 'bg-[#A3E635] text-[#111827]'
                      : 'text-[#475569] dark:text-slate-400',
                  ].join(' ')}
                >
                  <Columns2 className="h-3.5 w-3.5" />
                  <span>Side-by-Side</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDiffView('overlay')}
                  className={[
                    'inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition',
                    diffView === 'overlay'
                      ? 'bg-[#A3E635] text-[#111827]'
                      : 'text-[#475569] dark:text-slate-400',
                  ].join(' ')}
                >
                  <Layers className="h-3.5 w-3.5" />
                  <span>Anomaly Overlay</span>
                </button>
              </div>
            </div>

            {diffView === 'side' ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5 text-center">
                  <span className="inline-block rounded-full bg-emerald-50 px-3 py-0.5 font-mono text-[10px] font-bold uppercase text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300">
                    Official / Original Reference
                  </span>
                  <img
                    src={result.originalPreviewBase64}
                    alt="Normalized original reference"
                    className="mx-auto aspect-square w-full max-w-[320px] rounded-2xl border border-slate-200 bg-white object-contain dark:border-slate-800"
                  />
                </div>
                <div className="space-y-1.5 text-center">
                  <span className="inline-block rounded-full bg-slate-100 px-3 py-0.5 font-mono text-[10px] font-bold uppercase text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    Suspect / Buyer Photo
                  </span>
                  <img
                    src={result.suspectPreviewBase64}
                    alt="Normalized suspect photo"
                    className="mx-auto aspect-square w-full max-w-[320px] rounded-2xl border border-slate-200 bg-white object-contain dark:border-slate-800"
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-2 text-center">
                <img
                  src={result.diffOverlayBase64}
                  alt="4x4 grid anomaly highlight overlay"
                  className="mx-auto aspect-square w-full max-w-[400px] rounded-2xl border border-slate-200 bg-white object-contain shadow-sm dark:border-slate-800"
                />
                <div className="flex flex-wrap items-center justify-center gap-3 text-[11px] font-medium text-[#475569] dark:text-slate-300">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm bg-[#F59E0B]" />
                    Moderate Deviation (36–57%)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm bg-[#EF4444]" />
                    Major Mismatch (58%+)
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Findings */}
          <div className="saas-card space-y-2 p-5">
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
      )}
    </div>
  );
}

export default ReferenceComparePanel;

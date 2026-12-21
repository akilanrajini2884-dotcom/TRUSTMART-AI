import { lazy, Suspense, useCallback, useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Box,
  Camera,
  CheckCircle2,
  GitCompareArrows,
  Image as ImageIcon,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import {
  PipelineStepper,
  applyProgressEvent,
  createInitialPipeline,
} from '../components/PipelineStepper';
import { ReferenceComparePanel } from '../components/ReferenceComparePanel';
import { TrustGauge } from '../components/TrustGauge';
import type {
  CustomModelFormat,
  ExtractedModelStats,
  ModelSnapshotPayload,
  ViewerModelType,
} from '../components/Viewer3D';

const LazyViewer3D = lazy(() =>
  import('../components/Viewer3D').then((m) => ({ default: m.Viewer3D })),
);
import { useSettings } from '../context/SettingsContext';
import {
  extractApiError,
  fetchProducts,
  verifyProductImage,
  type ApiDiagnosticError,
  type TrustedProductRecord,
  type VerifyProductResponse,
} from '../services/api';
import { getSocket, type VerificationProgressEvent } from '../services/socket';

function get3dFormat(filename: string): CustomModelFormat | null {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.glb')) return 'glb';
  if (lower.endsWith('.gltf')) return 'gltf';
  if (lower.endsWith('.obj')) return 'obj';
  if (lower.endsWith('.stl')) return 'stl';
  return null;
}

function resolveViewerModelType(product: TrustedProductRecord | null): ViewerModelType {
  const mt = String(product?.specs?.modelType ?? '').toLowerCase();
  if (mt.includes('sneak') || mt.includes('af1')) return 'sneaker';
  if (mt.includes('watch') || mt.includes('ultra')) return 'smartwatch';
  if (mt.includes('airpod')) return 'airpods';
  return 'shield';
}

export function ProductVerify() {
  const navigate = useNavigate();
  const { settings } = useSettings();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  const [mode, setMode] = useState<'single' | 'compare' | 'studio3d'>('single');
  const [products, setProducts] = useState<TrustedProductRecord[]>([]);
  // Default mode: "Auto-Identify Any Product / 3D Model"
  const [selectedProductId, setSelectedProductId] = useState('');
  const [serialNumber, setSerialNumber] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [custom3dFormat, setCustom3dFormat] = useState<CustomModelFormat | null>(null);
  const [meshStats, setMeshStats] = useState<ExtractedModelStats | null>(null);
  const [snapshotDataUrl, setSnapshotDataUrl] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);

  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [steps, setSteps] = useState(createInitialPipeline);
  const [result, setResult] = useState<VerifyProductResponse | null>(null);
  const [error, setError] = useState<ApiDiagnosticError | null>(null);

  useEffect(() => {
    let active = true;
    fetchProducts()
      .then((list) => {
        if (active) setProducts(list);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const selectedProduct = products.find((p) => p.id === selectedProductId) ?? null;

  const resetScanState = () => {
    setError(null);
    setResult(null);
    setProgress(0);
    setSteps(createInitialPipeline());
    setMeshStats(null);
    setSnapshotDataUrl(null);
  };

  const acceptFile = (incoming: File | null) => {
    // Immediately clear stale result, preview, heatmap, meshStats, and pipeline!
    resetScanState();
    if (previewUrl) URL.revokeObjectURL(previewUrl);

    if (!incoming) {
      setFile(null);
      setPreviewUrl(null);
      setCustom3dFormat(null);
      return;
    }

    const fmt3d = get3dFormat(incoming.name);
    if (fmt3d) setMode('studio3d');
    setFile(incoming);
    setCustom3dFormat(fmt3d);
    if (fmt3d || incoming.type.startsWith('image/')) {
      setPreviewUrl(URL.createObjectURL(incoming));
    } else {
      setPreviewUrl(null);
    }
  };

  const handleModelSnapshot = useCallback((payload: ModelSnapshotPayload) => {
    setMeshStats(payload.meshStats);
    setSnapshotDataUrl(payload.snapshotDataUrl);
  }, []);

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    acceptFile(e.target.files?.[0] ?? null);
    e.target.value = '';
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    acceptFile(e.dataTransfer.files?.[0] ?? null);
  };

  const handleVerify = async () => {
    if (!file) {
      setError({ message: 'Please upload a product photo or 3D model (.GLB/.GLTF/.OBJ/.STL).' });
      return;
    }
    if (custom3dFormat && !snapshotDataUrl) {
      setError({ message: '3D model is still rendering snapshot — please wait a moment and try again.' });
      return;
    }

    setError(null);
    setResult(null);
    setLoading(true);
    setProgress(6);
    setSteps(createInitialPipeline());

    const scanId = `${custom3dFormat ? 'model3d' : 'prod'}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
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
      formData.append('image', file);
      if (selectedProductId) formData.append('productId', selectedProductId);
      if (serialNumber.trim()) formData.append('serialNumber', serialNumber.trim());
      if (snapshotDataUrl) formData.append('snapshotDataUrl', snapshotDataUrl);
      if (meshStats) formData.append('meshStatsJson', JSON.stringify(meshStats));
      formData.append('scanId', scanId);
      if (socket.id) formData.append('socketId', socket.id);

      const response = await verifyProductImage(formData, onProgress);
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

  const isMismatch = result?.report.metadataJson?.isMismatch === true;
  const topPredictions = Array.isArray(result?.report.metadataJson?.aiPredictions)
    ? (result!.report.metadataJson!.aiPredictions as Array<{ label: string; confidence: number }>)
    : [];

  return (
    <div className="space-y-6 pb-10">
      <div>
        <span className="cobalt-pill">
          <Box className="h-3.5 w-3.5 text-[#65A30D] dark:text-[#A3E635]" />
          <span>Vision AI &amp; 3D Mesh Auditor</span>
        </span>
        <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-[#1E293B] dark:text-[#F8FAFC]">
          3D Model &amp; Product Verification
        </h1>
        <p className="mt-1 text-sm text-[#475569] dark:text-[#94A3B8]">
          Verify single product photos, compare any suspect item side-by-side against an official
          reference, or inspect 3D CAD files (.GLB, .GLTF, .OBJ, .STL).
        </p>
      </div>

      {/* 3DVerse Mode Switcher Dock */}
      <div className="flex flex-wrap gap-2">
        <div
          role="tablist"
          aria-label="Product verification modes"
          className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-full border border-slate-200/80 bg-white/95 p-1.5 shadow-[0_8px_28px_rgba(15,23,42,0.06)] dark:border-slate-800 dark:bg-[#131A22]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'single'}
            onClick={() => setMode('single')}
            className={[
              'inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs transition sm:text-sm',
              mode === 'single'
                ? 'bg-gradient-to-r from-[#D9F99D] to-[#BEF264] font-semibold text-[#111827] shadow-[0_4px_12px_rgba(132,204,22,0.3)]'
                : 'font-medium text-[#475569] hover:text-[#1E293B] dark:text-slate-300 dark:hover:text-[#F8FAFC]',
            ].join(' ')}
          >
            <ShieldCheck className="h-4 w-4" />
            <span>Single AI Scan</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'compare'}
            onClick={() => setMode('compare')}
            className={[
              'inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs transition sm:text-sm',
              mode === 'compare'
                ? 'bg-gradient-to-r from-[#C4F936] to-[#A3E635] font-semibold text-[#111827] shadow-[0_4px_14px_rgba(163,230,53,0.45)]'
                : 'font-medium text-[#475569] hover:text-[#1E293B] dark:text-slate-300 dark:hover:text-[#F8FAFC]',
            ].join(' ')}
          >
            <GitCompareArrows className="h-4 w-4" />
            <span>Original vs Fake Compare</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'studio3d'}
            onClick={() => setMode('studio3d')}
            className={[
              'inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs transition sm:text-sm',
              mode === 'studio3d'
                ? 'bg-gradient-to-r from-[#D9F99D] to-[#BEF264] font-semibold text-[#111827] shadow-[0_4px_12px_rgba(132,204,22,0.3)]'
                : 'font-medium text-[#475569] hover:text-[#1E293B] dark:text-slate-300 dark:hover:text-[#F8FAFC]',
            ].join(' ')}
          >
            <Box className="h-4 w-4" />
            <span>3D Studio</span>
          </button>
        </div>
      </div>

      {mode === 'compare' ? (
        <ReferenceComparePanel />
      ) : (
        <>
          {/* Live 3D WebGL Preview (3D Studio mode or when a custom 3D model is loaded) */}
          {((mode === 'studio3d' && (selectedProduct || (custom3dFormat && previewUrl))) || (custom3dFormat && previewUrl)) ? (
        <div className="saas-card p-4">
          <Suspense
            fallback={
              <div className="flex h-[360px] flex-col items-center justify-center gap-2 rounded-2xl bg-[#F9FAFB] text-xs font-medium text-[#64748B] dark:bg-[#0B0F14] dark:text-slate-400">
                <Loader2 className="h-6 w-6 animate-spin text-[#84CC16]" />
                <span>Loading 3D Studio…</span>
              </div>
            }
          >
            <LazyViewer3D
              modelType={resolveViewerModelType(selectedProduct)}
              model3dUrl={custom3dFormat ? previewUrl : null}
              customFileFormat={custom3dFormat}
              onSnapshot={custom3dFormat ? handleModelSnapshot : undefined}
              showHotspots={custom3dFormat ? false : settings.showHotspots}
              autoRotate={settings.autoRotate3D}
              height="360px"
              title={
                custom3dFormat && file
                  ? `${file.name} (${custom3dFormat.toUpperCase()} Live Snapshot)`
                  : `${selectedProduct?.brand} ${selectedProduct?.name} — 3D Reference`
              }
            />
          </Suspense>
          {meshStats && (
            <div className="mt-3 flex flex-wrap gap-2 text-[11px] font-mono">
              <span className="cobalt-pill py-0.5">Meshes: {meshStats.meshes}</span>
              <span className="cobalt-pill py-0.5">
                Vertices: {meshStats.vertices.toLocaleString()}
              </span>
              <span className="cobalt-pill py-0.5">
                Triangles: {meshStats.triangles.toLocaleString()}
              </span>
              <span className="cobalt-pill py-0.5">
                Materials: {meshStats.materialCount}
              </span>
              <span className="cobalt-pill py-0.5">
                Normals: {meshStats.hasNormals ? 'Yes' : 'No'} · UVs: {meshStats.hasUVs ? 'Yes' : 'No'}
              </span>
              {snapshotDataUrl && (
                <span className="status-verified inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-bold">
                  WebGL Snapshot Captured ✓
                </span>
              )}
            </div>
          )}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Controls & Dropzone */}
        <div className="space-y-4 lg:col-span-6">
          <div className="saas-card space-y-4 p-5 sm:p-6">
            <div>
              <label
                htmlFor="product-select"
                className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[#65A30D] dark:text-[#A3E635]"
              >
                Verification Mode / Reference Product
              </label>
              <select
                id="product-select"
                value={selectedProductId}
                onChange={(e) => {
                  setSelectedProductId(e.target.value);
                  setResult(null);
                }}
                className="saas-input text-sm"
              >
                <option value="">Auto-Identify Any Product / 3D Model</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.brand} — {p.name} (Prefix: {p.serialPrefix} · ₹{p.mrp.toLocaleString('en-IN')})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label
                  htmlFor="product-serial"
                  className="text-xs font-bold uppercase tracking-wider text-[#65A30D] dark:text-[#A3E635]"
                >
                  Serial Number (Optional)
                </label>
                {typeof selectedProduct?.specs?.sampleSerial === 'string' && (
                  <button
                    type="button"
                    onClick={() => setSerialNumber(String(selectedProduct.specs.sampleSerial))}
                    className="font-mono text-[10px] font-semibold text-[#65A30D] hover:underline dark:text-[#BEF264]"
                  >
                    Use sample: {String(selectedProduct.specs.sampleSerial)}
                  </button>
                )}
              </div>
              <input
                id="product-serial"
                type="text"
                value={serialNumber}
                onChange={(e) => setSerialNumber(e.target.value)}
                placeholder="e.g. AP-IND-2026-9901"
                className="saas-input font-mono text-xs"
              />
            </div>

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
                  ? 'border-[#84CC16] bg-[#ECFCCB]/70 dark:bg-[#A3E635]/10'
                  : 'border-slate-300 bg-[#F9FAFB] hover:border-[#84CC16]/60 dark:border-slate-800 dark:bg-[#0B0F14]',
              ].join(' ')}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".jpg,.jpeg,.png,.webp,.glb,.gltf,.obj,.stl"
                onChange={handleFileChange}
                className="hidden"
              />
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleFileChange}
                className="hidden"
              />

              {file ? (
                <div className="w-full space-y-3">
                  {!custom3dFormat && previewUrl ? (
                    <img
                      src={previewUrl}
                      alt="Product upload preview"
                      className="mx-auto max-h-44 rounded-xl border border-slate-200/80 object-contain dark:border-slate-800"
                    />
                  ) : snapshotDataUrl ? (
                    <img
                      src={snapshotDataUrl}
                      alt="3D WebGL snapshot"
                      className="mx-auto max-h-44 rounded-xl border border-slate-200/80 bg-[#0B1220] object-contain dark:border-slate-800"
                    />
                  ) : (
                    <ImageIcon className="mx-auto h-10 w-10 text-[#65A30D]" />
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
                    Drop product photo OR 3D model here
                  </p>
                  <p className="mt-1 text-xs text-[#64748B] dark:text-[#94A3B8]">
                    Supports .JPG, .PNG, .WebP, .GLB, .GLTF, .OBJ, .STL
                  </p>
                </>
              )}
            </div>

            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                className="saas-btn-secondary py-2.5 text-xs"
              >
                <Camera className="h-4 w-4 text-[#65A30D] dark:text-[#A3E635]" />
                <span>Camera Capture</span>
              </button>
              <button
                type="button"
                disabled={loading || !file || (Boolean(custom3dFormat) && !snapshotDataUrl)}
                onClick={() => void handleVerify()}
                className="saas-btn-cobalt flex-1 py-2.5"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Identifying…</span>
                  </>
                ) : custom3dFormat && !snapshotDataUrl ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Capturing 3D Snapshot…</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-4 w-4" />
                    <span>Verify with AI</span>
                  </>
                )}
              </button>
            </div>

            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                {error.message}
              </div>
            )}
          </div>
        </div>

        {/* Right: Pipeline + Result */}
        <div className="space-y-4 lg:col-span-6">
          {(loading || result) && <PipelineStepper steps={steps} progress={progress} />}

          {result ? (
            <div className="saas-card space-y-5 p-6">
              {isMismatch && (
                <div className="flex items-start gap-2.5 rounded-2xl border border-rose-300 bg-rose-50 p-3.5 text-xs text-rose-800 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-200">
                  <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[#EF4444]" />
                  <div>
                    <strong className="uppercase">Critical Object Mismatch:</strong>{' '}
                    {result.report.reasons[0]}
                  </div>
                </div>
              )}

              <div className="flex flex-col items-center gap-4 sm:flex-row">
                <TrustGauge
                  score={result.report.trustScore}
                  status={result.report.status}
                  size={170}
                  subtitle="Trust Score"
                />
                <div className="flex-1 space-y-2 text-center sm:text-left">
                  {topPredictions.length > 0 && (
                    <div className="flex flex-wrap justify-center gap-1.5 sm:justify-start">
                      {topPredictions.map((p, i) => (
                        <span
                          key={i}
                          className="rounded-full border border-[#D9F99D] bg-[#ECFCCB] px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#3F6212] dark:border-[#A3E635]/30 dark:bg-[#A3E635]/15 dark:text-[#BEF264]"
                        >
                          {p.label} ({p.confidence}%)
                        </span>
                      ))}
                    </div>
                  )}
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
                      <span>View Full Report</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              </div>

              <div className="space-y-2 border-t border-slate-100 pt-4 dark:border-slate-800">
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
            <div className="saas-card flex min-h-[300px] flex-col items-center justify-center p-8 text-center">
              <div className="cobalt-icon-circle mb-3 h-14 w-14">
                <Box className="h-7 w-7" />
              </div>
              <h2 className="font-display text-lg font-bold text-[#1E293B] dark:text-[#F8FAFC]">
                Upload Any Photo or 3D Model
              </h2>
              <p className="mt-2 max-w-sm text-xs leading-relaxed text-[#64748B] dark:text-[#94A3B8]">
                Auto-Identify mode uses MobileNet v2 to recognize the actual uploaded object (from
                photo or captured 3D WebGL snapshot). Choosing a specific reference enforces strict
                mismatch detection.
              </p>
            </div>
          )}
        </div>
      </div>
        </>
      )}
    </div>
  );
}

export default ProductVerify;

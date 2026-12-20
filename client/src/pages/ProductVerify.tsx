import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Box,
  Camera,
  CheckCircle2,
  ExternalLink,
  Image as ImageIcon,
  Loader2,
  ShieldCheck,
  Stamp,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import {
  PipelineStepper,
  applyProgressEvent,
  createInitialPipeline,
} from '../components/PipelineStepper';
import { TrustGauge } from '../components/TrustGauge';
import { Viewer3D, type ViewerModelType } from '../components/Viewer3D';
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

  const [products, setProducts] = useState<TrustedProductRecord[]>([]);
  const [selectedProductId, setSelectedProductId] = useState('');
  const [serialNumber, setSerialNumber] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [show3d, setShow3d] = useState(false);

  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [steps, setSteps] = useState(createInitialPipeline);
  const [result, setResult] = useState<VerifyProductResponse | null>(null);
  const [error, setError] = useState<ApiDiagnosticError | null>(null);

  useEffect(() => {
    let active = true;
    fetchProducts()
      .then((list) => {
        if (!active) return;
        setProducts(list);
        if (list.length > 0 && !selectedProductId) {
          setSelectedProductId(list[0].id);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const selectedProduct = products.find((p) => p.id === selectedProductId) ?? null;

  const acceptFile = (incoming: File | null) => {
    setError(null);
    setResult(null);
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

  const handleVerify = async () => {
    if (!file) {
      setError({ message: 'Please upload a product photo or PDF (or capture via camera).' });
      return;
    }

    setError(null);
    setResult(null);
    setLoading(true);
    setProgress(8);
    setSteps(createInitialPipeline());

    const scanId = `prod-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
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

  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="cobalt-pill">
            <Box className="h-3.5 w-3.5 text-[#2563EB] dark:text-[#22D3EE]" />
            <span>OpenCV Product Check</span>
          </span>
          <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
            Product Authenticity Verification
          </h1>
          <p className="mt-1 text-sm text-[#475569] dark:text-[#94A3B8]">
            Upload a product photo or PDF, choose a reference brand/model, and run real-time ORB
            feature density, sharpness, ELA &amp; serial prefix verification.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShow3d((prev) => !prev)}
          className="saas-btn-secondary px-4 py-2 text-xs"
        >
          <Box className="h-4 w-4 text-[#2563EB] dark:text-[#22D3EE]" />
          <span>{show3d ? 'Hide 3D Reference' : 'View 3D Reference Twin'}</span>
        </button>
      </div>

      {show3d && selectedProduct && (
        <div className="saas-card p-4">
          <Viewer3D
            modelType={resolveViewerModelType(selectedProduct)}
            height="340px"
            showHotspots={settings.showHotspots}
            autoRotate={settings.autoRotate3D}
            title={`${selectedProduct.brand} ${selectedProduct.name} — 3D Reference`}
          />
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Upload + Reference Form */}
        <div className="space-y-4 lg:col-span-6">
          <div className="saas-card space-y-4 p-5 sm:p-6">
            <div>
              <label
                htmlFor="product-select"
                className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[#2563EB] dark:text-[#60A5FA]"
              >
                Reference Product Catalog
              </label>
              <select
                id="product-select"
                value={selectedProductId}
                onChange={(e) => setSelectedProductId(e.target.value)}
                className="saas-input text-sm"
              >
                <option value="">Auto-Detect (No Reference Selected)</option>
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
                  className="text-xs font-bold uppercase tracking-wider text-[#2563EB] dark:text-[#60A5FA]"
                >
                  Serial Number (Optional)
                </label>
                {typeof selectedProduct?.specs?.sampleSerial === 'string' && (
                  <button
                    type="button"
                    onClick={() => setSerialNumber(String(selectedProduct.specs.sampleSerial))}
                    className="font-mono text-[10px] font-semibold text-[#2563EB] hover:underline dark:text-[#22D3EE]"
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
                  ? 'border-[#2563EB] bg-blue-50/70 dark:bg-blue-500/10'
                  : 'border-slate-300 bg-[#F8FAFC] hover:border-[#2563EB]/60 dark:border-[#1E293B] dark:bg-[#070B14]',
              ].join(' ')}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf"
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
                  {previewUrl ? (
                    <img
                      src={previewUrl}
                      alt="Product upload preview"
                      className="mx-auto max-h-48 rounded-xl border border-[#E2E8F0] object-contain dark:border-[#1E293B]"
                    />
                  ) : (
                    <ImageIcon className="mx-auto h-10 w-10 text-[#2563EB]" />
                  )}
                  <div className="flex items-center justify-center gap-2 text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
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
                  <p className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    Drop product image or PDF here
                  </p>
                  <p className="mt-1 text-xs text-[#64748B] dark:text-[#94A3B8]">
                    Supports .JPG, .PNG, .WebP, .PDF (up to 25 MB)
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
                <Camera className="h-4 w-4 text-[#2563EB] dark:text-[#22D3EE]" />
                <span>Rear Camera Capture</span>
              </button>
              <button
                type="button"
                disabled={loading || !file}
                onClick={() => void handleVerify()}
                className="saas-btn-cobalt flex-1 py-2.5"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Analyzing…</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-4 w-4" />
                    <span>Run Product Check</span>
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
              <div className="flex flex-col items-center gap-4 sm:flex-row">
                <TrustGauge
                  score={result.report.trustScore}
                  status={result.report.status}
                  size={170}
                  subtitle="Trust Score"
                />
                <div className="flex-1 space-y-2 text-center sm:text-left">
                  <div className="inline-flex rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase text-[#1D4ED8] dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-[#60A5FA]">
                    Engine: {result.aiResult.aiEngineMode === 'python' ? 'OpenCV FastAPI' : 'Node Fallback'}
                  </div>
                  <h2 className="font-display text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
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
                    {result.passport && (
                      <Link
                        to={`/passport/${result.passport.passportHash}`}
                        className="saas-btn-secondary px-4 py-2 text-xs"
                      >
                        <Stamp className="h-3.5 w-3.5 text-[#10B981]" />
                        <span>Passport</span>
                        <ExternalLink className="h-3 w-3" />
                      </Link>
                    )}
                  </div>
                </div>
              </div>

              <div className="space-y-2 border-t border-slate-100 pt-4 dark:border-[#1E293B]">
                {result.report.findings.map((f, idx) => (
                  <div
                    key={idx}
                    className="flex items-start gap-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 text-xs dark:border-[#1E293B] dark:bg-[#070B14]"
                  >
                    {f.status === 'pass' ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#10B981]" />
                    ) : f.status === 'warn' ? (
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#F59E0B]" />
                    ) : (
                      <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#EF4444]" />
                    )}
                    <div>
                      <div className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">{f.label}</div>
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
              <h2 className="font-display text-lg font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                Upload a Product to Begin
              </h2>
              <p className="mt-2 max-w-sm text-xs leading-relaxed text-[#64748B] dark:text-[#94A3B8]">
                Every upload runs live 6-step OpenCV verification including Laplacian sharpness, ORB
                keypoint density, color histogram uniformity, ELA splice detection, and database
                prefix matching.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default ProductVerify;

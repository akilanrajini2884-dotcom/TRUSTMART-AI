import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
} from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Box,
  Camera,
  CheckCircle2,
  Cpu,
  Database,
  ExternalLink,
  FileCheck2,
  Image as ImageIcon,
  Loader2,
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
import { useSettings } from '../context/SettingsContext';
import {
  DEFAULT_HOTSPOTS,
  Viewer3D,
  type CustomModelFormat,
  type ExtractedModelStats,
  type ViewerHotspot,
} from '../components/Viewer3D';
import {
  extractApiError,
  fetchProducts,
  verifyModel3dFile,
  verifyProductImage,
  type ApiDiagnosticError,
  type ProductRecord,
  type VerificationStatus,
  type VerifyProductResponse,
} from '../services/api';
import { getSocket, type VerificationProgressEvent } from '../services/socket';

const OFFLINE_FALLBACK_PRODUCTS: ProductRecord[] = [
  {
    id: 'fallback-airpods',
    brand: 'Apple',
    modelName: 'Apple AirPods Pro (2nd Gen)',
    category: 'Audio & Wearables',
    serialNumber: 'AP-IND-2026-9901',
    mrpInr: 24900,
    modelType: 'airpods',
    model3dUrl: null,
    hotspotsJson: DEFAULT_HOTSPOTS.airpods,
    referenceNotes:
      '2nd Gen MagSafe (USB-C) India retail unit. Verify matching serial numbers on outer box, inside case lid, and iOS Bluetooth info.',
    createdAt: '',
  },
  {
    id: 'fallback-sneaker',
    brand: 'Nike',
    modelName: 'Nike Air Force 1 Low',
    category: 'Footwear',
    serialNumber: 'NK-AF1-2026-4421',
    mrpInr: 7495,
    modelType: 'sneaker',
    model3dUrl: null,
    hotspotsJson: DEFAULT_HOTSPOTS.sneaker,
    referenceNotes:
      'Classic Triple White CW2288-111 specification. Inspect sole AIR embossing sharpness and clean midsole paint transition.',
    createdAt: '',
  },
  {
    id: 'fallback-smartwatch',
    brand: 'Apple',
    modelName: 'Apple Watch Ultra 2',
    category: 'Smartwatches',
    serialNumber: 'AW-ULT-2026-7782',
    mrpInr: 89900,
    modelType: 'smartwatch',
    model3dUrl: null,
    hotspotsJson: DEFAULT_HOTSPOTS.smartwatch,
    referenceNotes:
      '49mm Natural Titanium case with sapphire crystal front. Confirm etched serial number inside the lower band slot.',
    createdAt: '',
  },
];

type StageState = 'pending' | 'in_progress' | 'completed' | 'error';

interface PipelineStep {
  index: number;
  label: string;
  icon: typeof Upload;
  status: StageState;
  message: string;
}

const INITIAL_PIPELINE: PipelineStep[] = [
  { index: 1, label: 'Upload', icon: Upload, status: 'pending', message: 'Waiting for image' },
  { index: 2, label: 'Data Processing', icon: RefreshCw, status: 'pending', message: 'Queued' },
  { index: 3, label: 'AI Analysis', icon: Cpu, status: 'pending', message: 'Queued' },
  { index: 4, label: 'Database Verification', icon: Database, status: 'pending', message: 'Queued' },
  { index: 5, label: 'Risk Analysis', icon: Sparkles, status: 'pending', message: 'Queued' },
  { index: 6, label: 'Verification Report', icon: FileCheck2, status: 'pending', message: 'Queued' },
];

function GhostOutlineSvg({ modelType }: { modelType: string }) {
  const key = modelType.toLowerCase();

  if (key.includes('sneak') || key.includes('shoe') || key.includes('af1')) {
    return (
      <svg viewBox="0 0 320 200" className="h-full w-full max-w-[340px]" fill="none">
        <path
          d="M36 138 L272 138 Q292 136 286 112 Q272 90 218 86 Q178 82 146 44 L120 52 Q96 78 62 66 Q44 58 34 86 Q28 118 36 138 Z"
          stroke="#22D3EE"
          strokeWidth="2.5"
          strokeDasharray="7 5"
        />
        <rect x="30" y="138" width="260" height="24" rx="10" stroke="#22D3EE" strokeWidth="2" strokeDasharray="5 4" />
        <path
          d="M84 114 Q118 128 192 98 Q144 134 94 128 Q78 124 84 114 Z"
          stroke="#22D3EE"
          strokeWidth="2"
        />
        <text x="160" y="182" textAnchor="middle" fill="#22D3EE" fontSize="11" fontFamily="monospace">
          ALIGN SIDE PROFILE &amp; SWOOSH
        </text>
      </svg>
    );
  }

  if (key.includes('watch')) {
    return (
      <svg viewBox="0 0 240 280" className="h-full w-full max-w-[240px]" fill="none">
        <rect x="82" y="12" width="76" height="54" rx="8" stroke="#22D3EE" strokeWidth="2" strokeDasharray="5 4" />
        <rect x="52" y="64" width="136" height="152" rx="34" stroke="#22D3EE" strokeWidth="2.5" strokeDasharray="7 5" />
        <rect x="66" y="78" width="108" height="124" rx="24" stroke="#22D3EE" strokeWidth="1.5" />
        <rect x="188" y="102" width="18" height="32" rx="5" stroke="#f97316" strokeWidth="2" />
        <rect x="36" y="128" width="16" height="36" rx="4" stroke="#f97316" strokeWidth="2" />
        <rect x="82" y="214" width="76" height="52" rx="8" stroke="#22D3EE" strokeWidth="2" strokeDasharray="5 4" />
        <text x="120" y="276" textAnchor="middle" fill="#22D3EE" fontSize="10" fontFamily="monospace">
          ALIGN DIAL &amp; CROWN
        </text>
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 280 220" className="h-full w-full max-w-[280px]" fill="none">
      <rect x="40" y="28" width="200" height="148" rx="44" stroke="#22D3EE" strokeWidth="2.5" strokeDasharray="7 5" />
      <line x1="42" y1="84" x2="238" y2="84" stroke="#22D3EE" strokeWidth="2" strokeDasharray="6 4" />
      <circle cx="140" cy="108" r="6" stroke="#22D3EE" strokeWidth="2" />
      <rect x="116" y="168" width="48" height="10" rx="5" stroke="#22D3EE" strokeWidth="2" />
      <text x="140" y="204" textAnchor="middle" fill="#22D3EE" fontSize="11" fontFamily="monospace">
        ALIGN CASE, SEAM &amp; LED
      </text>
    </svg>
  );
}

function getStatusBadge(status: VerificationStatus) {
  switch (status) {
    case 'VERIFIED':
      return {
        label: 'VERIFIED AUTHENTIC',
        classes: 'border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/15 text-[#1D4ED8] dark:text-[#60A5FA]',
        bar: 'bg-[#10B981]',
      };
    case 'SUSPICIOUS':
      return {
        label: 'SUSPICIOUS — INSPECT',
        classes: 'border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-200',
        bar: 'bg-[#F59E0B]',
      };
    case 'HIGH_RISK':
      return {
        label: 'HIGH COUNTERFEIT RISK',
        classes: 'border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300',
        bar: 'bg-[#EF4444]',
      };
    case 'UNABLE_TO_VERIFY':
    default:
      return {
        label: 'UNABLE TO VERIFY',
        classes: 'border-[#E2E8F0] dark:border-[#1E293B] bg-slate-100 dark:bg-[#1E293B] text-slate-600',
        bar: 'bg-slate-400',
      };
  }
}

function detectModelFormat(filename: string): CustomModelFormat | null {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.glb')) return 'glb';
  if (lower.endsWith('.gltf')) return 'gltf';
  if (lower.endsWith('.obj')) return 'obj';
  if (lower.endsWith('.stl')) return 'stl';
  return null;
}

export function ProductVerify() {
  const navigate = useNavigate();
  const { settings } = useSettings();
  const [searchParams] = useSearchParams();

  // Studio Tab: Photo vs 3D Twin OR Universal 3D Model Upload
  const [studioTab, setStudioTab] = useState<'twin' | 'model3d'>('twin');

  // Universal 3D Model upload state
  const [modelFile, setModelFile] = useState<File | null>(null);
  const [modelObjectUrl, setModelObjectUrl] = useState<string | null>(null);
  const [modelFormat, setModelFormat] = useState<CustomModelFormat | null>(null);
  const [modelStats, setModelStats] = useState<ExtractedModelStats | null>(null);
  const [modelLoadError, setModelLoadError] = useState<string | null>(null);
  const [modelDragging, setModelDragging] = useState(false);
  const [modelSerial, setModelSerial] = useState('');
  const [modelDisplayName, setModelDisplayName] = useState('');
  const [modelVerifying, setModelVerifying] = useState(false);
  const modelInputRef = useRef<HTMLInputElement | null>(null);

  const [products, setProducts] = useState<ProductRecord[]>(OFFLINE_FALLBACK_PRODUCTS);
  const [catalogOffline, setCatalogOffline] = useState(false);
  const [selectedProductId, setSelectedProductId] = useState<string>(OFFLINE_FALLBACK_PRODUCTS[0].id);
  const [selectedHotspotId, setSelectedHotspotId] = useState<string | null>(null);

  const [captureMode, setCaptureMode] = useState<'upload' | 'camera'>('upload');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [serialNumber, setSerialNumber] = useState('');

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [ghostOpacity, setGhostOpacity] = useState(65);

  const [socketConnected, setSocketConnected] = useState(false);
  const [pipeline, setPipeline] = useState<PipelineStep[]>(INITIAL_PIPELINE);
  const [overallProgress, setOverallProgress] = useState(0);
  const [isVerifying, setIsVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState<ApiDiagnosticError | null>(null);
  const [verifyResult, setVerifyResult] = useState<VerifyProductResponse | null>(null);
  const [autoOpenReport, setAutoOpenReport] = useState(settings.autoNavigateToReport);

  useEffect(() => {
    setAutoOpenReport(settings.autoNavigateToReport);
  }, [settings.autoNavigateToReport]);
  const [showHeatmap, setShowHeatmap] = useState(false);
  const [explainLang, setExplainLang] = useState<'en' | 'ta'>('en');

  const activeScanIdRef = useRef<string | null>(null);

  useEffect(() => {
    let mounted = true;
    fetchProducts()
      .then((list) => {
        if (!mounted) return;
        if (list.length > 0) {
          setProducts(list);
          setSelectedProductId(list[0].id);
          setCatalogOffline(false);
        }
      })
      .catch(() => {
        if (mounted) setCatalogOffline(true);
      });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    const socket = getSocket();

    const handleConnect = () => setSocketConnected(true);
    const handleDisconnect = () => setSocketConnected(false);
    const handleProgress = (event: VerificationProgressEvent) => {
      if (activeScanIdRef.current && event.scanId !== activeScanIdRef.current) {
        return;
      }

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

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on('verification:progress', handleProgress);

    if (!socket.connected) {
      socket.connect();
    } else {
      setSocketConnected(true);
    }

    return () => {
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off('verification:progress', handleProgress);
    };
  }, []);

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === selectedProductId) ?? products[0],
    [products, selectedProductId],
  );

  const selectedHotspots: ViewerHotspot[] = useMemo(() => {
    if (Array.isArray(selectedProduct?.hotspotsJson) && selectedProduct.hotspotsJson.length > 0) {
      return selectedProduct.hotspotsJson;
    }
    const type = selectedProduct?.modelType?.toLowerCase() ?? 'airpods';
    if (type.includes('sneak')) return DEFAULT_HOTSPOTS.sneaker;
    if (type.includes('watch')) return DEFAULT_HOTSPOTS.smartwatch;
    return DEFAULT_HOTSPOTS.airpods;
  }, [selectedProduct]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    if (captureMode === 'camera' && cameraActive && videoRef.current && streamRef.current) {
      if (videoRef.current.srcObject !== streamRef.current) {
        videoRef.current.srcObject = streamRef.current;
        void videoRef.current.play().catch(() => {});
      }
    }
  }, [captureMode, cameraActive]);

  useEffect(() => {
    return () => stopCamera();
  }, [stopCamera]);

  const startCamera = useCallback(async () => {
    setCameraError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Webcam capture is not supported in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        void videoRef.current.play();
      }
    } catch (error) {
      setCameraError(
        error instanceof Error
          ? `Camera access unavailable: ${error.message}`
          : 'Camera permission was denied.',
      );
    }
  }, []);

  const handleModeSwitch = (mode: 'upload' | 'camera') => {
    setCaptureMode(mode);
    if (mode === 'camera') {
      void startCamera();
    } else {
      stopCamera();
    }
  };

  const isSupportedProductFile = (file: File) => {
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

  const isPdfSelected = Boolean(
    selectedFile &&
      (selectedFile.type === 'application/pdf' ||
        selectedFile.name.toLowerCase().endsWith('.pdf')),
  );

  const attachFile = useCallback(
    (file: File) => {
      if (!isSupportedProductFile(file)) {
        setVerifyError({
          message: 'Please upload a .JPG, .JPEG, .PNG, .WebP, or .PDF product file.',
        });
        return;
      }
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setSelectedFile(file);
      setPreviewUrl(URL.createObjectURL(file));
      setVerifyError(null);
      setVerifyResult(null);
      setShowHeatmap(false);
    },
    [previewUrl],
  );

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) attachFile(file);
  };

  const handleCapturePhoto = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !cameraActive) return;

    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File(
          [blob],
          `ghost-capture-${selectedProduct.modelType}-${Date.now()}.jpg`,
          { type: 'image/jpeg' },
        );
        attachFile(file);
        stopCamera();
        setCaptureMode('upload');
      },
      'image/jpeg',
      0.92,
    );
  };

  const handleClearFile = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(null);
    setPreviewUrl(null);
    setVerifyResult(null);
    setVerifyError(null);
    setPipeline(INITIAL_PIPELINE);
    setOverallProgress(0);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleVerify = async () => {
    if (!selectedFile) {
      setVerifyError({ message: 'Upload or capture a product photo before starting verification.' });
      return;
    }

    const scanId =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `scan-${Date.now()}`;
    activeScanIdRef.current = scanId;

    setVerifyError(null);
    setVerifyResult(null);
    setShowHeatmap(false);
    setIsVerifying(true);
    setOverallProgress(8);
    setPipeline(
      INITIAL_PIPELINE.map((step) =>
        step.index === 1
          ? { ...step, status: 'in_progress', message: 'Uploading image to TRUSTMARK server…' }
          : { ...step, status: 'pending', message: 'Queued' },
      ),
    );

    const socket = getSocket();
    if (socket.connected) {
      socket.emit('verification:subscribe', scanId);
    }

    try {
      const formData = new FormData();
      formData.append('image', selectedFile);
      formData.append('scanId', scanId);
      if (socket.connected && socket.id) {
        formData.append('socketId', socket.id);
      }
      if (!selectedProduct.id.startsWith('fallback-')) {
        formData.append('productId', selectedProduct.id);
      }
      if (serialNumber.trim()) {
        formData.append('serialNumber', serialNumber.trim());
      }

      const result = await verifyProductImage(formData);
      setVerifyResult(result);
      setOverallProgress(100);
      setPipeline((prev) =>
        prev.map((step) =>
          step.status === 'pending' || step.status === 'in_progress'
            ? {
                ...step,
                status: 'completed',
                message: step.index === 6 ? `Report ${result.report.id.slice(0, 8)} ready.` : 'Completed',
              }
            : step,
        ),
      );

      if (autoOpenReport) {
        navigate(`/report/${result.report.id}`);
      }
    } catch (error) {
      const diag = extractApiError(error);
      setVerifyError(diag);
      setPipeline((prev) =>
        prev.map((step) =>
          step.index === 3
            ? {
                ...step,
                status: 'error',
                message: diag.code === 'AI_ENGINE_OFFLINE' ? 'AI Engine offline' : diag.message,
              }
            : step.status === 'in_progress'
              ? { ...step, status: 'error', message: 'Interrupted' }
              : step,
        ),
      );
    } finally {
      if (socket.connected) {
        socket.emit('verification:unsubscribe', scanId);
      }
      setIsVerifying(false);
    }
  };

  const handleDemoProductLoad = useCallback(
    (scenario: {
      kind: 'genuine' | 'fake';
      serialNumber: string;
      modelType: 'airpods' | 'sneaker' | 'smartwatch';
      file: File;
    }) => {
      const targetProd = products.find((p) =>
        p.modelType.toLowerCase().includes(scenario.modelType),
      );
      if (targetProd) {
        setSelectedProductId(targetProd.id);
      }
      setCaptureMode('upload');
      stopCamera();
      setSerialNumber(scenario.serialNumber);
      attachFile(scenario.file);
      setPipeline(INITIAL_PIPELINE);
      setOverallProgress(0);
    },
    [attachFile, products, stopCamera],
  );

  useEffect(() => {
    const demo = searchParams.get('demo');
    if (demo !== 'genuine' && demo !== 'fake') return;
    setSerialNumber(demo === 'genuine' ? 'AP-IND-2026-9901' : 'FAKE-CLONE-0000');
    const targetProd = products.find((p) => p.modelType.toLowerCase().includes('airpods'));
    if (targetProd) setSelectedProductId(targetProd.id);
  }, [products, searchParams]);

  useEffect(() => {
    return () => {
      if (modelObjectUrl) URL.revokeObjectURL(modelObjectUrl);
    };
  }, [modelObjectUrl]);

  const attachCustomModel = useCallback(
    (file: File) => {
      const format = detectModelFormat(file.name);
      if (!format) {
        setModelLoadError('Unsupported format. Please upload a .glb, .gltf, .obj, or .stl 3D file.');
        return;
      }
      if (modelObjectUrl) URL.revokeObjectURL(modelObjectUrl);
      setModelFile(file);
      setModelObjectUrl(URL.createObjectURL(file));
      setModelFormat(format);
      setModelStats(null);
      setModelLoadError(null);
      setVerifyError(null);
      setModelDisplayName(file.name.replace(/\.(glb|gltf|obj|stl)$/i, ''));
      setPipeline(INITIAL_PIPELINE);
      setOverallProgress(0);
    },
    [modelObjectUrl],
  );

  const handleClearCustomModel = () => {
    if (modelObjectUrl) URL.revokeObjectURL(modelObjectUrl);
    setModelFile(null);
    setModelObjectUrl(null);
    setModelFormat(null);
    setModelStats(null);
    setModelLoadError(null);
    setModelDisplayName('');
    setPipeline(INITIAL_PIPELINE);
    setOverallProgress(0);
    if (modelInputRef.current) modelInputRef.current.value = '';
  };

  const handleVerifyCustomModel = async () => {
    if (!modelFile) {
      setVerifyError({ message: 'Please upload a .glb, .gltf, .obj, or .stl file first.' });
      return;
    }

    const scanId =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `model3d-${Date.now()}`;
    activeScanIdRef.current = scanId;

    setVerifyError(null);
    setModelVerifying(true);
    setOverallProgress(12);
    setPipeline(
      INITIAL_PIPELINE.map((step) =>
        step.index === 1
          ? { ...step, status: 'in_progress', message: `Uploading ${modelFile.name}…` }
          : { ...step, status: 'pending', message: 'Queued' },
      ),
    );

    const socket = getSocket();
    if (socket.connected) {
      socket.emit('verification:subscribe', scanId);
    }

    try {
      const formData = new FormData();
      formData.append('model', modelFile);
      formData.append('scanId', scanId);
      if (socket.connected && socket.id) {
        formData.append('socketId', socket.id);
      }
      if (modelStats) {
        formData.append('statsJson', JSON.stringify(modelStats));
      }
      if (modelSerial.trim()) {
        formData.append('serialNumber', modelSerial.trim());
      }
      if (modelDisplayName.trim()) {
        formData.append('productName', modelDisplayName.trim());
      }

      const result = await verifyModel3dFile(formData);
      setOverallProgress(100);
      setPipeline((prev) =>
        prev.map((step) => ({
          ...step,
          status: 'completed',
          message: step.index === 6 ? `Report ${result.report.id.slice(0, 8)} ready.` : 'Completed',
        })),
      );
      navigate(`/report/${result.report.id}`);
    } catch (error) {
      const diag = extractApiError(error);
      setVerifyError(diag);
      setPipeline((prev) =>
        prev.map((step) =>
          step.status === 'in_progress'
            ? { ...step, status: 'error', message: diag.message }
            : step,
        ),
      );
    } finally {
      if (socket.connected) {
        socket.emit('verification:unsubscribe', scanId);
      }
      setModelVerifying(false);
    }
  };

  const handleModelStatsStable = useCallback((stats: ExtractedModelStats) => {
    setModelStats(stats);
    setModelLoadError(null);
  }, []);

  const handleModelErrorStable = useCallback((message: string) => {
    setModelLoadError(message);
    setModelStats(null);
  }, []);

  const resultBadge = verifyResult ? getStatusBadge(verifyResult.report.status) : null;

  return (
    <div className="space-y-6 pb-10">
      {/* Header + Product Selector */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <span className="cobalt-pill">
            <Box className="h-3.5 w-3.5 text-[#2563EB] dark:text-[#22D3EE]" />
            <span>3D Verification Studio</span>
          </span>
          <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
            3D Product Verification Studio
          </h1>
          <p className="mt-1 text-sm text-[#475569] dark:text-[#94A3B8]">
            Inspect the certified 3D Digital Twin on the left and run real-time AI authenticity analysis on your photo.
          </p>
        </div>

        <div className="flex flex-col gap-1.5 sm:min-w-[340px]">
          <div className="flex items-center justify-between text-[11px]">
            <label htmlFor="product-select" className="font-mono font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
              Reference Product
            </label>
            {catalogOffline ? (
              <span className="font-mono font-semibold text-amber-700 dark:text-amber-300">Offline Reference Catalog</span>
            ) : (
              <span className="font-mono font-semibold text-[#1D4ED8] dark:text-[#60A5FA]">Synced with DB</span>
            )}
          </div>
          <select
            id="product-select"
            value={selectedProduct.id}
            onChange={(e) => {
              setSelectedProductId(e.target.value);
              setSelectedHotspotId(null);
            }}
            className="saas-input font-medium shadow-sm"
          >
            {products.map((product) => (
              <option key={product.id} value={product.id}>
                {product.modelName} — ₹{product.mrpInr.toLocaleString('en-IN')}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Selected Product Spec Strip */}
      <div className="saas-card-soft flex flex-wrap items-center justify-between gap-4 px-5 py-3 text-xs">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-1.5 text-[#475569] dark:text-[#94A3B8]">
          <span>
            Brand: <strong className="text-[#0F172A] dark:text-[#F8FAFC]">{selectedProduct.brand}</strong>
          </span>
          <span>
            Category: <strong className="text-[#0F172A] dark:text-[#F8FAFC]">{selectedProduct.category}</strong>
          </span>
          <span>
            MRP:{' '}
            <strong className="font-mono text-[#1D4ED8] dark:text-[#60A5FA]">
              ₹{selectedProduct.mrpInr.toLocaleString('en-IN')}
            </strong>
          </span>
          <span>
            Ref Serial:{' '}
            <strong className="rounded-md bg-white dark:bg-[#0F172A] px-2 py-0.5 font-mono text-[#0F172A] dark:text-[#F8FAFC] border border-[#E2E8F0] dark:border-[#1E293B]">
              {selectedProduct.serialNumber}
            </strong>
          </span>
        </div>
        <div className="flex items-center gap-1.5 font-mono text-[11px] font-semibold">
          {socketConnected ? (
            <>
              <Wifi className="h-3.5 w-3.5 text-[#2563EB] dark:text-[#22D3EE]" />
              <span className="text-[#1D4ED8] dark:text-[#60A5FA]">Socket Live</span>
            </>
          ) : (
            <>
              <WifiOff className="h-3.5 w-3.5 text-slate-400" />
              <span className="text-[#64748B] dark:text-[#94A3B8]">Socket Standby</span>
            </>
          )}
        </div>
      </div>

      {/* Studio Mode Switcher Tabs */}
      <div className="inline-flex flex-wrap rounded-full border border-[#E2E8F0] dark:border-[#1E293B] bg-[#F8FAFC] dark:bg-[#070B14] p-1">
        <button
          type="button"
          onClick={() => {
            setStudioTab('twin');
            setVerifyError(null);
          }}
          className={[
            'inline-flex items-center gap-2 rounded-full px-5 py-2 text-sm font-semibold transition',
            studioTab === 'twin'
              ? 'bg-white dark:bg-[#0F172A] text-[#1D4ED8] dark:text-[#60A5FA] shadow-sm'
              : 'text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] dark:text-[#F8FAFC]',
          ].join(' ')}
        >
          <ShieldCheck className="h-4 w-4" />
          <span>Photo vs 3D Twin</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setStudioTab('model3d');
            stopCamera();
            setVerifyError(null);
          }}
          className={[
            'inline-flex items-center gap-2 rounded-full px-5 py-2 text-sm font-semibold transition',
            studioTab === 'model3d'
              ? 'bg-white dark:bg-[#0F172A] text-[#1D4ED8] dark:text-[#60A5FA] shadow-sm'
              : 'text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] dark:text-[#F8FAFC]',
          ].join(' ')}
        >
          <Box className="h-4 w-4" />
          <span>Upload Any 3D Model (.GLB / .OBJ / .STL)</span>
        </button>
      </div>

      {studioTab === 'model3d' ? (
        /* UNIVERSAL 3D MODEL UPLOAD & INSPECTION WORKSPACE */
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* LEFT: Instant Live 3D Model Preview */}
          <div className="space-y-4 lg:col-span-7">
            {modelObjectUrl && modelFormat ? (
              <Viewer3D
                model3dUrl={modelObjectUrl}
                customFileFormat={modelFormat}
                onModelStats={handleModelStatsStable}
                onModelError={handleModelErrorStable}
                height="500px"
                showHotspots={false}
                title={modelFile?.name ?? 'Custom 3D Model'}
              />
            ) : (
              <div className="flex h-[500px] flex-col items-center justify-center rounded-2xl border-2 border-dashed border-blue-200 dark:border-blue-500/30 bg-gradient-to-br from-[#EEF2F7] via-[#F4F7FB] to-[#F8FAFC] dark:from-[#0B1220] dark:via-[#0D1526] dark:to-[#070B14] p-8 text-center">
                <div className="cobalt-icon-circle mb-4 h-16 w-16 shadow-sm">
                  <Box className="h-8 w-8" />
                </div>
                <h2 className="font-display text-xl font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  Drop Any 3D Model to Preview Live
                </h2>
                <p className="mt-2 max-w-md text-sm text-[#475569] dark:text-[#94A3B8]">
                  Supports <strong>.GLB</strong>, <strong>.GLTF</strong>, <strong>.OBJ</strong>, and{' '}
                  <strong>.STL</strong>. Models are automatically centered, scaled, inspected for geometry stats, and hashed with SHA-256.
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2 font-mono text-[11px] font-semibold text-[#1D4ED8] dark:text-[#60A5FA]">
                  {['.GLB', '.GLTF', '.OBJ', '.STL'].map((fmt) => (
                    <span
                      key={fmt}
                      className="rounded-full border border-blue-200 dark:border-blue-500/30 bg-white dark:bg-[#0F172A] px-3 py-1 shadow-sm"
                    >
                      {fmt}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Live Extracted 3D Geometry Stats Strip */}
            {modelStats && (
              <div className="saas-card grid grid-cols-2 gap-3 p-4 sm:grid-cols-3 lg:grid-cols-6">
                {[
                  { label: 'Vertices', value: modelStats.vertices.toLocaleString(), cls: 'bg-emerald-50 dark:bg-emerald-500/15 text-[#1D4ED8] dark:text-[#60A5FA]' },
                  { label: 'Triangles', value: modelStats.triangles.toLocaleString(), cls: 'bg-blue-50 dark:bg-blue-500/15 text-sky-700' },
                  { label: 'Meshes', value: String(modelStats.meshes), cls: 'bg-slate-100 dark:bg-[#1E293B] dark:bg-slate-800 text-violet-700' },
                  { label: 'Textures', value: String(modelStats.textures), cls: 'bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-200' },
                  {
                    label: 'Normals',
                    value: modelStats.hasNormals ? 'Valid' : 'Computed',
                    cls: modelStats.hasNormals
                      ? 'bg-emerald-50 dark:bg-emerald-500/15 text-[#1D4ED8] dark:text-[#60A5FA]'
                      : 'bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-200',
                  },
                  { label: 'Format', value: modelStats.format.toUpperCase(), cls: 'bg-[#F8FAFC] dark:bg-[#070B14] text-[#0F172A] dark:text-[#F8FAFC]' },
                ].map((item) => (
                  <div key={item.label} className={`rounded-xl border border-[#E2E8F0] dark:border-[#1E293B] p-2.5 text-center ${item.cls}`}>
                    <div className="font-mono text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      {item.value}
                    </div>
                    <div className="mt-0.5 font-mono text-[10px] font-semibold uppercase">
                      {item.label}
                    </div>
                  </div>
                ))}
                <div className="col-span-full flex items-center justify-between rounded-xl border border-[#E2E8F0] dark:border-[#1E293B] bg-[#F8FAFC] dark:bg-[#070B14]/80 px-3.5 py-2 text-xs">
                  <span className="font-mono font-semibold text-[#64748B] dark:text-[#94A3B8]">Bounding Box (W × H × D)</span>
                  <span className="font-mono font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    {modelStats.dimensionsLabel}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* RIGHT: 3D File Dropzone + Optional Serial + Generate Report */}
          <div className="flex flex-col gap-4 lg:col-span-5">
            <div className="saas-card flex flex-1 flex-col gap-4 p-5 shadow-md shadow-slate-900/5">
              <div>
                <h2 className="font-display text-base font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  Upload Universal 3D Model
                </h2>
                <p className="mt-0.5 text-xs text-[#64748B] dark:text-[#94A3B8]">
                  Instant Three.js inspection, SHA-256 hashing, header verification, and full PDF report.
                </p>
              </div>

              <input
                ref={modelInputRef}
                type="file"
                accept=".glb,.gltf,.obj,.stl"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) attachCustomModel(file);
                }}
                className="hidden"
              />

              {!modelFile ? (
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => modelInputRef.current?.click()}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') modelInputRef.current?.click();
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setModelDragging(true);
                  }}
                  onDragLeave={() => setModelDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setModelDragging(false);
                    const file = e.dataTransfer.files?.[0];
                    if (file) attachCustomModel(file);
                  }}
                  className={[
                    'flex h-[210px] cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-6 text-center transition',
                    modelDragging
                      ? 'border-[#2563EB] dark:border-[#3B82F6] bg-blue-50 dark:bg-blue-500/15'
                      : 'border-blue-300 dark:border-blue-500/40 bg-[#F8FAFC] dark:bg-[#070B14]/80 hover:border-[#2563EB] dark:border-[#3B82F6] hover:bg-emerald-50 dark:bg-emerald-500/15',
                  ].join(' ')}
                >
                  <div className="cobalt-icon-circle mb-3 h-12 w-12">
                    <Upload className="h-5 w-5" />
                  </div>
                  <p className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    Drag &amp; drop .GLB, .GLTF, .OBJ, or .STL
                  </p>
                  <p className="mt-1 text-xs text-[#64748B] dark:text-[#94A3B8]">
                    or click to browse · max 50 MB
                  </p>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-3 rounded-2xl border border-blue-200 dark:border-blue-500/30 bg-blue-50/60 dark:bg-blue-500/10 p-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-[#2563EB] px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-white">
                        {modelFormat ?? '3D'}
                      </span>
                      <p className="truncate text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">{modelFile.name}</p>
                    </div>
                    <p className="mt-1 font-mono text-[11px] text-[#475569] dark:text-[#94A3B8]">
                      {(modelFile.size / (1024 * 1024)).toFixed(2)} MB (
                      {Math.round(modelFile.size / 1024).toLocaleString()} KB)
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleClearCustomModel}
                    aria-label="Remove 3D model file"
                    className="rounded-lg border border-rose-200 dark:border-rose-500/30 bg-white dark:bg-[#0F172A] p-2 text-[#EF4444] hover:bg-rose-50 dark:bg-rose-500/15"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              )}

              {modelLoadError && (
                <div className="rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/15 p-3 text-xs text-amber-900 dark:text-amber-200">
                  <strong className="font-bold">Preview Note: </strong>
                  {modelLoadError} You can still run server header &amp; integrity verification below.
                </div>
              )}

              <label className="block space-y-1">
                <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#475569] dark:text-[#94A3B8]">
                  Model / Product Label (optional)
                </span>
                <input
                  type="text"
                  value={modelDisplayName}
                  onChange={(e) => setModelDisplayName(e.target.value)}
                  placeholder="e.g., Custom Sneaker CAD Prototype"
                  className="saas-input"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#475569] dark:text-[#94A3B8]">
                  Catalog Serial Number (optional)
                </span>
                <input
                  type="text"
                  value={modelSerial}
                  onChange={(e) => setModelSerial(e.target.value)}
                  placeholder="e.g., AP-IND-2026-9901"
                  className="saas-input font-mono"
                />
              </label>

              <button
                type="button"
                disabled={modelVerifying || !modelFile}
                onClick={() => void handleVerifyCustomModel()}
                className="saas-btn-primary mt-auto w-full py-3"
              >
                {modelVerifying ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Auditing 3D Model &amp; Generating Report…</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-4 w-4" />
                    <span>Verify 3D Model &amp; Generate Report</span>
                  </>
                )}
              </button>

              {verifyError && (
                <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/15 p-3 text-xs text-rose-800 dark:text-rose-200">
                  <strong className="font-bold">Verification Failed: </strong>
                  {verifyError.message}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
      /* SPLIT-SCREEN INSPECTION WORKSPACE */
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* LEFT PANEL: 3D CAD Digital Twin */}
        <div className="space-y-4 lg:col-span-7">
          <Viewer3D
            modelType={selectedProduct.modelType}
            model3dUrl={selectedProduct.model3dUrl}
            hotspots={selectedHotspots}
            selectedHotspotId={selectedHotspotId}
            onHotspotSelect={(zone) => setSelectedHotspotId(zone?.id ?? null)}
            autoRotate={settings.autoRotate3D}
            showHotspots={settings.showHotspots}
            height="500px"
            title={`${selectedProduct.modelName} — 3D CAD Twin`}
          />

          {/* Hotspot Checklist */}
          <div className="saas-card p-5">
            <div className="mb-3 flex items-center justify-between">
              <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#1D4ED8] dark:text-[#60A5FA]">
                Authenticity Hotspots ({selectedHotspots.length})
              </span>
              <span className="hidden text-[11px] text-[#64748B] dark:text-[#94A3B8] sm:inline">
                Click a zone to focus the 3D twin
              </span>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {selectedHotspots.map((spot, idx) => {
                const active = spot.id === selectedHotspotId;
                return (
                  <button
                    key={spot.id}
                    type="button"
                    onClick={() => setSelectedHotspotId(active ? null : spot.id)}
                    className={[
                      'flex items-start gap-2.5 rounded-xl border p-3 text-left transition',
                      active
                        ? 'border-[#2563EB] dark:border-[#3B82F6] bg-blue-50 dark:bg-blue-500/15 text-[#0F172A] dark:text-[#F8FAFC] shadow-sm'
                        : 'border-[#E2E8F0] dark:border-[#1E293B] bg-[#F8FAFC] dark:bg-[#070B14]/80 text-[#334155] dark:text-slate-300 hover:border-blue-300 dark:border-blue-500/40 hover:bg-white dark:bg-[#0F172A]',
                    ].join(' ')}
                  >
                    <span
                      className={[
                        'flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono text-[10px] font-bold',
                        active ? 'bg-[#2563EB] text-white' : 'bg-blue-100 dark:bg-blue-500/20 text-[#1D4ED8] dark:text-[#60A5FA]',
                      ].join(' ')}
                    >
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">{spot.label}</div>
                      <div className="mt-0.5 line-clamp-1 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                        {spot.checkTip}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* RIGHT PANEL: Upload / Ghost-Guide Camera + Serial Input */}
        <div className="flex flex-col gap-4 lg:col-span-5">
          <div className="saas-card flex flex-1 flex-col p-5 shadow-md shadow-slate-900/5">
            {/* Mode Switcher */}
            <div className="mb-4 grid grid-cols-2 gap-1.5 rounded-full border border-[#E2E8F0] dark:border-[#1E293B] bg-[#F8FAFC] dark:bg-[#070B14] p-1">
              <button
                type="button"
                onClick={() => handleModeSwitch('upload')}
                className={[
                  'inline-flex items-center justify-center gap-2 rounded-full py-2 text-xs font-semibold transition',
                  captureMode === 'upload'
                    ? 'bg-white dark:bg-[#0F172A] text-[#1D4ED8] dark:text-[#60A5FA] shadow-sm'
                    : 'text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] dark:text-[#F8FAFC]',
                ].join(' ')}
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Upload Photo</span>
              </button>
              <button
                type="button"
                onClick={() => handleModeSwitch('camera')}
                className={[
                  'inline-flex items-center justify-center gap-2 rounded-full py-2 text-xs font-semibold transition',
                  captureMode === 'camera'
                    ? 'bg-white dark:bg-[#0F172A] text-[#1D4ED8] dark:text-[#60A5FA] shadow-sm'
                    : 'text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] dark:text-[#F8FAFC]',
                ].join(' ')}
              >
                <Camera className="h-3.5 w-3.5" />
                <span>Ghost-Guide Camera</span>
              </button>
            </div>

            {/* UPLOAD MODE */}
            {captureMode === 'upload' && (
              <div className="space-y-3">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) attachFile(file);
                  }}
                  className="hidden"
                />

                {!previewUrl ? (
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => fileInputRef.current?.click()}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click();
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDragging(true);
                    }}
                    onDragLeave={() => setIsDragging(false)}
                    onDrop={handleDrop}
                    className={[
                      'flex h-[240px] cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-6 text-center transition',
                      isDragging
                        ? 'border-[#2563EB] dark:border-[#3B82F6] bg-blue-50 dark:bg-blue-500/15'
                        : 'border-blue-300 dark:border-blue-500/40 bg-[#F8FAFC] dark:bg-[#070B14]/80 hover:border-[#2563EB] dark:border-[#3B82F6] hover:bg-emerald-50 dark:bg-emerald-500/15',
                    ].join(' ')}
                  >
                    <div className="cobalt-icon-circle mb-3 h-12 w-12">
                      <ImageIcon className="h-6 w-6" />
                    </div>
                    <p className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      Drag &amp; drop product image here
                    </p>
                    <p className="mt-1 text-xs text-[#64748B] dark:text-[#94A3B8]">
                      or click to browse · JPG, PNG (incl. transparent), WebP, PDF (max 25 MB)
                    </p>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleModeSwitch('camera');
                      }}
                      className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-blue-200 dark:border-blue-500/30 bg-white dark:bg-[#0F172A] px-3.5 py-1.5 text-[11px] font-semibold text-[#1D4ED8] dark:text-[#60A5FA] shadow-sm hover:border-[#2563EB] dark:border-[#3B82F6]"
                    >
                      <Camera className="h-3.5 w-3.5" />
                      <span>Use Live Camera Ghost-Guide</span>
                    </button>
                  </div>
                ) : (
                  <div className="relative overflow-hidden rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-[#F8FAFC] dark:bg-[#070B14]">
                    {showHeatmap && verifyResult?.report.elaHeatmapBase64 ? (
                      <img
                        src={verifyResult.report.elaHeatmapBase64}
                        alt="ELA Heatmap"
                        className="h-[240px] w-full object-contain bg-white dark:bg-[#0F172A]"
                      />
                    ) : verifyResult?.aiResult.previewBase64 && isPdfSelected ? (
                      <img
                        src={verifyResult.aiResult.previewBase64}
                        alt="Rendered PDF product page"
                        className="h-[240px] w-full object-contain bg-white dark:bg-[#0F172A]"
                      />
                    ) : isPdfSelected ? (
                      <div className="space-y-2 bg-white dark:bg-[#0F172A] p-2.5">
                        <div className="flex items-center justify-between px-1">
                          <span className="rounded-full border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/15 px-2.5 py-0.5 font-mono text-[10px] font-bold text-rose-700 dark:text-rose-300">
                            PDF DOCUMENT
                          </span>
                          <span className="font-mono text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                            Page 1 rendered on analyze
                          </span>
                        </div>
                        <iframe
                          src={previewUrl}
                          title={selectedFile?.name ?? 'PDF preview'}
                          className="h-[196px] w-full rounded-xl border border-[#E2E8F0] dark:border-[#1E293B] bg-[#F8FAFC]"
                        />
                      </div>
                    ) : (
                      <img
                        src={previewUrl}
                        alt="Product upload preview"
                        className="h-[240px] w-full object-contain bg-white dark:bg-[#0F172A]"
                      />
                    )}
                    <div className="flex items-center justify-between border-t border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#0F172A] px-3.5 py-2.5 text-xs">
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-[#0F172A] dark:text-[#F8FAFC]">{selectedFile?.name}</p>
                        <p className="font-mono text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                          {selectedFile ? `${Math.round(selectedFile.size / 1024)} KB` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {verifyResult?.report.elaHeatmapBase64 && (
                          <button
                            type="button"
                            onClick={() => setShowHeatmap((prev) => !prev)}
                            className="rounded-full border border-blue-200 dark:border-blue-500/30 bg-blue-50 dark:bg-blue-500/15 px-3 py-1 font-mono text-[10px] font-semibold text-[#1D4ED8] dark:text-[#60A5FA] hover:bg-blue-100 dark:bg-blue-500/20"
                          >
                            {showHeatmap ? 'Original' : 'ELA Map'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={handleClearFile}
                          aria-label="Remove image"
                          className="rounded-lg border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/15 p-1.5 text-[#EF4444] hover:bg-red-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* LIVE CAMERA GHOST-GUIDE MODE */}
            {captureMode === 'camera' && (
              <div className="space-y-3">
                <div className="relative flex h-[240px] items-center justify-center overflow-hidden rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-slate-950">
                  <video
                    ref={videoRef}
                    playsInline
                    muted
                    autoPlay
                    className="h-full w-full object-cover"
                  />
                  <div
                    className="pointer-events-none absolute inset-0 flex items-center justify-center p-4"
                    style={{ opacity: ghostOpacity / 100 }}
                  >
                    <GhostOutlineSvg modelType={selectedProduct.modelType} />
                  </div>
                  <span className="pointer-events-none absolute left-3 top-3 h-5 w-5 border-l-2 border-t-2 border-[#22D3EE]" />
                  <span className="pointer-events-none absolute right-3 top-3 h-5 w-5 border-r-2 border-t-2 border-[#22D3EE]" />
                  <span className="pointer-events-none absolute bottom-3 left-3 h-5 w-5 border-b-2 border-l-2 border-[#22D3EE]" />
                  <span className="pointer-events-none absolute bottom-3 right-3 h-5 w-5 border-b-2 border-r-2 border-[#22D3EE]" />

                  {cameraError && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center bg-white/95 dark:bg-[#0F172A]/95 p-5 text-center">
                      <Camera className="mb-2 h-7 w-7 text-[#F59E0B]" />
                      <p className="text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC]">{cameraError}</p>
                      <button
                        type="button"
                        onClick={() => void startCamera()}
                        className="saas-btn-primary mt-3 px-4 py-1.5 text-xs"
                      >
                        Retry Camera
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="flex items-center gap-2 text-[11px] font-medium text-[#475569] dark:text-[#94A3B8]">
                    <span>Ghost Opacity</span>
                    <input
                      type="range"
                      min={20}
                      max={90}
                      value={ghostOpacity}
                      onChange={(e) => setGhostOpacity(Number(e.target.value))}
                      className="h-1.5 w-24 accent-[#2563EB]"
                    />
                    <span className="font-mono font-semibold text-[#1D4ED8] dark:text-[#60A5FA]">{ghostOpacity}%</span>
                  </label>
                  <button
                    type="button"
                    disabled={!cameraActive}
                    onClick={handleCapturePhoto}
                    className="saas-btn-primary px-4 py-2 text-xs"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    <span>Capture Photo</span>
                  </button>
                </div>
                <canvas ref={canvasRef} className="hidden" />
              </div>
            )}

            {/* Serial Number / QR Input */}
            <div className="mt-5 space-y-2">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="serial-input"
                  className="flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#475569] dark:text-[#94A3B8]"
                >
                  <QrCode className="h-3.5 w-3.5 text-[#2563EB] dark:text-[#22D3EE]" />
                  <span>Serial Number / QR Payload</span>
                </label>
                <button
                  type="button"
                  onClick={() => setSerialNumber(selectedProduct.serialNumber)}
                  className="font-mono text-[10px] font-semibold text-[#1D4ED8] dark:text-[#60A5FA] hover:underline"
                >
                  Use Ref ({selectedProduct.serialNumber})
                </button>
              </div>
              <input
                id="serial-input"
                type="text"
                value={serialNumber}
                onChange={(e) => setSerialNumber(e.target.value)}
                placeholder="Optional: AP-IND-2026-9901 or scanned QR value"
                className="saas-input font-mono"
              />
            </div>

            <div className="mt-5 flex flex-col gap-3 pt-1">
              <label className="flex cursor-pointer items-center gap-2 text-xs text-[#475569] dark:text-[#94A3B8]">
                <input
                  type="checkbox"
                  checked={autoOpenReport}
                  onChange={(e) => setAutoOpenReport(e.target.checked)}
                  className="h-3.5 w-3.5 rounded accent-[#2563EB]"
                />
                <span>Auto-navigate to report page when verification completes</span>
              </label>

              <button
                type="button"
                disabled={isVerifying || !selectedFile}
                onClick={() => void handleVerify()}
                className="saas-btn-primary w-full py-3"
              >
                {isVerifying ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Running 6-Stage AI Verification…</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-4 w-4" />
                    <span>Verify Product Authenticity</span>
                  </>
                )}
              </button>
            </div>

            {/* Diagnostic Error */}
            {verifyError && (
              <div className="mt-4 rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/15 p-3.5 text-xs text-rose-800 dark:text-rose-200">
                <div className="flex items-start gap-2">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#EF4444]" />
                  <div className="space-y-1">
                    <div className="font-bold">
                      {verifyError.code === 'AI_ENGINE_OFFLINE'
                        ? 'Python AI Engine Offline (HTTP 503)'
                        : 'Verification Failed'}
                    </div>
                    <p>{verifyError.message}</p>
                    {verifyError.hint && <p className="text-rose-700 dark:text-rose-300">{verifyError.hint}</p>}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
      )}

      {/* LIVE 6-STEP SOCKET.IO VERIFICATION PIPELINE BAR */}
      <section className="saas-card p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-bold text-[#0F172A] dark:text-[#F8FAFC]">
              Live 6-Step Verification Pipeline
            </h2>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              Real-time Socket.io progress across upload, AI analysis, database lookup, and scoring
            </p>
          </div>
          <span className="rounded-full bg-blue-50 dark:bg-blue-500/15 px-3 py-1 font-mono text-xs font-bold text-[#1D4ED8] dark:text-[#60A5FA]">
            {overallProgress}%
          </span>
        </div>

        <div className="mb-5 h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-[#1E293B]">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#2563EB] to-[#06B6D4] transition-all duration-500"
            style={{ width: `${overallProgress}%` }}
          />
        </div>

        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
          {pipeline.map((step) => {
            const Icon = step.icon;
            const styles =
              step.status === 'completed'
                ? 'border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300'
                : step.status === 'in_progress'
                  ? 'border-[#2563EB] bg-blue-50 text-[#1D4ED8] shadow-md shadow-blue-600/10 dark:border-[#3B82F6] dark:bg-blue-500/20 dark:text-[#60A5FA]'
                  : step.status === 'error'
                    ? 'border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300'
                    : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] dark:text-[#94A3B8] dark:border-[#1E293B] dark:bg-[#070B14] dark:text-[#94A3B8]';
            return (
              <div key={step.index} className={`rounded-xl border p-3 transition-all ${styles}`}>
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-mono text-[10px] font-bold">0{step.index}</span>
                  {step.status === 'completed' ? (
                    <CheckCircle2 className="h-4 w-4 text-[#10B981]" />
                  ) : step.status === 'in_progress' ? (
                    <Loader2 className="h-4 w-4 animate-spin text-[#2563EB] dark:text-[#22D3EE]" />
                  ) : step.status === 'error' ? (
                    <AlertTriangle className="h-4 w-4 text-[#EF4444]" />
                  ) : (
                    <Icon className="h-4 w-4 opacity-55" />
                  )}
                </div>
                <div className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">{step.label}</div>
                <p className="mt-1 line-clamp-2 text-[10px] opacity-85">{step.message}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* VERIFICATION RESULT QUICK PREVIEW CARD */}
      {verifyResult && resultBadge && (
        <section className="saas-card-elevated p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1 font-mono text-xs font-bold ${resultBadge.classes}`}
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                {resultBadge.label}
              </span>
              <h2 className="font-display text-2xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {verifyResult.report.inputName}
              </h2>
              {verifyResult.matchedProduct && (
                <p className="text-xs font-medium text-[#1D4ED8] dark:text-[#60A5FA]">
                  Matched catalog serial: {verifyResult.matchedProduct.serialNumber} (MRP ₹
                  {verifyResult.matchedProduct.mrpInr.toLocaleString('en-IN')})
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-5">
              <div className="text-right">
                <div className="font-mono text-[10px] uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
                  Trust Score
                </div>
                <div className="font-display text-4xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {verifyResult.report.trustScore}
                  <span className="text-base font-medium text-[#64748B] dark:text-[#94A3B8]">/100</span>
                </div>
              </div>
              <Link
                to={`/report/${verifyResult.report.id}`}
                className="saas-btn-primary px-5 py-3"
              >
                <span>Open Evidence Pack</span>
                <ExternalLink className="h-4 w-4" />
              </Link>
            </div>
          </div>

          <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-[#1E293B]">
            <div
              className={`h-full rounded-full ${resultBadge.bar}`}
              style={{ width: `${verifyResult.report.trustScore}%` }}
            />
          </div>

          <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-[#F8FAFC] dark:bg-[#070B14] p-4">
              <h3 className="mb-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#1D4ED8] dark:text-[#60A5FA]">
                Verification Findings
              </h3>
              <ul className="space-y-1.5 text-xs text-[#334155] dark:text-slate-300">
                {(Array.isArray(verifyResult.report.findingsJson)
                  ? verifyResult.report.findingsJson
                  : []
                ).map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <ArrowRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2563EB] dark:text-[#22D3EE]" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-[#F8FAFC] dark:bg-[#070B14] p-4">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#1D4ED8] dark:text-[#60A5FA]">
                  AI Explanation
                </h3>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => setExplainLang('en')}
                    className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-semibold ${
                      explainLang === 'en'
                        ? 'bg-[#2563EB] text-white'
                        : 'bg-white dark:bg-[#0F172A] text-[#475569] dark:text-[#94A3B8] border border-[#E2E8F0] dark:border-[#1E293B]'
                    }`}
                  >
                    English
                  </button>
                  <button
                    type="button"
                    onClick={() => setExplainLang('ta')}
                    className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-semibold ${
                      explainLang === 'ta'
                        ? 'bg-[#2563EB] text-white'
                        : 'bg-white dark:bg-[#0F172A] text-[#475569] dark:text-[#94A3B8] border border-[#E2E8F0] dark:border-[#1E293B]'
                    }`}
                  >
                    Tanglish / TA
                  </button>
                </div>
              </div>
              <p className="text-xs leading-relaxed text-[#334155] dark:text-slate-300">
                {explainLang === 'en'
                  ? verifyResult.report.aiExplanationEn
                  : verifyResult.report.aiExplanationTa}
              </p>
            </div>
          </div>
        </section>
      )}

      <DemoModeDrawer context="product" onLoadProductScenario={handleDemoProductLoad} />
    </div>
  );
}

export default ProductVerify;

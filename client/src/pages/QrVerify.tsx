import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  CheckCircle2,
  ExternalLink,
  Loader2,
  QrCode,
  ShieldAlert,
  ShieldCheck,
  Stamp,
  StopCircle,
  XCircle,
} from 'lucide-react';
import {
  PipelineStepper,
  applyProgressEvent,
  createInitialPipeline,
} from '../components/PipelineStepper';
import { TrustGauge } from '../components/TrustGauge';
import {
  extractApiError,
  verifyQrSerial,
  type ApiDiagnosticError,
  type VerifyQrSerialResponse,
} from '../services/api';
import { getSocket, type VerificationProgressEvent } from '../services/socket';

const QUICK_SAMPLES = [
  { label: 'Genuine AirPods Serial', code: 'AP-IND-2026-9901', kind: 'PRODUCT' as const },
  { label: 'Genuine Nike Serial', code: 'NK-AF1-2026-4421', kind: 'PRODUCT' as const },
  { label: 'Active Certificate', code: 'TM-CERT-2026-1001', kind: 'CERTIFICATE' as const },
  { label: 'Expired Certificate', code: 'TM-CERT-2024-0891', kind: 'CERTIFICATE' as const },
  { label: 'Revoked Certificate', code: 'TM-CERT-2025-0404', kind: 'CERTIFICATE' as const },
  { label: 'Fake Counterfeit Code', code: 'FAKE-REPLICA-000000', kind: 'AUTO' as const },
];

type BarcodeDetectorInstance = {
  detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>>;
};

export function QrVerify() {
  const [code, setCode] = useState('');
  const [lookupType, setLookupType] = useState<'AUTO' | 'PRODUCT' | 'CERTIFICATE'>('AUTO');
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [steps, setSteps] = useState(createInitialPipeline);
  const [result, setResult] = useState<VerifyQrSerialResponse | null>(null);
  const [error, setError] = useState<ApiDiagnosticError | null>(null);

  const [scanning, setScanning] = useState(false);
  const [cameraNotice, setCameraNotice] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  const stopCamera = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setScanning(false);
  };

  useEffect(() => () => stopCamera(), []);

  const startCameraScan = async () => {
    setCameraNotice(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraNotice('Camera access is unavailable on this browser/origin. Enter the QR/serial manually.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setScanning(true);

      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      }, 60);

      const BarcodeCtor = (
        window as unknown as {
          BarcodeDetector?: new (opts?: { formats?: string[] }) => BarcodeDetectorInstance;
        }
      ).BarcodeDetector;

      if (!BarcodeCtor) {
        setCameraNotice(
          'Live camera preview started. Your browser does not support native BarcodeDetector — enter the visible code below.',
        );
        return;
      }

      const detector = new BarcodeCtor({ formats: ['qr_code', 'code_128', 'ean_13'] });
      const tick = async () => {
        if (!streamRef.current || !videoRef.current) return;
        try {
          if (videoRef.current.readyState >= 2) {
            const hits = await detector.detect(videoRef.current);
            const raw = hits?.[0]?.rawValue?.trim();
            if (raw) {
              setCode(raw);
              stopCamera();
              void runVerify(raw);
              return;
            }
          }
        } catch {
          // Ignore single-frame detection errors
        }
        rafRef.current = requestAnimationFrame(() => void tick());
      };
      rafRef.current = requestAnimationFrame(() => void tick());
    } catch {
      setCameraNotice('Camera permission denied or no camera detected. You can paste/type the code below.');
      stopCamera();
    }
  };

  const runVerify = async (value: string, typeOverride?: 'AUTO' | 'PRODUCT' | 'CERTIFICATE') => {
    const cleaned = value.trim();
    if (!cleaned) {
      setError({ message: 'Please enter a QR payload, serial number, or certificate ID.' });
      return;
    }

    setError(null);
    setResult(null);
    setLoading(true);
    setProgress(8);
    setSteps(createInitialPipeline());

    const scanId = crypto.randomUUID();
    const socket = getSocket();
    socket.emit('verification:subscribe', scanId);

    const onProgress = (event: VerificationProgressEvent) => {
      if (event.scanId !== scanId) return;
      setProgress(event.progress);
      setSteps((prev) => applyProgressEvent(prev, event));
    };
    socket.on('verification:progress', onProgress);

    try {
      const response = await verifyQrSerial({
        code: cleaned,
        type: typeOverride ?? lookupType,
        scanId,
        socketId: socket.id,
      });
      setResult(response);
      setProgress(100);
      window.dispatchEvent(new CustomEvent('trustmark-db-updated'));
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      socket.off('verification:progress', onProgress);
      socket.emit('verification:unsubscribe', scanId);
      setLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runVerify(code);
  };

  const certStatus = result?.matchedCertificate?.status;

  return (
    <div className="space-y-6 pb-10">
      <div>
        <span className="cobalt-pill">
          <QrCode className="h-3.5 w-3.5 text-[#2563EB] dark:text-[#22D3EE]" />
          <span>QR &amp; Serial Validator</span>
        </span>
        <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
          QR &amp; Serial Number Verification
        </h1>
        <p className="mt-1 text-sm text-[#475569] dark:text-[#94A3B8]">
          Validate product serial numbers, QR signatures, and certificate IDs directly against the
          official TrustedProduct &amp; TrustedCertificate registry.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Input + Camera Scanner */}
        <div className="space-y-4 lg:col-span-6">
          <form onSubmit={handleSubmit} className="saas-card space-y-4 p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="qr-serial-input"
                className="text-xs font-bold uppercase tracking-wider text-[#2563EB] dark:text-[#60A5FA]"
              >
                Enter QR Code / Serial / Certificate ID
              </label>
              <div className="flex gap-1 rounded-full bg-slate-100 p-0.5 dark:bg-[#070B14]">
                {(['AUTO', 'PRODUCT', 'CERTIFICATE'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setLookupType(t)}
                    className={[
                      'rounded-full px-2.5 py-1 font-mono text-[10px] font-semibold transition',
                      lookupType === t
                        ? 'bg-[#0F172A] text-white dark:bg-[#2563EB]'
                        : 'text-[#64748B] dark:text-[#94A3B8]',
                    ].join(' ')}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            <input
              id="qr-serial-input"
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="e.g. AP-IND-2026-9901, TM-CERT-2026-1001, or JSON/SHA-256"
              className="saas-input font-mono text-xs"
            />

            <div className="flex flex-wrap gap-2.5">
              <button type="submit" disabled={loading} className="saas-btn-cobalt flex-1 py-2.5">
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Checking Registry…</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-4 w-4" />
                    <span>Verify Identifier</span>
                  </>
                )}
              </button>

              {scanning ? (
                <button type="button" onClick={stopCamera} className="saas-btn-secondary py-2.5">
                  <StopCircle className="h-4 w-4 text-[#EF4444]" />
                  <span>Stop Camera</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void startCameraScan()}
                  className="saas-btn-secondary py-2.5"
                >
                  <Camera className="h-4 w-4 text-[#2563EB] dark:text-[#22D3EE]" />
                  <span>Scan Camera QR</span>
                </button>
              )}
            </div>

            {cameraNotice && (
              <p className="rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
                {cameraNotice}
              </p>
            )}

            {scanning && (
              <div className="overflow-hidden rounded-2xl border border-[#2563EB]/40 bg-black">
                <video ref={videoRef} playsInline muted className="h-56 w-full object-cover" />
              </div>
            )}

            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                {error.message}
              </div>
            )}
          </form>

          {/* Quick Sample Test Chips */}
          <div className="saas-card space-y-3 p-5">
            <h2 className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
              Quick Test Identifiers (Seeded DB Records)
            </h2>
            <div className="flex flex-wrap gap-2">
              {QUICK_SAMPLES.map((s) => (
                <button
                  key={s.code}
                  type="button"
                  onClick={() => {
                    setCode(s.code);
                    setLookupType(s.kind);
                    void runVerify(s.code, s.kind);
                  }}
                  className="rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-[11px] font-semibold text-[#334155] transition hover:border-[#2563EB] hover:bg-blue-50 hover:text-[#1D4ED8] dark:border-[#1E293B] dark:bg-[#070B14] dark:text-slate-300 dark:hover:border-[#3B82F6] dark:hover:text-[#22D3EE]"
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Live Verdict Card */}
        <div className="space-y-4 lg:col-span-6">
          {(loading || result) && <PipelineStepper steps={steps} progress={progress} />}

          {result ? (
            <div className="saas-card space-y-5 p-6">
              {certStatus === 'REVOKED' && (
                <div className="flex items-start gap-2.5 rounded-2xl border border-rose-300 bg-rose-50 p-3.5 text-xs text-rose-800 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-200">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#EF4444]" />
                  <div>
                    <strong>REVOKED CREDENTIAL:</strong> This certificate was revoked by{' '}
                    {result.matchedCertificate?.issuerName}. Do not accept it.
                  </div>
                </div>
              )}

              {certStatus === 'EXPIRED' && (
                <div className="flex items-start gap-2.5 rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#F59E0B]" />
                  <div>
                    <strong>EXPIRED CREDENTIAL:</strong> Valid record found, but expired on{' '}
                    {result.matchedCertificate?.expiryDate}.
                  </div>
                </div>
              )}

              <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center">
                <TrustGauge
                  score={result.report.trustScore}
                  status={result.report.status}
                  size={164}
                  subtitle="Registry Score"
                />
                <div className="flex-1 space-y-2 text-center sm:text-left">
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
                      <span>Open Full Report</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                    {result.passport && (
                      <Link
                        to={`/passport/${result.passport.passportHash}`}
                        className="saas-btn-secondary px-4 py-2 text-xs"
                      >
                        <Stamp className="h-3.5 w-3.5 text-[#10B981]" />
                        <span>View Passport</span>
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
            <div className="saas-card flex min-h-[280px] flex-col items-center justify-center p-8 text-center">
              <div className="cobalt-icon-circle mb-3 h-14 w-14">
                <QrCode className="h-7 w-7" />
              </div>
              <h2 className="font-display text-lg font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                Ready for Instant Lookup
              </h2>
              <p className="mt-2 max-w-sm text-xs leading-relaxed text-[#64748B] dark:text-[#94A3B8]">
                Enter a serial number, certificate number, SHA-256 hash, or use one of the quick
                sample chips on the left to test Verified, Expired, Revoked, and Counterfeit results.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default QrVerify;

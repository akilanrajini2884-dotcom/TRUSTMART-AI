import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  CheckCircle2,
  ExternalLink,
  IndianRupee,
  Loader2,
  QrCode,
  ShieldAlert,
  ShieldCheck,
  Stamp,
  StopCircle,
  XCircle,
} from 'lucide-react';
import { TrustGauge } from '../components/TrustGauge';
import { useSettings } from '../context/SettingsContext';
import {
  extractApiError,
  verifyQrSerial,
  type ApiDiagnosticError,
  type VerifyQrSerialResponse,
} from '../services/api';

const QUICK_SAMPLES = [
  {
    label: 'Flipkart Product Link',
    code: 'https://www.flipkart.com/apple-airpods-pro-2nd-generation/p/itm123456789?pid=ACCGH2345',
  },
  {
    label: 'Flipkart Share Short-Link',
    code: 'https://dl.flipkart.com/s/test1234',
  },
  {
    label: 'Fake Flipkart Scam',
    code: 'http://flipkart-bigbillion-offer.xyz/airpods-999',
  },
  {
    label: 'Valid 15-Digit IMEI',
    code: '490154203237518',
  },
  {
    label: 'Invalid IMEI',
    code: '490154203237519',
  },
  {
    label: 'GS1 India EAN-13',
    code: '8901030865268',
  },
  {
    label: 'Active Certificate',
    code: 'TM-CERT-2026-1001',
  },
  {
    label: 'Revoked Certificate',
    code: 'TM-CERT-2025-0404',
  },
  {
    label: 'UPI Payment QR',
    code: 'upi://pay?pa=quickshop@ybl&pn=Quick%20Store&am=1499',
  },
];

type BarcodeDetectorInstance = {
  detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>>;
};

export function QrVerify() {
  const { settings } = useSettings();
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [result, setResult] = useState<VerifyQrSerialResponse | null>(null);
  const [error, setError] = useState<ApiDiagnosticError | null>(null);

  // Inline quick Price vs MRP checker inside Marketplace Link verdict card
  const [inlinePrice, setInlinePrice] = useState('');
  const [inlineMrp, setInlineMrp] = useState('');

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

  const runVerify = async (value: string, listedPrice?: number, mrp?: number) => {
    const cleaned = value.trim();
    if (!cleaned) {
      setError({ message: 'Paste a Flipkart/Amazon link, IMEI, barcode, UPI QR, serial, or certificate ID.' });
      return;
    }

    setError(null);
    setResult(null);
    setLoading(true);
    setStatusMsg(
      /flipkart|fkrt/i.test(cleaned)
        ? 'Parsing Flipkart PID/item ID & checking registry…'
        : /amazon|amzn/i.test(cleaned)
          ? 'Extracting Amazon ASIN & checking marketplace domain…'
          : /^\d{12,15}$/.test(cleaned.replace(/\D/g, ''))
            ? 'Running Luhn / GS1 check-digit validation…'
            : 'Auto-detecting QR / Serial / Certificate format…',
    );

    try {
      const response = await verifyQrSerial({ code: cleaned, listedPrice, mrp });
      setResult(response);
      if (response.parsed?.extracted.referenceMrp && !mrp) {
        setInlineMrp(String(response.parsed.extracted.referenceMrp));
      }
      window.dispatchEvent(new CustomEvent('trustmark-db-updated'));
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
      setStatusMsg('');
    }
  };

  const startCameraScan = async () => {
    setCameraNotice(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraNotice('Camera unavailable on this browser. Paste the QR text or URL manually.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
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
        setCameraNotice('Camera active — native BarcodeDetector not supported here; type/paste code below.');
        return;
      }
      const detector = new BarcodeCtor({ formats: ['qr_code', 'ean_13', 'upc_a', 'code_128'] });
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
          // Ignore single frame errors
        }
        rafRef.current = requestAnimationFrame(() => void tick());
      };
      rafRef.current = requestAnimationFrame(() => void tick());
    } catch {
      setCameraNotice('Camera permission denied. Paste any link, serial, or barcode below.');
      stopCamera();
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setInlinePrice('');
    setInlineMrp('');
    void runVerify(code);
  };

  const handleInlinePriceCheck = () => {
    const lp = inlinePrice.trim() ? Number(inlinePrice) : undefined;
    const m = inlineMrp.trim() ? Number(inlineMrp) : undefined;
    void runVerify(code || result?.report.inputName || '', lp, m);
  };

  const parsed = result?.parsed;
  const verdictBannerClass =
    result?.report.status === 'VERIFIED'
      ? 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-200'
      : result?.report.status === 'SUSPICIOUS'
        ? 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200'
        : 'border-rose-300 bg-rose-50 text-rose-900 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-200';

  return (
    <div className="space-y-6 pb-10">
      <div>
        <span className="cobalt-pill">
          <QrCode className="h-3.5 w-3.5 text-[#65A30D] dark:text-[#A3E635]" />
          <span>Universal QR · Link · IMEI · GS1 · Certificate</span>
        </span>
        <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-[#1E293B] dark:text-[#F8FAFC]">
          Universal QR &amp; Serial Verification
        </h1>
        <p className="mt-1 text-sm text-[#475569] dark:text-[#94A3B8]">
          Auto-detects Flipkart &amp; Amazon product links, short share links, fake scam domains,
          15-digit Luhn IMEIs, GS1 EAN-13/UPC-A barcodes, UPI Payment QRs, and Certificate IDs.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Input + Quick Samples */}
        <div className="space-y-4 lg:col-span-5">
          <form onSubmit={handleSubmit} className="saas-card space-y-4 p-5 sm:p-6">
            <label
              htmlFor="universal-qr-input"
              className="block text-xs font-bold uppercase tracking-wider text-[#65A30D] dark:text-[#A3E635]"
            >
              Paste ANY QR Text, Link, IMEI, Barcode, or Serial
            </label>
            <textarea
              id="universal-qr-input"
              rows={3}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="e.g. https://www.flipkart.com/.../p/itm...?pid=... or 490154203237518 or 8901030865268 or TM-CERT-2026-1001"
              className="saas-input resize-none font-mono text-xs"
            />

            <div className="flex flex-wrap gap-2.5">
              <button type="submit" disabled={loading} className="saas-btn-cobalt flex-1 py-2.5">
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Analyzing…</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-4 w-4" />
                    <span>Verify Instantly</span>
                  </>
                )}
              </button>

              {scanning ? (
                <button type="button" onClick={stopCamera} className="saas-btn-secondary py-2.5">
                  <StopCircle className="h-4 w-4 text-[#EF4444]" />
                  <span>Stop</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void startCameraScan()}
                  className="saas-btn-secondary py-2.5"
                >
                  <Camera className="h-4 w-4 text-[#65A30D] dark:text-[#A3E635]" />
                  <span>Scan Camera</span>
                </button>
              )}
            </div>

            {loading && statusMsg && (
              <p className="font-mono text-[11px] font-semibold text-[#65A30D] dark:text-[#A3E635]">
                {statusMsg}
              </p>
            )}

            {cameraNotice && (
              <p className="rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
                {cameraNotice}
              </p>
            )}

            {scanning && (
              <div className="overflow-hidden rounded-2xl border border-[#84CC16]/40 bg-black">
                <video ref={videoRef} playsInline muted className="h-52 w-full object-cover" />
              </div>
            )}

            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                {error.message}
              </div>
            )}
          </form>

          <div className="saas-card space-y-3 p-5">
            <h2 className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
              Quick Test Scenarios
            </h2>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_SAMPLES.map((s) => (
                <button
                  key={s.label}
                  type="button"
                  onClick={() => {
                    setCode(s.code);
                    setInlinePrice('');
                    setInlineMrp('');
                    void runVerify(s.code);
                  }}
                  className="rounded-full border border-slate-200/80 bg-[#F9FAFB] px-3 py-1.5 text-[11px] font-semibold text-[#334155] transition hover:border-[#84CC16] hover:bg-[#ECFCCB] hover:text-[#111827] dark:border-slate-800 dark:bg-[#0B0F14] dark:text-slate-300 dark:hover:border-[#A3E635] dark:hover:text-[#BEF264]"
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Bold Verdict Card + Intelligence Grid + Score Breakdown */}
        <div className="space-y-4 lg:col-span-7">
          {result && parsed ? (
            <div className="saas-card space-y-5 p-5 sm:p-6">
              {/* 1-Line Unmistakable Verdict Banner */}
              <div className={`flex items-center gap-2.5 rounded-2xl border px-4 py-3 text-sm font-extrabold ${verdictBannerClass}`}>
                {result.report.status === 'VERIFIED' ? (
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-[#10B981]" />
                ) : result.report.status === 'SUSPICIOUS' ? (
                  <AlertTriangle className="h-5 w-5 shrink-0 text-[#F59E0B]" />
                ) : (
                  <ShieldAlert className="h-5 w-5 shrink-0 text-[#EF4444]" />
                )}
                <span>{parsed.verdictHeadline}</span>
              </div>

              <div className="flex flex-col items-center gap-4 sm:flex-row">
                <TrustGauge
                  score={result.report.trustScore}
                  status={result.report.status}
                  size={162}
                  subtitle="Trust Score"
                />
                <div className="flex-1 space-y-2 text-center sm:text-left">
                  <div className="flex flex-wrap justify-center gap-1.5 sm:justify-start">
                    <span className="cobalt-pill py-0.5 font-mono text-[10px]">
                      {parsed.detectedType.replace(/_/g, ' ')}
                    </span>
                    <span className="rounded-full border border-slate-200/80 bg-slate-50 px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#475569] dark:border-slate-800 dark:bg-[#0B0F14] dark:text-[#94A3B8]">
                      {parsed.platformOrBrand}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-[#475569] dark:text-[#94A3B8]">
                    {settings.defaultLanguage === 'ta'
                      ? result.report.explanationTa
                      : result.report.explanationEn}
                  </p>
                  <div className="flex flex-wrap justify-center gap-2 pt-1 sm:justify-start">
                    <Link to={`/report/${result.report.id}`} className="saas-btn-primary px-4 py-2 text-xs">
                      <span>Open Full Report</span>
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

              {/* Extracted Intelligence Grid */}
              <div className="grid grid-cols-1 gap-2.5 rounded-2xl border border-slate-200/80 bg-[#F9FAFB] p-4 text-xs dark:border-slate-800 dark:bg-[#0B0F14] sm:grid-cols-2">
                <div>
                  <span className="font-mono text-[10px] uppercase text-[#64748B]">Detected Type</span>
                  <div className="font-bold text-[#1E293B] dark:text-[#F8FAFC]">
                    {parsed.detectedType.replace(/_/g, ' ')}
                  </div>
                </div>
                <div>
                  <span className="font-mono text-[10px] uppercase text-[#64748B]">Platform / Brand</span>
                  <div className="font-bold text-[#1E293B] dark:text-[#F8FAFC]">
                    {parsed.platformOrBrand}
                  </div>
                </div>
                {parsed.extracted.productTitle && (
                  <div className="sm:col-span-2">
                    <span className="font-mono text-[10px] uppercase text-[#64748B]">Extracted Product Name</span>
                    <div className="font-bold text-[#1E293B] dark:text-[#F8FAFC]">
                      {parsed.extracted.productTitle}
                    </div>
                  </div>
                )}
                {(parsed.extracted.pid || parsed.extracted.asin || parsed.extracted.itemId) && (
                  <div>
                    <span className="font-mono text-[10px] uppercase text-[#64748B]">
                      {parsed.extracted.pid
                        ? 'Flipkart PID / Item ID'
                        : parsed.extracted.asin
                          ? 'Amazon ASIN'
                          : 'Identifier / Code'}
                    </span>
                    <div className="break-all font-mono font-bold text-[#3F6212] dark:text-[#BEF264]">
                      {[parsed.extracted.pid, parsed.extracted.asin, parsed.extracted.itemId]
                        .filter(Boolean)
                        .join(' · ')}
                    </div>
                  </div>
                )}
                {parsed.extracted.countryPrefix && (
                  <div>
                    <span className="font-mono text-[10px] uppercase text-[#64748B]">GS1 Origin Prefix</span>
                    <div className="font-bold text-[#1E293B] dark:text-[#F8FAFC]">
                      {parsed.extracted.countryPrefix}
                    </div>
                  </div>
                )}
                {parsed.extracted.upiVpa && (
                  <div>
                    <span className="font-mono text-[10px] uppercase text-[#64748B]">UPI Payee / VPA</span>
                    <div className="break-all font-mono font-bold text-[#1E293B] dark:text-[#F8FAFC]">
                      {parsed.extracted.upiPayee} ({parsed.extracted.upiVpa})
                    </div>
                  </div>
                )}
                <div className="sm:col-span-2">
                  <span className="font-mono text-[10px] uppercase text-[#64748B]">Database Match Status</span>
                  <div className="font-bold text-[#1E293B] dark:text-[#F8FAFC]">{parsed.dbMatchLabel}</div>
                </div>
              </div>

              {/* Inline Quick Price vs MRP Check for Marketplace & Share Short-Links */}
              {parsed.isMarketplaceLink && (
                <div className="space-y-2.5 rounded-2xl border border-[#D9F99D] bg-[#ECFCCB]/70 p-4 dark:border-[#A3E635]/30 dark:bg-[#ECFCCB]0/10">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#3F6212] dark:text-[#BEF264]">
                    <IndianRupee className="h-3.5 w-3.5" />
                    <span>Quick Seller Price vs MRP Check (Detect Fake Deep Discounts)</span>
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <input
                      type="number"
                      min="0"
                      value={inlinePrice}
                      onChange={(e) => setInlinePrice(e.target.value)}
                      placeholder="Listed Price (₹)"
                      className="saas-input py-2 text-xs"
                    />
                    <input
                      type="number"
                      min="0"
                      value={inlineMrp}
                      onChange={(e) => setInlineMrp(e.target.value)}
                      placeholder="Official MRP (₹)"
                      className="saas-input py-2 text-xs"
                    />
                    <button
                      type="button"
                      onClick={handleInlinePriceCheck}
                      className="saas-btn-cobalt py-2 text-xs"
                    >
                      Check Discount Risk
                    </button>
                  </div>
                </div>
              )}

              {/* Point-by-Point Score Breakdown (+/-) */}
              <div className="space-y-2 border-t border-slate-100 pt-4 dark:border-slate-800">
                <h3 className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
                  Score Breakdown (+ / − Points)
                </h3>
                {parsed.scoreBreakdown.map((r, i) => (
                  <div
                    key={i}
                    className="flex items-start justify-between gap-3 rounded-xl border border-slate-200/80 bg-[#F9FAFB] p-2.5 text-xs dark:border-slate-800 dark:bg-[#0B0F14]"
                  >
                    <div className="flex items-start gap-2">
                      {r.impact > 0 ? (
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#10B981]" />
                      ) : r.impact <= -25 ? (
                        <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#EF4444]" />
                      ) : (
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#F59E0B]" />
                      )}
                      <div>
                        <div className="font-bold text-[#1E293B] dark:text-[#F8FAFC]">{r.rule}</div>
                        <div className="text-[#475569] dark:text-[#94A3B8]">{r.detail}</div>
                      </div>
                    </div>
                    <span
                      className={[
                        'shrink-0 rounded-full px-2 py-0.5 font-mono text-[10px] font-bold',
                        r.impact > 0 ? 'status-verified border' : r.impact <= -25 ? 'status-high-risk border' : 'status-suspicious border',
                      ].join(' ')}
                    >
                      {r.impact > 0 ? `+${r.impact}` : r.impact}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="saas-card flex min-h-[300px] flex-col items-center justify-center p-8 text-center">
              <div className="cobalt-icon-circle mb-3 h-14 w-14">
                <QrCode className="h-7 w-7" />
              </div>
              <h2 className="font-display text-lg font-bold text-[#1E293B] dark:text-[#F8FAFC]">
                Paste Any Marketplace Link, IMEI, Barcode, or Cert ID
              </h2>
              <p className="mt-2 max-w-md text-xs leading-relaxed text-[#64748B] dark:text-[#94A3B8]">
                Auto-classifies Flipkart/Amazon links &amp; share short-links, detects fake
                impersonation scams, validates real Luhn IMEI &amp; GS1 EAN-13 check digits, parses
                UPI payment QRs, and matches our fast LRU-cached IndexedDB registry.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default QrVerify;

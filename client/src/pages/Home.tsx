import { useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Binoculars,
  Box,
  CheckCircle2,
  ExternalLink,
  FileSearch,
  Globe,
  IndianRupee,
  Link2,
  Loader2,
  Lock,
  Rocket,
  ScanLine,
  ShieldAlert,
  ShieldCheck,
  Stamp,
  TrendingUp,
  Zap,
} from 'lucide-react';
import { Viewer3D } from '../components/Viewer3D';
import {
  extractApiError,
  fetchProducts,
  fetchReports,
  verifyProductLink,
  type ApiDiagnosticError,
  type ProductRecord,
  type VerificationStatus,
  type VerifyLinkResponse,
} from '../services/api';

const FEATURE_STRIP = [
  {
    title: 'Secure & Private',
    description: 'Privacy Shield blurs emails, phones, and PII before previews.',
    to: '/verify/certificate',
    icon: Lock,
  },
  {
    title: '3D Digital Twin',
    description: 'Inspect 360° CAD models and tolerance hotspots in real time.',
    to: '/verify/product',
    icon: Box,
  },
  {
    title: 'ELA Forensics',
    description: 'Spot edited text, spliced seals, and Canva/Photoshop traces.',
    to: '/verify/certificate',
    icon: FileSearch,
  },
  {
    title: 'Digital Passport',
    description: 'Mint tamper-proof QR ownership records for resale trust.',
    to: '/passport/latest',
    icon: Stamp,
  },
] as const;

function getVerdictMeta(status: VerificationStatus) {
  switch (status) {
    case 'VERIFIED':
      return {
        label: 'Safe to Buy',
        icon: CheckCircle2,
        badgeClass: 'status-verified',
        cardClass:
          'border-emerald-200 bg-emerald-50/75 dark:border-emerald-500/30 dark:bg-emerald-500/10',
        barClass: 'bg-[#10B981]',
      };
    case 'SUSPICIOUS':
      return {
        label: 'Suspicious',
        icon: AlertTriangle,
        badgeClass: 'status-suspicious',
        cardClass:
          'border-amber-200 bg-amber-50/75 dark:border-amber-500/30 dark:bg-amber-500/10',
        barClass: 'bg-[#F59E0B]',
      };
    case 'HIGH_RISK':
    default:
      return {
        label: 'High Scam Risk',
        icon: ShieldAlert,
        badgeClass: 'status-high-risk',
        cardClass:
          'border-rose-200 bg-rose-50/80 dark:border-rose-500/30 dark:bg-rose-500/10',
        barClass: 'bg-[#EF4444]',
      };
  }
}

export function Home() {
  const [searchParams] = useSearchParams();
  const [url, setUrl] = useState('');
  const [listedPrice, setListedPrice] = useState('');
  const [selectedProductId, setSelectedProductId] = useState('');
  const [mrpOverride, setMrpOverride] = useState('');
  const [sellerName, setSellerName] = useState('');
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [stats, setStats] = useState({
    verifiedCount: 0,
    tamperChecks: 0,
    linkAudits: 0,
    avgScore: 92,
  });
  const [isScanning, setIsScanning] = useState(false);
  const [scanResult, setScanResult] = useState<VerifyLinkResponse | null>(null);
  const [scanError, setScanError] = useState<ApiDiagnosticError | null>(null);
  const [explainLang, setExplainLang] = useState<'en' | 'ta'>('en');

  useEffect(() => {
    let active = true;
    const loadStats = () => {
      fetchReports()
        .then((reports) => {
          if (!active) return;
          if (reports.length === 0) {
            setStats({ verifiedCount: 0, tamperChecks: 0, linkAudits: 0, avgScore: 0 });
            return;
          }
          const verifiedCount = reports.filter((r) => r.status === 'VERIFIED').length;
          const tamperChecks = reports.filter((r) => r.type === 'CERTIFICATE').length;
          const linkAudits = reports.filter((r) => r.type === 'LINK').length;
          const avgScore = Math.round(
            reports.reduce((acc, r) => acc + r.trustScore, 0) / reports.length,
          );
          setStats({ verifiedCount, tamperChecks, linkAudits, avgScore });
        })
        .catch(() => {});
    };

    fetchProducts()
      .then((list) => {
        if (active) setProducts(list);
      })
      .catch(() => {});

    loadStats();
    window.addEventListener('trustmark-db-updated', loadStats);

    return () => {
      active = false;
      window.removeEventListener('trustmark-db-updated', loadStats);
    };
  }, []);

  const handleProductPick = (id: string) => {
    setSelectedProductId(id);
    const match = products.find((p) => p.id === id);
    if (match) {
      setMrpOverride(String(match.mrpInr));
    }
  };

  const applySample = (kind: 'safe' | 'scam') => {
    setScanError(null);
    if (kind === 'safe') {
      setUrl('https://www.apple.com/in/shop/product/airpods-pro');
      setListedPrice('23900');
      setMrpOverride('24900');
      setSellerName('Apple India Store');
      const airpods = products.find((p) => p.modelType === 'airpods');
      setSelectedProductId(airpods?.id ?? '');
    } else {
      setUrl('http://apple-mega-sale.xyz/airpods-pro-90off-clone');
      setListedPrice('2499');
      setMrpOverride('24900');
      setSellerName('BestReplica Store (Instagram)');
      const airpods = products.find((p) => p.modelType === 'airpods');
      setSelectedProductId(airpods?.id ?? '');
    }
  };

  useEffect(() => {
    const demoParam = searchParams.get('demo');
    if (demoParam === 'scam' || demoParam === 'safe') {
      applySample(demoParam);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const handleScanSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setScanError(null);
    setScanResult(null);

    const trimmedUrl = url.trim();
    if (!trimmedUrl) {
      setScanError({ message: 'Please paste a shopping URL to scan.' });
      return;
    }

    setIsScanning(true);
    try {
      const parsedListed = listedPrice.trim() ? Number(listedPrice) : undefined;
      const parsedMrp = mrpOverride.trim() ? Number(mrpOverride) : undefined;

      const result = await verifyProductLink({
        url: trimmedUrl,
        listedPriceInr: Number.isFinite(parsedListed) ? parsedListed : undefined,
        mrpInr: Number.isFinite(parsedMrp) ? parsedMrp : undefined,
        sellerName: sellerName.trim() || undefined,
        productId: selectedProductId || undefined,
      });
      setScanResult(result);
    } catch (error) {
      setScanError(extractApiError(error));
    } finally {
      setIsScanning(false);
    }
  };

  const verdictMeta = scanResult ? getVerdictMeta(scanResult.analysis.status) : null;
  const VerdictIcon = verdictMeta?.icon ?? ShieldCheck;
  const ringCircumference = 2 * Math.PI * 22;
  const ringOffset = ringCircumference * (1 - stats.avgScore / 100);

  return (
    <div className="space-y-14 pb-10">
      {/* BENTO-GRID HERO SECTION */}
      <section className="relative">
        {/* Diffused Ambient Cobalt & Cyan Glow */}
        <div className="pointer-events-none absolute -right-12 -top-12 h-[380px] w-[380px] rounded-full bg-[#DBEAFE]/70 blur-3xl dark:bg-[#2563EB]/20" />
        <div className="pointer-events-none absolute bottom-0 right-1/3 h-64 w-64 rounded-full bg-[#CFFAFE]/65 blur-3xl dark:bg-[#06B6D4]/15" />

        <div className="relative grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-10">
          {/* LEFT COLUMN: Bold Obsidian Headline + CTAs */}
          <div className="space-y-6 lg:col-span-5">
            <div className="cobalt-pill">
              <Zap className="h-3.5 w-3.5 text-[#2563EB] dark:text-[#22D3EE]" />
              <span>AI-Powered Authenticity &amp; Digital Trust</span>
            </div>

            <div>
              <h1 className="font-display text-5xl font-extrabold leading-[1.05] tracking-tight text-[#0F172A] dark:text-[#F8FAFC] sm:text-6xl">
                Verify. Detect.{' '}
                <span className="ai-gradient-text inline-block">Trust.</span>
              </h1>
              <p className="mt-4 max-w-lg text-base leading-relaxed text-[#475569] dark:text-[#94A3B8] sm:text-[17px]">
                Verify physical products with 3D Digital Twins, detect tampered certificates
                via ELA forensics, and block fake marketplace links before you pay.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link to="/verify/product" className="saas-btn-primary px-6 py-3">
                <span>Start Verification</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link to="/verify/certificate" className="saas-btn-secondary px-6 py-3">
                <FileSearch className="h-4 w-4 text-[#2563EB] dark:text-[#22D3EE]" />
                <span>Check Certificate</span>
              </Link>
            </div>

            {/* Trust Badge Row */}
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <div className="flex -space-x-2.5">
                {[
                  { label: 'AP', bg: 'bg-[#0F172A] text-white dark:bg-[#1E293B]' },
                  { label: 'NK', bg: 'bg-[#2563EB] text-white' },
                  { label: 'AW', bg: 'bg-[#06B6D4] text-white' },
                  { label: 'TM', bg: 'bg-blue-100 text-[#1D4ED8] dark:bg-blue-500/20 dark:text-[#60A5FA]' },
                ].map((av) => (
                  <span
                    key={av.label}
                    className={`flex h-9 w-9 items-center justify-center rounded-full border-2 border-[#F8FAFC] font-mono text-[10px] font-bold shadow-sm dark:border-[#070B14] ${av.bg}`}
                  >
                    {av.label}
                  </span>
                ))}
              </div>
              <div className="text-xs text-[#475569] dark:text-[#94A3B8]">
                <span className="font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                  Multi-layer trust checks
                </span>{' '}
                for products, certificates &amp; links{' '}
                <span className="inline-block h-2 w-2 rounded-full bg-[#2563EB] align-middle dark:bg-[#22D3EE]" />
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN: Hero Dashboard Bento Card */}
          <div className="relative lg:col-span-7">
            <div className="pointer-events-none absolute -right-3 -top-4 z-20 hidden h-12 w-12 items-center justify-center rounded-2xl border border-[#E2E8F0] bg-white text-[#2563EB] shadow-lg shadow-slate-900/10 dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#22D3EE] sm:flex">
              <TrendingUp className="h-5 w-5" />
            </div>

            <div className="saas-card-elevated relative overflow-hidden p-5 sm:p-6">
              {/* Top Chrome */}
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-[#1E293B]">
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-[#2563EB] to-[#06B6D4] text-white shadow-sm">
                    <ShieldCheck className="h-4 w-4" />
                  </span>
                  <span className="font-display text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    Trust Dashboard &amp; Link Scanner
                  </span>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 font-mono text-[10px] font-semibold text-[#1D4ED8] dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-[#60A5FA]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#2563EB] dark:bg-[#22D3EE]" />
                  Instant Scan Ready
                </span>
              </div>

              {/* 3D Shield + Cobalt-to-Cyan Trust Ring & Mini Metrics */}
              <div className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-12">
                <div className="sm:col-span-5">
                  <Viewer3D
                    modelType="shield"
                    height="200px"
                    showControls={false}
                    showHotspots={false}
                    autoRotate
                    compact
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5 sm:col-span-7">
                  {/* Avg Trust Score with Cobalt-to-Cyan AI Trust Ring */}
                  <div className="col-span-2 flex items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-gradient-to-r from-blue-50/70 via-white to-cyan-50/70 p-3.5 dark:border-[#1E293B] dark:from-blue-500/10 dark:via-[#0F172A] dark:to-cyan-500/10">
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#2563EB] dark:text-[#22D3EE]">
                        AI Trust Index
                      </span>
                      <div className="mt-0.5 font-display text-2xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                        {stats.avgScore}%
                      </div>
                      <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                        Avg. score across scans
                      </span>
                    </div>
                    <svg viewBox="0 0 56 56" className="h-14 w-14 shrink-0 -rotate-90" aria-hidden="true">
                      <defs>
                        <linearGradient id="heroTrustRing" x1="0%" y1="0%" x2="100%" y2="0%">
                          <stop offset="0%" stopColor="#2563EB" />
                          <stop offset="100%" stopColor="#06B6D4" />
                        </linearGradient>
                      </defs>
                      <circle
                        cx="28"
                        cy="28"
                        r="22"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="6"
                        className="text-slate-200 dark:text-[#1E293B]"
                      />
                      <circle
                        cx="28"
                        cy="28"
                        r="22"
                        fill="none"
                        stroke="url(#heroTrustRing)"
                        strokeWidth="6"
                        strokeLinecap="round"
                        strokeDasharray={ringCircumference}
                        strokeDashoffset={ringOffset}
                      />
                    </svg>
                  </div>

                  <div className="rounded-2xl border border-[#E2E8F0] bg-slate-50/80 p-3 dark:border-[#1E293B] dark:bg-[#070B14]/70">
                    <span className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                      Verified Items
                    </span>
                    <div className="mt-0.5 font-display text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
                      {stats.verifiedCount}
                    </div>
                  </div>
                  <div className="rounded-2xl border border-[#E2E8F0] bg-slate-50/80 p-3 dark:border-[#1E293B] dark:bg-[#070B14]/70">
                    <span className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                      ELA &amp; Links
                    </span>
                    <div className="mt-0.5 font-display text-2xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      {stats.tamperChecks + stats.linkAudits}
                    </div>
                  </div>
                </div>
              </div>

              {/* Pre-Purchase Link Scanner Widget */}
              <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 dark:border-[#1E293B] dark:bg-[#070B14]/80">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="cobalt-icon-circle h-8 w-8 rounded-xl">
                      <ScanLine className="h-4 w-4" />
                    </div>
                    <div>
                      <h2 className="font-display text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        Pre-Purchase Link Scanner
                      </h2>
                      <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                        Paste any Amazon, Flipkart, Meesho, or Instagram store URL
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => applySample('safe')}
                      className="status-verified rounded-full border px-2.5 py-1 font-mono text-[10px] font-semibold transition hover:opacity-85"
                    >
                      Safe Demo
                    </button>
                    <button
                      type="button"
                      onClick={() => applySample('scam')}
                      className="status-high-risk rounded-full border px-2.5 py-1 font-mono text-[10px] font-semibold transition hover:opacity-85"
                    >
                      Scam Demo
                    </button>
                  </div>
                </div>

                <form onSubmit={handleScanSubmit} className="space-y-2.5">
                  <div className="relative">
                    <Link2 className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={url}
                      onChange={(e) => setUrl(e.target.value)}
                      placeholder="https://amazon.in/dp/... or instagram-store.xyz/..."
                      className="saas-input pl-10"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    <div className="relative">
                      <IndianRupee className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        type="number"
                        min={0}
                        value={listedPrice}
                        onChange={(e) => setListedPrice(e.target.value)}
                        placeholder="Listed price"
                        className="saas-input py-2 pl-8 text-xs"
                      />
                    </div>
                    <div className="relative">
                      <IndianRupee className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        type="number"
                        min={0}
                        value={mrpOverride}
                        onChange={(e) => setMrpOverride(e.target.value)}
                        placeholder="MRP (optional)"
                        className="saas-input py-2 pl-8 text-xs"
                      />
                    </div>
                    {products.length > 0 ? (
                      <select
                        value={selectedProductId}
                        onChange={(e) => handleProductPick(e.target.value)}
                        aria-label="Reference product MRP"
                        className="saas-input py-2 text-xs"
                      >
                        <option value="">Ref product…</option>
                        {products.map((product) => (
                          <option key={product.id} value={product.id}>
                            {product.modelName} (₹{product.mrpInr.toLocaleString('en-IN')})
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="text"
                        value={sellerName}
                        onChange={(e) => setSellerName(e.target.value)}
                        placeholder="Seller name"
                        className="saas-input py-2 text-xs"
                      />
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="inline-flex items-center gap-1.5 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                      <Globe className="h-3.5 w-3.5 text-[#2563EB] dark:text-[#22D3EE]" />
                      Checks domain, HTTPS &amp; MRP anomalies
                    </span>
                    <button
                      type="submit"
                      disabled={isScanning}
                      className="saas-btn-cobalt px-4 py-2 text-xs"
                    >
                      {isScanning ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          <span>Scanning…</span>
                        </>
                      ) : (
                        <>
                          <ScanLine className="h-3.5 w-3.5" />
                          <span>Scan Link Now</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>

                {/* Diagnostic Error */}
                {scanError && (
                  <div className="status-high-risk mt-3 rounded-xl border p-3 text-xs">
                    <div className="flex items-start gap-2">
                      <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#EF4444]" />
                      <div>
                        <p className="font-semibold">Link Scan Unavailable</p>
                        <p className="mt-0.5">{scanError.message}</p>
                      </div>
                    </div>
                  </div>
                )}

                {/* Instant Link Verdict Card */}
                {scanResult && verdictMeta && (
                  <div className={`mt-4 rounded-xl border p-4 ${verdictMeta.cardClass}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${verdictMeta.badgeClass}`}
                        >
                          <VerdictIcon className="h-3.5 w-3.5" />
                          {verdictMeta.label}
                        </span>
                        <span className="font-mono text-[11px] text-[#475569] dark:text-[#94A3B8]">
                          {scanResult.analysis.domain}
                        </span>
                        {scanResult.analysis.discountPercent !== null && (
                          <span className="rounded-full border border-[#E2E8F0] bg-white px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[#0F172A] dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#F8FAFC]">
                            {scanResult.analysis.discountPercent}% vs MRP
                          </span>
                        )}
                      </div>
                      <div className="text-right">
                        <span className="font-display text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                          {scanResult.analysis.trustScore}
                        </span>
                        <span className="text-xs text-[#64748B] dark:text-[#94A3B8]">/100</span>
                      </div>
                    </div>

                    <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-white/80 dark:bg-slate-800">
                      <div
                        className={`h-full rounded-full transition-all duration-700 ${verdictMeta.barClass}`}
                        style={{ width: `${scanResult.analysis.trustScore}%` }}
                      />
                    </div>

                    <ul className="mt-3 space-y-1 text-xs text-[#334155] dark:text-slate-200">
                      {scanResult.analysis.findings.slice(0, 4).map((finding, idx) => {
                        const isRedFlag = scanResult.analysis.redFlags.includes(finding);
                        return (
                          <li key={idx} className="flex items-start gap-2">
                            {isRedFlag ? (
                              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#EF4444]" />
                            ) : (
                              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#10B981]" />
                            )}
                            <span>{finding}</span>
                          </li>
                        );
                      })}
                    </ul>

                    <div className="mt-3 rounded-lg border border-[#E2E8F0] bg-white/95 p-2.5 dark:border-[#1E293B] dark:bg-[#0F172A]">
                      <div className="mb-1 flex items-center justify-between">
                        <span className="font-mono text-[10px] font-semibold uppercase text-[#2563EB] dark:text-[#22D3EE]">
                          AI Explanation
                        </span>
                        <div className="flex gap-1">
                          <button
                            type="button"
                            onClick={() => setExplainLang('en')}
                            className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold ${
                              explainLang === 'en'
                                ? 'bg-[#2563EB] text-white'
                                : 'text-[#64748B] hover:text-[#0F172A] dark:text-[#94A3B8]'
                            }`}
                          >
                            EN
                          </button>
                          <button
                            type="button"
                            onClick={() => setExplainLang('ta')}
                            className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold ${
                              explainLang === 'ta'
                                ? 'bg-[#2563EB] text-white'
                                : 'text-[#64748B] hover:text-[#0F172A] dark:text-[#94A3B8]'
                            }`}
                          >
                            TA
                          </button>
                        </div>
                      </div>
                      <p className="text-xs leading-relaxed text-[#475569] dark:text-[#94A3B8]">
                        {explainLang === 'en'
                          ? scanResult.report.aiExplanationEn
                          : scanResult.report.aiExplanationTa}
                      </p>
                    </div>

                    <div className="mt-3 flex items-center justify-between border-t border-slate-200/70 pt-2.5 text-xs dark:border-[#1E293B]">
                      <span className="font-mono text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                        Report: {scanResult.report.id.slice(0, 12)}…
                      </span>
                      <Link
                        to={`/report/${scanResult.report.id}`}
                        className="inline-flex items-center gap-1 font-semibold text-[#2563EB] hover:underline dark:text-[#22D3EE]"
                      >
                        <span>Open Full Report</span>
                        <ExternalLink className="h-3 w-3" />
                      </Link>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4-CARD FEATURE STRIP */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {FEATURE_STRIP.map(({ title, description, to, icon: Icon }) => (
          <Link
            key={title}
            to={to}
            className="saas-card group flex items-center gap-4 p-5 hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-[0_16px_40px_-14px_rgba(37,99,235,0.16)] dark:hover:border-blue-500/40"
          >
            <div className="cobalt-icon-circle h-12 w-12 transition-transform duration-200 group-hover:scale-105">
              <Icon className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-display text-[15px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                {title}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[#64748B] dark:text-[#94A3B8]">
                {description}
              </p>
            </div>
          </Link>
        ))}
      </section>

      {/* MISSION / VISION SECTION */}
      <section className="saas-card p-6 sm:p-10">
        <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-4">
            <span className="cobalt-pill">About TRUSTMARK AI</span>
            <h2 className="font-display text-3xl font-extrabold leading-tight tracking-tight text-[#0F172A] dark:text-[#F8FAFC] sm:text-4xl">
              Take Control of Your{' '}
              <span className="ai-gradient-text inline-block">Digital Trust</span>
            </h2>
            <p className="text-sm leading-relaxed text-[#475569] dark:text-[#94A3B8]">
              TRUSTMARK AI gives everyday shoppers, HR teams, and students clear, explainable
              evidence to spot counterfeits and forged documents in seconds.
            </p>
            <Link
              to="/reports"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#2563EB] hover:underline dark:text-[#22D3EE]"
            >
              <span>Browse Verification Reports</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="flex items-center justify-center lg:col-span-3">
            <div className="relative flex h-44 w-44 items-center justify-center rounded-full bg-gradient-to-br from-blue-100 to-cyan-50 shadow-inner dark:from-blue-500/20 dark:to-cyan-500/10">
              <div className="flex h-32 w-32 items-center justify-center rounded-full bg-gradient-to-br from-[#2563EB] to-[#06B6D4] shadow-glow-cobalt">
                <div className="flex h-20 w-20 items-center justify-center rounded-full bg-white shadow-sm dark:bg-[#0F172A]">
                  <ShieldCheck className="h-9 w-9 text-[#2563EB] dark:text-[#22D3EE]" />
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-4 lg:col-span-5">
            <div className="flex items-start gap-4 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-5 dark:border-[#1E293B] dark:bg-[#070B14]/70">
              <div className="cobalt-icon-circle h-11 w-11 rounded-xl">
                <Rocket className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-display text-base font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  Our Mission
                </h3>
                <p className="mt-1 text-sm leading-relaxed text-[#475569] dark:text-[#94A3B8]">
                  To make AI-powered counterfeit and document tamper detection simple,
                  explainable, and accessible to every buyer before they pay.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-4 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-5 dark:border-[#1E293B] dark:bg-[#070B14]/70">
              <div className="cobalt-icon-circle h-11 w-11 rounded-xl">
                <Binoculars className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-display text-base font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  Our Vision
                </h3>
                <p className="mt-1 text-sm leading-relaxed text-[#475569] dark:text-[#94A3B8]">
                  A digital marketplace where every genuine product and credential carries
                  verifiable, privacy-first cryptographic proof.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

export default Home;

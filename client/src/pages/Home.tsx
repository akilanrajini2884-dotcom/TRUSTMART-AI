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
  Sparkles,
  Stamp,
  TrendingUp,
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
        badgeClass: 'border-emerald-200 bg-[#ECFDF5] text-[#15803D]',
        cardClass: 'border-emerald-200 bg-[#F0FDF4]',
        barClass: 'bg-gradient-to-r from-[#16A34A] to-[#22C55E]',
      };
    case 'SUSPICIOUS':
      return {
        label: 'Suspicious',
        icon: AlertTriangle,
        badgeClass: 'border-amber-200 bg-[#FFFBEB] text-amber-800',
        cardClass: 'border-amber-200 bg-[#FFFBEB]/70',
        barClass: 'bg-gradient-to-r from-amber-500 to-yellow-400',
      };
    case 'HIGH_RISK':
    default:
      return {
        label: 'High Scam Risk',
        icon: ShieldAlert,
        badgeClass: 'border-red-200 bg-[#FEF2F2] text-red-700',
        cardClass: 'border-red-200 bg-[#FEF2F2]/80',
        barClass: 'bg-gradient-to-r from-red-600 to-rose-400',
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
    fetchProducts()
      .then((list) => {
        if (active) setProducts(list);
      })
      .catch(() => {});

    fetchReports()
      .then((reports) => {
        if (!active || reports.length === 0) return;
        const verifiedCount = reports.filter((r) => r.status === 'VERIFIED').length;
        const tamperChecks = reports.filter((r) => r.type === 'CERTIFICATE').length;
        const linkAudits = reports.filter((r) => r.type === 'LINK').length;
        const avgScore = Math.round(
          reports.reduce((acc, r) => acc + r.trustScore, 0) / reports.length,
        );
        setStats({ verifiedCount, tamperChecks, linkAudits, avgScore });
      })
      .catch(() => {});

    return () => {
      active = false;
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

  return (
    <div className="space-y-14 pb-10">
      {/* SPLIT HERO SECTION */}
      <section className="relative">
        {/* Delicate Organic Pastel Green Radial Blobs */}
        <div className="pointer-events-none absolute -right-12 -top-10 h-[380px] w-[380px] rounded-full bg-[#DCF5E4]/65 blur-3xl" />
        <div className="pointer-events-none absolute bottom-4 right-1/3 h-64 w-64 rounded-full bg-[#E6F7EC]/75 blur-3xl" />

        <div className="relative grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-10">
          {/* LEFT COLUMN: Clean Headline + CTAs + Trust Badges */}
          <div className="space-y-6 lg:col-span-5">
            <div className="mint-pill border border-[#CBEAD6]">
              <Sparkles className="h-3.5 w-3.5 text-[#16A34A]" />
              <span>AI-Powered Authenticity &amp; Digital Trust</span>
            </div>

            <div className="relative">
              <h1 className="font-display text-5xl font-extrabold leading-[1.06] tracking-tight text-[#0F172A] sm:text-6xl">
                Verify. Detect.{' '}
                <span className="relative inline-block text-[#16A34A]">
                  Trust.
                  {/* Subtle playful green accent sparks matching FinWise reference */}
                  <svg
                    viewBox="0 0 36 36"
                    className="absolute -right-9 -top-5 hidden h-9 w-9 text-[#4ADE80] sm:block"
                    fill="none"
                    aria-hidden="true"
                  >
                    <path d="M8 22L18 6" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" />
                    <path d="M14 26L30 16" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" />
                    <path d="M16 32L31 30" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
                  </svg>
                </span>
              </h1>
              <p className="mt-4 max-w-lg text-base leading-relaxed text-[#475569] sm:text-[17px]">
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
                <FileSearch className="h-4 w-4 text-[#16A34A]" />
                <span>Check Certificate</span>
              </Link>
            </div>

            {/* Trust Stats Badge Row */}
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <div className="flex -space-x-2.5">
                {[
                  { label: 'AP', bg: 'bg-[#16A34A] text-white' },
                  { label: 'NK', bg: 'bg-sky-600 text-white' },
                  { label: 'AW', bg: 'bg-slate-800 text-white' },
                  { label: 'TM', bg: 'bg-[#DCF5E4] text-[#15803D]' },
                ].map((av) => (
                  <span
                    key={av.label}
                    className={`flex h-9 w-9 items-center justify-center rounded-full border-2 border-white font-mono text-[10px] font-bold shadow-sm ${av.bg}`}
                  >
                    {av.label}
                  </span>
                ))}
              </div>
              <div className="text-xs text-[#475569]">
                <span className="font-semibold text-[#0F172A]">Multi-layer trust checks</span>{' '}
                for products, certificates &amp; links{' '}
                <span className="inline-block h-2 w-2 rounded-full bg-[#22C55E] align-middle" />
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN: Elevated White Floating Dashboard Card */}
          <div className="relative lg:col-span-7">
            {/* Floating Mini Icon Badge */}
            <div className="pointer-events-none absolute -right-3 -top-4 z-20 hidden h-12 w-12 items-center justify-center rounded-full border border-[#E2EFE7] bg-white text-[#16A34A] shadow-lg shadow-emerald-900/10 sm:flex">
              <TrendingUp className="h-5 w-5" />
            </div>

            <div className="saas-card-elevated relative overflow-hidden p-5 sm:p-6">
              {/* Mini Dashboard Top Chrome */}
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#16A34A] text-white">
                    <ShieldCheck className="h-4 w-4" />
                  </span>
                  <span className="font-display text-sm font-bold text-[#0F172A]">
                    Trust Dashboard &amp; Link Scanner
                  </span>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E6F7EC] px-2.5 py-1 font-mono text-[10px] font-semibold text-[#15803D]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#16A34A]" />
                  Live Engine Ready
                </span>
              </div>

              {/* Shield Preview + 4 Pastel Metric Mini-Cards */}
              <div className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-12">
                <div className="sm:col-span-5">
                  <Viewer3D
                    modelType="shield"
                    height="196px"
                    showControls={false}
                    showHotspots={false}
                    autoRotate
                    compact
                    className="rounded-2xl border-[#E2EFE7]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5 sm:col-span-7">
                  <div className="rounded-2xl border border-emerald-100 bg-[#ECFDF5] p-3">
                    <span className="text-[10px] font-semibold text-[#15803D]">
                      Verified Items
                    </span>
                    <div className="mt-1 font-display text-2xl font-extrabold text-[#0F172A]">
                      {stats.verifiedCount}
                    </div>
                    <span className="text-[10px] text-emerald-700">Registry matched</span>
                  </div>
                  <div className="rounded-2xl border border-sky-100 bg-[#EFF6FF] p-3">
                    <span className="text-[10px] font-semibold text-sky-700">
                      Tamper Checks
                    </span>
                    <div className="mt-1 font-display text-2xl font-extrabold text-[#0F172A]">
                      {stats.tamperChecks}
                    </div>
                    <span className="text-[10px] text-sky-700">ELA heatmaps</span>
                  </div>
                  <div className="rounded-2xl border border-violet-100 bg-[#F5F3FF] p-3">
                    <span className="text-[10px] font-semibold text-violet-700">
                      Link Audits
                    </span>
                    <div className="mt-1 font-display text-2xl font-extrabold text-[#0F172A]">
                      {stats.linkAudits}
                    </div>
                    <span className="text-[10px] text-violet-700">Scam screening</span>
                  </div>
                  <div className="rounded-2xl border border-amber-100 bg-[#FFFBEB] p-3">
                    <span className="text-[10px] font-semibold text-amber-700">
                      Avg. Trust Score
                    </span>
                    <div className="mt-1 font-display text-2xl font-extrabold text-[#0F172A]">
                      {stats.avgScore}%
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-amber-200/70">
                      <div
                        className="h-full rounded-full bg-[#16A34A]"
                        style={{ width: `${stats.avgScore}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Pre-Purchase Link Scanner Form */}
              <div className="rounded-2xl border border-[#E2EFE7] bg-[#F6FBF8] p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="mint-icon-circle h-8 w-8">
                      <ScanLine className="h-4 w-4" />
                    </div>
                    <div>
                      <h2 className="font-display text-sm font-bold text-[#0F172A]">
                        Pre-Purchase Link Scanner
                      </h2>
                      <p className="text-[11px] text-[#64748B]">
                        Paste any Amazon, Flipkart, Meesho, or Instagram store URL
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => applySample('safe')}
                      className="rounded-full border border-emerald-200 bg-[#ECFDF5] px-2.5 py-1 font-mono text-[10px] font-semibold text-[#15803D] transition hover:bg-[#DCF5E4]"
                    >
                      Safe Demo
                    </button>
                    <button
                      type="button"
                      onClick={() => applySample('scam')}
                      className="rounded-full border border-red-200 bg-[#FEF2F2] px-2.5 py-1 font-mono text-[10px] font-semibold text-red-700 transition hover:bg-red-100"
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
                    <span className="inline-flex items-center gap-1.5 text-[11px] text-[#64748B]">
                      <Globe className="h-3.5 w-3.5 text-[#16A34A]" />
                      Checks domain, HTTPS &amp; MRP anomalies
                    </span>
                    <button
                      type="submit"
                      disabled={isScanning}
                      className="saas-btn-primary px-4 py-2 text-xs"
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
                  <div className="mt-3 rounded-xl border border-red-200 bg-[#FEF2F2] p-3 text-xs text-red-800">
                    <div className="flex items-start gap-2">
                      <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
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
                        <span className="font-mono text-[11px] text-[#475569]">
                          {scanResult.analysis.domain}
                        </span>
                        {scanResult.analysis.discountPercent !== null && (
                          <span className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[#0F172A]">
                            {scanResult.analysis.discountPercent}% vs MRP
                          </span>
                        )}
                      </div>
                      <div className="text-right">
                        <span className="font-display text-xl font-extrabold text-[#0F172A]">
                          {scanResult.analysis.trustScore}
                        </span>
                        <span className="text-xs text-[#64748B]">/100</span>
                      </div>
                    </div>

                    <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-white/80">
                      <div
                        className={`h-full rounded-full transition-all duration-700 ${verdictMeta.barClass}`}
                        style={{ width: `${scanResult.analysis.trustScore}%` }}
                      />
                    </div>

                    <ul className="mt-3 space-y-1 text-xs text-[#334155]">
                      {scanResult.analysis.findings.slice(0, 4).map((finding, idx) => {
                        const isRedFlag = scanResult.analysis.redFlags.includes(finding);
                        return (
                          <li key={idx} className="flex items-start gap-2">
                            {isRedFlag ? (
                              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" />
                            ) : (
                              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#16A34A]" />
                            )}
                            <span>{finding}</span>
                          </li>
                        );
                      })}
                    </ul>

                    <div className="mt-3 rounded-lg border border-slate-200/80 bg-white/90 p-2.5">
                      <div className="mb-1 flex items-center justify-between">
                        <span className="font-mono text-[10px] font-semibold uppercase text-[#15803D]">
                          AI Explanation
                        </span>
                        <div className="flex gap-1">
                          <button
                            type="button"
                            onClick={() => setExplainLang('en')}
                            className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold ${
                              explainLang === 'en'
                                ? 'bg-[#E6F7EC] text-[#15803D]'
                                : 'text-[#64748B] hover:text-[#0F172A]'
                            }`}
                          >
                            EN
                          </button>
                          <button
                            type="button"
                            onClick={() => setExplainLang('ta')}
                            className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold ${
                              explainLang === 'ta'
                                ? 'bg-[#E6F7EC] text-[#15803D]'
                                : 'text-[#64748B] hover:text-[#0F172A]'
                            }`}
                          >
                            TA
                          </button>
                        </div>
                      </div>
                      <p className="text-xs leading-relaxed text-[#475569]">
                        {explainLang === 'en'
                          ? scanResult.report.aiExplanationEn
                          : scanResult.report.aiExplanationTa}
                      </p>
                    </div>

                    <div className="mt-3 flex items-center justify-between border-t border-slate-200/70 pt-2.5 text-xs">
                      <span className="font-mono text-[10px] text-[#64748B]">
                        Report: {scanResult.report.id.slice(0, 12)}…
                      </span>
                      <Link
                        to={`/report/${scanResult.report.id}`}
                        className="inline-flex items-center gap-1 font-semibold text-[#15803D] hover:underline"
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
            className="group flex items-center gap-4 rounded-2xl border border-[#E2EFE7] bg-[#F4F9F6] p-5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-[#B9E4C9] hover:bg-white hover:shadow-elevated"
          >
            <div className="mint-icon-circle h-12 w-12 transition-transform duration-200 group-hover:scale-105">
              <Icon className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-display text-[15px] font-bold text-[#0F172A]">
                {title}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[#64748B]">
                {description}
              </p>
            </div>
          </Link>
        ))}
      </section>

      {/* MISSION / VISION / ABOUT TRUSTMARK AI SECTION */}
      <section className="rounded-3xl border border-[#E2EFE7] bg-[#F6FBF8] p-6 sm:p-10">
        <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
          {/* Left Headline */}
          <div className="space-y-4 lg:col-span-4">
            <span className="mint-pill border border-[#CBEAD6]">About TRUSTMARK AI</span>
            <h2 className="font-display text-3xl font-extrabold leading-tight tracking-tight text-[#0F172A] sm:text-4xl">
              Take Control of Your{' '}
              <span className="relative inline-block text-[#16A34A]">
                Digital Trust
                <svg
                  viewBox="0 0 220 14"
                  className="mt-0.5 h-3 w-full text-[#86EFAC]"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="M3 10C62 3 158 3 217 10"
                    stroke="currentColor"
                    strokeWidth="4"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
            </h2>
            <p className="text-sm leading-relaxed text-[#475569]">
              TRUSTMARK AI gives everyday shoppers, HR teams, and students clear, explainable
              evidence to spot counterfeits and forged documents in seconds.
            </p>
            <Link
              to="/reports"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#15803D] hover:underline"
            >
              <span>Browse Verification Reports</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          {/* Center Soft Green Target / Trust Emblem */}
          <div className="flex items-center justify-center lg:col-span-3">
            <div className="relative flex h-48 w-48 items-center justify-center rounded-full bg-gradient-to-br from-[#DCF5E4] to-white shadow-inner">
              <div className="flex h-36 w-36 items-center justify-center rounded-full bg-gradient-to-br from-[#22C55E] to-[#16A34A] shadow-lg shadow-emerald-600/25">
                <div className="flex h-24 w-24 items-center justify-center rounded-full bg-white shadow-sm">
                  <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#16A34A] text-white shadow-md">
                    <ShieldCheck className="h-7 w-7" />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right Stacked Mission / Vision Cards */}
          <div className="space-y-4 lg:col-span-5">
            <div className="flex items-start gap-4 rounded-2xl border border-[#E2EFE7] bg-white p-5 shadow-sm">
              <div className="mint-icon-circle h-11 w-11">
                <Rocket className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-display text-base font-bold text-[#0F172A]">
                  Our Mission
                </h3>
                <p className="mt-1 text-sm leading-relaxed text-[#475569]">
                  To make AI-powered counterfeit and document tamper detection simple,
                  explainable, and accessible to every buyer before they pay.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-4 rounded-2xl border border-[#E2EFE7] bg-white p-5 shadow-sm">
              <div className="mint-icon-circle h-11 w-11">
                <Binoculars className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-display text-base font-bold text-[#0F172A]">
                  Our Vision
                </h3>
                <p className="mt-1 text-sm leading-relaxed text-[#475569]">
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

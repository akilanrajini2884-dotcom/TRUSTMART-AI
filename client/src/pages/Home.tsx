import { lazy, Suspense, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Box,
  Cpu,
  Database,
  FileCheck2,
  FileSearch,
  Gauge,
  QrCode,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Upload,
  Zap,
} from 'lucide-react';
import { TrustGauge } from '../components/TrustGauge';
import { useSettings } from '../context/SettingsContext';

// Lazy-load Three.js Viewer3D ONLY on desktop (>=768px) — zero WebGL/Three.js download on mobile!
const LazyViewer3D = lazy(() =>
  import('../components/Viewer3D').then((m) => ({ default: m.Viewer3D })),
);

/** Crisp zero-lag CSS/SVG 3D Electric Lime Shield graphic shown on mobile hero (<768px). */
function MobileHeroShield() {
  return (
    <div className="relative flex h-[240px] w-full items-center justify-center overflow-hidden rounded-[24px] bg-gradient-to-br from-[#F9FAFB] via-[#ECFCCB]/60 to-[#F1F5F9] dark:from-[#0B0F14] dark:via-[#131A22] dark:to-[#0B0F14]">
      <div className="absolute h-44 w-44 animate-[spin_18s_linear_infinite] rounded-full border-2 border-dashed border-[#A3E635]/60" />
      <div className="absolute h-40 w-40 rounded-full bg-[radial-gradient(circle,rgba(190,242,100,0.45),transparent_70%)] dark:bg-[radial-gradient(circle,rgba(163,230,53,0.28),transparent_70%)]" />
      <svg
        width="124"
        height="124"
        viewBox="0 0 120 120"
        fill="none"
        className="relative drop-shadow-[0_16px_28px_rgba(132,204,22,0.45)] transition-transform duration-500"
        aria-label="TRUSTMARK AI 3D Shield"
      >
        <path
          d="M60 8L104 32V74C104 92 84 106 60 114C36 106 16 92 16 74V32L60 8Z"
          fill="#1E293B"
        />
        <path
          d="M60 16L96 36V71C96 86 79 98 60 105C41 98 24 86 24 71V36L60 16Z"
          fill="url(#limeShieldGrad)"
        />
        <path
          d="M42 61L54 73L80 46"
          stroke="#111827"
          strokeWidth="8.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <defs>
          <linearGradient id="limeShieldGrad" x1="24" y1="16" x2="96" y2="105" gradientUnits="userSpaceOnUse">
            <stop stopColor="#D9F99D" />
            <stop offset="0.55" stopColor="#A3E635" />
            <stop offset="1" stopColor="#84CC16" />
          </linearGradient>
        </defs>
      </svg>
      <span className="absolute bottom-3 rounded-full border border-[#D9F99D] bg-white/95 px-3 py-1 font-mono text-[10px] font-bold text-[#111827] shadow-sm dark:border-[#A3E635]/30 dark:bg-[#131A22] dark:text-[#BEF264]">
        3D Studio Ready · Tap Product
      </span>
    </div>
  );
}
import {
  extractApiError,
  fetchStats,
  verifyWebsiteLink,
  type DashboardStats,
  type VerifyWebsiteLinkResponse,
} from '../services/api';

const WORKFLOW_STEPS = [
  { step: '01', title: 'Upload', desc: 'Photo, 3D CAD, PDF, or QR', icon: Upload },
  { step: '02', title: 'Data Prep', desc: 'Normalize & Privacy Shield', icon: RefreshCw },
  { step: '03', title: 'AI Analysis', desc: 'MobileNet, ELA & OCR', icon: Cpu },
  { step: '04', title: 'DB Lookup', desc: 'Indexed registry match', icon: Database },
  { step: '05', title: 'Risk Score', desc: 'Weighted 0–100% verdict', icon: Sparkles },
  { step: '06', title: 'Report & QR', desc: 'PDF audit & Passport', icon: FileCheck2 },
] as const;

const FEATURE_CARDS = [
  {
    title: '3D Product Verification',
    desc: 'MobileNet v2 identifies real products & 3D snapshots with mismatch detection.',
    to: '/verify/product',
    icon: Box,
  },
  {
    title: 'Certificate Forensics',
    desc: 'Strict gatekeeper, Tesseract OCR & 8×8 ELA heatmaps detect edited credentials.',
    to: '/verify/certificate',
    icon: FileSearch,
  },
  {
    title: 'QR / Serial / Links',
    desc: 'Flipkart, Amazon, Luhn IMEI, GS1 India EAN-13, UPI QR & Certificate IDs.',
    to: '/verify/qr',
    icon: QrCode,
  },
  {
    title: 'Tampering Heatmaps',
    desc: 'JET-colormap compression diffs highlight pasted signatures and altered text.',
    to: '/verify/certificate',
    icon: Sparkles,
  },
  {
    title: 'Trust Score Analysis',
    desc: 'Decisive 4-state badges: Verified, Suspicious, High Risk, or N/A.',
    to: '/reports',
    icon: Gauge,
  },
  {
    title: 'Digital Passports',
    desc: 'Tamper-proof SHA-256 verification cards with shareable QR resale proof.',
    to: '/passport/latest',
    icon: FileCheck2,
  },
] as const;

export function Home() {
  const { settings } = useSettings();
  const [stats, setStats] = useState<DashboardStats>({
    totalScans: 0,
    verifiedCount: 0,
    suspiciousCount: 0,
    highRiskCount: 0,
    unableToVerifyCount: 0,
    tamperChecks: 0,
    avgTrustScore: 0,
    totalProducts: 0,
    totalCertificates: 0,
    totalPassports: 0,
  });
  const [url, setUrl] = useState('');
  const [listedPrice, setListedPrice] = useState('');
  const [mrp, setMrp] = useState('');
  const [scanningLink, setScanningLink] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [linkResult, setLinkResult] = useState<VerifyWebsiteLinkResponse | null>(null);

  const [isDesktop, setIsDesktop] = useState<boolean>(() => {
    try {
      return (
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(min-width: 768px)').matches
      );
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    try {
      const mq = window.matchMedia('(min-width: 768px)');
      const onChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
      mq.addEventListener?.('change', onChange);
      return () => mq.removeEventListener?.('change', onChange);
    } catch {
      return undefined;
    }
  }, []);

  useEffect(() => {
    let active = true;
    const load = () => {
      fetchStats()
        .then((data) => {
          if (active) setStats(data);
        })
        .catch(() => {});
    };
    load();
    window.addEventListener('trustmark-db-updated', load);
    return () => {
      active = false;
      window.removeEventListener('trustmark-db-updated', load);
    };
  }, []);

  const handleLinkScan = async (e: React.FormEvent) => {
    e.preventDefault();
    setLinkError(null);
    setLinkResult(null);
    setScanningLink(true);
    try {
      const res = await verifyWebsiteLink({
        url: url.trim(),
        listedPrice: listedPrice.trim() ? Number(listedPrice) : undefined,
        mrp: mrp.trim() ? Number(mrp) : undefined,
      });
      setLinkResult(res);
      window.dispatchEvent(new CustomEvent('trustmark-db-updated'));
    } catch (err) {
      setLinkError(extractApiError(err).message);
    } finally {
      setScanningLink(false);
    }
  };

  return (
    <div className="space-y-10 pb-10">
      {/* 3DVERSE PEARL WHITE & ELECTRIC LIME HERO */}
      <section className="relative overflow-hidden rounded-[32px] border border-slate-200/70 bg-white/95 p-6 shadow-[0_14px_40px_-16px_rgba(15,23,42,0.08)] md:bg-white/90 md:backdrop-blur-xl dark:border-slate-800 dark:bg-[#131A22] sm:p-10 lg:p-12">
        {/* Ambient Electric Lime Glow Orbs (Desktop only for 60fps mobile) */}
        <div className="pointer-events-none absolute -right-16 -top-16 hidden h-72 w-72 rounded-full bg-[#BEF264]/45 blur-3xl dark:bg-[#A3E635]/15 md:block" />
        <div className="pointer-events-none absolute left-1/3 top-1/2 hidden h-56 w-56 rounded-full bg-[#ECFCCB]/70 blur-3xl dark:bg-[#84CC16]/10 md:block" />

        {/* Architectural Bottom-Left Deep Charcoal & Electric Lime Wave Ribbon */}
        <svg
          viewBox="0 0 420 150"
          className="pointer-events-none absolute -bottom-1 -left-1 hidden h-28 w-72 sm:block"
          fill="none"
          aria-hidden="true"
        >
          <path d="M0 40C90 35 160 110 290 150H0V40Z" fill="#1E293B" className="dark:fill-[#0B0F14]" />
          <path d="M120 150C210 118 280 96 420 150H120Z" fill="#A3E635" fillOpacity="0.88" />
          <path d="M0 10C75 18 135 65 205 110L165 125C95 82 55 58 0 46V10Z" fill="#BEF264" fillOpacity="0.65" />
        </svg>

        <div className="relative grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
          {/* Left Hero Copy */}
          <div className="space-y-5 lg:col-span-6">
            <span className="lime-pill">
              <Zap className="h-3.5 w-3.5 text-[#65A30D] dark:text-[#BEF264]" />
              <span>Verify • Detect • Trust</span>
            </span>

            <h1 className="font-display text-4xl font-extrabold leading-[1.06] tracking-tight text-[#1E293B] dark:text-[#F8FAFC] sm:text-5xl lg:text-[54px]">
              Verify Authenticity.{' '}
              <span className="block text-[#84CC16] dark:text-[#A3E635]">Digital Trust</span>
            </h1>

            <p className="max-w-xl text-sm leading-relaxed text-[#475569] dark:text-slate-300 sm:text-base">
              Inspect 3D products with real MobileNet AI, catch edited certificates via 8×8 ELA
              heatmaps &amp; OCR, and validate Flipkart/Amazon links, IMEIs, and GS1 barcodes instantly.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link to="/verify/product" className="saas-btn-lime px-6 py-3">
                <span>Start Verification</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link to="/verify/certificate" className="saas-btn-secondary px-6 py-3">
                <FileSearch className="h-4 w-4" />
                <span>Check Certificate</span>
              </Link>
            </div>

            {/* Compact Live KPI Row */}
            <div className="grid grid-cols-3 gap-2.5 pt-2 sm:max-w-md">
              {[
                { label: 'Verified', value: stats.verifiedCount, icon: ShieldCheck, accent: 'text-emerald-600 dark:text-emerald-400' },
                { label: 'Blocked', value: stats.highRiskCount, icon: ShieldAlert, accent: 'text-rose-600 dark:text-rose-400' },
                { label: 'Avg Trust', value: `${stats.avgTrustScore}%`, icon: Gauge, accent: 'text-[#65A30D] dark:text-[#A3E635]' },
              ].map((kpi) => (
                <div
                  key={kpi.label}
                  className="rounded-2xl border border-slate-200/70 bg-white/85 px-3 py-2.5 shadow-sm dark:border-slate-800 dark:bg-[#0B0F14]/80"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] font-bold uppercase text-[#64748B] dark:text-slate-400">
                      {kpi.label}
                    </span>
                    <kpi.icon className={`h-3.5 w-3.5 ${kpi.accent}`} />
                  </div>
                  <div className="mt-1 font-display text-xl font-extrabold text-[#1E293B] dark:text-[#F8FAFC]">
                    {kpi.value}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Right Hero Stage: Lightweight CSS/SVG Shield on mobile (<768px), lazy Three.js on desktop */}
          <div className="relative lg:col-span-6">
            <div className="pointer-events-none absolute inset-4 hidden rounded-full border-2 border-[#A3E635]/55 blur-[0.5px] dark:border-[#A3E635]/40 md:block" />
            <div className="relative overflow-hidden rounded-[28px] border border-slate-200/80 bg-gradient-to-br from-[#F8FAFC] to-[#F1F5F9] p-2 shadow-[0_16px_40px_-18px_rgba(132,204,22,0.3)] dark:border-slate-800 dark:from-[#0B0F14] dark:to-[#131A22]">
              {isDesktop ? (
                <Suspense fallback={<MobileHeroShield />}>
                  <LazyViewer3D
                    modelType="shield"
                    height="310px"
                    compact
                    showHotspots={false}
                    showControls={false}
                    title="TRUSTMARK 3D Trust Shield"
                  />
                </Suspense>
              ) : (
                <MobileHeroShield />
              )}
            </div>
          </div>
        </div>
      </section>

      {/* FLOATING 3DVERSE FEATURE CARDS ROW */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {FEATURE_CARDS.map(({ title, desc, to, icon: Icon }) => (
          <Link
            key={title}
            to={to}
            className="saas-card group flex items-center justify-between gap-4 p-5 hover:-translate-y-0.5 hover:border-[#BEF264] hover:shadow-[0_18px_40px_-16px_rgba(132,204,22,0.28)] dark:hover:border-[#A3E635]/50"
          >
            <div className="flex items-start gap-3.5">
              <div className="lime-squircle h-12 w-12">
                <Icon className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h2 className="font-display text-sm font-bold text-[#1E293B] dark:text-[#F8FAFC] sm:text-base">
                  {title}
                </h2>
                <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#64748B] dark:text-slate-400">
                  {desc}
                </p>
              </div>
            </div>
            <span className="lime-arrow-btn">
              <ArrowRight className="h-4 w-4" />
            </span>
          </Link>
        ))}
      </section>

      {/* EMBEDDED PRE-PURCHASE WEBSITE LINK & PRICE SCANNER */}
      <section className="saas-card space-y-5 p-6 sm:p-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <span className="lime-pill py-1 font-mono text-[10px] uppercase tracking-wider">
              URL + Price Auditor
            </span>
            <h2 className="mt-2 font-display text-2xl font-extrabold tracking-tight text-[#1E293B] dark:text-[#F8FAFC]">
              Pre-Purchase Website Link Scanner
            </h2>
          </div>
          <div className="flex flex-wrap gap-1.5 text-[10px] font-semibold">
            {[
              { label: 'Official Amazon', u: 'https://www.amazon.in/dp/B0CHWRXH8B', lp: '21900', m: '24900' },
              { label: 'Scam .xyz', u: 'http://amazon-airpods-loot.xyz/buy', lp: '999', m: '24900' },
              { label: 'Instagram Seller', u: 'https://instagram.com/sneaker-hub-99', lp: '1499', m: '9999' },
              { label: 'Unknown Store', u: 'https://unknownshop.com/product/watch', lp: '', m: '' },
            ].map((sample) => (
              <button
                key={sample.label}
                type="button"
                onClick={() => {
                  setUrl(sample.u);
                  setListedPrice(sample.lp);
                  setMrp(sample.m);
                  setLinkError(null);
                  setLinkResult(null);
                }}
                className="rounded-full border border-slate-200 bg-[#F9FAFB] px-3 py-1 text-[#475569] transition hover:border-[#A3E635] hover:bg-[#ECFCCB] hover:text-[#111827] dark:border-slate-700 dark:bg-[#0B0F14] dark:text-slate-300 dark:hover:border-[#A3E635] dark:hover:text-[#BEF264]"
              >
                {sample.label}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={(e) => void handleLinkScan(e)} className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <input
            type="text"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="Paste shopping URL (e.g., https://www.amazon.in/dp/B0CHWRXH8B)"
            className="saas-input text-xs md:col-span-6"
          />
          <input
            type="number"
            min="0"
            value={listedPrice}
            onChange={(e) => setListedPrice(e.target.value)}
            placeholder="Listed Price (₹)"
            className="saas-input text-xs md:col-span-2"
          />
          <input
            type="number"
            min="0"
            value={mrp}
            onChange={(e) => setMrp(e.target.value)}
            placeholder="MRP (₹)"
            className="saas-input text-xs md:col-span-2"
          />
          <button type="submit" disabled={scanningLink} className="saas-btn-lime py-2.5 text-xs md:col-span-2">
            {scanningLink ? 'Auditing…' : 'Scan Link'}
          </button>
        </form>

        {linkError && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
            {linkError}
          </div>
        )}

        {linkResult && (
          <div className="grid grid-cols-1 items-center gap-5 rounded-[22px] border border-slate-200/80 bg-[#F9FAFB] p-5 dark:border-slate-800 dark:bg-[#0B0F14] md:grid-cols-12">
            <div className="flex justify-center md:col-span-3">
              <TrustGauge score={linkResult.report.trustScore} status={linkResult.report.status} size={150} subtitle="URL Score" />
            </div>
            <div className="space-y-2 md:col-span-9">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-base font-bold text-[#1E293B] dark:text-[#F8FAFC]">
                  {linkResult.audit.hostname}
                </h3>
                <Link
                  to={`/report/${linkResult.report.id}`}
                  className="text-xs font-bold text-[#65A30D] hover:underline dark:text-[#A3E635]"
                >
                  Open Full Report →
                </Link>
              </div>
              <p className="text-xs text-[#475569] dark:text-slate-300">
                {settings.defaultLanguage === 'ta'
                  ? linkResult.report.explanationTa
                  : linkResult.report.explanationEn}
              </p>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {linkResult.audit.rules.map((r, i) => (
                  <span
                    key={i}
                    className={[
                      'rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-bold',
                      r.rule === 'Baseline Unknown Domain Score'
                        ? 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                        : r.impact > 0
                          ? 'status-verified'
                          : r.impact <= -24
                            ? 'status-high-risk'
                            : 'status-suspicious',
                    ].join(' ')}
                  >
                    {r.rule}: {r.impact > 0 ? `+${r.impact}` : r.impact}
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* 6-STEP SYSTEM WORKFLOW STRIP */}
      <section className="space-y-4">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#65A30D] dark:text-[#A3E635]">
              Parallel Verification Pipeline
            </span>
            <h2 className="mt-1 font-display text-2xl font-extrabold tracking-tight text-[#1E293B] dark:text-[#F8FAFC]">
              6-Step Verification Workflow
            </h2>
          </div>
          <span className="text-xs text-[#64748B] dark:text-slate-400">
            {stats.totalProducts} trusted products · {stats.totalCertificates} certificates · {stats.totalPassports} passports
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {WORKFLOW_STEPS.map(({ step, title, desc, icon: Icon }) => (
            <div key={step} className="saas-card group flex flex-col gap-2 p-4 hover:border-[#BEF264]">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] font-bold text-[#65A30D] dark:text-[#A3E635]">
                  STEP {step}
                </span>
                <span className="lime-squircle h-8 w-8 rounded-xl">
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <div className="text-sm font-bold text-[#1E293B] dark:text-[#F8FAFC]">{title}</div>
              <p className="text-[11px] leading-snug text-[#64748B] dark:text-slate-400">{desc}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

export default Home;

import { useEffect, useState } from 'react';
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
import {
  extractApiError,
  fetchStats,
  verifyWebsiteLink,
  type DashboardStats,
  type VerifyWebsiteLinkResponse,
} from '../services/api';
import { TrustGauge } from '../components/TrustGauge';
import { useSettings } from '../context/SettingsContext';

const WORKFLOW_STEPS = [
  { step: '01', title: 'Upload', desc: 'Photo, PDF, or QR/Serial ID', icon: Upload },
  { step: '02', title: 'Data Processing', desc: 'Format normalize & Privacy Shield', icon: RefreshCw },
  { step: '03', title: 'AI Analysis', desc: 'OpenCV ORB, ELA & OCR', icon: Cpu },
  { step: '04', title: 'Database Check', desc: 'Catalog & issuer registry lookup', icon: Database },
  { step: '05', title: 'Risk Analysis', desc: 'Weighted 0–100% Trust Score', icon: Sparkles },
  { step: '06', title: 'Report & Passport', desc: 'PDF audit & QR proof minted', icon: FileCheck2 },
] as const;

const FEATURE_CARDS = [
  {
    title: 'Product Verification',
    desc: 'OpenCV sharpness, ORB keypoint density, color histogram uniformity, and serial prefix matching.',
    to: '/verify/product',
    cta: 'Check Product',
    icon: Box,
  },
  {
    title: 'Certificate Verification',
    desc: 'Validate academic & internship credentials with SHA-256 registry matching and Auto-PII Privacy Shield.',
    to: '/verify/certificate',
    cta: 'Verify Certificate',
    icon: FileSearch,
  },
  {
    title: 'Tampering Detection',
    desc: 'Error Level Analysis (ELA) JET heatmap highlights spliced text, logos, Canva/Photoshop edits & seals.',
    to: '/verify/certificate',
    cta: 'Inspect ELA Heatmap',
    icon: Sparkles,
  },
  {
    title: 'QR / Serial Validation',
    desc: 'Instant manual or camera QR lookup flagging REVOKED, EXPIRED, or spoofed counterfeit serials.',
    to: '/verify/qr',
    cta: 'Scan QR / Serial',
    icon: QrCode,
  },
  {
    title: 'Trust Score Analysis',
    desc: 'Clear 4-state verdict: Verified (80–100%), Suspicious (50–79%), High Risk (0–49%), or Unable to Verify.',
    to: '/reports',
    cta: 'View Scores',
    icon: Gauge,
  },
  {
    title: 'Detailed Report & Passport',
    desc: 'Downloadable PDF audit reports, bilingual English / Tanglish summaries & QR Digital Trust Passports.',
    to: '/report/latest',
    cta: 'Open Latest Report',
    icon: FileCheck2,
  },
] as const;

export function Home() {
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
  const { settings } = useSettings();
  const [url, setUrl] = useState('');
  const [listedPrice, setListedPrice] = useState('');
  const [mrp, setMrp] = useState('');
  const [scanningLink, setScanningLink] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [linkResult, setLinkResult] = useState<VerifyWebsiteLinkResponse | null>(null);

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
    <div className="space-y-12 pb-10">
      {/* HERO SECTION */}
      <section className="relative overflow-hidden rounded-[2rem] border border-[#E2E8F0] bg-white p-6 shadow-[0_20px_50px_-20px_rgba(37,99,235,0.12)] dark:border-[#1E293B] dark:bg-[#0F172A] sm:p-10 lg:p-12">
        <div className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full bg-[#DBEAFE]/80 blur-3xl dark:bg-[#2563EB]/20" />
        <div className="pointer-events-none absolute -bottom-20 left-1/4 h-64 w-64 rounded-full bg-[#CFFAFE]/70 blur-3xl dark:bg-[#06B6D4]/15" />

        <div className="relative grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-7">
            <div className="flex flex-wrap items-center gap-2">
              <span className="cobalt-pill">
                <Zap className="h-3.5 w-3.5 text-[#2563EB] dark:text-[#22D3EE]" />
                <span>AI-Powered Digital Trust Platform</span>
              </span>
            </div>

            <h1 className="font-display text-4xl font-extrabold leading-[1.06] tracking-tight text-[#0F172A] dark:text-[#F8FAFC] sm:text-5xl lg:text-[54px]">
              Verify Authenticity. Detect Fraud.{' '}
              <span className="ai-gradient-text">Build Digital Trust.</span>
            </h1>

            <p className="max-w-2xl text-sm leading-relaxed text-[#475569] dark:text-[#94A3B8] sm:text-base">
              Inspect genuine products with OpenCV Computer Vision, expose tampered certificates via
              Error Level Analysis (ELA) heatmaps, and validate QR or serial identifiers against a
              cryptographic Prisma registry in real time.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link to="/verify/product" className="saas-btn-cobalt px-6 py-3">
                <Box className="h-4 w-4" />
                <span>Product Check</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link to="/verify/certificate" className="saas-btn-primary px-6 py-3">
                <FileSearch className="h-4 w-4" />
                <span>Certificate Check</span>
              </Link>
              <Link to="/verify/qr" className="saas-btn-secondary px-5 py-3">
                <QrCode className="h-4 w-4 text-[#2563EB] dark:text-[#22D3EE]" />
                <span>QR / Serial Validator</span>
              </Link>
            </div>
          </div>

          {/* Right Live KPI Panel */}
          <div className="grid grid-cols-2 gap-3 lg:col-span-5">
            <div className="rounded-3xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-500/30 dark:bg-emerald-500/10">
              <div className="flex items-center justify-between">
                <ShieldCheck className="h-5 w-5 text-[#10B981]" />
                <span className="font-mono text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-300">
                  Verified
                </span>
              </div>
              <div className="mt-3 font-display text-3xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {stats.verifiedCount}
              </div>
              <p className="mt-0.5 text-[11px] text-[#475569] dark:text-[#94A3B8]">
                Authentic checks passed
              </p>
            </div>

            <div className="rounded-3xl border border-blue-200 bg-blue-50/70 p-4 dark:border-blue-500/30 dark:bg-blue-500/10">
              <div className="flex items-center justify-between">
                <FileSearch className="h-5 w-5 text-[#2563EB] dark:text-[#60A5FA]" />
                <span className="font-mono text-[10px] font-bold uppercase text-[#1D4ED8] dark:text-[#60A5FA]">
                  Tamper
                </span>
              </div>
              <div className="mt-3 font-display text-3xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {stats.tamperChecks}
              </div>
              <p className="mt-0.5 text-[11px] text-[#475569] dark:text-[#94A3B8]">
                ELA forensic audits
              </p>
            </div>

            <div className="rounded-3xl border border-rose-200 bg-rose-50/70 p-4 dark:border-rose-500/30 dark:bg-rose-500/10">
              <div className="flex items-center justify-between">
                <ShieldAlert className="h-5 w-5 text-[#EF4444]" />
                <span className="font-mono text-[10px] font-bold uppercase text-rose-700 dark:text-rose-300">
                  Blocked
                </span>
              </div>
              <div className="mt-3 font-display text-3xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {stats.highRiskCount}
              </div>
              <p className="mt-0.5 text-[11px] text-[#475569] dark:text-[#94A3B8]">
                High-risk / fake flags
              </p>
            </div>

            <div className="rounded-3xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 dark:border-[#1E293B] dark:bg-[#070B14]">
              <div className="flex items-center justify-between">
                <Gauge className="h-5 w-5 text-[#06B6D4]" />
                <span className="font-mono text-[10px] font-bold uppercase text-[#64748B] dark:text-[#94A3B8]">
                  Avg Trust
                </span>
              </div>
              <div className="mt-3 font-display text-3xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {stats.avgTrustScore}%
              </div>
              <p className="mt-0.5 text-[11px] text-[#475569] dark:text-[#94A3B8]">
                Across {stats.totalScans} total scans
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* PRE-PURCHASE WEBSITE LINK & PRICE SCANNER */}
      <section className="saas-card space-y-5 p-6 sm:p-8">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#2563EB] dark:text-[#60A5FA]">
              Deterministic URL + Price Auditor
            </span>
            <h2 className="mt-1 font-display text-2xl font-extrabold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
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
                className="rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-[#475569] transition hover:border-[#2563EB] hover:text-[#1D4ED8] dark:border-[#1E293B] dark:bg-[#070B14] dark:text-[#94A3B8]"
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
          <button
            type="submit"
            disabled={scanningLink}
            className="saas-btn-cobalt py-2.5 text-xs md:col-span-2"
          >
            {scanningLink ? 'Auditing…' : 'Scan Link'}
          </button>
        </form>

        {linkError && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
            {linkError}
          </div>
        )}

        {linkResult && (
          <div className="grid grid-cols-1 items-center gap-5 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-5 dark:border-[#1E293B] dark:bg-[#070B14] md:grid-cols-12">
            <div className="flex justify-center md:col-span-3">
              <TrustGauge
                score={linkResult.report.trustScore}
                status={linkResult.report.status}
                size={150}
                subtitle="URL Score"
              />
            </div>
            <div className="space-y-2 md:col-span-9">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-base font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {linkResult.audit.hostname}
                </h3>
                <Link
                  to={`/report/${linkResult.report.id}`}
                  className="text-xs font-bold text-[#2563EB] hover:underline dark:text-[#22D3EE]"
                >
                  Open Full Report →
                </Link>
              </div>
              <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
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

      {/* INTERACTIVE 6-STEP SYSTEM WORKFLOW */}
      <section className="space-y-4">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#2563EB] dark:text-[#60A5FA]">
              Real-Time Socket.io Pipeline
            </span>
            <h2 className="mt-1 font-display text-2xl font-extrabold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
              6-Step Verification Workflow
            </h2>
          </div>
          <span className="text-xs text-[#64748B] dark:text-[#94A3B8]">
            {stats.totalProducts} trusted products · {stats.totalCertificates} issued certificates ·{' '}
            {stats.totalPassports} passports minted
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {WORKFLOW_STEPS.map(({ step, title, desc, icon: Icon }) => (
            <div key={step} className="saas-card group flex flex-col gap-2 p-4 hover:border-[#2563EB]/40">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] font-bold text-[#2563EB] dark:text-[#22D3EE]">
                  STEP {step}
                </span>
                <span className="cobalt-icon-circle h-8 w-8 rounded-xl">
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <div className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">{title}</div>
              <p className="text-[11px] leading-snug text-[#64748B] dark:text-[#94A3B8]">{desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 6 SPECIAL FEATURE BENTO CARDS */}
      <section className="space-y-4">
        <div>
          <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#2563EB] dark:text-[#60A5FA]">
            Platform Capabilities
          </span>
          <h2 className="mt-1 font-display text-2xl font-extrabold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
            Six Layers of Digital Trust
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURE_CARDS.map(({ title, desc, to, cta, icon: Icon }) => (
            <Link
              key={title}
              to={to}
              className="saas-card group flex flex-col justify-between p-6 hover:-translate-y-0.5 hover:border-[#2563EB]/45 hover:shadow-[0_18px_40px_-18px_rgba(37,99,235,0.22)]"
            >
              <div>
                <div className="cobalt-icon-circle h-12 w-12">
                  <Icon className="h-6 w-6" />
                </div>
                <h3 className="mt-4 font-display text-lg font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {title}
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-[#475569] dark:text-[#94A3B8]">
                  {desc}
                </p>
              </div>
              <div className="mt-5 inline-flex items-center gap-1.5 text-xs font-bold text-[#2563EB] dark:text-[#22D3EE]">
                <span>{cta}</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
              </div>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}

export default Home;

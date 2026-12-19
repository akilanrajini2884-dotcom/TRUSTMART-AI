import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { QRCodeCanvas } from 'qrcode.react';
import {
  BadgeCheck,
  Box,
  Calendar,
  Check,
  Copy,
  ExternalLink,
  Hash,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import { Viewer3D, type ViewerModelType } from '../components/Viewer3D';
import {
  extractApiError,
  fetchPassportByHash,
  type ApiDiagnosticError,
  type DigitalPassportRecord,
} from '../services/api';

function inferModelType(passport: DigitalPassportRecord): ViewerModelType {
  const metaType = passport.verificationLog?.metadataJson?.modelType;
  if (typeof metaType === 'string') {
    const key = metaType.toLowerCase();
    if (key.includes('sneak') || key.includes('shoe') || key.includes('af1')) return 'sneaker';
    if (key.includes('watch') || key.includes('ultra')) return 'smartwatch';
    if (key.includes('airpod')) return 'airpods';
  }
  const name = passport.productName.toLowerCase();
  if (name.includes('nike') || name.includes('air force') || name.includes('sneaker')) return 'sneaker';
  if (name.includes('watch') || name.includes('ultra')) return 'smartwatch';
  if (name.includes('airpod')) return 'airpods';
  return 'shield';
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleString('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  } catch {
    return iso;
  }
}

export function PassportPage() {
  const { hash } = useParams<{ hash: string }>();
  const [passport, setPassport] = useState<DigitalPassportRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiDiagnosticError | null>(null);
  const [copiedHash, setCopiedHash] = useState(false);
  const [show3dModal, setShow3dModal] = useState(false);

  useEffect(() => {
    if (!hash) {
      setError({ message: 'No passport hash provided.' });
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);
    setError(null);

    fetchPassportByHash(hash)
      .then((res) => {
        if (active) setPassport(res.passport);
      })
      .catch((err) => {
        if (active) setError(extractApiError(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [hash]);

  const handleCopyHash = async () => {
    if (!passport) return;
    try {
      await navigator.clipboard.writeText(passport.passportHash);
      setCopiedHash(true);
      setTimeout(() => setCopiedHash(false), 1800);
    } catch {
      setCopiedHash(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[420px] flex-col items-center justify-center gap-3 text-[#64748B] dark:text-[#94A3B8]">
        <Loader2 className="h-8 w-8 animate-spin text-[#2563EB] dark:text-[#22D3EE]" />
        <p className="font-mono text-xs">Verifying Digital Product Passport hash…</p>
      </div>
    );
  }

  if (error || !passport) {
    return (
      <section className="mx-auto max-w-md py-10">
        <div className="saas-card border-rose-200 p-8 text-center dark:border-rose-500/30">
          <ShieldAlert className="mx-auto mb-3 h-10 w-10 text-[#EF4444]" />
          <h1 className="font-display text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            Passport Not Found
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-[#475569] dark:text-[#94A3B8]">
            {error?.message ?? 'No active Digital Product Passport matched this cryptographic hash.'}
          </p>
          <p className="mt-3 break-all rounded-xl border border-[#E2E8F0] bg-slate-50 p-2 font-mono text-[10px] text-[#64748B] dark:border-[#1E293B] dark:bg-[#070B14] dark:text-[#94A3B8]">
            {hash}
          </p>
          <Link to="/" className="saas-btn-primary mt-6 px-5 py-2 text-xs">
            Go to TRUSTMARK AI Scanner
          </Link>
        </div>
      </section>
    );
  }

  const modelType = inferModelType(passport);
  const shareUrl = `${window.location.origin}/passport/${passport.passportHash}`;
  const trustScore = passport.verificationLog?.trustScore ?? null;
  const verifiedAt = passport.verificationLog?.createdAt ?? passport.issuedAt;
  const isSample = passport.verificationLog?.metadataJson?.isSample === true;

  return (
    <div className="mx-auto max-w-lg py-4 sm:py-8">
      {/* Official Pearl-White & Cobalt-Blue Verification Seal Card */}
      <article className="saas-card-elevated relative overflow-hidden border-2 border-blue-200/80 p-6 dark:border-blue-500/40 sm:p-8">
        <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-[#DBEAFE]/70 blur-3xl dark:bg-[#2563EB]/20" />
        <div className="pointer-events-none absolute -bottom-16 -left-16 h-48 w-48 rounded-full bg-[#CFFAFE]/70 blur-3xl dark:bg-[#06B6D4]/15" />
        <div className="pointer-events-none absolute inset-3 rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B]" />

        {/* Verified Seal Header */}
        <div className="relative flex flex-col items-center text-center">
          <div className="relative mb-3 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-[#2563EB] to-[#06B6D4] text-white shadow-glow-cobalt">
            <BadgeCheck className="h-9 w-9" />
            <span className="absolute -bottom-1 -right-1 h-4 w-4 rounded-full border-2 border-white bg-[#10B981] dark:border-[#0F172A]" />
          </div>

          <span className="status-verified inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 font-mono text-[10px] font-bold uppercase tracking-widest">
            <ShieldCheck className="h-3.5 w-3.5" />
            {isSample
              ? 'Sample Authentic & Verified'
              : passport.isActive
                ? 'Authentic & Verified'
                : 'Inactive Passport'}
          </span>

          <h1 className="mt-4 font-display text-2xl font-extrabold tracking-tight text-[#0F172A] dark:text-[#F8FAFC] sm:text-3xl">
            {passport.productName}
          </h1>

          {trustScore !== null && (
            <div className="status-verified mt-2 inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1 font-mono text-xs">
              <span>Authenticity Score:</span>
              <strong className="font-extrabold">{trustScore}%</strong>
            </div>
          )}
        </div>

        {/* Interactive 3D Preview Badge */}
        <button
          type="button"
          onClick={() => setShow3dModal(true)}
          className="relative mt-6 flex w-full items-center justify-between gap-3 rounded-2xl border border-blue-200 bg-blue-50/60 px-4 py-3 text-left transition hover:border-[#2563EB] hover:bg-blue-50 dark:border-blue-500/30 dark:bg-blue-500/10 dark:hover:bg-blue-500/20"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-[#2563EB] shadow-sm dark:bg-[#0F172A] dark:text-[#22D3EE]">
              <Box className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                3D Digital Twin Preview
              </div>
              <div className="font-mono text-[10px] text-[#2563EB] dark:text-[#22D3EE]">
                Tap to inspect {modelType.toUpperCase()} CAD reference model
              </div>
            </div>
          </div>
          <span className="rounded-full bg-[#0F172A] px-2.5 py-1 font-mono text-[10px] font-bold text-white dark:bg-[#2563EB]">
            360° 3D
          </span>
        </button>

        {/* Product Details */}
        <div className="relative mt-5 space-y-2.5 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs dark:border-[#1E293B] dark:bg-[#070B14]">
          <div className="flex items-center justify-between gap-3 border-b border-[#E2E8F0] pb-2.5 dark:border-[#1E293B]">
            <span className="flex items-center gap-1.5 text-[#64748B] dark:text-[#94A3B8]">
              <Hash className="h-3.5 w-3.5 text-[#2563EB] dark:text-[#22D3EE]" />
              Serial Number
            </span>
            <span className="font-mono font-bold text-[#0F172A] dark:text-[#F8FAFC]">
              {passport.serialNumber}
            </span>
          </div>

          <div className="flex items-center justify-between gap-3 border-b border-[#E2E8F0] pb-2.5 dark:border-[#1E293B]">
            <span className="flex items-center gap-1.5 text-[#64748B] dark:text-[#94A3B8]">
              <User className="h-3.5 w-3.5 text-[#2563EB] dark:text-[#22D3EE]" />
              Registered Owner
            </span>
            <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
              {passport.ownerName}
            </span>
          </div>

          <div className="flex items-center justify-between gap-3 border-b border-[#E2E8F0] pb-2.5 dark:border-[#1E293B]">
            <span className="flex items-center gap-1.5 text-[#64748B] dark:text-[#94A3B8]">
              <Calendar className="h-3.5 w-3.5 text-[#2563EB] dark:text-[#22D3EE]" />
              Verified At
            </span>
            <span className="font-mono text-[#334155] dark:text-slate-300">
              {formatDate(verifiedAt)}
            </span>
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-1.5 text-[#64748B] dark:text-[#94A3B8]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#10B981]" />
              Passport Issued
            </span>
            <span className="font-mono text-[#334155] dark:text-slate-300">
              {formatDate(passport.issuedAt)}
            </span>
          </div>
        </div>

        {/* Tamper-Proof Cryptographic Hash */}
        <div className="relative mt-4 rounded-2xl border border-blue-200 bg-blue-50/70 p-4 dark:border-blue-500/30 dark:bg-blue-500/10">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#1D4ED8] dark:text-[#60A5FA]">
              Tamper-Proof Passport Hash (SHA-256)
            </span>
            <button
              type="button"
              onClick={() => void handleCopyHash()}
              className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[#1D4ED8] shadow-sm hover:bg-blue-100 dark:bg-[#0F172A] dark:text-[#60A5FA]"
            >
              {copiedHash ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
              {copiedHash ? 'Copied' : 'Copy'}
            </button>
          </div>
          <code className="block break-all font-mono text-[11px] leading-relaxed text-[#0F172A] dark:text-[#F8FAFC]">
            {passport.passportHash}
          </code>
        </div>

        {/* High-Contrast QR Code + Report Link */}
        <div className="relative mt-6 flex flex-col items-center gap-4 border-t border-slate-100 pt-6 dark:border-[#1E293B] sm:flex-row sm:justify-between">
          <div className="rounded-2xl border-2 border-[#E2E8F0] bg-white p-2.5 shadow-sm">
            <QRCodeCanvas
              value={shareUrl}
              size={92}
              level="H"
              fgColor="#0F172A"
              bgColor="#FFFFFF"
            />
          </div>
          <div className="flex-1 text-center sm:text-left">
            <p className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
              Shareable Resale Proof
            </p>
            <p className="mt-1 text-xs text-[#64748B] dark:text-[#94A3B8]">
              Anyone scanning this QR verifies ownership and authenticity directly against TRUSTMARK AI.
            </p>
            <Link
              to={`/report/${passport.verificationLogId}`}
              className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#2563EB] hover:underline dark:text-[#22D3EE]"
            >
              <span>Inspect Original Report</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </article>

      {/* Expandable 3D Preview Modal */}
      {show3dModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#070B14]/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="3D Digital Twin preview"
        >
          <div className="saas-card-elevated w-full max-w-2xl space-y-3 p-4">
            <div className="flex items-center justify-between px-1">
              <div className="flex items-center gap-2 text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                <Box className="h-4 w-4 text-[#2563EB] dark:text-[#22D3EE]" />
                <span>{passport.productName} — 3D Reference</span>
              </div>
              <button
                type="button"
                onClick={() => setShow3dModal(false)}
                aria-label="Close 3D preview"
                className="rounded-lg border border-[#E2E8F0] p-1.5 text-[#64748B] hover:bg-slate-100 hover:text-[#0F172A] dark:border-[#1E293B] dark:text-[#94A3B8] dark:hover:bg-[#1E293B] dark:hover:text-[#F8FAFC]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <Viewer3D
              modelType={modelType}
              height="400px"
              showHotspots={modelType !== 'shield'}
              title={`${passport.productName} — Verified Twin`}
            />
          </div>
        </div>
      )}
    </div>
  );
}

export default PassportPage;

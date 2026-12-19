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
      <div className="flex min-h-[420px] flex-col items-center justify-center gap-3 text-[#64748B]">
        <Loader2 className="h-8 w-8 animate-spin text-[#16A34A]" />
        <p className="font-mono text-xs">Verifying Digital Product Passport hash…</p>
      </div>
    );
  }

  if (error || !passport) {
    return (
      <section className="mx-auto max-w-md py-10">
        <div className="saas-card border-red-200 p-8 text-center shadow-md">
          <ShieldAlert className="mx-auto mb-3 h-10 w-10 text-red-600" />
          <h1 className="font-display text-xl font-extrabold text-[#0F172A]">
            Passport Not Found
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-[#475569]">
            {error?.message ?? 'No active Digital Product Passport matched this cryptographic hash.'}
          </p>
          <p className="mt-3 break-all rounded-xl border border-slate-200 bg-slate-50 p-2 font-mono text-[10px] text-[#64748B]">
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
      {/* Premium White-and-Emerald Official Verification Certificate Card */}
      <article className="relative overflow-hidden rounded-3xl border-2 border-[#CBEAD6] bg-white p-6 shadow-elevated sm:p-8">
        <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-[#DCF5E4]/65 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-16 -left-16 h-48 w-48 rounded-full bg-[#E6F7EC]/75 blur-3xl" />
        <div className="pointer-events-none absolute inset-3 rounded-2xl border border-[#E2EFE7]" />

        {/* Verified Seal Header */}
        <div className="relative flex flex-col items-center text-center">
          <div className="relative mb-3 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#16A34A] text-white shadow-lg shadow-emerald-600/25">
            <BadgeCheck className="h-9 w-9" />
            <span className="absolute -bottom-1 -right-1 h-4 w-4 rounded-full border-2 border-white bg-[#22C55E]" />
          </div>

          <span className="mint-pill border border-[#CBEAD6] font-mono text-[10px] font-bold uppercase tracking-widest">
            <ShieldCheck className="h-3.5 w-3.5 text-[#16A34A]" />
            {isSample
              ? 'Sample Verified Passport'
              : passport.isActive
                ? 'Verified Digital Passport'
                : 'Inactive Passport'}
          </span>

          <h1 className="mt-4 font-display text-2xl font-extrabold tracking-tight text-[#0F172A] sm:text-3xl">
            {passport.productName}
          </h1>

          {trustScore !== null && (
            <div className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-[#ECFDF5] px-3.5 py-1 font-mono text-xs text-[#15803D]">
              <span>Authenticity Score:</span>
              <strong className="font-extrabold">{trustScore}%</strong>
            </div>
          )}
        </div>

        {/* Interactive 3D Preview Badge */}
        <button
          type="button"
          onClick={() => setShow3dModal(true)}
          className="relative mt-6 flex w-full items-center justify-between gap-3 rounded-2xl border border-[#CBEAD6] bg-[#F4F9F6] px-4 py-3 text-left transition hover:border-[#16A34A] hover:bg-[#ECFDF5]"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-[#16A34A] shadow-sm">
              <Box className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xs font-bold text-[#0F172A]">3D Digital Twin Preview</div>
              <div className="font-mono text-[10px] text-[#15803D]">
                Tap to inspect {modelType.toUpperCase()} CAD reference model
              </div>
            </div>
          </div>
          <span className="rounded-full bg-[#16A34A] px-2.5 py-1 font-mono text-[10px] font-bold text-white">
            360° 3D
          </span>
        </button>

        {/* Product Details */}
        <div className="relative mt-5 space-y-2.5 rounded-2xl border border-[#E2EFE7] bg-[#F6FBF8] p-4 text-xs">
          <div className="flex items-center justify-between gap-3 border-b border-[#E2EFE7] pb-2.5">
            <span className="flex items-center gap-1.5 text-[#64748B]">
              <Hash className="h-3.5 w-3.5 text-[#16A34A]" />
              Serial Number
            </span>
            <span className="font-mono font-bold text-[#0F172A]">
              {passport.serialNumber}
            </span>
          </div>

          <div className="flex items-center justify-between gap-3 border-b border-[#E2EFE7] pb-2.5">
            <span className="flex items-center gap-1.5 text-[#64748B]">
              <User className="h-3.5 w-3.5 text-[#16A34A]" />
              Registered Owner
            </span>
            <span className="font-bold text-[#0F172A]">{passport.ownerName}</span>
          </div>

          <div className="flex items-center justify-between gap-3 border-b border-[#E2EFE7] pb-2.5">
            <span className="flex items-center gap-1.5 text-[#64748B]">
              <Calendar className="h-3.5 w-3.5 text-[#16A34A]" />
              Verified At
            </span>
            <span className="font-mono text-[#334155]">{formatDate(verifiedAt)}</span>
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-1.5 text-[#64748B]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#16A34A]" />
              Passport Issued
            </span>
            <span className="font-mono text-[#334155]">{formatDate(passport.issuedAt)}</span>
          </div>
        </div>

        {/* Tamper-Proof Cryptographic Hash */}
        <div className="relative mt-4 rounded-2xl border border-[#CBEAD6] bg-[#ECFDF5] p-4">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#15803D]">
              Tamper-Proof Passport Hash (SHA-256)
            </span>
            <button
              type="button"
              onClick={() => void handleCopyHash()}
              className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[#15803D] shadow-sm hover:bg-[#DCF5E4]"
            >
              {copiedHash ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
              {copiedHash ? 'Copied' : 'Copy'}
            </button>
          </div>
          <code className="block break-all font-mono text-[11px] leading-relaxed text-[#0F172A]">
            {passport.passportHash}
          </code>
        </div>

        {/* High-Contrast QR Code + Report Link */}
        <div className="relative mt-6 flex flex-col items-center gap-4 border-t border-slate-100 pt-6 sm:flex-row sm:justify-between">
          <div className="rounded-2xl border-2 border-[#E2EFE7] bg-white p-2.5 shadow-sm">
            <QRCodeCanvas
              value={shareUrl}
              size={92}
              level="H"
              fgColor="#0F172A"
              bgColor="#FFFFFF"
            />
          </div>
          <div className="flex-1 text-center sm:text-left">
            <p className="text-sm font-bold text-[#0F172A]">Shareable Resale Proof</p>
            <p className="mt-1 text-xs text-[#64748B]">
              Anyone scanning this QR verifies ownership and authenticity directly against TRUSTMARK AI.
            </p>
            <Link
              to={`/report/${passport.verificationLogId}`}
              className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#15803D] hover:underline"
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="3D Digital Twin preview"
        >
          <div className="saas-card-elevated w-full max-w-2xl space-y-3 p-4">
            <div className="flex items-center justify-between px-1">
              <div className="flex items-center gap-2 text-sm font-bold text-[#0F172A]">
                <Box className="h-4 w-4 text-[#16A34A]" />
                <span>{passport.productName} — 3D Reference</span>
              </div>
              <button
                type="button"
                onClick={() => setShow3dModal(false)}
                aria-label="Close 3D preview"
                className="rounded-lg border border-[#E2EFE7] p-1.5 text-[#64748B] hover:bg-[#F4F9F6] hover:text-[#0F172A]"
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

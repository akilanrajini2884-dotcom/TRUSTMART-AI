import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { QRCodeCanvas } from 'qrcode.react';
import {
  BadgeCheck,
  Building2,
  Calendar,
  Check,
  Copy,
  ExternalLink,
  Loader2,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import {
  extractApiError,
  fetchPassportByHash,
  type ApiDiagnosticError,
  type DigitalPassportRecord,
} from '../services/api';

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

  useEffect(() => {
    const target = hash || 'latest';
    let active = true;
    setLoading(true);
    setError(null);

    fetchPassportByHash(target)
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
      window.setTimeout(() => setCopiedHash(false), 1800);
    } catch {
      setCopiedHash(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[420px] flex-col items-center justify-center gap-3 text-[#64748B] dark:text-[#94A3B8]">
        <Loader2 className="h-8 w-8 animate-spin text-[#65A30D] dark:text-[#A3E635]" />
        <p className="font-mono text-xs">Verifying Digital Trust Passport hash…</p>
      </div>
    );
  }

  if (error || !passport) {
    return (
      <section className="mx-auto max-w-md py-10">
        <div className="saas-card border-rose-200 p-8 text-center dark:border-rose-500/30">
          <ShieldAlert className="mx-auto mb-3 h-10 w-10 text-[#EF4444]" />
          <h1 className="font-display text-xl font-extrabold text-[#1E293B] dark:text-[#F8FAFC]">
            Passport Not Found
          </h1>
          <p className="mt-2 text-xs text-[#475569] dark:text-[#94A3B8]">
            {error?.message ?? 'No minted Digital Trust Passport matched this hash.'}
          </p>
          <Link to="/" className="saas-btn-primary mt-6 px-5 py-2 text-xs">
            Return Home
          </Link>
        </div>
      </section>
    );
  }

  const shareUrl = `${window.location.origin}/passport/${passport.passportHash}`;

  return (
    <div className="mx-auto max-w-lg py-6">
      <article className="saas-card-elevated relative overflow-hidden border-2 border-[#D9F99D] bg-white p-6 dark:border-[#A3E635]/40 dark:bg-[#131A22] sm:p-8">
        <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-[#D9F99D]/55 blur-3xl dark:bg-[#84CC16]/20" />
        <div className="pointer-events-none absolute -bottom-16 -left-16 h-48 w-48 rounded-full bg-[#ECFCCB]/75 blur-3xl dark:bg-[#84CC16]/10" />
        <div className="pointer-events-none absolute inset-3 rounded-2xl border border-slate-200/80 dark:border-slate-800" />

        <div className="relative flex flex-col items-center text-center">
          <div className="relative mb-3 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-[#C4F936] to-[#84CC16] text-white shadow-[0_10px_28px_-6px_rgba(132,204,22,0.55)]">
            <BadgeCheck className="h-9 w-9" />
            <span className="absolute -bottom-1 -right-1 h-4 w-4 rounded-full border-2 border-white bg-[#10B981] dark:border-[#0F172A]" />
          </div>

          <span className="status-verified inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 font-mono text-[10px] font-bold uppercase tracking-widest">
            <ShieldCheck className="h-3.5 w-3.5" />
            Authentic Digital Trust Passport
          </span>

          <h1 className="mt-4 font-display text-2xl font-extrabold tracking-tight text-[#1E293B] dark:text-[#F8FAFC]">
            {passport.itemName}
          </h1>

          <div className="status-verified mt-2.5 inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1 font-mono text-xs">
            <span>Trust Score:</span>
            <strong className="font-extrabold">{passport.trustScore}%</strong>
          </div>
        </div>

        <div className="relative mt-6 space-y-2.5 rounded-2xl border border-slate-200/80 bg-[#F9FAFB] p-4 text-xs dark:border-slate-800 dark:bg-[#0B0F14]">
          <div className="flex items-center justify-between gap-3 border-b border-slate-200/80 pb-2.5 dark:border-slate-800">
            <span className="flex items-center gap-1.5 text-[#64748B] dark:text-[#94A3B8]">
              <Building2 className="h-3.5 w-3.5 text-[#65A30D] dark:text-[#A3E635]" />
              Brand / Issuer
            </span>
            <span className="font-bold text-[#1E293B] dark:text-[#F8FAFC]">
              {passport.brandOrIssuer}
            </span>
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-1.5 text-[#64748B] dark:text-[#94A3B8]">
              <Calendar className="h-3.5 w-3.5 text-[#65A30D] dark:text-[#A3E635]" />
              Verified Timestamp
            </span>
            <span className="font-mono text-[#334155] dark:text-slate-300">
              {formatDate(passport.verifiedAt)}
            </span>
          </div>
        </div>

        <div className="relative mt-4 rounded-2xl border border-[#D9F99D] bg-[#ECFCCB]/70 p-4 dark:border-[#A3E635]/30 dark:bg-[#ECFCCB]0/10">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#3F6212] dark:text-[#BEF264]">
              SHA-256 Cryptographic Seal
            </span>
            <button
              type="button"
              onClick={() => void handleCopyHash()}
              className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[#3F6212] shadow-sm hover:bg-[#D9F99D] dark:bg-[#131A22] dark:text-[#BEF264]"
            >
              {copiedHash ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
              {copiedHash ? 'Copied' : 'Copy'}
            </button>
          </div>
          <code className="block break-all font-mono text-[11px] leading-relaxed text-[#1E293B] dark:text-[#F8FAFC]">
            {passport.passportHash}
          </code>
        </div>

        <div className="relative mt-6 flex flex-col items-center gap-4 border-t border-slate-100 pt-6 dark:border-slate-800 sm:flex-row sm:justify-between">
          <div className="rounded-2xl border-2 border-slate-200/80 bg-white p-2.5 shadow-sm">
            <QRCodeCanvas value={shareUrl} size={96} level="H" fgColor="#0F172A" bgColor="#FFFFFF" />
          </div>
          <div className="flex-1 text-center sm:text-left">
            <p className="text-sm font-bold text-[#1E293B] dark:text-[#F8FAFC]">
              Verified Resale &amp; Credential Proof
            </p>
            <p className="mt-1 text-xs text-[#64748B] dark:text-[#94A3B8]">
              Scan this QR code to confirm authenticity directly against the TRUSTMARK AI registry.
            </p>
            <Link
              to={`/report/${passport.reportId}`}
              className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#65A30D] hover:underline dark:text-[#BEF264]"
            >
              <span>Inspect Linked Report</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </article>
    </div>
  );
}

export default PassportPage;

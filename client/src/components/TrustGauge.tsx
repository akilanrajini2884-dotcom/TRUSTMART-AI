import { useEffect, useState } from 'react';
import { AlertTriangle, HelpCircle, ShieldAlert, ShieldCheck } from 'lucide-react';
import type { VerificationStatus } from '../services/api';

export interface TrustGaugeProps {
  /** Trust score integer between 0 and 100. */
  score: number;
  /** Official verification status verdict. */
  status: VerificationStatus;
  /** Visual width in pixels. Defaults to 210. */
  size?: number;
  /** Optional caption shown underneath the score. */
  subtitle?: string;
}

export function getOfficialStatusMeta(status: VerificationStatus) {
  switch (status) {
    case 'VERIFIED':
      return {
        label: 'Verified',
        icon: ShieldCheck,
        colorHex: '#10B981',
        glowClass: 'shadow-sm shadow-emerald-500/15',
        badgeClass: 'status-verified',
        textClass: 'text-emerald-600 dark:text-emerald-400',
      };
    case 'SUSPICIOUS':
      return {
        label: 'Suspicious',
        icon: AlertTriangle,
        colorHex: '#F59E0B',
        glowClass: 'shadow-sm shadow-amber-500/15',
        badgeClass: 'status-suspicious',
        textClass: 'text-amber-600 dark:text-amber-400',
      };
    case 'HIGH_RISK':
      return {
        label: 'High Risk',
        icon: ShieldAlert,
        colorHex: '#EF4444',
        glowClass: 'shadow-sm shadow-rose-500/15',
        badgeClass: 'status-high-risk',
        textClass: 'text-rose-600 dark:text-rose-400',
      };
    case 'UNABLE_TO_VERIFY':
    default:
      return {
        label: 'Unable to Verify',
        icon: HelpCircle,
        colorHex: '#64748B',
        glowClass: 'shadow-sm',
        badgeClass:
          'border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
        textClass: 'text-slate-600 dark:text-slate-400',
      };
  }
}

export function TrustGauge({
  score,
  status,
  size = 210,
  subtitle = 'Authenticity Score',
}: TrustGaugeProps) {
  const clampedTarget = Math.max(0, Math.min(100, Math.round(score)));
  const [animatedValue, setAnimatedValue] = useState(0);

  useEffect(() => {
    let rafId = 0;
    const durationMs = 900;
    const startTime = performance.now();

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      setAnimatedValue(Math.round(clampedTarget * eased));
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [clampedTarget]);

  const isUnable = status === 'UNABLE_TO_VERIFY';
  const effectiveStatus: VerificationStatus = isUnable
    ? status
    : clampedTarget >= 80 && status === 'VERIFIED'
      ? 'VERIFIED'
      : status;
  const meta = getOfficialStatusMeta(effectiveStatus);
  const StatusIcon = meta.icon;

  const radius = 80;
  const strokeWidth = 16;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = isUnable ? circumference : circumference * (1 - animatedValue / 100);

  return (
    <div className="flex flex-col items-center">
      <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
        <svg
          viewBox="0 0 200 200"
          className="h-full w-full -rotate-90 overflow-visible"
          role="img"
          aria-label={
            isUnable
              ? 'Trust score N/A — Unable to Verify'
              : `Trust score ${clampedTarget} percent — ${meta.label}`
          }
        >
          {/* Background Track */}
          <circle
            cx="100"
            cy="100"
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            className="text-slate-200/90 dark:text-[#1E293B]"
          />

          {/* Soft Semantic Halo */}
          <circle
            cx="100"
            cy="100"
            r={radius}
            fill="none"
            stroke={meta.colorHex}
            strokeWidth={strokeWidth + 6}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            opacity={0.14}
          />

          {/* Active Semantic Progress Ring */}
          <circle
            cx="100"
            cy="100"
            r={radius}
            fill="none"
            stroke={meta.colorHex}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
          />
        </svg>

        {/* Centered Bold Obsidian Numeric Score or Cool Slate N/A */}
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          {isUnable ? (
            <div className="font-display text-4xl font-extrabold tracking-tight text-[#64748B] dark:text-[#94A3B8]">
              N/A
            </div>
          ) : (
            <div className="flex items-baseline gap-0.5 font-display text-5xl font-extrabold tracking-tight text-[#1E293B] dark:text-[#F8FAFC]">
              <span>{animatedValue}</span>
              <span className={`text-xl font-bold ${meta.textClass}`}>%</span>
            </div>
          )}
          <span className="mt-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
            {isUnable ? 'Not Verified' : subtitle}
          </span>
        </div>
      </div>

      {/* Official Semantic Status Badge */}
      <div
        className={`mt-4 inline-flex items-center gap-1.5 rounded-full border px-4 py-1.5 font-mono text-xs font-bold uppercase tracking-wider ${meta.badgeClass} ${meta.glowClass}`}
      >
        <StatusIcon className="h-3.5 w-3.5" />
        <span>{meta.label}</span>
      </div>
    </div>
  );
}

export default TrustGauge;

import { useEffect, useId, useState } from 'react';
import { AlertTriangle, HelpCircle, ShieldAlert, ShieldCheck } from 'lucide-react';
import type { VerificationStatus } from '../services/api';

export interface TrustGaugeProps {
  /** Trust score integer between 0 and 100. */
  score: number;
  /** Official verification status verdict. */
  status: VerificationStatus;
  /** Visual width in pixels. Defaults to 240. */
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
        colorHex: '#16A34A',
        glowClass: 'shadow-sm shadow-emerald-600/10',
        badgeClass: 'border-emerald-200 bg-[#ECFDF5] text-[#15803D]',
        textClass: 'text-[#15803D]',
      };
    case 'SUSPICIOUS':
      return {
        label: 'Suspicious',
        icon: AlertTriangle,
        colorHex: '#D97706',
        glowClass: 'shadow-sm shadow-amber-500/10',
        badgeClass: 'border-amber-200 bg-[#FFFBEB] text-amber-800',
        textClass: 'text-amber-700',
      };
    case 'HIGH_RISK':
      return {
        label: 'High Risk',
        icon: ShieldAlert,
        colorHex: '#DC2626',
        glowClass: 'shadow-sm shadow-red-500/10',
        badgeClass: 'border-red-200 bg-[#FEF2F2] text-red-700',
        textClass: 'text-red-700',
      };
    case 'UNABLE_TO_VERIFY':
    default:
      return {
        label: 'Unable to Verify',
        icon: HelpCircle,
        colorHex: '#64748B',
        glowClass: 'shadow-sm',
        badgeClass: 'border-slate-200 bg-slate-100 text-slate-600',
        textClass: 'text-slate-600',
      };
  }
}

export function TrustGauge({
  score,
  status,
  size = 240,
  subtitle = 'Authenticity Trust Score',
}: TrustGaugeProps) {
  const clampedTarget = Math.max(0, Math.min(100, Math.round(score)));
  const [animatedValue, setAnimatedValue] = useState(0);
  const gradientId = useId();

  useEffect(() => {
    let rafId = 0;
    const durationMs = 950;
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

  const radius = 84;
  const centerX = 110;
  const centerY = 108;
  const strokeWidth = 16;
  const arcPath = `M ${centerX - radius} ${centerY} A ${radius} ${radius} 0 0 1 ${centerX + radius} ${centerY}`;
  const arcLength = Math.PI * radius;
  const dashOffset = arcLength * (1 - animatedValue / 100);

  const meta = getOfficialStatusMeta(status);
  const StatusIcon = meta.icon;

  return (
    <div className="flex flex-col items-center">
      <div className="relative" style={{ width: size, height: Math.round(size * 0.6) }}>
        <svg
          viewBox="0 0 220 128"
          className="h-full w-full overflow-visible"
          role="img"
          aria-label={`Trust score ${clampedTarget} percent — ${meta.label}`}
        >
          <defs>
            <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#DC2626" />
              <stop offset="48%" stopColor="#F59E0B" />
              <stop offset="100%" stopColor="#16A34A" />
            </linearGradient>
          </defs>

          {/* Soft light track */}
          <path
            d={arcPath}
            fill="none"
            stroke="#E2EFE7"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
          />

          {/* Subtle halo */}
          <path
            d={arcPath}
            fill="none"
            stroke={meta.colorHex}
            strokeWidth={strokeWidth + 6}
            strokeLinecap="round"
            strokeDasharray={arcLength}
            strokeDashoffset={dashOffset}
            opacity={0.14}
          />

          {/* Active gradient semi-arc */}
          <path
            d={arcPath}
            fill="none"
            stroke={`url(#${gradientId})`}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={arcLength}
            strokeDashoffset={dashOffset}
          />

          {/* Scale labels */}
          <text x="16" y="124" fill="#64748B" fontSize="9" fontFamily="monospace">
            0%
          </text>
          <text x="102" y="16" fill="#64748B" fontSize="9" fontFamily="monospace" textAnchor="middle">
            50%
          </text>
          <text x="186" y="124" fill="#64748B" fontSize="9" fontFamily="monospace">
            100%
          </text>
        </svg>

        {/* Centered numeric score */}
        <div className="pointer-events-none absolute inset-x-0 bottom-1 flex flex-col items-center">
          <div className="flex items-baseline gap-0.5 font-display text-4xl font-extrabold tracking-tight text-[#0F172A]">
            <span>{animatedValue}</span>
            <span className={`text-lg font-bold ${meta.textClass}`}>%</span>
          </div>
          <span className="font-mono text-[10px] font-medium uppercase tracking-wider text-[#64748B]">
            {subtitle}
          </span>
        </div>
      </div>

      {/* Official Status Badge */}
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

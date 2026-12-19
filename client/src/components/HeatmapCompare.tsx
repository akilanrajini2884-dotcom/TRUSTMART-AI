import { useState, type ChangeEvent } from 'react';
import { Eye, Flame, MoveHorizontal } from 'lucide-react';

export interface HeatmapCompareProps {
  /** Base / original (or PII-masked) image source URL or data URL. */
  originalSrc: string;
  /** ELA tampering heatmap data URL from the AI Engine. */
  heatmapSrc: string;
  /** Left-side label. */
  originalLabel?: string;
  /** Right-side label. */
  heatmapLabel?: string;
  /** Optional className for container sizing. */
  className?: string;
}

export function HeatmapCompare({
  originalSrc,
  heatmapSrc,
  originalLabel = 'Original / Masked',
  heatmapLabel = 'ELA Tampering Heatmap',
  className = '',
}: HeatmapCompareProps) {
  const [splitPercent, setSplitPercent] = useState(50);

  const handleSliderChange = (e: ChangeEvent<HTMLInputElement>) => {
    setSplitPercent(Number(e.target.value));
  };

  return (
    <div className={`space-y-3 ${className}`}>
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-1.5 font-mono font-semibold text-[#15803D]">
          <Eye className="h-3.5 w-3.5" />
          <span>{originalLabel}</span>
        </div>
        <div className="flex items-center gap-1">
          {[0, 50, 100].map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setSplitPercent(preset)}
              className={[
                'rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold transition',
                splitPercent === preset
                  ? 'border-[#16A34A] bg-[#E6F7EC] text-[#15803D]'
                  : 'border-[#E2EFE7] bg-white text-[#475569] hover:border-[#16A34A] hover:text-[#15803D]',
              ].join(' ')}
            >
              {preset === 0 ? 'ELA 100%' : preset === 100 ? 'Original' : '50/50'}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1.5 font-mono font-semibold text-amber-700">
          <Flame className="h-3.5 w-3.5" />
          <span>{heatmapLabel}</span>
        </div>
      </div>

      {/* Interactive Split Viewport */}
      <div className="relative select-none overflow-hidden rounded-2xl border border-[#DCEBE1] bg-slate-900 shadow-inner">
        {/* Base Layer: ELA Heatmap */}
        <img
          src={heatmapSrc}
          alt={heatmapLabel}
          draggable={false}
          className="block max-h-[420px] w-full object-contain"
        />

        {/* Top Clipped Layer: Original / Masked Image */}
        <div
          className="pointer-events-none absolute inset-0 overflow-hidden"
          style={{ clipPath: `inset(0 ${100 - splitPercent}% 0 0)` }}
        >
          <img
            src={originalSrc}
            alt={originalLabel}
            draggable={false}
            className="block h-full w-full object-contain"
          />
        </div>

        {/* Divider Line + Handle */}
        <div
          className="pointer-events-none absolute bottom-0 top-0 z-10 w-0.5 bg-white shadow-[0_0_10px_rgba(15,23,42,0.5)]"
          style={{ left: `${splitPercent}%` }}
        >
          <div className="absolute left-1/2 top-1/2 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-[#16A34A] bg-white text-[#15803D] shadow-lg">
            <MoveHorizontal className="h-4 w-4" />
          </div>
        </div>

        {/* Corner Labels */}
        <span className="pointer-events-none absolute left-3 top-3 rounded-full border border-emerald-200 bg-white/95 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[#15803D] shadow-sm">
          {originalLabel}
        </span>
        <span className="pointer-events-none absolute right-3 top-3 rounded-full border border-amber-200 bg-white/95 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-amber-800 shadow-sm">
          {heatmapLabel}
        </span>

        {/* Invisible full-surface range input */}
        <input
          type="range"
          min={0}
          max={100}
          value={splitPercent}
          onChange={handleSliderChange}
          aria-label="Compare original certificate and ELA tampering heatmap"
          className="absolute inset-0 z-20 h-full w-full cursor-ew-resize opacity-0"
        />
      </div>

      {/* Range Bar + Legend */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <input
          type="range"
          min={0}
          max={100}
          value={splitPercent}
          onChange={handleSliderChange}
          aria-label="ELA comparison split percentage"
          className="h-1.5 min-w-[160px] flex-1 accent-[#16A34A]"
        />
        <div className="flex items-center gap-2 font-mono text-[10px] font-medium text-[#64748B]">
          <span
            className="inline-block h-2 w-16 rounded-full"
            style={{
              background:
                'linear-gradient(to right, #2563eb, #06b6d4, #10b981, #eab308, #ef4444)',
            }}
          />
          <span>Low → High Edit Error</span>
        </div>
      </div>
    </div>
  );
}

export default HeatmapCompare;

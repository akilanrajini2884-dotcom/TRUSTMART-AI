import {
  CheckCircle2,
  Cpu,
  Database,
  FileCheck2,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Upload,
} from 'lucide-react';
import type { VerificationProgressEvent } from '../services/socket';

export type StepState = 'pending' | 'in_progress' | 'completed' | 'error';

export interface PipelineStepItem {
  index: number;
  label: string;
  status: StepState;
  message: string;
}

const STEP_META = [
  { index: 1, label: 'Upload', icon: Upload },
  { index: 2, label: 'Data Processing', icon: RefreshCw },
  { index: 3, label: 'AI Analysis', icon: Cpu },
  { index: 4, label: 'Database Verification', icon: Database },
  { index: 5, label: 'Risk Analysis', icon: Sparkles },
  { index: 6, label: 'Verification Report', icon: FileCheck2 },
];

export function createInitialPipeline(): PipelineStepItem[] {
  return STEP_META.map((s) => ({
    index: s.index,
    label: s.label,
    status: 'pending',
    message: 'Waiting',
  }));
}

export function applyProgressEvent(
  prev: PipelineStepItem[],
  event: VerificationProgressEvent,
): PipelineStepItem[] {
  return prev.map((step) => {
    if (step.index < event.stageIndex) {
      return { ...step, status: 'completed', message: step.message === 'Waiting' ? 'Done' : step.message };
    }
    if (step.index === event.stageIndex) {
      return { ...step, status: event.status, message: event.message };
    }
    return step;
  });
}

export function PipelineStepper({
  steps,
  progress,
}: {
  steps: PipelineStepItem[];
  progress: number;
}) {
  return (
    <div className="saas-card space-y-4 p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#65A30D] dark:text-[#A3E635]">
          Live 6-Step Verification Pipeline
        </span>
        <span className="rounded-full border border-[#D9F99D] bg-[#ECFCCB] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#1D4ED8] dark:border-[#A3E635]/30 dark:bg-[#ECFCCB]0/15 dark:text-[#60A5FA]">
          {Math.max(0, Math.min(100, Math.round(progress)))}%
        </span>
      </div>

      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-[#1E293B]">
        <div
          className="h-full rounded-full bg-gradient-to-r from-[#C4F936] to-[#84CC16] transition-all duration-300"
          style={{ width: `${Math.max(0, Math.min(100, progress))}%` }}
        />
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
        {steps.map((step) => {
          const meta = STEP_META[step.index - 1];
          const Icon = meta?.icon ?? Upload;
          const isDone = step.status === 'completed';
          const isActive = step.status === 'in_progress';
          const isErr = step.status === 'error';

          return (
            <div
              key={step.index}
              className={[
                'rounded-2xl border p-2.5 transition-all',
                isDone
                  ? 'border-emerald-200 bg-emerald-50/70 dark:border-emerald-500/30 dark:bg-emerald-500/10'
                  : isActive
                    ? 'border-[#84CC16] bg-[#ECFCCB]/85 shadow-sm dark:border-[#A3E635] dark:bg-[#A3E635]/15'
                    : isErr
                      ? 'border-rose-200 bg-rose-50/80 dark:border-rose-500/30 dark:bg-rose-500/10'
                      : 'border-slate-200/80 bg-[#F9FAFB] dark:border-slate-800 dark:bg-[#0B0F14]',
              ].join(' ')}
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="font-mono text-[10px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                  0{step.index}
                </span>
                {isDone ? (
                  <CheckCircle2 className="h-4 w-4 text-[#10B981]" />
                ) : isActive ? (
                  <Loader2 className="h-4 w-4 animate-spin text-[#65A30D] dark:text-[#A3E635]" />
                ) : isErr ? (
                  <ShieldAlert className="h-4 w-4 text-[#EF4444]" />
                ) : (
                  <Icon className="h-4 w-4 text-slate-400 dark:text-slate-600" />
                )}
              </div>
              <div className="mt-1.5 text-[11px] font-bold leading-tight text-[#1E293B] dark:text-[#F8FAFC]">
                {step.label}
              </div>
              <div className="mt-0.5 line-clamp-2 text-[10px] leading-snug text-[#64748B] dark:text-[#94A3B8]">
                {step.message}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

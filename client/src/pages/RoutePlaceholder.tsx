import { useParams } from 'react-router-dom';
import { type LucideIcon } from 'lucide-react';

interface RoutePlaceholderProps {
  title: string;
  routePath: string;
  description: string;
  icon: LucideIcon;
  paramKey?: 'id' | 'hash';
}

export function RoutePlaceholder({
  title,
  routePath,
  description,
  icon: Icon,
  paramKey,
}: RoutePlaceholderProps) {
  const params = useParams();
  const paramValue = paramKey ? params[paramKey] : undefined;

  return (
    <section className="mx-auto max-w-3xl py-8">
      <div className="glass-card-glow p-8 sm:p-10">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-trust-emerald/35 bg-emerald-500/10 text-trust-emerald-bright shadow-glow-emerald">
            <Icon className="h-6 w-6" />
          </div>
          <span className="cyber-badge">{routePath}</span>
        </div>

        <h1 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
          {title}
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-400 sm:text-base">
          {description}
        </p>

        {paramKey && paramValue && (
          <div className="mt-6 rounded-xl border border-cyan-500/25 bg-cyan-500/5 px-4 py-3 font-mono text-xs text-cyan-300">
            <span className="text-slate-400">{paramKey}: </span>
            <span className="break-all">{paramValue}</span>
          </div>
        )}

        <div className="mt-8 flex items-center gap-2 border-t border-emerald-500/15 pt-5 text-xs text-slate-500">
          <span className="h-2 w-2 rounded-full bg-trust-emerald animate-pulse" />
          <span>Route scaffolded and ready for implementation.</span>
        </div>
      </div>
    </section>
  );
}

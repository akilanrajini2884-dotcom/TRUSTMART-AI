import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Box,
  ExternalLink,
  FileCheck2,
  FileSearch,
  Link2,
  Loader2,
  QrCode,
  RefreshCw,
  Search,
  Sparkles,
} from 'lucide-react';
import { getOfficialStatusMeta } from '../components/TrustGauge';
import {
  fetchReports,
  fetchStats,
  type DashboardStats,
  type VerificationLogRecord,
  type VerificationType,
} from '../services/api';

type TypeFilter = 'ALL' | VerificationType;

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

function getTypeMeta(type: VerificationType) {
  switch (type) {
    case 'PRODUCT':
      return {
        label: 'PRODUCT',
        icon: Box,
        classes:
          'border-[#D9F99D] bg-[#ECFCCB] text-[#3F6212] dark:border-[#A3E635]/30 dark:bg-[#ECFCCB]0/15 dark:text-[#BEF264]',
      };
    case 'CERTIFICATE':
      return {
        label: 'CERTIFICATE',
        icon: FileSearch,
        classes:
          'border-cyan-200 bg-cyan-50 text-cyan-700 dark:border-cyan-500/30 dark:bg-cyan-500/15 dark:text-[#BEF264]',
      };
    case 'LINK':
      return {
        label: 'LINK',
        icon: Link2,
        classes:
          'border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-300',
      };
    case 'QR_SERIAL':
    default:
      return {
        label: 'QR_SERIAL',
        icon: QrCode,
        classes:
          'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
      };
  }
}

export function ReportsPage() {
  const [reports, setReports] = useState<VerificationLogRecord[]>([]);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('ALL');
  const [query, setQuery] = useState('');

  const loadData = useCallback(async (filter: TypeFilter, search: string) => {
    setLoading(true);
    try {
      const [list, kpi] = await Promise.all([
        fetchReports({ type: filter, search }),
        fetchStats(),
      ]);
      setReports(list);
      setStats(kpi);
    } catch {
      // Keep prior rows on transient errors
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadData(typeFilter, query);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [typeFilter, query, loadData]);

  useEffect(() => {
    const onUpdated = () => void loadData(typeFilter, query);
    window.addEventListener('trustmark-db-updated', onUpdated);
    return () => window.removeEventListener('trustmark-db-updated', onUpdated);
  }, [loadData, typeFilter, query]);

  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="cobalt-pill">
            <FileCheck2 className="h-3.5 w-3.5 text-[#65A30D] dark:text-[#A3E635]" />
            <span>Verification History</span>
          </span>
          <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-[#1E293B] dark:text-[#F8FAFC]">
            Reports History
          </h1>
          <p className="mt-1 text-sm text-[#475569] dark:text-[#94A3B8]">
            Search and filter the latest 30 product, certificate, and QR/serial verification audits.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link to="/report/latest" className="saas-btn-primary px-4 py-2 text-xs">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Open Latest Report</span>
          </Link>
          <button
            type="button"
            onClick={() => void loadData(typeFilter, query)}
            disabled={loading}
            className="saas-btn-secondary px-4 py-2 text-xs"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 text-[#65A30D] dark:text-[#A3E635] ${
                loading ? 'animate-spin' : ''
              }`}
            />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Live Stats Counters */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          {
            label: 'Total Scans',
            value: stats?.totalScans ?? reports.length,
            cls: 'border-slate-200/80 bg-white text-[#65A30D] dark:border-slate-800 dark:bg-[#131A22] dark:text-[#BEF264]',
          },
          { label: 'Verified', value: stats?.verifiedCount ?? 0, cls: 'status-verified' },
          { label: 'Suspicious', value: stats?.suspiciousCount ?? 0, cls: 'status-suspicious' },
          { label: 'High Risk', value: stats?.highRiskCount ?? 0, cls: 'status-high-risk' },
        ].map((stat) => (
          <div key={stat.label} className={`rounded-3xl border px-4 py-4 text-center shadow-sm ${stat.cls}`}>
            <div className="font-display text-2xl font-extrabold text-[#1E293B] dark:text-[#F8FAFC]">
              {stat.value}
            </div>
            <div className="mt-0.5 font-mono text-[10px] font-bold uppercase tracking-wider">
              {stat.label}
            </div>
          </div>
        ))}
      </div>

      {/* Filters & Search */}
      <div className="saas-card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5 rounded-full bg-slate-100/90 p-1 dark:bg-[#0B0F14]">
          {(['ALL', 'PRODUCT', 'CERTIFICATE', 'QR_SERIAL', 'LINK'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setTypeFilter(tab)}
              className={[
                'rounded-full px-3.5 py-1.5 font-mono text-[11px] font-semibold transition',
                typeFilter === tab
                  ? 'bg-[#1E293B] text-white shadow-sm dark:bg-[#84CC16]'
                  : 'text-[#475569] hover:text-[#1E293B] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]',
              ].join(' ')}
            >
              {tab}
            </button>
          ))}
        </div>

        <div className="relative sm:w-72">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, ID, hash, or status…"
            className="saas-input py-2 pl-9 text-xs"
          />
        </div>
      </div>

      {loading && reports.length === 0 ? (
        <div className="saas-card flex min-h-[240px] flex-col items-center justify-center gap-3 text-[#64748B] dark:text-[#94A3B8]">
          <Loader2 className="h-7 w-7 animate-spin text-[#65A30D] dark:text-[#A3E635]" />
          <span className="font-mono text-xs">Loading verification reports…</span>
        </div>
      ) : reports.length === 0 ? (
        <div className="saas-card flex min-h-[240px] flex-col items-center justify-center p-8 text-center">
          <div className="cobalt-icon-circle mb-3 h-12 w-12">
            <FileCheck2 className="h-6 w-6" />
          </div>
          <h2 className="font-display text-lg font-bold text-[#1E293B] dark:text-[#F8FAFC]">
            No matching reports found
          </h2>
          <p className="mt-1 text-xs text-[#64748B] dark:text-[#94A3B8]">
            Try clearing filters or run a new product, certificate, or QR/serial verification.
          </p>
        </div>
      ) : (
        <>
          <div className="saas-card hidden overflow-x-auto md:block">
            <table className="w-full min-w-[720px] text-left text-xs">
              <thead className="border-b border-slate-200/80 bg-[#F9FAFB] font-mono text-[10px] uppercase tracking-wider text-[#64748B] dark:border-slate-800 dark:bg-[#0B0F14] dark:text-[#94A3B8]">
                <tr>
                  <th className="px-5 py-3.5">Type</th>
                  <th className="px-5 py-3.5">Input Name</th>
                  <th className="px-5 py-3.5">Trust Score</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5">Date</th>
                  <th className="px-5 py-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white dark:divide-[#1E293B] dark:bg-[#131A22]">
                {reports.map((item) => {
                  const typeMeta = getTypeMeta(item.type);
                  const TypeIcon = typeMeta.icon;
                  const statusMeta = getOfficialStatusMeta(item.status);
                  return (
                    <tr key={item.id} className="transition hover:bg-slate-50/80 dark:hover:bg-[#1E293B]/45">
                      <td className="px-5 py-3.5">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold ${typeMeta.classes}`}
                        >
                          <TypeIcon className="h-3 w-3" />
                          {typeMeta.label}
                        </span>
                      </td>
                      <td className="max-w-[260px] px-5 py-3.5">
                        <div className="truncate font-semibold text-[#1E293B] dark:text-[#F8FAFC]">
                          {item.inputName}
                        </div>
                        <div className="font-mono text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                          {item.id}
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        <span className="inline-flex rounded-full border border-slate-200/80 bg-[#F9FAFB] px-2.5 py-1 font-mono text-xs font-bold text-[#1E293B] dark:border-slate-800 dark:bg-[#0B0F14] dark:text-[#F8FAFC]">
                          {item.trustScore}%
                        </span>
                      </td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase ${statusMeta.badgeClass}`}
                        >
                          {statusMeta.label}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 font-mono text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                        {formatDate(item.createdAt)}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <Link
                          to={`/report/${item.id}`}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[#D9F99D] bg-[#ECFCCB] px-3.5 py-1.5 font-semibold text-[#3F6212] transition hover:bg-[#84CC16] hover:text-white dark:border-[#A3E635]/30 dark:bg-[#ECFCCB]0/15 dark:text-[#BEF264]"
                        >
                          <span>View Report</span>
                          <ExternalLink className="h-3 w-3" />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="space-y-3 md:hidden">
            {reports.map((item) => {
              const typeMeta = getTypeMeta(item.type);
              const TypeIcon = typeMeta.icon;
              const statusMeta = getOfficialStatusMeta(item.status);
              return (
                <article key={item.id} className="saas-card space-y-3 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold ${typeMeta.classes}`}
                    >
                      <TypeIcon className="h-3 w-3" />
                      {typeMeta.label}
                    </span>
                    <span
                      className={`inline-flex rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase ${statusMeta.badgeClass}`}
                    >
                      {statusMeta.label}
                    </span>
                  </div>
                  <div>
                    <h2 className="truncate text-sm font-bold text-[#1E293B] dark:text-[#F8FAFC]">
                      {item.inputName}
                    </h2>
                    <p className="mt-0.5 font-mono text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                      {formatDate(item.createdAt)}
                    </p>
                  </div>
                  <div className="flex items-center justify-between border-t border-slate-100 pt-3 dark:border-slate-800">
                    <span className={`font-mono text-sm font-bold ${statusMeta.textClass}`}>
                      Score: {item.trustScore}%
                    </span>
                    <Link
                      to={`/report/${item.id}`}
                      className="inline-flex items-center gap-1 rounded-full border border-[#D9F99D] bg-[#ECFCCB] px-3 py-1.5 text-xs font-semibold text-[#3F6212] dark:border-[#A3E635]/30 dark:bg-[#ECFCCB]0/15 dark:text-[#BEF264]"
                    >
                      <span>View Report</span>
                      <ExternalLink className="h-3 w-3" />
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

export default ReportsPage;

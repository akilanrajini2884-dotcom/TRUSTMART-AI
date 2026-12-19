import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Box,
  ExternalLink,
  FileCheck2,
  FileSearch,
  Link2,
  Loader2,
  RefreshCw,
  Search,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { getOfficialStatusMeta } from '../components/TrustGauge';
import {
  extractApiError,
  fetchReports,
  type ApiDiagnosticError,
  type VerificationLogDetail,
} from '../services/api';

type TypeFilter = 'ALL' | 'PRODUCT' | 'CERTIFICATE' | 'LINK';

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

function getTypeMeta(type: VerificationLogDetail['type']) {
  switch (type) {
    case 'PRODUCT':
      return {
        label: 'PRODUCT',
        icon: Box,
        classes:
          'border-blue-200 bg-blue-50 text-[#1D4ED8] dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-[#60A5FA]',
      };
    case 'CERTIFICATE':
      return {
        label: 'CERTIFICATE',
        icon: FileSearch,
        classes:
          'border-cyan-200 bg-cyan-50 text-cyan-700 dark:border-cyan-500/30 dark:bg-cyan-500/15 dark:text-[#22D3EE]',
      };
    case 'LINK':
    default:
      return {
        label: 'LINK',
        icon: Link2,
        classes:
          'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
      };
  }
}

export function ReportsPage() {
  const [reports, setReports] = useState<VerificationLogDetail[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiDiagnosticError | null>(null);
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('ALL');
  const [query, setQuery] = useState('');

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchReports();
      setReports(list);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return reports.filter((item) => {
      if (typeFilter !== 'ALL' && item.type !== typeFilter) return false;
      if (!q) return true;
      return (
        item.inputName.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q) ||
        item.status.toLowerCase().includes(q)
      );
    });
  }, [query, reports, typeFilter]);

  const stats = useMemo(
    () => ({
      total: reports.length,
      verified: reports.filter((r) => r.status === 'VERIFIED').length,
      suspicious: reports.filter((r) => r.status === 'SUSPICIOUS').length,
      highRisk: reports.filter((r) => r.status === 'HIGH_RISK').length,
    }),
    [reports],
  );

  return (
    <div className="space-y-6 pb-10">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="cobalt-pill">
            <FileCheck2 className="h-3.5 w-3.5 text-[#2563EB] dark:text-[#22D3EE]" />
            <span>Verification History</span>
          </span>
          <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
            Verification Reports History
          </h1>
          <p className="mt-1 text-sm text-[#475569] dark:text-[#94A3B8]">
            Browse your 30 most recent product, certificate, and pre-purchase link checks.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link to="/report/demo" className="saas-btn-primary px-4 py-2 text-xs">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Open Latest Report</span>
          </Link>
          <button
            type="button"
            onClick={() => void loadReports()}
            disabled={loading}
            className="saas-btn-secondary px-4 py-2 text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-[#2563EB] dark:text-[#22D3EE] ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Summary Stat Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          {
            label: 'Total Saved',
            value: stats.total,
            cls: 'border-[#E2E8F0] bg-white text-[#2563EB] dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#60A5FA]',
          },
          { label: 'Verified', value: stats.verified, cls: 'status-verified' },
          { label: 'Suspicious', value: stats.suspicious, cls: 'status-suspicious' },
          { label: 'High Risk', value: stats.highRisk, cls: 'status-high-risk' },
        ].map((stat) => (
          <div key={stat.label} className={`rounded-3xl border px-4 py-4 text-center shadow-sm ${stat.cls}`}>
            <div className="font-display text-2xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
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
        <div className="flex flex-wrap gap-1.5 rounded-full bg-slate-100/90 p-1 dark:bg-[#070B14]">
          {(['ALL', 'PRODUCT', 'CERTIFICATE', 'LINK'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setTypeFilter(tab)}
              className={[
                'rounded-full px-3.5 py-1.5 font-mono text-[11px] font-semibold transition',
                typeFilter === tab
                  ? 'bg-[#0F172A] text-white shadow-sm dark:bg-[#2563EB]'
                  : 'text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]',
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
            placeholder="Search name, ID, or status…"
            className="saas-input py-2 pl-9 text-xs"
          />
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="status-high-risk rounded-2xl border p-5 text-sm">
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[#EF4444]" />
            <div>
              <p className="font-bold">Unable to load reports</p>
              <p className="mt-1 text-xs">{error.message}</p>
            </div>
          </div>
        </div>
      )}

      {/* Loading / Empty / Table */}
      {loading && reports.length === 0 ? (
        <div className="saas-card flex min-h-[260px] flex-col items-center justify-center gap-3 text-[#64748B] dark:text-[#94A3B8]">
          <Loader2 className="h-7 w-7 animate-spin text-[#2563EB] dark:text-[#22D3EE]" />
          <span className="font-mono text-xs">Loading verification history…</span>
        </div>
      ) : filtered.length === 0 ? (
        <div className="saas-card flex min-h-[260px] flex-col items-center justify-center p-8 text-center">
          <div className="cobalt-icon-circle mb-3 h-12 w-12">
            <FileCheck2 className="h-6 w-6" />
          </div>
          <h2 className="font-display text-lg font-bold text-[#0F172A] dark:text-[#F8FAFC]">
            {reports.length === 0 ? 'No verifications saved yet' : 'No matching reports'}
          </h2>
          <p className="mt-2 max-w-md text-xs leading-relaxed text-[#64748B] dark:text-[#94A3B8]">
            {reports.length === 0
              ? 'Run a 3D product scan, certificate forensic check, or pre-purchase link scan to build your verification history.'
              : 'Try clearing your search or switching the verification type filter.'}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2.5">
            <Link to="/verify/product" className="saas-btn-primary px-4 py-2 text-xs">
              Scan 3D Product
            </Link>
            <Link to="/verify/certificate" className="saas-btn-secondary px-4 py-2 text-xs">
              Verify Certificate
            </Link>
            <Link to="/report/demo" className="saas-btn-secondary px-4 py-2 text-xs">
              View Sample Report
            </Link>
          </div>
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="saas-card hidden overflow-x-auto md:block">
            <table className="w-full min-w-[720px] text-left text-xs">
              <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] font-mono text-[10px] uppercase tracking-wider text-[#64748B] dark:border-[#1E293B] dark:bg-[#070B14] dark:text-[#94A3B8]">
                <tr>
                  <th className="px-5 py-3.5">Type</th>
                  <th className="px-5 py-3.5">Input Name</th>
                  <th className="px-5 py-3.5">Trust Score</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5">Date</th>
                  <th className="px-5 py-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white dark:divide-[#1E293B] dark:bg-[#0F172A]">
                {filtered.map((item) => {
                  const typeMeta = getTypeMeta(item.type);
                  const TypeIcon = typeMeta.icon;
                  const statusMeta = getOfficialStatusMeta(item.status);
                  return (
                    <tr
                      key={item.id}
                      className="transition hover:bg-slate-50/80 dark:hover:bg-[#1E293B]/45"
                    >
                      <td className="px-5 py-3.5">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold ${typeMeta.classes}`}
                        >
                          <TypeIcon className="h-3 w-3" />
                          {typeMeta.label}
                        </span>
                      </td>
                      <td className="max-w-[260px] px-5 py-3.5">
                        <div className="truncate font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                          {item.inputName}
                        </div>
                        <div className="font-mono text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                          {item.id}
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        <span className="inline-flex rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 font-mono text-xs font-bold text-[#0F172A] dark:border-[#1E293B] dark:bg-[#070B14] dark:text-[#F8FAFC]">
                          {item.trustScore}/100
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
                          className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3.5 py-1.5 font-semibold text-[#1D4ED8] transition hover:bg-[#2563EB] hover:text-white dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-[#60A5FA] dark:hover:bg-[#2563EB] dark:hover:text-white"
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

          {/* Mobile Card List */}
          <div className="space-y-3 md:hidden">
            {filtered.map((item) => {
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
                    <h2 className="truncate text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      {item.inputName}
                    </h2>
                    <p className="mt-0.5 font-mono text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                      {formatDate(item.createdAt)}
                    </p>
                  </div>
                  <div className="flex items-center justify-between border-t border-slate-100 pt-3 dark:border-[#1E293B]">
                    <span className={`font-mono text-sm font-bold ${statusMeta.textClass}`}>
                      Score: {item.trustScore}/100
                    </span>
                    <Link
                      to={`/report/${item.id}`}
                      className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-[#1D4ED8] dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-[#60A5FA]"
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

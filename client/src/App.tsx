import { Component, lazy, Suspense, type ErrorInfo, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Loader2, RefreshCw, ShieldAlert } from 'lucide-react';
import { Layout } from './components/Layout';
import { SettingsProvider } from './context/SettingsContext';
import { Home } from './pages/Home';

const ProductVerify = lazy(() =>
  import('./pages/ProductVerify').then((m) => ({ default: m.ProductVerify })),
);
const CertVerify = lazy(() =>
  import('./pages/CertVerify').then((m) => ({ default: m.CertVerify })),
);
const QrVerify = lazy(() =>
  import('./pages/QrVerify').then((m) => ({ default: m.QrVerify })),
);
const ReportsPage = lazy(() =>
  import('./pages/ReportsPage').then((m) => ({ default: m.ReportsPage })),
);
const ReportPage = lazy(() =>
  import('./pages/ReportPage').then((m) => ({ default: m.ReportPage })),
);
const PassportPage = lazy(() =>
  import('./pages/PassportPage').then((m) => ({ default: m.PassportPage })),
);

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class AppErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  public state: ErrorBoundaryState = { hasError: false, message: '' };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected rendering error occurred.',
    };
  }

  public componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('TRUSTMARK AI ErrorBoundary caught:', error, info);
  }

  private handleReload = (): void => {
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#F9FAFB] px-4 py-12 text-[#1E293B] dark:bg-[#0B0F14] dark:text-[#F8FAFC]">
          <div className="w-full max-w-md rounded-[26px] border border-slate-200 bg-white p-7 text-center shadow-[0_18px_48px_-16px_rgba(15,23,42,0.12)] dark:border-slate-800 dark:bg-[#131A22]">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#ECFCCB] text-[#111827] ring-1 ring-[#D9F99D] dark:bg-[#A3E635]/15 dark:text-[#BEF264] dark:ring-[#A3E635]/30">
              <ShieldAlert className="h-7 w-7" />
            </div>
            <h1 className="font-display text-xl font-extrabold tracking-tight">
              View Needs a Quick Refresh
            </h1>
            <p className="mt-2 text-sm text-[#475569] dark:text-slate-300">
              TRUSTMARK AI paused safely after an update or temporary glitch. Tap below to reload cleanly.
            </p>
            {this.state.message && (
              <p className="mt-3 truncate rounded-xl bg-slate-100 px-3 py-2 font-mono text-[11px] text-[#64748B] dark:bg-[#0B0F14] dark:text-slate-400">
                {this.state.message}
              </p>
            )}
            <button
              type="button"
              onClick={this.handleReload}
              className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#C4F936] to-[#A3E635] px-5 py-3 text-sm font-semibold text-[#111827] shadow-[0_10px_24px_-6px_rgba(163,230,53,0.65)] transition hover:brightness-95"
            >
              <RefreshCw className="h-4 w-4" />
              <span>Tap to Reload</span>
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function RouteLoader() {
  return (
    <div className="flex min-h-[360px] flex-col items-center justify-center gap-3 text-[#64748B] dark:text-[#94A3B8]">
      <Loader2 className="h-7 w-7 animate-spin text-[#65A30D] dark:text-[#A3E635]" />
      <span className="font-mono text-xs">Loading workspace…</span>
    </div>
  );
}

export function App() {
  return (
    <AppErrorBoundary>
      <SettingsProvider>
        <BrowserRouter>
          <Layout>
            <Suspense fallback={<RouteLoader />}>
              <Routes>
                <Route path="/" element={<Home />} />
                <Route path="/verify/product" element={<ProductVerify />} />
                <Route path="/verify/certificate" element={<CertVerify />} />
                <Route path="/verify/qr" element={<QrVerify />} />
                <Route path="/reports" element={<ReportsPage />} />
                <Route path="/report/:id" element={<ReportPage />} />
                <Route path="/passport/:hash" element={<PassportPage />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </Layout>
        </BrowserRouter>
      </SettingsProvider>
    </AppErrorBoundary>
  );
}

export default App;

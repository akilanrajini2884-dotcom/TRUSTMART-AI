import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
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

function RouteLoader() {
  return (
    <div className="flex min-h-[360px] flex-col items-center justify-center gap-3 text-[#64748B] dark:text-[#94A3B8]">
      <Loader2 className="h-7 w-7 animate-spin text-[#2563EB] dark:text-[#22D3EE]" />
      <span className="font-mono text-xs">Loading workspace…</span>
    </div>
  );
}

export function App() {
  return (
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
  );
}

export default App;

import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { SettingsProvider } from './context/SettingsContext';
import { CertVerify } from './pages/CertVerify';
import { Home } from './pages/Home';
import { PassportPage } from './pages/PassportPage';
import { ProductVerify } from './pages/ProductVerify';
import { ReportPage } from './pages/ReportPage';
import { ReportsPage } from './pages/ReportsPage';

export function App() {
  return (
    <SettingsProvider>
      <BrowserRouter>
        <Layout>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/verify/product" element={<ProductVerify />} />
            <Route path="/verify/certificate" element={<CertVerify />} />
            <Route path="/reports" element={<ReportsPage />} />
            <Route path="/report/:id" element={<ReportPage />} />
            <Route path="/passport/:hash" element={<PassportPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Layout>
      </BrowserRouter>
    </SettingsProvider>
  );
}

export default App;

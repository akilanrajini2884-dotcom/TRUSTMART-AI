import { type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { Navbar } from './Navbar';
import { SettingsDrawer } from './SettingsDrawer';

interface LayoutProps {
  children: ReactNode;
}

export function Layout({ children }: LayoutProps) {
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <SettingsDrawer />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
        {children}
      </main>
      <footer className="border-t border-[#E2EFE7] bg-[#F6FBF8] py-6">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-4 text-xs text-[#64748B] sm:flex-row sm:px-6 lg:px-8">
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#16A34A] text-white">
              <ShieldCheck className="h-3.5 w-3.5" />
            </span>
            <span className="font-display font-bold text-[#0F172A]">TRUSTMARK AI</span>
            <span>© {new Date().getFullYear()}</span>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-4 text-[11px] font-medium">
            <Link to="/verify/product" className="hover:text-[#15803D]">
              3D Product Studio
            </Link>
            <Link to="/verify/certificate" className="hover:text-[#15803D]">
              Certificate Forensics
            </Link>
            <Link to="/reports" className="hover:text-[#15803D]">
              Reports History
            </Link>
            <Link to="/passport/latest" className="hover:text-[#15803D]">
              Digital Passport
            </Link>
          </div>
          <span className="font-medium text-[#15803D]">
            Verify Authenticity. Detect Fraud. Build Digital Trust.
          </span>
        </div>
      </footer>
    </div>
  );
}

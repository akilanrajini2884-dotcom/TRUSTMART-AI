import { type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { MobileBottomNav } from './MobileBottomNav';
import { Navbar } from './Navbar';
import { PwaInstallUi } from './PwaInstallUi';
import { SettingsDrawer } from './SettingsDrawer';

interface LayoutProps {
  children: ReactNode;
}

export function Layout({ children }: LayoutProps) {
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <SettingsDrawer />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 pb-24 pt-5 sm:px-6 sm:pt-7 md:pb-8 lg:px-8">
        {children}
      </main>
      <footer className="mb-16 border-t border-[#E2E8F0] bg-white/70 py-6 backdrop-blur-sm dark:border-[#1E293B] dark:bg-[#070B14]/80 md:mb-0">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-4 text-xs text-[#64748B] dark:text-[#94A3B8] sm:flex-row sm:px-6 lg:px-8">
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-gradient-to-br from-[#2563EB] to-[#06B6D4] text-white shadow-sm">
              <ShieldCheck className="h-3.5 w-3.5" />
            </span>
            <span className="font-display font-bold text-[#0F172A] dark:text-[#F8FAFC]">
              TRUSTMARK AI
            </span>
            <span>© {new Date().getFullYear()}</span>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-4 text-[11px] font-medium">
            <Link to="/verify/product" className="hover:text-[#2563EB] dark:hover:text-[#22D3EE]">
              Product Check
            </Link>
            <Link to="/verify/certificate" className="hover:text-[#2563EB] dark:hover:text-[#22D3EE]">
              Certificate Forensics
            </Link>
            <Link to="/verify/qr" className="hover:text-[#2563EB] dark:hover:text-[#22D3EE]">
              QR &amp; Serial
            </Link>
            <Link to="/reports" className="hover:text-[#2563EB] dark:hover:text-[#22D3EE]">
              Reports History
            </Link>
            <Link to="/passport/latest" className="hover:text-[#2563EB] dark:hover:text-[#22D3EE]">
              Digital Passport
            </Link>
          </div>
          <span className="font-medium text-[#2563EB] dark:text-[#22D3EE]">
            Verify Authenticity. Detect Fraud. Build Digital Trust.
          </span>
        </div>
      </footer>
      <MobileBottomNav />
      <PwaInstallUi />
    </div>
  );
}

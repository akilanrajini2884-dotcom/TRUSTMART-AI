import { type ReactNode } from 'react';
import { Link } from 'react-router-dom';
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
      <footer className="mb-16 border-t border-slate-200/70 bg-white/95 py-6 md:bg-white/80 md:backdrop-blur-sm dark:border-slate-800 dark:bg-[#0B0F14] md:dark:bg-[#0B0F14]/85 md:mb-0">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-4 text-xs text-[#64748B] dark:text-slate-400 sm:flex-row sm:px-6 lg:px-8">
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#1E293B] text-[#A3E635]">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M12 2L21 7V17L12 22L3 17V7L12 2Z"
                  fill="#A3E635"
                />
                <path
                  d="M8.2 12.2L10.8 14.8L16 9.2"
                  stroke="#111827"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
            <span className="font-display font-bold text-[#1E293B] dark:text-[#F8FAFC]">
              TRUSTMARK <span className="text-[#84CC16] dark:text-[#A3E635]">AI</span>
            </span>
            <span>© {new Date().getFullYear()}</span>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-4 text-[11px] font-medium">
            <Link to="/verify/product" className="hover:text-[#65A30D] dark:hover:text-[#A3E635]">
              Product Check
            </Link>
            <Link to="/verify/certificate" className="hover:text-[#65A30D] dark:hover:text-[#A3E635]">
              Certificate Forensics
            </Link>
            <Link to="/verify/qr" className="hover:text-[#65A30D] dark:hover:text-[#A3E635]">
              QR &amp; Serial
            </Link>
            <Link to="/reports" className="hover:text-[#65A30D] dark:hover:text-[#A3E635]">
              Reports History
            </Link>
            <Link to="/passport/latest" className="hover:text-[#65A30D] dark:hover:text-[#A3E635]">
              Digital Passport
            </Link>
          </div>
          <span className="font-semibold text-[#65A30D] dark:text-[#A3E635]">
            Verify Authenticity. Detect Fraud. Build Digital Trust.
          </span>
        </div>
      </footer>
      <MobileBottomNav />
      <PwaInstallUi />
    </div>
  );
}

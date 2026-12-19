import { Link, useLocation } from 'react-router-dom';
import {
  ArrowRight,
  Box,
  FileCheck2,
  FileSearch,
  Moon,
  QrCode,
  Settings,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { useSettings } from '../context/SettingsContext';

interface NavItem {
  label: string;
  to: string;
  icon: typeof ShieldCheck;
  match: (pathname: string) => boolean;
}

const NAV_ITEMS: NavItem[] = [
  {
    label: 'Scanner',
    to: '/',
    icon: QrCode,
    match: (pathname) => pathname === '/',
  },
  {
    label: '3D Product',
    to: '/verify/product',
    icon: Box,
    match: (pathname) => pathname.startsWith('/verify/product'),
  },
  {
    label: 'Certificate',
    to: '/verify/certificate',
    icon: FileSearch,
    match: (pathname) => pathname.startsWith('/verify/certificate'),
  },
  {
    label: 'Report',
    to: '/reports',
    icon: FileCheck2,
    match: (pathname) => pathname === '/reports' || pathname.startsWith('/report/'),
  },
];

export function Navbar() {
  const { settings, toggleTheme, drawerOpen, openDrawer } = useSettings();
  const isDark = settings.theme === 'dark';
  const { pathname } = useLocation();
  const passportActive = pathname.startsWith('/passport');

  return (
    <header className="sticky top-0 z-50 select-none border-b border-slate-200/80 bg-white/85 pt-[env(safe-area-inset-top)] backdrop-blur-xl dark:border-slate-800 dark:bg-[#070B14]/85">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
        {/* Left: Settings Icon (Always) + Logo on Desktop */}
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={openDrawer}
            title="Settings"
            aria-label="Open settings"
            aria-expanded={drawerOpen}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E2E8F0] bg-slate-50 text-[#475569] shadow-sm transition hover:border-[#2563EB]/40 hover:bg-blue-50 hover:text-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25 dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#94A3B8] dark:hover:border-[#3B82F6]/50 dark:hover:bg-blue-500/15 dark:hover:text-[#22D3EE]"
          >
            <Settings className="h-[18px] w-[18px]" />
          </button>

          <Link
            to="/"
            className="group hidden min-w-0 items-center gap-2.5 focus:outline-none md:flex"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#2563EB] to-[#06B6D4] text-white shadow-glow-cobalt transition-transform duration-200 group-hover:scale-105">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1 font-display text-lg font-extrabold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
                <span>TRUSTMARK</span>
                <span className="ai-gradient-text">AI</span>
              </div>
              <p className="hidden truncate text-[10px] font-medium text-[#64748B] dark:text-[#94A3B8] lg:block">
                Verify Authenticity. Detect Fraud. Build Digital Trust.
              </p>
            </div>
          </Link>
        </div>

        {/* Center: Mobile Centered Logo (Clean Minimal Mobile Header) */}
        <Link
          to="/"
          className="flex items-center gap-2 focus:outline-none md:hidden"
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#2563EB] to-[#06B6D4] text-white shadow-glow-cobalt">
            <ShieldCheck className="h-4 w-4" />
          </div>
          <div className="flex items-center gap-1 font-display text-base font-extrabold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
            <span>TRUSTMARK</span>
            <span className="ai-gradient-text">AI</span>
          </div>
        </Link>

        {/* Center (Desktop): Cool-Slate Pill Bar with Deep Obsidian Active Pill */}
        <nav
          aria-label="Primary"
          className="hidden items-center gap-1 rounded-full border border-slate-200/80 bg-slate-100/90 p-1 dark:border-[#1E293B] dark:bg-[#0F172A] md:flex"
        >
          {NAV_ITEMS.map(({ label, to, icon: Icon, match }) => {
            const isActive = match(pathname);
            return (
              <Link
                key={to}
                to={to}
                aria-current={isActive ? 'page' : undefined}
                className={[
                  'inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm transition-all duration-200 lg:px-4',
                  isActive
                    ? 'bg-[#0F172A] font-semibold text-white shadow-sm dark:bg-gradient-to-r dark:from-[#2563EB] dark:to-[#06B6D4] dark:text-white'
                    : 'font-medium text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]',
                ].join(' ')}
              >
                <Icon
                  className={`h-4 w-4 ${
                    isActive
                      ? 'text-[#22D3EE] dark:text-white'
                      : 'text-slate-400 dark:text-slate-500'
                  }`}
                />
                <span>{label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Right: Theme Toggle (Always) + Passport CTA (Desktop) */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            title={isDark ? 'Light Mode' : 'Dark Mode'}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-[#E2E8F0] bg-white text-[#475569] shadow-sm transition hover:border-[#2563EB]/40 hover:bg-blue-50 hover:text-[#2563EB] dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#94A3B8] dark:hover:border-[#3B82F6]/50 dark:hover:text-[#22D3EE]"
          >
            {isDark ? <Sun className="h-4 w-4 text-[#22D3EE]" /> : <Moon className="h-4 w-4" />}
          </button>

          <Link
            to="/passport/latest"
            aria-current={passportActive ? 'page' : undefined}
            className="saas-btn-primary hidden px-5 py-2.5 md:inline-flex"
          >
            <span>Passport</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </header>
  );
}

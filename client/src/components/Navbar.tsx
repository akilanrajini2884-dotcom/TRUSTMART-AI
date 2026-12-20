import { Link, useLocation } from 'react-router-dom';
import {
  ArrowRight,
  Box,
  FileCheck2,
  FileSearch,
  Home,
  Moon,
  QrCode,
  Settings,
  Sun,
} from 'lucide-react';
import { useSettings } from '../context/SettingsContext';

interface NavItem {
  label: string;
  to: string;
  icon: typeof Home;
  match: (pathname: string) => boolean;
}

const NAV_ITEMS: NavItem[] = [
  { label: 'Home', to: '/', icon: Home, match: (p) => p === '/' },
  { label: 'Product', to: '/verify/product', icon: Box, match: (p) => p.startsWith('/verify/product') },
  { label: 'Certificate', to: '/verify/certificate', icon: FileSearch, match: (p) => p.startsWith('/verify/certificate') },
  { label: 'QR / Serial', to: '/verify/qr', icon: QrCode, match: (p) => p.startsWith('/verify/qr') },
  { label: 'Reports', to: '/reports', icon: FileCheck2, match: (p) => p === '/reports' || p.startsWith('/report/') },
];

/** Geometric Deep Charcoal hexagon badge filled with vibrant Electric Lime. */
function BrandHexLogo({ size = 40 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      className="shrink-0 drop-shadow-[0_6px_14px_rgba(132,204,22,0.4)] transition-transform duration-200 group-hover:scale-105"
      aria-hidden="true"
    >
      <path
        d="M20 2.5L35 11.2V28.8L20 37.5L5 28.8V11.2L20 2.5Z"
        fill="#1E293B"
      />
      <path
        d="M20 6L31.8 12.8V27.2L20 34L8.2 27.2V12.8L20 6Z"
        fill="#A3E635"
      />
      <path
        d="M14.2 20.5L18.2 24.4L26.2 15.6"
        stroke="#111827"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Navbar() {
  const { settings, toggleTheme, drawerOpen, openDrawer } = useSettings();
  const isDark = settings.theme === 'dark';
  const { pathname } = useLocation();
  const passportActive = pathname.startsWith('/passport');

  return (
    <header className="sticky top-0 z-50 select-none border-b border-slate-200/70 bg-[#F9FAFB]/95 pt-[env(safe-area-inset-top)] md:bg-[#F9FAFB]/85 md:backdrop-blur-xl dark:border-slate-800/80 dark:bg-[#0B0F14]/95 md:dark:bg-[#0B0F14]/85">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
        {/* Left: Settings Gear (ALWAYS first) + Geometric Brand Logo on Desktop */}
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={openDrawer}
            title="Settings"
            aria-label="Open settings"
            aria-expanded={drawerOpen}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-slate-200/80 bg-white text-[#1E293B] shadow-[0_4px_14px_rgba(15,23,42,0.05)] transition hover:border-[#A3E635] hover:bg-[#ECFCCB] hover:text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#A3E635]/40 dark:border-slate-800 dark:bg-[#131A22] dark:text-slate-300 dark:hover:border-[#A3E635]/50 dark:hover:bg-[#A3E635]/15 dark:hover:text-[#BEF264]"
          >
            <Settings className="h-[18px] w-[18px]" />
          </button>

          <Link to="/" className="group hidden min-w-0 items-center gap-2.5 focus:outline-none md:flex">
            <BrandHexLogo size={38} />
            <div className="min-w-0">
              <div className="flex items-center gap-1 font-display text-lg font-extrabold tracking-tight text-[#1E293B] dark:text-[#F8FAFC]">
                <span>TRUSTMARK</span>
                <span className="text-[#84CC16] dark:text-[#A3E635]">AI</span>
              </div>
              <p className="hidden truncate text-[10px] font-medium text-[#64748B] dark:text-slate-400 lg:block">
                Verify Authenticity. Detect Fraud. Build Digital Trust.
              </p>
            </div>
          </Link>
        </div>

        {/* Mobile Centered Brand Logo */}
        <Link to="/" className="group flex items-center gap-2 focus:outline-none md:hidden">
          <BrandHexLogo size={32} />
          <div className="flex items-center gap-1 font-display text-base font-extrabold tracking-tight text-[#1E293B] dark:text-[#F8FAFC]">
            <span>TRUSTMARK</span>
            <span className="text-[#84CC16] dark:text-[#A3E635]">AI</span>
          </div>
        </Link>

        {/* Center: Floating White Pill Dock with Soft Pastel-Lime Active Pill */}
        <nav
          aria-label="Primary"
          className="hidden items-center gap-1 rounded-full border border-slate-100 bg-white/95 p-1.5 shadow-[0_8px_30px_rgba(15,23,42,0.06)] dark:border-slate-800 dark:bg-[#131A22]/95 md:flex"
        >
          {NAV_ITEMS.map(({ label, to, icon: Icon, match }) => {
            const isActive = match(pathname);
            return (
              <Link
                key={to}
                to={to}
                aria-current={isActive ? 'page' : undefined}
                className={[
                  'inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs transition-all duration-200 lg:px-4 lg:text-sm',
                  isActive
                    ? 'bg-gradient-to-r from-[#D9F99D] to-[#BEF264] font-semibold text-[#111827] shadow-[0_4px_12px_rgba(132,204,22,0.28)] dark:from-[#A3E635] dark:to-[#84CC16] dark:text-[#111827]'
                    : 'font-medium text-[#475569] hover:bg-slate-50 hover:text-[#1E293B] dark:text-slate-300 dark:hover:bg-slate-800/70 dark:hover:text-[#F8FAFC]',
                ].join(' ')}
              >
                <Icon
                  className={`h-4 w-4 ${
                    isActive ? 'text-[#111827]' : 'text-slate-400 dark:text-slate-500'
                  }`}
                />
                <span>{label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Right: Clean Theme Toggle Pill + Deep Charcoal Passport CTA */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            title={isDark ? 'Light Mode' : 'Dark Mode'}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200/80 bg-white text-[#1E293B] shadow-[0_4px_14px_rgba(15,23,42,0.05)] transition hover:border-[#A3E635] hover:bg-[#ECFCCB] dark:border-slate-800 dark:bg-[#131A22] dark:text-[#BEF264] dark:hover:border-[#A3E635]/50"
          >
            {isDark ? <Sun className="h-4 w-4 text-[#A3E635]" /> : <Moon className="h-4 w-4" />}
          </button>

          <Link
            to="/passport/latest"
            aria-current={passportActive ? 'page' : undefined}
            className="hidden items-center gap-2 rounded-full bg-[#1E293B] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#0F172A] dark:bg-[#A3E635] dark:text-[#111827] dark:hover:bg-[#BEF264] md:inline-flex"
          >
            <span>Passport</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </header>
  );
}

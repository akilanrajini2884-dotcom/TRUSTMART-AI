import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  ArrowRight,
  Box,
  FileCheck2,
  FileSearch,
  Menu,
  Moon,
  QrCode,
  Settings,
  ShieldCheck,
  Sun,
  X,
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
  const [mobileOpen, setMobileOpen] = useState(false);
  const { settings, toggleTheme, drawerOpen, openDrawer } = useSettings();
  const isDark = settings.theme === 'dark';
  const { pathname } = useLocation();
  const passportActive = pathname.startsWith('/passport');

  return (
    <header className="sticky top-0 z-50 border-b border-slate-100 bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
        {/* Far Left: Settings Trigger + Brand Wordmark */}
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              openDrawer();
            }}
            title="Settings"
            aria-label="Open settings"
            aria-expanded={drawerOpen}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E2EFE7] bg-[#F4F9F6] text-[#475569] shadow-sm transition hover:border-[#16A34A] hover:bg-[#E6F7EC] hover:text-[#15803D] focus:outline-none focus:ring-2 focus:ring-[#16A34A]/25"
          >
            <Settings className="h-[18px] w-[18px]" />
          </button>

          <Link
            to="/"
            className="group flex min-w-0 items-center gap-2.5 focus:outline-none"
            onClick={() => setMobileOpen(false)}
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#16A34A] text-white shadow-sm shadow-emerald-700/25 transition-transform duration-200 group-hover:scale-105">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1 font-display text-lg font-extrabold tracking-tight text-[#0F172A]">
                <span>TRUSTMARK</span>
                <span className="text-[#16A34A]">AI</span>
              </div>
              <p className="hidden truncate text-[10px] font-medium text-[#64748B] sm:block">
                Verify Authenticity. Detect Fraud. Build Digital Trust.
              </p>
            </div>
          </Link>
        </div>

        {/* Center: Clean Horizontal Nav Links */}
        <nav aria-label="Primary" className="hidden items-center gap-1 lg:flex">
          {NAV_ITEMS.map(({ label, to, icon: Icon, match }) => {
            const isActive = match(pathname);
            return (
              <Link
                key={to}
                to={to}
                aria-current={isActive ? 'page' : undefined}
                className={[
                  'relative inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm transition-all duration-200',
                  isActive
                    ? 'bg-[#E6F7EC] font-semibold text-[#15803D]'
                    : 'font-medium text-[#475569] hover:bg-[#F4F9F6] hover:text-[#0F172A]',
                ].join(' ')}
              >
                <Icon className={`h-4 w-4 ${isActive ? 'text-[#16A34A]' : 'text-slate-400'}`} />
                <span>{label}</span>
                {isActive && (
                  <span className="absolute bottom-0.5 left-1/2 h-0.5 w-6 -translate-x-1/2 rounded-full bg-[#16A34A]" />
                )}
              </Link>
            );
          })}
        </nav>

        {/* Right: Theme Toggle + Solid Vibrant Green Passport CTA */}
        <div className="hidden items-center gap-2.5 lg:flex">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            title={isDark ? 'Light Mode' : 'Dark Mode'}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white text-[#475569] shadow-sm transition hover:border-[#CBEAD6] hover:bg-[#F4F9F6] hover:text-[#15803D]"
          >
            {isDark ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
          </button>

          <Link
            to="/passport/latest"
            aria-current={passportActive ? 'page' : undefined}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#16A34A] px-5 py-2.5 text-sm font-semibold text-white shadow-glow-emerald transition hover:bg-[#15803D]"
          >
            <span>Passport</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {/* Mobile Controls */}
        <div className="flex items-center gap-2 lg:hidden">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-[#475569]"
          >
            {isDark ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label="Toggle navigation menu"
            aria-expanded={mobileOpen}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#E2EFE7] bg-[#F4F9F6] text-[#0F172A] transition hover:border-[#16A34A]"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <nav
          aria-label="Mobile"
          className="border-t border-slate-100 bg-white px-4 pb-4 pt-2 shadow-lg shadow-slate-900/5 lg:hidden"
        >
          <div className="flex flex-col gap-1">
            {NAV_ITEMS.map(({ label, to, icon: Icon, match }) => {
              const isActive = match(pathname);
              return (
                <Link
                  key={to}
                  to={to}
                  onClick={() => setMobileOpen(false)}
                  aria-current={isActive ? 'page' : undefined}
                  className={[
                    'inline-flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm transition',
                    isActive
                      ? 'bg-[#E6F7EC] font-semibold text-[#15803D]'
                      : 'font-medium text-[#475569] hover:bg-[#F4F9F6] hover:text-[#0F172A]',
                  ].join(' ')}
                >
                  <Icon className="h-4 w-4" />
                  <span>{label}</span>
                </Link>
              );
            })}
            <Link
              to="/passport/latest"
              onClick={() => setMobileOpen(false)}
              className="mt-2 inline-flex items-center justify-center gap-2 rounded-full bg-[#16A34A] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#15803D]"
            >
              <QrCode className="h-4 w-4" />
              <span>Public Passport</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </nav>
      )}
    </header>
  );
}

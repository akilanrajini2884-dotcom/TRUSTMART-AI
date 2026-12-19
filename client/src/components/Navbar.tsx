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
    <header className="sticky top-0 z-50 select-none border-b border-slate-200/80 bg-white/85 pt-[env(safe-area-inset-top)] backdrop-blur-xl dark:border-slate-800 dark:bg-[#070B14]/85">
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
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E2E8F0] bg-slate-50 text-[#475569] shadow-sm transition hover:border-[#2563EB]/40 hover:bg-blue-50 hover:text-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25 dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#94A3B8] dark:hover:border-[#3B82F6]/50 dark:hover:bg-blue-500/15 dark:hover:text-[#22D3EE]"
          >
            <Settings className="h-[18px] w-[18px]" />
          </button>

          <Link
            to="/"
            className="group flex min-w-0 items-center gap-2.5 focus:outline-none"
            onClick={() => setMobileOpen(false)}
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#2563EB] to-[#06B6D4] text-white shadow-glow-cobalt transition-transform duration-200 group-hover:scale-105">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1 font-display text-lg font-extrabold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
                <span>TRUSTMARK</span>
                <span className="ai-gradient-text">AI</span>
              </div>
              <p className="hidden truncate text-[10px] font-medium text-[#64748B] dark:text-[#94A3B8] sm:block">
                Verify Authenticity. Detect Fraud. Build Digital Trust.
              </p>
            </div>
          </Link>
        </div>

        {/* Center: Cool-Slate Pill Bar with Deep Obsidian Active Pill */}
        <nav
          aria-label="Primary"
          className="hidden items-center gap-1 rounded-full border border-slate-200/80 bg-slate-100/90 p-1 dark:border-[#1E293B] dark:bg-[#0F172A] lg:flex"
        >
          {NAV_ITEMS.map(({ label, to, icon: Icon, match }) => {
            const isActive = match(pathname);
            return (
              <Link
                key={to}
                to={to}
                aria-current={isActive ? 'page' : undefined}
                className={[
                  'inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-sm transition-all duration-200',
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

        {/* Right: Theme Toggle + Deep Obsidian Passport CTA */}
        <div className="hidden items-center gap-2.5 lg:flex">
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
            className="saas-btn-primary px-5 py-2.5"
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
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E2E8F0] bg-white text-[#475569] dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#22D3EE]"
          >
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label="Toggle navigation menu"
            aria-expanded={mobileOpen}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#E2E8F0] bg-slate-50 text-[#0F172A] transition hover:border-[#2563EB] dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#F8FAFC]"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Dropdown Drawer */}
      {mobileOpen && (
        <nav
          aria-label="Mobile"
          className="border-t border-slate-200/80 bg-white px-4 pb-4 pt-2 shadow-lg shadow-slate-900/10 dark:border-[#1E293B] dark:bg-[#0F172A] lg:hidden"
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
                      ? 'bg-[#0F172A] font-semibold text-white dark:bg-gradient-to-r dark:from-[#2563EB] dark:to-[#06B6D4]'
                      : 'font-medium text-[#475569] hover:bg-slate-100 hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:bg-[#1E293B] dark:hover:text-[#F8FAFC]',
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
              className="saas-btn-primary mt-2 w-full py-2.5"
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

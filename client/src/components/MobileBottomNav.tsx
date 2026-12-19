import { Link, useLocation } from 'react-router-dom';
import {
  Box,
  FileCheck2,
  FileSearch,
  QrCode,
  Stamp,
} from 'lucide-react';

const MOBILE_NAV_ITEMS = [
  {
    label: 'Scanner',
    to: '/',
    icon: QrCode,
    match: (p: string) => p === '/',
  },
  {
    label: '3D',
    to: '/verify/product',
    icon: Box,
    match: (p: string) => p.startsWith('/verify/product'),
  },
  {
    label: 'Certificate',
    to: '/verify/certificate',
    icon: FileSearch,
    match: (p: string) => p.startsWith('/verify/certificate'),
  },
  {
    label: 'Reports',
    to: '/reports',
    icon: FileCheck2,
    match: (p: string) => p === '/reports' || p.startsWith('/report/'),
  },
  {
    label: 'Passport',
    to: '/passport/latest',
    icon: Stamp,
    match: (p: string) => p.startsWith('/passport'),
  },
] as const;

export function MobileBottomNav() {
  const { pathname } = useLocation();

  return (
    <nav
      aria-label="Mobile bottom navigation"
      className="fixed inset-x-0 bottom-0 z-40 select-none border-t border-slate-200/80 bg-white/95 px-2 pb-[env(safe-area-inset-bottom)] pt-1.5 backdrop-blur-xl dark:border-[#1E293B] dark:bg-[#0F172A]/95 md:hidden"
    >
      <div className="mx-auto grid max-w-lg grid-cols-5 gap-1">
        {MOBILE_NAV_ITEMS.map(({ label, to, icon: Icon, match }) => {
          const active = match(pathname);
          return (
            <Link
              key={to}
              to={to}
              aria-current={active ? 'page' : undefined}
              className={[
                'relative flex flex-col items-center justify-center gap-0.5 rounded-2xl px-1 py-1.5 text-[10px] font-semibold transition-colors',
                active
                  ? 'text-[#2563EB] dark:text-[#22D3EE]'
                  : 'text-[#64748B] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]',
              ].join(' ')}
            >
              {active && (
                <span className="absolute -top-1.5 h-0.5 w-8 rounded-full bg-gradient-to-r from-[#2563EB] to-[#06B6D4]" />
              )}
              <span
                className={[
                  'flex h-7 w-10 items-center justify-center rounded-full transition-colors',
                  active
                    ? 'bg-blue-50 text-[#2563EB] dark:bg-blue-500/20 dark:text-[#22D3EE]'
                    : 'bg-transparent',
                ].join(' ')}
              >
                <Icon className="h-[18px] w-[18px]" />
              </span>
              <span className="truncate">{label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

export default MobileBottomNav;

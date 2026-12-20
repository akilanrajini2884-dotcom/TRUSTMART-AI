import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  MoreVertical,
  Share,
  Smartphone,
  X,
} from 'lucide-react';
import { useSettings } from '../context/SettingsContext';
import type { InstallPlatform } from '../hooks/usePWAInstall';

const DISMISS_KEY = 'trustmark-pwa-chip-dismissed';

interface GuideContent {
  title: string;
  subtitle: string;
  steps: Array<{ heading: string; detail: string }>;
}

function getGuideContent(platform: InstallPlatform): GuideContent {
  switch (platform) {
    case 'in-app':
      return {
        title: 'Open in Chrome or Safari to Install',
        subtitle:
          'In-app browsers (WhatsApp, Instagram, Telegram) block home-screen installation.',
        steps: [
          {
            heading: 'Tap the menu (⋮ or Share) in this viewer',
            detail: 'Look in the top-right or bottom-right corner of the in-app window.',
          },
          {
            heading: 'Select "Open in Chrome" or "Open in Safari"',
            detail: 'Then tap "Install App" inside TRUSTMARK AI for true 1-tap installation.',
          },
        ],
      };
    case 'ios':
      return {
        title: 'Install on iPhone / iPad',
        subtitle: 'Add TRUSTMARK AI to your Home Screen in 2 quick taps on Safari.',
        steps: [
          {
            heading: 'Tap the Share icon at the bottom of Safari',
            detail: 'It looks like a square with an upward arrow pointing out.',
          },
          {
            heading: 'Scroll down & tap "Add to Home Screen"',
            detail: 'Tap "Add" in the top-right corner to launch TRUSTMARK AI full-screen.',
          },
        ],
      };
    case 'android-chrome':
      return {
        title: 'Install on Android Chrome',
        subtitle: 'The automatic prompt is paused right now — install manually in 2 taps.',
        steps: [
          {
            heading: 'Tap the Chrome menu (⋮) in the top-right corner',
            detail: 'Located beside the address bar.',
          },
          {
            heading: 'Tap "Install app" or "Add to Home screen"',
            detail: 'Confirm "Install" to add the TRUSTMARK AI shield icon to your phone.',
          },
        ],
      };
    case 'desktop':
    default:
      return {
        title: 'Install TRUSTMARK AI App',
        subtitle: 'Keep 3D verification and certificate forensics one click away.',
        steps: [
          {
            heading: 'Click the install icon in your address bar (or menu ⋮)',
            detail: 'Available on Chrome, Edge, and Brave desktop browsers.',
          },
          {
            heading: 'Select "Install TRUSTMARK AI"',
            detail: 'Opens in its own fast, standalone app window with offline caching.',
          },
        ],
      };
  }
}

export function PwaInstallUi() {
  const {
    isPwaInstalled,
    canInstallPwa,
    pwaPlatform,
    installGuideOpen,
    openInstallGuide,
    closeInstallGuide,
    installToast,
    promptInstallPwa,
  } = useSettings();

  const [chipDismissed, setChipDismissed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(DISMISS_KEY) === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (!installGuideOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeInstallGuide();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [installGuideOpen, closeInstallGuide]);

  const handleChipDismiss = () => {
    setChipDismissed(true);
    try {
      localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // Ignore storage restrictions.
    }
  };

  const handleChipInstall = async () => {
    const outcome = await promptInstallPwa();
    if (outcome === 'guide') {
      openInstallGuide();
    }
  };

  const guide = getGuideContent(pwaPlatform);

  return (
    <>
      {/* Compact Dismissible Floating "Install App" Chip (Mobile Only) */}
      {!isPwaInstalled && !chipDismissed && (
        <div
          className="fixed left-4 z-40 flex items-center gap-1 rounded-full border border-[#D9F99D] bg-white/95 p-1 pr-1.5 shadow-lg shadow-slate-900/15 backdrop-blur-xl dark:border-[#A3E635]/40 dark:bg-[#131A22]/95 md:hidden"
          style={{ bottom: 'calc(5rem + env(safe-area-inset-bottom))' }}
        >
          <button
            type="button"
            onClick={() => void handleChipInstall()}
            className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#C4F936] to-[#A3E635] px-3 py-1.5 text-[11px] font-bold text-[#111827] shadow-sm active:scale-95"
          >
            {canInstallPwa ? (
              <Download className="h-3.5 w-3.5" />
            ) : (
              <Smartphone className="h-3.5 w-3.5" />
            )}
            <span>Install App</span>
          </button>
          <button
            type="button"
            onClick={handleChipDismiss}
            aria-label="Dismiss install app prompt"
            className="flex h-6 w-6 items-center justify-center rounded-full text-[#64748B] hover:bg-slate-100 hover:text-[#1E293B] dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Confirmation Toast */}
      {installToast && (
        <div
          role="status"
          className="fixed left-1/2 top-20 z-[80] flex -translate-x-1/2 items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-bold text-emerald-700 shadow-lg dark:border-emerald-500/40 dark:bg-[#131A22] dark:text-emerald-300"
        >
          <CheckCircle2 className="h-4 w-4 text-[#10B981]" />
          <span>{installToast}</span>
        </div>
      )}

      {/* Crisp Visual 2-Step Install Guide Popup */}
      {installGuideOpen && (
        <div
          className="fixed inset-0 z-[80] flex items-end justify-center bg-[#070B14]/55 p-4 backdrop-blur-sm sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-guide-title"
          onClick={closeInstallGuide}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="saas-card-elevated w-full max-w-sm p-6"
          >
            <div className="mb-4 flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <img
                  src="/pwa-192x192.png"
                  alt="TRUSTMARK AI icon"
                  className="h-11 w-11 rounded-2xl shadow-md"
                />
                <div>
                  <h3
                    id="pwa-guide-title"
                    className="font-display text-base font-extrabold text-[#1E293B] dark:text-[#F8FAFC]"
                  >
                    {guide.title}
                  </h3>
                  <p className="mt-0.5 text-[11px] leading-snug text-[#64748B] dark:text-[#94A3B8]">
                    {guide.subtitle}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeInstallGuide}
                aria-label="Close install instructions"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-slate-200/80 text-[#64748B] hover:border-[#84CC16] hover:text-[#65A30D] dark:border-slate-800 dark:text-[#94A3B8]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <ol className="space-y-2.5">
              {guide.steps.map((step, idx) => (
                <li
                  key={step.heading}
                  className="flex items-start gap-3 rounded-2xl border border-slate-200/80 bg-[#F8FAFC] p-3.5 dark:border-slate-800 dark:bg-[#0B0F14]"
                >
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#C4F936] to-[#84CC16] font-mono text-xs font-bold text-[#111827]">
                    {idx + 1}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[#1E293B] dark:text-[#F8FAFC]">
                      {idx === 0 &&
                        (pwaPlatform === 'ios' ? (
                          <Share className="h-3.5 w-3.5 text-[#65A30D] dark:text-[#BEF264]" />
                        ) : pwaPlatform === 'in-app' ? (
                          <ExternalLink className="h-3.5 w-3.5 text-[#65A30D] dark:text-[#BEF264]" />
                        ) : (
                          <MoreVertical className="h-3.5 w-3.5 text-[#65A30D] dark:text-[#BEF264]" />
                        ))}
                      <span>{step.heading}</span>
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-[#64748B] dark:text-[#94A3B8]">
                      {step.detail}
                    </p>
                  </div>
                </li>
              ))}
            </ol>

            <button
              type="button"
              onClick={closeInstallGuide}
              className="saas-btn-primary mt-5 w-full py-2.5 text-xs"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export default PwaInstallUi;

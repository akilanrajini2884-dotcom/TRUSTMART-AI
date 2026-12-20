import { useEffect, useState } from 'react';
import {
  Box,
  Check,
  Download,
  FlaskConical,
  Languages,
  Moon,
  RotateCcw,
  Settings,
  ShieldCheck,
  Smartphone,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import { useSettings } from '../context/SettingsContext';
import { dbClearAndReseed } from '../lib/localDb';

interface ToggleRowProps {
  id: string;
  label: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}

function ToggleRow({ id, label, description, checked, onChange }: ToggleRowProps) {
  return (
    <div className="flex items-start justify-between gap-3 py-2 first:pt-0 last:pb-0">
      <div className="min-w-0">
        <label
          htmlFor={id}
          className="block cursor-pointer text-xs font-semibold text-[#1E293B] dark:text-[#F8FAFC]"
        >
          {label}
        </label>
        <p className="mt-0.5 text-[11px] leading-snug text-[#64748B] dark:text-[#94A3B8]">
          {description}
        </p>
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={[
          'relative mt-0.5 h-5 w-9 shrink-0 rounded-full transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-[#A3E635]/40',
          checked ? 'bg-[#84CC16] dark:bg-[#A3E635]' : 'bg-slate-300 dark:bg-slate-700',
        ].join(' ')}
      >
        <span
          className={[
            'absolute top-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-transform duration-200',
            checked ? 'left-0.5 translate-x-4' : 'left-0.5 translate-x-0',
          ].join(' ')}
        />
      </button>
    </div>
  );
}

export function SettingsDrawer() {
  const {
    settings,
    updateSetting,
    resetSettings,
    drawerOpen,
    closeDrawer,
    canInstallPwa,
    isPwaInstalled,
    openInstallGuide,
    promptInstallPwa,
  } = useSettings();

  const [resetDone, setResetDone] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearDone, setClearDone] = useState(false);

  useEffect(() => {
    if (!drawerOpen) {
      setConfirmClear(false);
      return;
    }
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeDrawer();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [drawerOpen, closeDrawer]);

  const handleInstallClick = async () => {
    if (isPwaInstalled) return;
    const result = await promptInstallPwa();
    if (result === 'guide') {
      closeDrawer();
      openInstallGuide();
    }
  };

  const handleClearHistory = async () => {
    if (!confirmClear) {
      setConfirmClear(true);
      window.setTimeout(() => setConfirmClear(false), 3500);
      return;
    }
    setConfirmClear(false);
    await dbClearAndReseed();
    setClearDone(true);
    window.setTimeout(() => setClearDone(false), 2000);
  };

  const handleReset = () => {
    resetSettings();
    setResetDone(true);
    window.setTimeout(() => setResetDone(false), 1800);
  };

  return (
    <div
      aria-hidden={!drawerOpen}
      className={[
        'fixed inset-0 z-[70] transition-opacity duration-300',
        drawerOpen ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0',
      ].join(' ')}
    >
      {/* Subtle Dark Backdrop Blur */}
      <div
        onClick={closeDrawer}
        className="absolute inset-0 bg-[#070B14]/45 backdrop-blur-sm"
      />

      {/* Left Slide-Out Panel (320px, h-full flex flex-col) */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="TRUSTMARK AI Settings"
        className={[
          'relative flex h-full w-[320px] max-w-[90vw] flex-col border-r border-slate-200/80 bg-[#F9FAFB] shadow-2xl shadow-slate-950/20 transition-transform duration-300 ease-out dark:border-slate-800 dark:bg-[#0B0F14]',
          drawerOpen ? 'translate-x-0' : '-translate-x-full',
        ].join(' ')}
      >
        {/* Compact Top Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200/80 bg-white px-4 pb-3.5 pt-[max(0.875rem,env(safe-area-inset-top))] dark:border-slate-800 dark:bg-[#131A22]">
          <div className="flex items-center gap-2.5">
            <span className="cobalt-icon-circle h-9 w-9 rounded-xl">
              <Settings className="h-4 w-4" />
            </span>
            <div>
              <h2 className="font-display text-sm font-bold text-[#1E293B] dark:text-[#F8FAFC]">
                Settings
              </h2>
              <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                Saved automatically on device
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={closeDrawer}
            aria-label="Close settings drawer"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200/80 bg-slate-50 text-[#475569] transition hover:border-[#84CC16] hover:text-[#65A30D] dark:border-slate-800 dark:bg-[#0B0F14] dark:text-[#94A3B8] dark:hover:border-[#A3E635] dark:hover:text-[#BEF264]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Middle Preference Cards */}
        <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
          {/* Appearance */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-sm dark:border-slate-800 dark:bg-[#131A22]">
            <div className="mb-2.5 flex items-center gap-2">
              {settings.theme === 'dark' ? (
                <Moon className="h-3.5 w-3.5 text-[#A3E635]" />
              ) : (
                <Sun className="h-3.5 w-3.5 text-[#65A30D]" />
              )}
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#65A30D] dark:text-[#A3E635]">
                Appearance
              </h3>
            </div>
            <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-slate-200/80 bg-slate-50 p-1 dark:border-slate-800 dark:bg-[#0B0F14]">
              <button
                type="button"
                onClick={() => updateSetting('theme', 'light')}
                className={[
                  'inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition',
                  settings.theme === 'light'
                    ? 'bg-[#0F172A] text-white shadow-sm'
                    : 'text-[#475569] hover:bg-white dark:text-[#94A3B8] dark:hover:bg-[#1E293B]',
                ].join(' ')}
              >
                <Sun className="h-3.5 w-3.5" />
                <span>Light</span>
              </button>
              <button
                type="button"
                onClick={() => updateSetting('theme', 'dark')}
                className={[
                  'inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition',
                  settings.theme === 'dark'
                    ? 'bg-gradient-to-r from-[#C4F936] to-[#A3E635] text-[#111827] shadow-sm'
                    : 'text-[#475569] hover:bg-white dark:text-[#94A3B8] dark:hover:bg-[#1E293B]',
                ].join(' ')}
              >
                <Moon className="h-3.5 w-3.5" />
                <span>Dark</span>
              </button>
            </div>
          </section>

          {/* AI Report Language */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-sm dark:border-slate-800 dark:bg-[#131A22]">
            <div className="mb-2.5 flex items-center gap-2">
              <Languages className="h-3.5 w-3.5 text-[#84CC16] dark:text-[#A3E635]" />
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#65A30D] dark:text-[#A3E635]">
                AI Report Language
              </h3>
            </div>
            <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-slate-200/80 bg-slate-50 p-1 dark:border-slate-800 dark:bg-[#0B0F14]">
              <button
                type="button"
                onClick={() => updateSetting('defaultLanguage', 'en')}
                className={[
                  'rounded-lg py-1.5 text-xs font-semibold transition',
                  settings.defaultLanguage === 'en'
                    ? 'bg-gradient-to-r from-[#D9F99D] to-[#BEF264] text-[#111827] shadow-sm'
                    : 'text-[#475569] hover:bg-white dark:text-[#94A3B8] dark:hover:bg-[#1E293B]',
                ].join(' ')}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => updateSetting('defaultLanguage', 'ta')}
                className={[
                  'rounded-lg py-1.5 text-xs font-semibold transition',
                  settings.defaultLanguage === 'ta'
                    ? 'bg-gradient-to-r from-[#D9F99D] to-[#BEF264] text-[#111827] shadow-sm'
                    : 'text-[#475569] hover:bg-white dark:text-[#94A3B8] dark:hover:bg-[#1E293B]',
                ].join(' ')}
              >
                Tamil (Tanglish)
              </button>
            </div>
            <p className="mt-2 text-[11px] leading-snug text-[#64748B] dark:text-[#94A3B8]">
              Applied automatically on verification report explanations.
            </p>
          </section>

          {/* Privacy & Forensics */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-sm dark:border-slate-800 dark:bg-[#131A22]">
            <div className="mb-2 flex items-center gap-2">
              <ShieldCheck className="h-3.5 w-3.5 text-[#84CC16] dark:text-[#A3E635]" />
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#65A30D] dark:text-[#A3E635]">
                Privacy &amp; Forensics
              </h3>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-[#1E293B]">
              <ToggleRow
                id="setting-privacy-shield"
                label="Privacy Shield (Auto-PII Masking)"
                description="Blur phone, email & contact blocks on certificates by default."
                checked={settings.privacyShieldDefault}
                onChange={(next) => updateSetting('privacyShieldDefault', next)}
              />
              <ToggleRow
                id="setting-auto-nav"
                label="Auto-navigate to Report"
                description="Open full report immediately after product or certificate scan."
                checked={settings.autoNavigateToReport}
                onChange={(next) => updateSetting('autoNavigateToReport', next)}
              />
            </div>
          </section>

          {/* 3D Studio Defaults */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-sm dark:border-slate-800 dark:bg-[#131A22]">
            <div className="mb-2 flex items-center gap-2">
              <Box className="h-3.5 w-3.5 text-[#84CC16] dark:text-[#A3E635]" />
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#65A30D] dark:text-[#A3E635]">
                3D Studio Defaults
              </h3>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-[#1E293B]">
              <ToggleRow
                id="setting-auto-rotate"
                label="Auto-Rotate 3D Twin"
                description="Spin the reference CAD model gently inside the studio."
                checked={settings.autoRotate3D}
                onChange={(next) => updateSetting('autoRotate3D', next)}
              />
              <ToggleRow
                id="setting-show-hotspots"
                label="Show Authenticity Hotspots"
                description="Display clickable inspection pins on 3D product twins."
                checked={settings.showHotspots}
                onChange={(next) => updateSetting('showHotspots', next)}
              />
            </div>
          </section>

          {/* Demo Mode */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-sm dark:border-slate-800 dark:bg-[#131A22]">
            <div className="mb-2 flex items-center gap-2">
              <FlaskConical className="h-3.5 w-3.5 text-[#84CC16] dark:text-[#A3E635]" />
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#65A30D] dark:text-[#A3E635]">
                Demo Mode
              </h3>
            </div>
            <ToggleRow
              id="setting-demo-drawer"
              label="Demo Mode Drawer"
              description="Show the floating quick-load scenarios button."
              checked={settings.showDemoDrawer}
              onChange={(next) => updateSetting('showDemoDrawer', next)}
            />
          </section>
        </div>

        {/* Sticky Bottom Action Footer (Safe-Area Padded) */}
        <div className="shrink-0 space-y-2 border-t border-slate-200/80 bg-white px-4 pb-[max(0.875rem,env(safe-area-inset-bottom))] pt-3 dark:border-slate-800 dark:bg-[#131A22]">
          <button
            type="button"
            onClick={() => void handleInstallClick()}
            disabled={isPwaInstalled}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#C4F936] to-[#A3E635] px-3.5 py-2.5 text-xs font-bold text-[#111827] shadow-[0_10px_24px_-6px_rgba(163,230,53,0.65)] transition hover:brightness-95 disabled:cursor-default disabled:from-emerald-500 disabled:to-emerald-600 disabled:text-white disabled:shadow-none"
          >
            {isPwaInstalled ? (
              <>
                <Check className="h-3.5 w-3.5" />
                <span>Installed on Device ✓</span>
              </>
            ) : (
              <>
                {canInstallPwa ? (
                  <Download className="h-3.5 w-3.5" />
                ) : (
                  <Smartphone className="h-3.5 w-3.5" />
                )}
                <span>Install Mobile App (PWA)</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => void handleClearHistory()}
            className={[
              'flex w-full items-center justify-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold transition',
              confirmClear
                ? 'border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300'
                : 'border-slate-200/80 bg-slate-50 text-[#475569] hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 dark:border-slate-800 dark:bg-[#0B0F14] dark:text-[#94A3B8] dark:hover:border-rose-500/40 dark:hover:text-rose-300',
            ].join(' ')}
          >
            {clearDone ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#10B981]" />
                <span className="text-emerald-600 dark:text-emerald-400">
                  History Cleared &amp; Re-Seeded
                </span>
              </>
            ) : (
              <>
                <Trash2 className="h-3.5 w-3.5" />
                <span>{confirmClear ? 'Tap Again to Confirm Clear' : 'Clear Saved History'}</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleReset}
            className="flex w-full items-center justify-center gap-1.5 rounded-full border border-slate-200/80 bg-white px-3.5 py-2 text-xs font-semibold text-[#475569] transition hover:border-[#84CC16]/60 hover:bg-[#ECFCCB] hover:text-[#111827] dark:border-slate-800 dark:bg-[#0B0F14] dark:text-[#94A3B8] dark:hover:border-[#A3E635]/50 dark:hover:bg-[#ECFCCB]0/15 dark:hover:text-[#BEF264]"
          >
            {resetDone ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#10B981]" />
                <span className="text-emerald-600 dark:text-emerald-400">Defaults Restored</span>
              </>
            ) : (
              <>
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset Default Settings</span>
              </>
            )}
          </button>
        </div>
      </aside>
    </div>
  );
}

export default SettingsDrawer;

import { useCallback, useEffect, useState } from 'react';
import {
  Box,
  Check,
  Download,
  FlaskConical,
  Languages,
  Moon,
  RefreshCw,
  RotateCcw,
  Settings,
  ShieldCheck,
  Smartphone,
  Sun,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useSettings } from '../context/SettingsContext';
import { API_BASE_URL, checkServerHealth } from '../services/api';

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
          className="block cursor-pointer text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC]"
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
          'relative mt-0.5 h-5 w-9 shrink-0 rounded-full transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/35',
          checked ? 'bg-[#2563EB]' : 'bg-slate-300 dark:bg-slate-700',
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

type ConnectionState = 'checking' | 'connected' | 'offline';

function formatEndpointHost(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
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
    promptInstallPwa,
  } = useSettings();

  const [connState, setConnState] = useState<ConnectionState>('checking');
  const [lastChecked, setLastChecked] = useState<string | null>(null);
  const [showInstallSteps, setShowInstallSteps] = useState(false);
  const [resetDone, setResetDone] = useState(false);

  const checkHealth = useCallback(async () => {
    setConnState('checking');
    try {
      const res = await checkServerHealth();
      setConnState(res?.status === 'ok' ? 'connected' : 'offline');
    } catch {
      setConnState('offline');
    } finally {
      setLastChecked(
        new Date().toLocaleTimeString('en-IN', {
          hour: '2-digit',
          minute: '2-digit',
        }),
      );
    }
  }, []);

  useEffect(() => {
    if (!drawerOpen) return;
    void checkHealth();
  }, [drawerOpen, checkHealth]);

  useEffect(() => {
    if (!drawerOpen) return;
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
    if (canInstallPwa) {
      const result = await promptInstallPwa();
      if (result === 'unavailable') {
        setShowInstallSteps(true);
      }
      return;
    }
    setShowInstallSteps((prev) => !prev);
  };

  const handleReset = () => {
    resetSettings();
    setShowInstallSteps(false);
    setResetDone(true);
    window.setTimeout(() => setResetDone(false), 1800);
  };

  const isIosDevice =
    typeof navigator !== 'undefined' && /iPad|iPhone|iPod/i.test(navigator.userAgent);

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

      {/* Left Slide-Out Panel (320px) */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="TRUSTMARK AI Settings"
        className={[
          'relative flex h-full w-[320px] max-w-[90vw] flex-col border-r border-[#E2E8F0] bg-[#F8FAFC] shadow-2xl shadow-slate-950/20 transition-transform duration-300 ease-out dark:border-[#1E293B] dark:bg-[#070B14]',
          drawerOpen ? 'translate-x-0' : '-translate-x-full',
        ].join(' ')}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E2E8F0] bg-white px-4 py-3.5 dark:border-[#1E293B] dark:bg-[#0F172A]">
          <div className="flex items-center gap-2.5">
            <span className="cobalt-icon-circle h-9 w-9 rounded-xl">
              <Settings className="h-4 w-4" />
            </span>
            <div>
              <h2 className="font-display text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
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
            className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E2E8F0] bg-slate-50 text-[#475569] transition hover:border-[#2563EB] hover:text-[#2563EB] dark:border-[#1E293B] dark:bg-[#070B14] dark:text-[#94A3B8] dark:hover:border-[#3B82F6] dark:hover:text-[#22D3EE]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Cards */}
        <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
          {/* Appearance */}
          <section className="rounded-2xl border border-[#E2E8F0] bg-white p-3.5 shadow-sm dark:border-[#1E293B] dark:bg-[#0F172A]">
            <div className="mb-2.5 flex items-center gap-2">
              {settings.theme === 'dark' ? (
                <Moon className="h-3.5 w-3.5 text-[#22D3EE]" />
              ) : (
                <Sun className="h-3.5 w-3.5 text-[#2563EB]" />
              )}
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#2563EB] dark:text-[#60A5FA]">
                Appearance
              </h3>
            </div>
            <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-[#E2E8F0] bg-slate-50 p-1 dark:border-[#1E293B] dark:bg-[#070B14]">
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
                    ? 'bg-gradient-to-r from-[#2563EB] to-[#06B6D4] text-white shadow-sm'
                    : 'text-[#475569] hover:bg-white dark:text-[#94A3B8] dark:hover:bg-[#1E293B]',
                ].join(' ')}
              >
                <Moon className="h-3.5 w-3.5" />
                <span>Dark</span>
              </button>
            </div>
          </section>

          {/* AI Report Language */}
          <section className="rounded-2xl border border-[#E2E8F0] bg-white p-3.5 shadow-sm dark:border-[#1E293B] dark:bg-[#0F172A]">
            <div className="mb-2.5 flex items-center gap-2">
              <Languages className="h-3.5 w-3.5 text-[#2563EB] dark:text-[#22D3EE]" />
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#2563EB] dark:text-[#60A5FA]">
                AI Report Language
              </h3>
            </div>
            <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-[#E2E8F0] bg-slate-50 p-1 dark:border-[#1E293B] dark:bg-[#070B14]">
              <button
                type="button"
                onClick={() => updateSetting('defaultLanguage', 'en')}
                className={[
                  'rounded-lg py-1.5 text-xs font-semibold transition',
                  settings.defaultLanguage === 'en'
                    ? 'bg-[#2563EB] text-white shadow-sm'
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
                    ? 'bg-[#2563EB] text-white shadow-sm'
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
          <section className="rounded-2xl border border-[#E2E8F0] bg-white p-3.5 shadow-sm dark:border-[#1E293B] dark:bg-[#0F172A]">
            <div className="mb-2 flex items-center gap-2">
              <ShieldCheck className="h-3.5 w-3.5 text-[#2563EB] dark:text-[#22D3EE]" />
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#2563EB] dark:text-[#60A5FA]">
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
          <section className="rounded-2xl border border-[#E2E8F0] bg-white p-3.5 shadow-sm dark:border-[#1E293B] dark:bg-[#0F172A]">
            <div className="mb-2 flex items-center gap-2">
              <Box className="h-3.5 w-3.5 text-[#2563EB] dark:text-[#22D3EE]" />
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#2563EB] dark:text-[#60A5FA]">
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

          {/* Mobile App & Demo */}
          <section className="rounded-2xl border border-[#E2E8F0] bg-white p-3.5 shadow-sm dark:border-[#1E293B] dark:bg-[#0F172A]">
            <div className="mb-2 flex items-center gap-2">
              <FlaskConical className="h-3.5 w-3.5 text-[#2563EB] dark:text-[#22D3EE]" />
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#2563EB] dark:text-[#60A5FA]">
                Mobile App &amp; Demo
              </h3>
            </div>
            <ToggleRow
              id="setting-demo-drawer"
              label="Demo Mode Drawer"
              description="Show the floating quick-load scenarios button."
              checked={settings.showDemoDrawer}
              onChange={(next) => updateSetting('showDemoDrawer', next)}
            />

            <button
              type="button"
              onClick={() => void handleInstallClick()}
              disabled={isPwaInstalled}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-[#1D4ED8] shadow-sm transition hover:bg-blue-100 disabled:cursor-default disabled:border-emerald-200 disabled:bg-emerald-50 disabled:text-emerald-700 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-[#60A5FA] dark:hover:bg-blue-500/25 dark:disabled:border-emerald-500/30 dark:disabled:bg-emerald-500/15 dark:disabled:text-emerald-300"
            >
              {isPwaInstalled ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  <span>App Installed</span>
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

            {showInstallSteps && !isPwaInstalled && (
              <div className="mt-2.5 rounded-xl border border-[#E2E8F0] bg-slate-50 p-2.5 text-[11px] leading-relaxed text-[#475569] dark:border-[#1E293B] dark:bg-[#070B14] dark:text-[#94A3B8]">
                {isIosDevice ? (
                  <p>
                    <strong className="text-[#0F172A] dark:text-[#F8FAFC]">iOS Safari:</strong> Tap the{' '}
                    <span className="font-semibold text-[#2563EB] dark:text-[#22D3EE]">Share</span> icon, then select{' '}
                    <span className="font-semibold text-[#2563EB] dark:text-[#22D3EE]">Add to Home Screen</span>.
                  </p>
                ) : (
                  <p>
                    <strong className="text-[#0F172A] dark:text-[#F8FAFC]">Quick Install:</strong> Open browser menu{' '}
                    <span className="font-mono text-[10px]">⋮</span> and tap{' '}
                    <span className="font-semibold text-[#2563EB] dark:text-[#22D3EE]">Install app</span> /{' '}
                    <span className="font-semibold text-[#2563EB] dark:text-[#22D3EE]">Add to Home screen</span>. On
                    iOS Safari: <span className="font-semibold">Share → Add to Home Screen</span>.
                  </p>
                )}
              </div>
            )}
          </section>
        </div>

        {/* Bottom Pinned System Status & Reset */}
        <div className="space-y-2.5 border-t border-[#E2E8F0] bg-white px-4 py-3.5 dark:border-[#1E293B] dark:bg-[#0F172A]">
          <div className="flex items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-slate-50 px-3 py-2 dark:border-[#1E293B] dark:bg-[#070B14]">
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
                Backend &amp; AI Engine
              </div>
              <div className="truncate font-mono text-[10px] text-[#475569] dark:text-[#94A3B8]">
                {formatEndpointHost(API_BASE_URL)}
                {lastChecked ? ` · ${lastChecked}` : ''}
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <span
                className={[
                  'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold',
                  connState === 'connected'
                    ? 'status-verified'
                    : connState === 'offline'
                      ? 'status-high-risk'
                      : 'border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
                ].join(' ')}
              >
                {connState === 'connected' ? (
                  <Wifi className="h-3 w-3" />
                ) : connState === 'offline' ? (
                  <WifiOff className="h-3 w-3" />
                ) : (
                  <RefreshCw className="h-3 w-3 animate-spin" />
                )}
                <span>
                  {connState === 'connected'
                    ? 'Connected'
                    : connState === 'offline'
                      ? 'Offline'
                      : 'Checking'}
                </span>
              </span>
              <button
                type="button"
                onClick={() => void checkHealth()}
                disabled={connState === 'checking'}
                title="Re-check connection"
                aria-label="Re-check Backend and AI Engine connection"
                className="flex h-6 w-6 items-center justify-center rounded-full border border-[#E2E8F0] bg-white text-[#475569] transition hover:border-[#2563EB] hover:text-[#2563EB] disabled:opacity-50 dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#94A3B8] dark:hover:border-[#3B82F6] dark:hover:text-[#22D3EE]"
              >
                <RefreshCw className="h-3 w-3" />
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={handleReset}
            className="flex w-full items-center justify-center gap-1.5 rounded-full border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-semibold text-[#475569] transition hover:border-[#2563EB]/40 hover:bg-blue-50 hover:text-[#1D4ED8] dark:border-[#1E293B] dark:bg-[#070B14] dark:text-[#94A3B8] dark:hover:border-[#3B82F6]/40 dark:hover:bg-blue-500/15 dark:hover:text-[#60A5FA]"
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

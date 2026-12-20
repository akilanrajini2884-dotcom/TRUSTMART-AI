import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { usePWAInstall, type InstallPlatform } from '../hooks/usePWAInstall';

export type ThemeMode = 'light' | 'dark';
export type ReportLanguage = 'en' | 'ta';

export interface AppSettings {
  theme: ThemeMode;
  defaultLanguage: ReportLanguage;
  privacyShieldDefault: boolean;
  autoNavigateToReport: boolean;
  autoRotate3D: boolean;
  showHotspots: boolean;
  showDemoDrawer: boolean;
}

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'light',
  defaultLanguage: 'en',
  privacyShieldDefault: true,
  autoNavigateToReport: false,
  autoRotate3D: true,
  showHotspots: true,
  showDemoDrawer: true,
};

const SETTINGS_STORAGE_KEY = 'trustmark-settings';
const LEGACY_THEME_KEY = 'trustmark-theme';

function loadInitialSettings(): AppSettings {
  let legacyTheme: ThemeMode = 'light';
  try {
    legacyTheme = localStorage.getItem(LEGACY_THEME_KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    legacyTheme = 'light';
  }

  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) {
      return { ...DEFAULT_SETTINGS, theme: legacyTheme };
    }
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      theme: parsed.theme === 'dark' ? 'dark' : parsed.theme === 'light' ? 'light' : legacyTheme,
      defaultLanguage: parsed.defaultLanguage === 'ta' ? 'ta' : 'en',
      privacyShieldDefault:
        typeof parsed.privacyShieldDefault === 'boolean'
          ? parsed.privacyShieldDefault
          : DEFAULT_SETTINGS.privacyShieldDefault,
      autoNavigateToReport:
        typeof parsed.autoNavigateToReport === 'boolean'
          ? parsed.autoNavigateToReport
          : DEFAULT_SETTINGS.autoNavigateToReport,
      autoRotate3D:
        typeof parsed.autoRotate3D === 'boolean'
          ? parsed.autoRotate3D
          : DEFAULT_SETTINGS.autoRotate3D,
      showHotspots:
        typeof parsed.showHotspots === 'boolean'
          ? parsed.showHotspots
          : DEFAULT_SETTINGS.showHotspots,
      showDemoDrawer:
        typeof parsed.showDemoDrawer === 'boolean'
          ? parsed.showDemoDrawer
          : DEFAULT_SETTINGS.showDemoDrawer,
    };
  } catch {
    return { ...DEFAULT_SETTINGS, theme: legacyTheme };
  }
}

interface SettingsContextValue {
  settings: AppSettings;
  updateSetting: <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => void;
  toggleTheme: () => void;
  resetSettings: () => void;
  drawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
  openDrawer: () => void;
  closeDrawer: () => void;
  canInstallPwa: boolean;
  isPwaInstalled: boolean;
  pwaPlatform: InstallPlatform;
  installGuideOpen: boolean;
  openInstallGuide: () => void;
  closeInstallGuide: () => void;
  installToast: string | null;
  promptInstallPwa: () => Promise<'accepted' | 'dismissed' | 'guide'>;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<AppSettings>(() => loadInitialSettings());
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [installGuideOpen, setInstallGuideOpen] = useState(false);
  const [installToast, setInstallToast] = useState<string | null>(null);

  const { isInstalled, canPromptNative, platform, triggerInstall } = usePWAInstall();

  useEffect(() => {
    const isDark = settings.theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    document.documentElement.classList.remove('theme-dark');
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', isDark ? '#0B0F14' : '#A3E635');
    }
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
      localStorage.setItem(LEGACY_THEME_KEY, settings.theme);
    } catch {
      // Ignore storage quota or private-mode restrictions.
    }
  }, [settings]);

  useEffect(() => {
    const onInstalled = () => {
      setInstallToast('TRUSTMARK AI installed on your device!');
      window.setTimeout(() => setInstallToast(null), 3500);
    };
    window.addEventListener('pwa-installed', onInstalled);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('pwa-installed', onInstalled);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const updateSetting = useCallback(
    <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => {
      setSettings((prev) => (prev[key] === value ? prev : { ...prev, [key]: value }));
    },
    [],
  );

  const toggleTheme = useCallback(() => {
    setSettings((prev) => ({ ...prev, theme: prev.theme === 'dark' ? 'light' : 'dark' }));
  }, []);

  const resetSettings = useCallback(() => {
    setSettings({ ...DEFAULT_SETTINGS });
  }, []);

  const openDrawer = useCallback(() => setDrawerOpen(true), []);
  const closeDrawer = useCallback(() => setDrawerOpen(false), []);
  const openInstallGuide = useCallback(() => setInstallGuideOpen(true), []);
  const closeInstallGuide = useCallback(() => setInstallGuideOpen(false), []);

  const promptInstallPwa = useCallback(async () => {
    const outcome = await triggerInstall();
    if (outcome === 'accepted') {
      setInstallToast('TRUSTMARK AI installed on your device!');
      window.setTimeout(() => setInstallToast(null), 3500);
    }
    return outcome;
  }, [triggerInstall]);

  const value = useMemo<SettingsContextValue>(
    () => ({
      settings,
      updateSetting,
      toggleTheme,
      resetSettings,
      drawerOpen,
      setDrawerOpen,
      openDrawer,
      closeDrawer,
      canInstallPwa: canPromptNative,
      isPwaInstalled: isInstalled,
      pwaPlatform: platform,
      installGuideOpen,
      openInstallGuide,
      closeInstallGuide,
      installToast,
      promptInstallPwa,
    }),
    [
      settings,
      updateSetting,
      toggleTheme,
      resetSettings,
      drawerOpen,
      openDrawer,
      closeDrawer,
      canPromptNative,
      isInstalled,
      platform,
      installGuideOpen,
      openInstallGuide,
      closeInstallGuide,
      installToast,
      promptInstallPwa,
    ],
  );

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) {
    throw new Error('useSettings must be used inside a <SettingsProvider>.');
  }
  return ctx;
}

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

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

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt(): Promise<void>;
}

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

function checkIsStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const mediaMatch = window.matchMedia?.('(display-mode: standalone)').matches;
  const iosStandalone = (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
  return Boolean(mediaMatch || iosStandalone);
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
  promptInstallPwa: () => Promise<'accepted' | 'dismissed' | 'unavailable'>;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<AppSettings>(() => loadInitialSettings());
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [installPromptEvent, setInstallPromptEvent] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isPwaInstalled, setIsPwaInstalled] = useState<boolean>(() => checkIsStandalone());

  useEffect(() => {
    const isDark = settings.theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    document.documentElement.classList.remove('theme-dark');
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', isDark ? '#070B14' : '#2563EB');
    }
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
      localStorage.setItem(LEGACY_THEME_KEY, settings.theme);
    } catch {
      // Ignore storage quota or private-mode restrictions.
    }
  }, [settings]);

  useEffect(() => {
    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPromptEvent(event as BeforeInstallPromptEvent);
    };
    const handleAppInstalled = () => {
      setIsPwaInstalled(true);
      setInstallPromptEvent(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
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

  const promptInstallPwa = useCallback(async () => {
    if (!installPromptEvent) return 'unavailable';
    await installPromptEvent.prompt();
    const choice = await installPromptEvent.userChoice;
    if (choice.outcome === 'accepted') {
      setIsPwaInstalled(true);
    }
    setInstallPromptEvent(null);
    return choice.outcome;
  }, [installPromptEvent]);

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
      canInstallPwa: installPromptEvent !== null,
      isPwaInstalled,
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
      installPromptEvent,
      isPwaInstalled,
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

import { useCallback, useEffect, useState } from 'react';

export type InstallPlatform = 'in-app' | 'ios' | 'android-chrome' | 'desktop';

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const mediaMatch =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(display-mode: standalone)').matches;
    const iosStandalone =
      (window.navigator as Navigator & { standalone?: boolean })?.standalone === true;
    return Boolean(mediaMatch || iosStandalone);
  } catch {
    return false;
  }
}

function detectPlatform(): InstallPlatform {
  if (typeof navigator === 'undefined') return 'desktop';
  const ua = navigator.userAgent || '';
  if (/WhatsApp|Instagram|FBAN|FBAV|FB_IAB|Line\/|Telegram|Twitter|Snapchat/i.test(ua)) {
    return 'in-app';
  }
  if (/iPad|iPhone|iPod/i.test(ua)) {
    return 'ios';
  }
  if (/Android/i.test(ua)) {
    return 'android-chrome';
  }
  return 'desktop';
}

export interface UsePWAInstallResult {
  isInstalled: boolean;
  canPromptNative: boolean;
  platform: InstallPlatform;
  triggerInstall: () => Promise<'accepted' | 'dismissed' | 'guide'>;
}

export function usePWAInstall(): UsePWAInstallResult {
  const [isInstalled, setIsInstalled] = useState<boolean>(() => detectStandalone());
  const [canPromptNative, setCanPromptNative] = useState<boolean>(() =>
    typeof window !== 'undefined' ? Boolean(window.__pwaDeferredPrompt) : false,
  );
  const [platform] = useState<InstallPlatform>(() => detectPlatform());

  useEffect(() => {
    const syncState = () => {
      setIsInstalled(detectStandalone());
      setCanPromptNative(Boolean(window.__pwaDeferredPrompt));
    };

    const handleAvailable = () => {
      setCanPromptNative(Boolean(window.__pwaDeferredPrompt));
    };

    const handleInstalled = () => {
      window.__pwaDeferredPrompt = null;
      setCanPromptNative(false);
      setIsInstalled(true);
    };

    // Fallback listener in case HMR/navigation ran after head script
    const handleFallbackPrompt = (event: Event) => {
      event.preventDefault();
      window.__pwaDeferredPrompt = event as NonNullable<typeof window.__pwaDeferredPrompt>;
      setCanPromptNative(true);
    };

    let mql: MediaQueryList | null = null;
    try {
      mql = typeof window.matchMedia === 'function'
        ? window.matchMedia('(display-mode: standalone)')
        : null;
      mql?.addEventListener?.('change', syncState);
    } catch {
      mql = null;
    }

    window.addEventListener('pwa-install-available', handleAvailable);
    window.addEventListener('pwa-installed', handleInstalled);
    window.addEventListener('beforeinstallprompt', handleFallbackPrompt);
    window.addEventListener('appinstalled', handleInstalled);

    syncState();

    return () => {
      mql?.removeEventListener?.('change', syncState);
      window.removeEventListener('pwa-install-available', handleAvailable);
      window.removeEventListener('pwa-installed', handleInstalled);
      window.removeEventListener('beforeinstallprompt', handleFallbackPrompt);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  const triggerInstall = useCallback(async (): Promise<'accepted' | 'dismissed' | 'guide'> => {
    if (isInstalled) return 'accepted';
    const deferred = window.__pwaDeferredPrompt;
    if (!deferred) {
      return 'guide';
    }
    try {
      await deferred.prompt();
      const choice = await deferred.userChoice;
      window.__pwaDeferredPrompt = null;
      setCanPromptNative(false);
      if (choice.outcome === 'accepted') {
        setIsInstalled(true);
        return 'accepted';
      }
      return 'dismissed';
    } catch {
      return 'guide';
    }
  }, [isInstalled]);

  return {
    isInstalled,
    canPromptNative,
    platform,
    triggerInstall,
  };
}

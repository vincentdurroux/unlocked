import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Download, X } from 'lucide-react';
import { oneSignalService } from '../services/oneSignalService';

const APP_STORE_URL = 'https://apps.apple.com/es/app/mycityunlocked/id6780855463?l=en-GB';
const GOOGLE_PLAY_URL = 'https://play.google.com/store/apps/details?id=app.mycityunlocked.twa';
const DISMISS_STORAGE_KEY = 'mcu_mobile_app_banner_dismissed_at';
const DISMISS_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export const MobileAppDownloadBanner: React.FC<{
  onVisibilityChange?: (visible: boolean) => void;
}> = ({ onVisibilityChange }) => {
  const [platform, setPlatform] = useState<'ios' | 'android' | null>(null);
  const [isVisible, setIsVisible] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    let cancelled = false;

    const evaluateEligibility = async () => {
      try {
        const device = oneSignalService.getDeviceInfo();

        // Only show on iOS or Android mobile devices
        if (!device.isIOS && !device.isAndroid) {
          if (!cancelled) setIsVisible(false);
          return;
        }

        // Hide if already running inside the installed PWA, TWA, or native iOS/Android app wrapper
        const isMinimalUi = window.matchMedia?.('(display-mode: minimal-ui)')?.matches;
        const isFullscreen = window.matchMedia?.('(display-mode: fullscreen)')?.matches;
        let nativeFlag = false;
        try {
          nativeFlag = sessionStorage.getItem('mcu_native_app_detected') === '1';
        } catch (_) {}

        if (
          device.isStandalone ||
          device.isNativeWrapper ||
          device.isIOSWebView ||
          isMinimalUi ||
          isFullscreen ||
          nativeFlag
        ) {
          if (!cancelled) setIsVisible(false);
          return;
        }

        // Check Android getInstalledRelatedApps API if supported by the browser
        const navAny = window.navigator as any;
        if (typeof navAny.getInstalledRelatedApps === 'function') {
          try {
            const relatedApps = await navAny.getInstalledRelatedApps();
            if (Array.isArray(relatedApps) && relatedApps.length > 0) {
              if (!cancelled) setIsVisible(false);
              return;
            }
          } catch (_) {
            // Ignore unsupported or cross-origin checks
          }
        }

        // Respect user dismissal cooldown
        try {
          const dismissedRaw = localStorage.getItem(DISMISS_STORAGE_KEY);
          if (dismissedRaw) {
            const dismissedAt = parseInt(dismissedRaw, 10);
            if (!Number.isNaN(dismissedAt) && Date.now() - dismissedAt < DISMISS_COOLDOWN_MS) {
              if (!cancelled) setIsVisible(false);
              return;
            }
          }
        } catch (_) {}

        if (!cancelled) {
          setPlatform(device.isIOS ? 'ios' : 'android');
          setIsVisible(true);
        }
      } catch {
        if (!cancelled) setIsVisible(false);
      }
    };

    void evaluateEligibility();

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setDeferredPrompt(null);
      setIsVisible(false);
      try {
        localStorage.setItem(DISMISS_STORAGE_KEY, String(Date.now()));
      } catch (_) {}
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      cancelled = true;
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  useEffect(() => {
    onVisibilityChange?.(isVisible);
  }, [isVisible, onVisibilityChange]);

  const handleDismiss = () => {
    setIsVisible(false);
    try {
      localStorage.setItem(DISMISS_STORAGE_KEY, String(Date.now()));
    } catch (_) {}
  };

  const handleStoreClick = () => {
    try {
      localStorage.setItem(DISMISS_STORAGE_KEY, String(Date.now()));
    } catch (_) {}
  };

  const handlePWAInstallClick = async () => {
    if (!deferredPrompt) return;
    try {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setIsVisible(false);
        setDeferredPrompt(null);
      }
    } catch (_) {}
  };

  const isIOS = platform === 'ios';
  const storeUrl = isIOS ? APP_STORE_URL : GOOGLE_PLAY_URL;

  return (
    <AnimatePresence>
      {isVisible && platform && (
        <motion.div
          initial={{ y: -56, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -56, opacity: 0 }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 8px)' }}
          className="w-full bg-white/95 backdrop-blur-md border-b border-slate-200/90 px-3 pb-2.5 shadow-[0_6px_20px_rgba(10,15,44,0.08)] shrink-0 z-40"
          role="region"
          aria-label="Download MyCityUnlocked App"
        >
          <div className="max-w-3xl mx-auto flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Dismiss app download banner"
              className="w-7 h-7 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <img
              src="/logo2.png"
              alt="MyCityUnlocked"
              className="w-10 h-10 rounded-xl object-cover border border-slate-200/80 shadow-2xs shrink-0 bg-white"
            />

            <div className="min-w-0 flex-1 text-left">
              <p className="text-[12.5px] font-bold text-brand-navy leading-tight truncate">
                Want to download the app?
              </p>
              <p className="text-[11px] text-slate-500 leading-tight truncate mt-0.5">
                {isIOS
                  ? 'Get MyCityUnlocked on the App Store'
                  : 'Get MyCityUnlocked on Google Play'}
              </p>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {!isIOS && deferredPrompt && (
                <button
                  type="button"
                  onClick={handlePWAInstallClick}
                  className="px-2.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-brand-navy text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer"
                >
                  Install Web
                </button>
              )}
              <a
                href={storeUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={handleStoreClick}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-brand-blue hover:bg-blue-700 active:scale-[0.98] text-white text-xs font-bold shadow-sm transition-all whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5 shrink-0" />
                <span>Download</span>
              </a>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

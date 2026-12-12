import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import { oneSignalService } from '../services/oneSignalService';

const APP_STORE_URL = 'https://apps.apple.com/es/app/mycityunlocked/id6780855463?l=en-GB';
const GOOGLE_PLAY_URL = 'https://play.google.com/store/apps/details?id=app.mycityunlocked.twa';
const ANDROID_PACKAGE_ID = 'app.mycityunlocked.twa';
const PRODUCTION_HOST = 'mycityunlocked.app';
const DISMISS_STORAGE_KEY = 'mcu_mobile_app_banner_dismissed_at';
const DISMISS_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface RelatedApplication {
  platform?: string;
  url?: string;
  id?: string;
  version?: string;
}

const isIOSSafariBrowser = (ua: string): boolean => {
  const isThirdPartyOrInApp =
    /CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo|Brave|GSA|FBAN|FBAV|Instagram|Line\/|LinkedInApp|MicroMessenger|Twitter|WhatsApp|Snapchat|TikTok/i.test(
      ua
    );
  return /Safari\//i.test(ua) && /Version\//i.test(ua) && !isThirdPartyOrInApp;
};

const buildAndroidOpenAppUrl = (installedKind: 'play' | 'webapp'): string => {
  const pathAndQuery =
    typeof window !== 'undefined'
      ? `${window.location.pathname || '/'}${window.location.search || ''}${window.location.hash || ''}`
      : '/';

  if (installedKind === 'play') {
    const fallback = encodeURIComponent(GOOGLE_PLAY_URL);
    return `intent://${PRODUCTION_HOST}${pathAndQuery}#Intent;scheme=https;package=${ANDROID_PACKAGE_ID};S.browser_fallback_url=${fallback};end`;
  }

  return `https://${PRODUCTION_HOST}${pathAndQuery}`;
};

export const MobileAppDownloadBanner: React.FC<{
  onVisibilityChange?: (visible: boolean) => void;
}> = ({ onVisibilityChange }) => {
  const [platform, setPlatform] = useState<'ios' | 'android' | null>(null);
  const [installedKind, setInstalledKind] = useState<'play' | 'webapp' | null>(null);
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

        // On iOS Safari, Apple's native Smart App Banner (<meta name="apple-itunes-app">)
        // automatically detects whether the app is installed and toggles between GET and OPEN.
        // Skip our custom HTML banner on iOS Safari to avoid showing two stacked banners.
        const ua = window.navigator?.userAgent || '';
        if (device.isIOS && isIOSSafariBrowser(ua)) {
          if (!cancelled) setIsVisible(false);
          return;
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

        // On Android Chrome, detect if MyCityUnlocked (Google Play TWA or Web App) is already installed
        let detectedInstall: 'play' | 'webapp' | null = null;
        const navAny = window.navigator as Navigator & {
          getInstalledRelatedApps?: () => Promise<RelatedApplication[]>;
        };
        if (device.isAndroid && typeof navAny.getInstalledRelatedApps === 'function') {
          try {
            const relatedApps = await navAny.getInstalledRelatedApps();
            if (Array.isArray(relatedApps) && relatedApps.length > 0) {
              const hasPlayApp = relatedApps.some(
                (app) => app?.platform === 'play' || app?.id === ANDROID_PACKAGE_ID
              );
              detectedInstall = hasPlayApp ? 'play' : 'webapp';
            }
          } catch (_) {
            // Ignore unsupported or cross-origin checks
          }
        }

        if (!cancelled) {
          setPlatform(device.isIOS ? 'ios' : 'android');
          setInstalledKind(detectedInstall);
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
      setInstalledKind('webapp');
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

  const handleActionClick = () => {
    if (!installedKind) {
      try {
        localStorage.setItem(DISMISS_STORAGE_KEY, String(Date.now()));
      } catch (_) {}
    }
  };

  const handlePWAInstallClick = async () => {
    if (!deferredPrompt) return;
    try {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setInstalledKind('webapp');
        setDeferredPrompt(null);
      }
    } catch (_) {}
  };

  const isIOS = platform === 'ios';
  const isInstalledOnDevice = !isIOS && installedKind !== null;
  const actionHref = isInstalledOnDevice
    ? buildAndroidOpenAppUrl(installedKind)
    : isIOS
      ? APP_STORE_URL
      : GOOGLE_PLAY_URL;
  const actionLabel = isInstalledOnDevice ? 'OPEN' : 'GET';
  const subtitleText = isInstalledOnDevice
    ? 'Open in the MyCityUnlocked app'
    : isIOS
      ? 'Free — On the App Store'
      : 'Free — On Google Play';

  return (
    <AnimatePresence>
      {isVisible && platform && (
        <motion.div
          initial={{ y: -64, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -64, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 400, damping: 34, mass: 0.85 }}
          style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 7px)' }}
          className="w-full bg-[#F8F8FA]/88 backdrop-blur-2xl backdrop-saturate-150 border-b border-black/[0.08] px-2.5 sm:px-4 pb-2.5 shadow-[0_4px_18px_rgba(10,15,44,0.06)] shrink-0 z-40"
          role="region"
          aria-label={isInstalledOnDevice ? 'Open MyCityUnlocked App' : 'Download MyCityUnlocked App'}
        >
          <div className="max-w-3xl mx-auto flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Dismiss app banner"
              className="w-6 h-6 rounded-full flex items-center justify-center text-slate-400/90 hover:text-slate-700 hover:bg-black/[0.05] transition-colors shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5 stroke-[2.25]" />
            </button>

            <div className="w-11 h-11 rounded-[12px] overflow-hidden ring-1 ring-black/[0.08] shadow-[0_2px_8px_rgba(0,0,0,0.08)] shrink-0 bg-white">
              <img
                src="/logo2.png"
                alt="MyCityUnlocked"
                className="w-full h-full object-cover"
              />
            </div>

            <div className="min-w-0 flex-1 text-left">
              <p className="text-[13px] font-semibold tracking-[-0.015em] text-slate-900 leading-tight truncate">
                MyCityUnlocked
              </p>
              <p className="text-[11px] font-normal text-slate-500 leading-tight truncate mt-0.5">
                {subtitleText}
              </p>
              <div className="flex items-center gap-1 mt-0.5">
                <div className="flex items-center gap-[1px] text-[#FF9500]" aria-hidden="true">
                  {[0, 1, 2, 3, 4].map((idx) => (
                    <svg key={idx} viewBox="0 0 20 20" className="w-2.5 h-2.5 fill-current">
                      <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                    </svg>
                  ))}
                </div>
                <span className="text-[10px] font-medium text-slate-400 truncate">
                  Local Pros &amp; Events
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {!isIOS && !isInstalledOnDevice && deferredPrompt && (
                <button
                  type="button"
                  onClick={handlePWAInstallClick}
                  className="px-2.5 py-1.5 rounded-full bg-black/[0.06] hover:bg-black/[0.1] text-slate-800 text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer"
                >
                  Web App
                </button>
              )}
              <a
                href={actionHref}
                target={isInstalledOnDevice ? '_self' : '_blank'}
                rel={isInstalledOnDevice ? undefined : 'noopener noreferrer'}
                onClick={handleActionClick}
                className="inline-flex items-center justify-center px-4 py-1.5 rounded-full bg-[#007AFF] hover:bg-[#0066D6] active:scale-[0.96] text-white text-[12px] font-bold tracking-[0.02em] shadow-[0_2px_8px_rgba(0,122,255,0.28)] transition-all whitespace-nowrap shrink-0"
              >
                {actionLabel}
              </a>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

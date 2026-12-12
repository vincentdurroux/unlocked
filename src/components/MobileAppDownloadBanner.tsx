import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import { oneSignalService } from '../services/oneSignalService';

const APP_STORE_URL = 'https://apps.apple.com/es/app/mycityunlocked/id6780855463?l=en-GB';
const GOOGLE_PLAY_URL = 'https://play.google.com/store/apps/details?id=app.mycityunlocked.twa';
const ANDROID_PACKAGE_ID = 'app.mycityunlocked.twa';
const PRODUCTION_HOST = 'mycityunlocked.app';
const DISMISS_STORAGE_KEY = 'mcu_mobile_app_banner_dismissed_v2';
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
    // Keep banner available unless the user explicitly closes it with the X button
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
  const storeCaption = isInstalledOnDevice
    ? 'Installed — Open in app'
    : isIOS
      ? 'FREE — On the App Store'
      : 'FREE — On Google Play';

  return (
    <AnimatePresence>
      {isVisible && platform && (
        <motion.div
          initial={{ y: -56, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -56, opacity: 0 }}
          transition={{ duration: 0.28, ease: [0.32, 0.72, 0, 1] }}
          style={{
            paddingTop: 'calc(env(safe-area-inset-top, 0px) + 6px)',
            fontFamily:
              "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'SF Pro Display', system-ui, sans-serif",
          }}
          className="w-full bg-[#F2F2F7]/92 backdrop-blur-2xl backdrop-saturate-[180%] border-b border-[#3C3C43]/[0.18] px-3 sm:px-4 pb-[7px] shrink-0 z-40 select-none"
          role="region"
          aria-label={isInstalledOnDevice ? 'Open MyCityUnlocked App' : 'Download MyCityUnlocked App'}
        >
          <div className="max-w-3xl mx-auto flex items-center gap-2.5">
            {/* Native iOS understated close button with generous touch hitbox */}
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Dismiss app banner"
              className="-ml-2 min-w-[36px] min-h-[44px] flex items-center justify-center text-[#8E8E93] active:opacity-50 transition-opacity shrink-0 cursor-pointer"
            >
              <X className="w-[15px] h-[15px] stroke-[2.1]" />
            </button>

            {/* Apple App Store Squircle Icon */}
            <div className="w-[46px] h-[46px] rounded-[11px] overflow-hidden ring-[0.5px] ring-black/[0.14] shadow-[0_1px_2px_rgba(0,0,0,0.08)] shrink-0 bg-white">
              <img
                src="/logo2.png"
                alt="MyCityUnlocked"
                className="w-full h-full object-cover"
                draggable={false}
              />
            </div>

            {/* Authentic 3-line iOS Smart App Banner metadata lockup */}
            <div className="min-w-0 flex-1 text-left py-0.5">
              <p className="text-[14px] font-semibold tracking-[-0.015em] text-[#000000] leading-[1.2] truncate">
                MyCityUnlocked
              </p>
              <p className="text-[12px] font-normal tracking-[-0.008em] text-[#3C3C43]/75 leading-[1.25] truncate mt-[1px]">
                Local Pros, Events &amp; Guides
              </p>
              <p className="text-[11px] font-normal tracking-[-0.004em] text-[#8E8E93] leading-[1.2] truncate mt-[2px]">
                {storeCaption}
              </p>
            </div>

            {/* Right iOS action controls */}
            <div className="flex items-center gap-1.5 shrink-0">
              {!isIOS && !isInstalledOnDevice && deferredPrompt && (
                <button
                  type="button"
                  onClick={handlePWAInstallClick}
                  className="h-[30px] px-3 rounded-full bg-[#767680]/[0.12] active:opacity-65 text-[#007AFF] text-[12px] font-semibold tracking-[-0.01em] transition-opacity whitespace-nowrap cursor-pointer"
                >
                  Web App
                </button>
              )}
              <a
                href={actionHref}
                target={isInstalledOnDevice ? '_self' : '_blank'}
                rel={isInstalledOnDevice ? undefined : 'noopener noreferrer'}
                onClick={handleActionClick}
                className="inline-flex items-center justify-center h-[30px] min-w-[66px] px-4 rounded-full bg-[#007AFF] active:opacity-70 text-white text-[13px] font-bold tracking-[0.01em] transition-opacity whitespace-nowrap shrink-0"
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

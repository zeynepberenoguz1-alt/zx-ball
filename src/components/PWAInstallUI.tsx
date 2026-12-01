import {Download, PlusSquare, Share, Smartphone, WifiOff, X} from 'lucide-react';
import {useEffect, useState} from 'react';
import {useOnlineStatus, usePWAInstall} from '../hooks/usePWAInstall';

const IOS_DISMISSED_KEY = 'pwa_ios_guide_dismissed';
const ANDROID_DISMISSED_KEY = 'pwa_android_banner_dismissed';

export function PWAInstallControls() {
  const {isInstallable, isInstalled, isIOS, isAndroid, install} =
    usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [androidDismissed, setAndroidDismissed] = useState(false);

  // Automatically show iOS instructions on iPhone/iPad when opened in browser
  useEffect(() => {
    if (isInstalled || !isIOS) return;
    try {
      const dismissed = sessionStorage.getItem(IOS_DISMISSED_KEY) === 'true';
      if (!dismissed) {
        setShowIOSGuide(true);
      }
    } catch {
      setShowIOSGuide(true);
    }
  }, [isIOS, isInstalled]);

  // Check session dismissal for Android auto-banner
  useEffect(() => {
    try {
      if (sessionStorage.getItem(ANDROID_DISMISSED_KEY) === 'true') {
        setAndroidDismissed(true);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const dismissIOSGuide = () => {
    setShowIOSGuide(false);
    try {
      sessionStorage.setItem(IOS_DISMISSED_KEY, 'true');
    } catch {
      // Ignore storage errors
    }
  };

  const dismissAndroidBanner = () => {
    setAndroidDismissed(true);
    try {
      sessionStorage.setItem(ANDROID_DISMISSED_KEY, 'true');
    } catch {
      // Ignore storage errors
    }
  };

  if (isInstalled) {
    return null;
  }

  return (
    <>
      {/* Header Install Button (Android / Desktop Chromium or iOS) */}
      {isInstallable && (
        <button
          type="button"
          onClick={() => void install()}
          aria-label="Uygulamayı Yükle"
          className="inline-flex items-center gap-1.5 h-10 px-3 rounded-md bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Yükle</span>
        </button>
      )}

      {!isInstallable && isIOS && (
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          aria-label="iPhone Yükleme Talimatı"
          className="inline-flex items-center gap-1.5 h-10 px-3 rounded-md border border-sky-500/50 bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 cursor-pointer"
        >
          <Smartphone className="w-3.5 h-3.5" />
          <span>Yükle</span>
        </button>
      )}

      {/* Automatic Android / Chromium Install Banner when beforeinstallprompt is available */}
      {isInstallable && !androidDismissed && (
        <div
          role="dialog"
          aria-label="Uygulamayı Yükle"
          className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-2rem)] max-w-md bg-[#111827]/95 backdrop-blur-md border border-sky-500/45 rounded-lg p-4 shadow-2xl flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/pwa-192x192.png"
              alt="Geometrik Tuğla Kırma"
              className="w-11 h-11 rounded-lg border border-slate-700 shrink-0"
            />
            <div className="flex flex-col min-w-0">
              <span className="text-sm font-semibold text-[#F8FAFC] truncate">
                {isAndroid ? 'Android Uygulamasını Yükle' : 'Oyunu Cihaza Yükle'}
              </span>
              <span className="text-xs text-slate-300 leading-snug">
                Ana ekrandan tam ekran ve çevrimdışı oynayın.
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void install()}
              className="px-3.5 py-2 rounded-md bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
            >
              Yükle
            </button>
            <button
              type="button"
              onClick={dismissAndroidBanner}
              aria-label="Kapat"
              className="inline-flex items-center justify-center w-8 h-8 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Automatic iPhone / iPad Safari Install Guide on Screen */}
      {isIOS && showIOSGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="ios-install-title"
          className="fixed inset-0 z-50 bg-[#0B1120]/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-4"
        >
          <div className="w-full max-w-sm bg-[#111827] border border-sky-500/40 rounded-lg p-5 flex flex-col gap-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <img
                  src="/apple-touch-icon.png"
                  alt="Geometrik Tuğla Kırma"
                  className="w-11 h-11 rounded-lg border border-slate-700 shrink-0"
                />
                <div className="flex flex-col">
                  <h3
                    id="ios-install-title"
                    className="text-base font-bold text-[#F8FAFC]"
                  >
                    iPhone&apos;a Uygulama Olarak Yükle
                  </h3>
                  <p className="text-xs text-slate-400">
                    Tam ekran ve çevrimdışı oynamak için:
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={dismissIOSGuide}
                aria-label="Kapat"
                className="inline-flex items-center justify-center w-8 h-8 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <ol className="flex flex-col gap-3 text-sm text-slate-200 border-t border-b border-slate-800 py-3.5">
              <li className="flex items-center gap-3">
                <span className="inline-flex items-center justify-center w-7 h-7 rounded-md bg-sky-500/15 border border-sky-500/35 text-sky-400 shrink-0">
                  <Share className="w-4 h-4" />
                </span>
                <span>
                  Safari alt çubuğundaki <strong className="text-white">Paylaş</strong> simgesine dokunun.
                </span>
              </li>
              <li className="flex items-center gap-3">
                <span className="inline-flex items-center justify-center w-7 h-7 rounded-md bg-emerald-500/15 border border-emerald-500/35 text-emerald-400 shrink-0">
                  <PlusSquare className="w-4 h-4" />
                </span>
                <span>
                  Menüden <strong className="text-white">Ana Ekrana Ekle</strong> seçeneğine dokunun.
                </span>
              </li>
              <li className="flex items-center gap-3">
                <span className="inline-flex items-center justify-center w-7 h-7 rounded-md bg-amber-500/15 border border-amber-500/35 text-amber-300 font-mono text-xs font-bold shrink-0">
                  3
                </span>
                <span>
                  Sağ üst köşedeki <strong className="text-white">Ekle</strong> butonuna basın.
                </span>
              </li>
            </ol>

            <button
              type="button"
              onClick={dismissIOSGuide}
              className="w-full py-2.5 rounded-md bg-sky-500 hover:bg-sky-400 text-slate-950 text-sm font-semibold transition-colors cursor-pointer"
            >
              Anladım
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed bottom-4 left-4 z-50 inline-flex items-center gap-2 rounded-md bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950 shadow-lg">
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>Çevrimdışı Mod — Önbellekten oynanıyor</span>
    </div>
  );
}

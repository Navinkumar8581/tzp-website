import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, WifiOff, AlertTriangle } from 'lucide-react';
import { TzpLogo } from './TzpLogo';
import { getApiBaseUrl } from '../../services/apiClient';

export function NetworkGuard({ children }: { children: React.ReactNode }) {
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [serverReachable, setServerReachable] = useState<boolean>(true);
  const [checking, setChecking] = useState<boolean>(false);

  const checkServer = useCallback(async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setIsOnline(false);
      return;
    }
    setChecking(true);
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      const res = await fetch(`${getApiBaseUrl()}/health`, {
        method: 'GET',
        signal: controller.signal,
      });
      clearTimeout(timer);
      setServerReachable(res.ok);
    } catch {
      setServerReachable(false);
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      void checkServer();
    };
    const handleOffline = () => {
      setIsOnline(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    if (typeof navigator !== 'undefined' && navigator.onLine) {
      void checkServer();
    }

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [checkServer]);

  if (!isOnline) {
    return (
      <div className="min-h-screen bg-[#101C3A] text-white flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-3xl bg-white text-[#101C3A] p-7 shadow-2xl border-t-4 border-[#F47721] text-center space-y-5">
          <div className="flex justify-center">
            <TzpLogo size="md" />
          </div>

          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#FFF8EB] text-[#F4510B]">
            <WifiOff className="h-8 w-8" />
          </div>

          <div className="space-y-2">
            <h1 className="text-xl font-extrabold text-[#101C3A]">
              इंटरनेट कनेक्शन बंद है
            </h1>
            <p className="text-sm font-bold text-[#F4510B]">No Internet Connection</p>
            <p className="text-xs leading-relaxed text-slate-600">
              Tech Zen पाठशाला ऐप चलाने के लिए इंटरनेट (Mobile Data या Wi-Fi) चालू होना ज़रूरी है।
              कृपया अपना नेटवर्क चालू करके पुनः प्रयास करें।
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              if (navigator.onLine) {
                setIsOnline(true);
                void checkServer();
              }
            }}
            disabled={checking}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#F4510B] hover:bg-[#D94506] px-5 py-3 text-sm font-extrabold text-white shadow-md transition-colors cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${checking ? 'animate-spin' : ''}`} />
            {checking ? 'जाँच हो रही है...' : 'पुनः प्रयास करें / Retry'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <>
      {!serverReachable && (
        <div className="sticky top-0 z-50 bg-[#FFC928] text-[#101C3A] px-4 py-2 text-xs font-bold flex flex-wrap items-center justify-center gap-3 shadow-sm">
          <span className="inline-flex items-center gap-1.5">
            <AlertTriangle className="h-4 w-4 text-[#F4510B]" />
            सर्वर से कनेक्ट नहीं हो पा रहा है (Server unreachable — check internet or wait a few seconds)
          </span>
          <button
            type="button"
            onClick={() => void checkServer()}
            disabled={checking}
            className="inline-flex items-center gap-1 rounded-lg bg-[#101C3A] px-3 py-1 text-[11px] font-extrabold text-white hover:bg-[#192A56] cursor-pointer"
          >
            <RefreshCw className={`h-3 w-3 ${checking ? 'animate-spin' : ''}`} />
            Retry
          </button>
        </div>
      )}
      {children}
    </>
  );
}

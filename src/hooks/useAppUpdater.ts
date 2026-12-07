import { useCallback, useEffect, useRef, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';
import type { AppVersionInfo } from '../types';
import { CLIENT_APP_VERSION, compareSemver } from '../version';

export type AutoUpdateMode = 'all' | 'wifi_only' | 'manual';
export type ConnectionKind = 'wifi' | 'cellular' | 'online' | 'offline';

interface NetworkInformationLike extends EventTarget {
  type?: string;
  effectiveType?: string;
  saveData?: boolean;
}

const ACK_VERSION_KEY = 'mahalaxmi_ack_version';
const AUTO_MODE_KEY = 'mahalaxmi_auto_update_mode';
const JUST_UPDATED_KEY = 'mahalaxmi_just_updated_version';

function detectConnectionKind(isOnline: boolean): ConnectionKind {
  if (!isOnline) return 'offline';
  const nav = navigator as Navigator & { connection?: NetworkInformationLike };
  const conn = nav.connection;
  if (!conn) return 'online';
  if (conn.type === 'wifi' || conn.type === 'ethernet') return 'wifi';
  if (conn.type === 'cellular') return 'cellular';
  return 'online';
}

export interface AppUpdaterState {
  currentVersion: string;
  latestVersion: string;
  updateNotes: string;
  isOnline: boolean;
  connectionKind: ConnectionKind;
  autoUpdateMode: AutoUpdateMode;
  setAutoUpdateMode: (mode: AutoUpdateMode) => void;
  swNeedRefresh: boolean;
  hasPendingUpdate: boolean;
  isUpdating: boolean;
  isChecking: boolean;
  justUpdatedVersion: string | null;
  dismissJustUpdated: () => void;
  lastCheckedAt: string | null;
  checkForUpdates: () => Promise<void>;
  applyUpdate: () => Promise<void>;
}

export function useAppUpdater(options?: {
  onRefreshAppData?: () => Promise<void>;
}): AppUpdaterState {
  const onRefreshAppDataRef = useRef(options?.onRefreshAppData);
  onRefreshAppDataRef.current = options?.onRefreshAppData;

  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [connectionKind, setConnectionKind] = useState<ConnectionKind>(() =>
    typeof navigator !== 'undefined'
      ? detectConnectionKind(navigator.onLine)
      : 'online'
  );

  const [autoUpdateMode, setAutoUpdateModeState] = useState<AutoUpdateMode>(() => {
    try {
      const saved = localStorage.getItem(AUTO_MODE_KEY);
      if (saved === 'all' || saved === 'wifi_only' || saved === 'manual') {
        return saved;
      }
    } catch {
      // Ignore storage errors
    }
    return 'all';
  });

  const [acknowledgedVersion, setAcknowledgedVersion] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(ACK_VERSION_KEY);
      if (saved && compareSemver(saved, CLIENT_APP_VERSION) >= 0) {
        return saved;
      }
    } catch {
      // Ignore storage errors
    }
    return CLIENT_APP_VERSION;
  });

  const [serverInfo, setServerInfo] = useState<AppVersionInfo | null>(null);
  const [swNeedRefresh, setSwNeedRefresh] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const [isChecking, setIsChecking] = useState(false);
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null);
  const [justUpdatedVersion, setJustUpdatedVersion] = useState<string | null>(() => {
    try {
      const val = sessionStorage.getItem(JUST_UPDATED_KEY);
      if (val) {
        sessionStorage.removeItem(JUST_UPDATED_KEY);
        return val;
      }
    } catch {
      // Ignore storage errors
    }
    return null;
  });

  const swRegistrationRef = useRef<ServiceWorkerRegistration | undefined>(undefined);
  const updateSWRef = useRef<((reloadPage?: boolean) => Promise<void>) | null>(null);
  const applyingRef = useRef(false);

  const setAutoUpdateMode = useCallback((mode: AutoUpdateMode) => {
    setAutoUpdateModeState(mode);
    try {
      localStorage.setItem(AUTO_MODE_KEY, mode);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const fetchServerVersion = useCallback(async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return null;
    try {
      const res = await fetch(`/api/app-version?_t=${Date.now()}`, {
        cache: 'no-store',
      });
      if (!res.ok) return null;
      const data = (await res.json()) as AppVersionInfo;
      setServerInfo(data);
      setLastCheckedAt(new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }));
      return data;
    } catch {
      return null;
    }
  }, []);

  const checkForUpdates = useCallback(async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    setIsChecking(true);
    try {
      if (swRegistrationRef.current) {
        await swRegistrationRef.current.update().catch(() => {});
      }
      await fetchServerVersion();
    } finally {
      setIsChecking(false);
    }
  }, [fetchServerVersion]);

  const latestVersion = serverInfo?.latestVersion || CLIENT_APP_VERSION;
  const serverHasNewerVersion =
    compareSemver(acknowledgedVersion, latestVersion) < 0 ||
    compareSemver(CLIENT_APP_VERSION, latestVersion) < 0 &&
      compareSemver(acknowledgedVersion, latestVersion) < 0;

  const hasPendingUpdate =
    swNeedRefresh || compareSemver(acknowledgedVersion, latestVersion) < 0;

  const applyUpdate = useCallback(async () => {
    if (applyingRef.current) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    applyingRef.current = true;
    setIsUpdating(true);

    const targetVersion = serverInfo?.latestVersion || CLIENT_APP_VERSION;

    try {
      try {
        localStorage.setItem(ACK_VERSION_KEY, targetVersion);
        setAcknowledgedVersion(targetVersion);
      } catch {
        // Ignore storage errors
      }

      if (swNeedRefresh && updateSWRef.current) {
        try {
          sessionStorage.setItem(JUST_UPDATED_KEY, targetVersion);
        } catch {
          // Ignore storage errors
        }
        await updateSWRef.current(true);
        return;
      }

      // Trigger SW check + refresh runtime caches & storefront bootstrap data
      if (swRegistrationRef.current) {
        await swRegistrationRef.current.update().catch(() => {});
      }
      if (onRefreshAppDataRef.current) {
        await onRefreshAppDataRef.current().catch(() => {});
      }
      setJustUpdatedVersion(targetVersion);
    } finally {
      applyingRef.current = false;
      setIsUpdating(false);
    }
  }, [serverInfo?.latestVersion, swNeedRefresh]);

  // Register Service Worker with vite-plugin-pwa
  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
      return;
    }

    const updateSW = registerSW({
      immediate: true,
      onNeedRefresh() {
        setSwNeedRefresh(true);
      },
      onRegisteredSW(_swUrl, registration) {
        swRegistrationRef.current = registration;
        if (registration && navigator.onLine) {
          registration.update().catch(() => {});
        }
      },
      onRegisterError() {
        // Ignore SW errors in restricted environments
      },
    });
    updateSWRef.current = updateSW;
  }, []);

  // Track online / Wi-Fi connectivity changes & re-check immediately on reconnect
  useEffect(() => {
    const syncNetworkAndCheck = () => {
      const online = navigator.onLine;
      const kind = detectConnectionKind(online);
      setIsOnline(online);
      setConnectionKind(kind);
      if (online) {
        checkForUpdates();
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        checkForUpdates();
      }
    };

    window.addEventListener('online', syncNetworkAndCheck);
    window.addEventListener('offline', syncNetworkAndCheck);
    document.addEventListener('visibilitychange', handleVisibility);

    const nav = navigator as Navigator & { connection?: NetworkInformationLike };
    nav.connection?.addEventListener?.('change', syncNetworkAndCheck);

    // Initial version check & periodic 5-min online check
    checkForUpdates();
    const timer = window.setInterval(() => {
      if (navigator.onLine) {
        checkForUpdates();
      }
    }, 5 * 60 * 1000);

    return () => {
      window.removeEventListener('online', syncNetworkAndCheck);
      window.removeEventListener('offline', syncNetworkAndCheck);
      document.removeEventListener('visibilitychange', handleVisibility);
      nav.connection?.removeEventListener?.('change', syncNetworkAndCheck);
      window.clearInterval(timer);
    };
  }, [checkForUpdates]);

  // Listen to WebSocket broadcast for instant app update announcements
  useEffect(() => {
    if (!isOnline) return;
    let closed = false;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
    ws.onmessage = (event) => {
      if (closed) return;
      try {
        const parsed = JSON.parse(event.data);
        if (parsed.type === 'app:update-available' && parsed.payload) {
          setServerInfo(parsed.payload as AppVersionInfo);
          if (swRegistrationRef.current) {
            swRegistrationRef.current.update().catch(() => {});
          }
        }
      } catch {
        // Ignore malformed WS messages
      }
    };
    return () => {
      closed = true;
      ws.close();
    };
  }, [isOnline]);

  // Auto-apply update automatically when connected to Internet or Wi-Fi
  useEffect(() => {
    if (!hasPendingUpdate || !isOnline || isUpdating) return;
    if (autoUpdateMode === 'manual') return;
    if (autoUpdateMode === 'wifi_only' && connectionKind === 'cellular') return;

    const timer = window.setTimeout(() => {
      applyUpdate();
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [hasPendingUpdate, isOnline, connectionKind, autoUpdateMode, isUpdating, applyUpdate]);

  return {
    currentVersion: acknowledgedVersion,
    latestVersion,
    updateNotes:
      serverInfo?.updateNotes ||
      'Latest crop advisories, weather trends, growth tracker, and catalog updates.',
    isOnline,
    connectionKind,
    autoUpdateMode,
    setAutoUpdateMode,
    swNeedRefresh,
    hasPendingUpdate: hasPendingUpdate || serverHasNewerVersion,
    isUpdating,
    isChecking,
    justUpdatedVersion,
    dismissJustUpdated: () => setJustUpdatedVersion(null),
    lastCheckedAt,
    checkForUpdates,
    applyUpdate,
  };
}

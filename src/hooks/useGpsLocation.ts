import { useCallback, useEffect, useState } from 'react';
import type { GpsPlaceInfo } from '../types';

export type GpsAccessStatus = 'off' | 'locating' | 'active' | 'denied' | 'error';

export interface GpsLocationState {
  enabled: boolean;
  permissionState: PermissionState | 'unsupported' | 'unknown';
  status: GpsAccessStatus;
  coords: { lat: number; lng: number } | null;
  place: GpsPlaceInfo | null;
  error: string;
  enableGps: () => Promise<GpsPlaceInfo | null>;
  refreshGps: () => Promise<GpsPlaceInfo | null>;
  disableGps: () => void;
}

const GPS_PREF_KEY = 'mahalaxmi_gps_enabled';

export function useGpsLocation(): GpsLocationState {
  const [enabled, setEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem(GPS_PREF_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [permissionState, setPermissionState] = useState<
    PermissionState | 'unsupported' | 'unknown'
  >(() => ('geolocation' in navigator ? 'unknown' : 'unsupported'));
  const [status, setStatus] = useState<GpsAccessStatus>(() =>
    enabled ? 'locating' : 'off'
  );
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [place, setPlace] = useState<GpsPlaceInfo | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!('permissions' in navigator) || !navigator.permissions?.query) return;
    let permStatus: PermissionStatus | null = null;
    navigator.permissions
      .query({ name: 'geolocation' })
      .then((res) => {
        permStatus = res;
        setPermissionState(res.state);
        res.onchange = () => {
          setPermissionState(res.state);
          if (res.state === 'denied') {
            setStatus('denied');
          }
        };
      })
      .catch(() => {});

    return () => {
      if (permStatus) permStatus.onchange = null;
    };
  }, []);

  const requestPosition = useCallback(async (): Promise<GpsPlaceInfo | null> => {
    if (!('geolocation' in navigator)) {
      setPermissionState('unsupported');
      setStatus('error');
      setError('GPS location is not supported by this browser.');
      return null;
    }

    setStatus('locating');
    setError('');

    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          const lat = pos.coords.latitude;
          const lng = pos.coords.longitude;
          setCoords({ lat, lng });

          try {
            const url = new URL('/api/location/reverse', window.location.origin);
            url.searchParams.set('lat', String(lat));
            url.searchParams.set('lng', String(lng));
            const res = await fetch(url.toString());
            const payload = (await res.json().catch(() => null)) as
              | (GpsPlaceInfo & { error?: string; quotaExceeded?: boolean })
              | null;

            if (res.status === 429 || payload?.quotaExceeded) {
              window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
              const fallbackPlace: GpsPlaceInfo = {
                lat,
                lng,
                shortName: `GPS (${lat.toFixed(2)}, ${lng.toFixed(2)})`,
                village: '',
                taluka: '',
                district: '',
                state: '',
                formattedAddress: `GPS (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
              };
              setPlace(fallbackPlace);
              setStatus('active');
              resolve(fallbackPlace);
              return;
            }

            if (res.ok && payload && typeof payload.shortName === 'string') {
              setPlace(payload);
              setStatus('active');
              resolve(payload);
              return;
            }
          } catch {
            // Keep raw GPS coordinates even if reverse lookup fails offline
          }

          const offlinePlace: GpsPlaceInfo = {
            lat,
            lng,
            shortName: `GPS (${lat.toFixed(2)}, ${lng.toFixed(2)})`,
            village: '',
            taluka: '',
            district: '',
            state: '',
            formattedAddress: `GPS (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
          };
          setPlace(offlinePlace);
          setStatus('active');
          resolve(offlinePlace);
        },
        (geoErr) => {
          if (geoErr.code === geoErr.PERMISSION_DENIED) {
            setPermissionState('denied');
            setStatus('denied');
            setEnabled(false);
            try {
              localStorage.setItem(GPS_PREF_KEY, 'false');
            } catch {
              // Ignore storage failures
            }
            setError(
              'GPS permission was denied in your browser. Allow Location access in browser settings and try again.'
            );
          } else if (geoErr.code === geoErr.TIMEOUT) {
            setStatus('error');
            setError('GPS lookup timed out. Check device location settings and retry.');
          } else {
            setStatus('error');
            setError('Unable to detect GPS coordinates right now.');
          }
          resolve(null);
        },
        { enableHighAccuracy: true, timeout: 12000, maximumAge: 180000 }
      );
    });
  }, []);

  useEffect(() => {
    if (enabled && !coords && status === 'locating') {
      requestPosition();
    }
  }, [enabled, coords, status, requestPosition]);

  const enableGps = useCallback(async () => {
    setEnabled(true);
    try {
      localStorage.setItem(GPS_PREF_KEY, 'true');
    } catch {
      // Ignore storage failures
    }
    return requestPosition();
  }, [requestPosition]);

  const refreshGps = useCallback(async () => {
    setEnabled(true);
    try {
      localStorage.setItem(GPS_PREF_KEY, 'true');
    } catch {
      // Ignore storage failures
    }
    return requestPosition();
  }, [requestPosition]);

  const disableGps = useCallback(() => {
    setEnabled(false);
    setStatus('off');
    setCoords(null);
    setPlace(null);
    setError('');
    try {
      localStorage.setItem(GPS_PREF_KEY, 'false');
    } catch {
      // Ignore storage failures
    }
  }, []);

  return {
    enabled,
    permissionState,
    status,
    coords,
    place,
    error,
    enableGps,
    refreshGps,
    disableGps,
  };
}

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  CloudRain,
  CloudSun,
  Crosshair,
  Droplets,
  MapPin,
  MessageSquare,
  OctagonAlert,
  RefreshCw,
  Search,
  Sprout,
  Sun,
  Wind,
} from 'lucide-react';
import type { GpsLocationState } from '../hooks/useGpsLocation';
import { useLanguage } from '../contexts/LanguageContext';
import type { FertilizerStatus, SprayStatus, WeatherForecastResponse } from '../types';
import { formatTime } from '../utils/api';

interface WeatherAdvisoryCardProps {
  gps?: GpsLocationState;
  onConsultWeather?: (summary: string) => void;
  onWeatherStateChange?: (state: {
    weather: WeatherForecastResponse | null;
    loading: boolean;
    error: string;
  }) => void;
}

const LOCAL_VILLAGE_PRESETS = [
  { label: 'Wathar Phata', query: 'Wathar Phata, Satara, Maharashtra' },
  { label: 'Phaltan', query: 'Phaltan, Satara, Maharashtra' },
  { label: 'Satara', query: 'Satara, Maharashtra' },
  { label: 'Pune', query: 'Pune, Maharashtra' },
];

function getSprayDisplay(status: SprayStatus) {
  switch (status) {
    case 'favorable':
      return {
        label: 'Favorable',
        textClass: 'text-[#1B5E3A] dark:text-[#4ADE80]',
        Icon: CheckCircle2,
      };
    case 'caution':
      return {
        label: 'Use Caution',
        textClass: 'text-[#B45309] dark:text-[#FBBF24]',
        Icon: AlertTriangle,
      };
    case 'avoid':
      return {
        label: 'Avoid Spraying',
        textClass: 'text-[#B91C1C] dark:text-[#F87171]',
        Icon: OctagonAlert,
      };
  }
}

function getFertilizerDisplay(status: FertilizerStatus) {
  switch (status) {
    case 'favorable':
      return {
        label: 'Favorable',
        textClass: 'text-[#1B5E3A] dark:text-[#4ADE80]',
        Icon: CheckCircle2,
      };
    case 'caution':
      return {
        label: 'Use Caution',
        textClass: 'text-[#B45309] dark:text-[#FBBF24]',
        Icon: AlertTriangle,
      };
    case 'delay':
      return {
        label: 'Delay Application',
        textClass: 'text-[#B91C1C] dark:text-[#F87171]',
        Icon: OctagonAlert,
      };
  }
}

export const WeatherAdvisoryCard: React.FC<WeatherAdvisoryCardProps> = ({
  gps,
  onConsultWeather,
  onWeatherStateChange,
}) => {
  const { tr } = useLanguage();
  const [weather, setWeather] = useState<WeatherForecastResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [activePreset, setActivePreset] = useState('Wathar Phata');
  const [forecastTab, setForecastTab] = useState<'hourly' | 'daily'>('hourly');
  const [locatingGps, setLocatingGps] = useState(false);

  // Track last query parameters so Refresh reloads the same place
  const [lastParams, setLastParams] = useState<{ q?: string; lat?: number; lng?: number }>({});
  const lastSyncedGpsKeyRef = useRef<string>('');

  const fetchWeather = useCallback(
    async (params: { q?: string; lat?: number; lng?: number }, presetName?: string) => {
      setLoading(true);
      setError('');
      setLastParams(params);
      if (presetName !== undefined) {
        setActivePreset(presetName);
      }

      try {
        const url = new URL('/api/weather', window.location.origin);
        if (params.q) {
          url.searchParams.set('q', params.q);
        } else if (typeof params.lat === 'number' && typeof params.lng === 'number') {
          url.searchParams.set('lat', String(params.lat));
          url.searchParams.set('lng', String(params.lng));
        }

        const res = await fetch(url.toString());
        const payload = (await res.json().catch(() => null)) as
          | (WeatherForecastResponse & { error?: string; quotaExceeded?: boolean })
          | null;

        if (res.status === 429 || payload?.quotaExceeded) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          throw new Error(
            payload?.error || 'Google Maps Platform daily quota reached for weather data.'
          );
        }

        if (!res.ok || !payload || !payload.current) {
          throw new Error(payload?.error || 'Unable to load local weather forecast.');
        }

        setWeather(payload);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Unable to fetch local field weather.'
        );
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    if (gps?.enabled && gps.coords) {
      const gpsKey = `${gps.coords.lat.toFixed(4)},${gps.coords.lng.toFixed(4)}`;
      if (lastSyncedGpsKeyRef.current !== gpsKey) {
        lastSyncedGpsKeyRef.current = gpsKey;
        fetchWeather({ lat: gps.coords.lat, lng: gps.coords.lng }, 'GPS');
      }
      return;
    }
    if (!weather && !gps?.enabled) {
      fetchWeather({}, 'Wathar Phata');
    }
  }, [gps?.enabled, gps?.coords?.lat, gps?.coords?.lng, fetchWeather]);

  useEffect(() => {
    onWeatherStateChange?.({ weather, loading, error });
  }, [weather, loading, error, onWeatherStateChange]);

  const handleVillageSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchInput.trim();
    if (!trimmed) return;
    fetchWeather({ q: trimmed }, '');
  };

  const handleUseMyLocation = async () => {
    if (gps) {
      setLocatingGps(true);
      setError('');
      const resolved = await gps.enableGps();
      setLocatingGps(false);
      if (resolved) {
        const gpsKey = `${resolved.lat.toFixed(4)},${resolved.lng.toFixed(4)}`;
        lastSyncedGpsKeyRef.current = gpsKey;
        fetchWeather({ lat: resolved.lat, lng: resolved.lng }, 'GPS');
      } else if (gps.error) {
        setError(gps.error);
      }
      return;
    }

    if (!('geolocation' in navigator)) {
      setError('Location detection is not supported by your browser. Search a village name instead.');
      return;
    }
    setLocatingGps(true);
    setError('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocatingGps(false);
        fetchWeather(
          { lat: pos.coords.latitude, lng: pos.coords.longitude },
          'GPS'
        );
      },
      () => {
        setLocatingGps(false);
        setError('Could not access GPS location. Please enter your village or town name.');
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
    );
  };

  const sprayMeta = weather ? getSprayDisplay(weather.guidance.pesticide.status) : null;
  const fertMeta = weather ? getFertilizerDisplay(weather.guidance.fertilizer.status) : null;

  return (
    <div className="rounded-xl border border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] overflow-hidden h-full flex flex-col">
      {/* Top Control Header */}
      <div className="p-5 sm:p-6 border-b border-[#E4E6E0] dark:border-[#243329] bg-[#FBFBF9] dark:bg-[#18221C] flex flex-col gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-medium text-[#525E55] dark:text-[#A5B5AA]">
            <CloudSun className="w-4 h-4 text-[#1B5E3A] dark:text-[#4ADE80]" />
            <span>
              {tr(
                'Live Field Weather · Rain Chance, Spray & Fertilizer Timing',
                'थेट शेत हवामान · पाऊस शक्यता, फवारणी व खत वेळ'
              )}
            </span>
          </div>
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h2 className="text-xl sm:text-2xl font-bold text-[#18201B] dark:text-[#F1F5F2]">
              {weather ? weather.location.name : tr('Wathar Phata, Satara', 'वाठार फाटा, सातारा')}
            </h2>
            {weather && (
              <span className="text-xs text-[#525E55] dark:text-[#A5B5AA] flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-[#1B5E3A] dark:text-[#4ADE80] shrink-0" />
                <span className="line-clamp-1">{weather.location.formattedAddress}</span>
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <form onSubmit={handleVillageSubmit} className="flex items-center gap-2 flex-1">
              <label htmlFor="weather-village-search" className="sr-only">
                {tr('Search village or town for weather', 'हवामानासाठी गाव किंवा तालुका शोधा')}
              </label>
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-[#707D73] dark:text-[#8E9F94] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="weather-village-search"
                  type="search"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder={tr('Check village / taluka...', 'गाव / तालुका तपासा...')}
                  className="w-full min-h-[40px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#131B16] pl-8 pr-3 text-xs text-[#18201B] dark:text-[#F1F5F2] placeholder:text-[#707D73] dark:placeholder:text-[#7A8C80] focus:outline-none focus:border-[#1B5E3A] dark:focus:border-[#4ADE80]"
                />
              </div>
              <button
                type="submit"
                disabled={loading || !searchInput.trim()}
                className="min-h-[40px] rounded-lg bg-[#1B5E3A] px-3.5 text-xs font-medium text-white hover:bg-[#154A2E] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {tr('Check', 'तपासा')}
              </button>
            </form>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleUseMyLocation}
                disabled={loading || locatingGps}
                className="min-h-[40px] flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#131B16] px-3 text-xs font-medium text-[#18201B] dark:text-[#F1F5F2] hover:bg-[#F3F4F1] dark:hover:bg-[#1E2C23] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Crosshair className="w-3.5 h-3.5 text-[#1B5E3A] dark:text-[#4ADE80]" />
                <span>
                  {locatingGps
                    ? tr('Locating...', 'शोधत आहे...')
                    : tr('Use My Location', 'माझे GPS वापरा')}
                </span>
              </button>

              <button
                type="button"
                onClick={() => fetchWeather(lastParams)}
                disabled={loading}
                aria-label={tr('Refresh local weather', 'हवामान रिफ्रेश करा')}
                className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#131B16] text-[#525E55] dark:text-[#A5B5AA] hover:text-[#18201B] dark:hover:text-[#F1F5F2] hover:bg-[#F3F4F1] dark:hover:bg-[#1E2C23] disabled:opacity-50 transition-colors shrink-0 cursor-pointer"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>
        </div>

        {/* Quick Nearby Village Selectors */}
        <div className="px-5 sm:px-6 py-2.5 border-b border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-[#525E55] dark:text-[#A5B5AA] mr-1">
              {tr('Nearby areas:', 'जवळपासची गावे:')}
            </span>
            {LOCAL_VILLAGE_PRESETS.map((preset) => {
              const isSelected = activePreset === preset.label;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setSearchInput('');
                    fetchWeather(
                      preset.label === 'Wathar Phata' ? {} : { q: preset.query },
                      preset.label
                    );
                  }}
                  className={`min-h-[34px] px-3 py-1 rounded-md text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isSelected
                      ? 'border-[#1B5E3A] dark:border-[#4ADE80] text-[#1B5E3A] dark:text-[#4ADE80] bg-[#EEF2ED]/60 dark:bg-[#1E2C23] font-semibold'
                      : 'border-[#E4E6E0] dark:border-[#243329] text-[#525E55] dark:text-[#A5B5AA] hover:border-[#1B5E3A]/40 dark:hover:border-[#4ADE80]/40 hover:text-[#18201B] dark:hover:text-[#F1F5F2]'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
          {weather && (
            <span className="text-xs text-[#707D73] dark:text-[#8E9F94] font-mono tabular-nums">
              {tr('Observed', 'नोंद')} {formatTime(weather.current.observedAt)}
            </span>
          )}
        </div>

        {/* Body Content */}
        {loading && !weather ? (
          <div className="p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 animate-pulse">
            <div className="lg:col-span-5 space-y-4">
              <div className="h-16 w-48 rounded-lg bg-[#EEF2ED] dark:bg-[#1E2C23]" />
              <div className="h-24 rounded-lg bg-[#EEF2ED] dark:bg-[#1E2C23]" />
            </div>
            <div className="lg:col-span-7 space-y-4">
              <div className="h-20 rounded-lg bg-[#EEF2ED] dark:bg-[#1E2C23]" />
              <div className="h-20 rounded-lg bg-[#EEF2ED] dark:bg-[#1E2C23]" />
            </div>
          </div>
        ) : error && !weather ? (
          <div className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-[#18201B] dark:text-[#F1F5F2]">
                {tr('Weather forecast unavailable', 'हवामान अंदाज उपलब्ध नाही')}
              </p>
              <p className="text-xs text-[#525E55] dark:text-[#A5B5AA]">{error}</p>
            </div>
            <button
              type="button"
              onClick={() => fetchWeather(lastParams)}
              className="min-h-[40px] px-4 py-2 rounded-lg bg-[#1B5E3A] text-xs font-medium text-white hover:bg-[#154A2E] whitespace-nowrap shrink-0 cursor-pointer"
            >
              {tr('Retry Weather', 'पुन्हा तपासा')}
            </button>
          </div>
        ) : weather && sprayMeta && fertMeta ? (
          <>
            {error && (
              <div className="px-5 sm:px-6 py-2.5 bg-[#FDF8F3] dark:bg-[#231B12] border-b border-[#E7C89C] dark:border-[#5C3D1E] text-xs text-[#92400E] dark:text-[#FBBF24] flex items-center justify-between gap-3">
                <span>{error}</span>
                <button
                  type="button"
                  onClick={() => setError('')}
                  className="font-semibold underline shrink-0 cursor-pointer"
                >
                  {tr('Dismiss', 'बंद करा')}
                </button>
              </div>
            )}

            <div className="p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8">
              {/* Left 5 Columns: Live Conditions & Field Metrics */}
              <div className="lg:col-span-5 flex flex-col justify-between space-y-5">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <div className="w-16 h-16 rounded-xl bg-[#F3F4F1] dark:bg-[#18221C] border border-[#E4E6E0] dark:border-[#243329] flex items-center justify-center shrink-0">
                      {weather.current.iconUrl ? (
                        <img
                          src={weather.current.iconUrl}
                          alt={weather.current.conditionText}
                          className="w-11 h-11 object-contain"
                        />
                      ) : (
                        <CloudSun className="w-9 h-9 text-[#1B5E3A] dark:text-[#4ADE80]" />
                      )}
                    </div>
                    <div>
                      <div className="flex items-baseline gap-1.5">
                        <span className="text-4xl font-bold font-mono tabular-nums text-[#18201B] dark:text-[#F1F5F2]">
                          {Math.round(weather.current.tempC)}°C
                        </span>
                      </div>
                      <p className="text-sm font-medium text-[#354039] dark:text-[#D5DFD8]">
                        {weather.current.conditionText}
                      </p>
                      <p className="text-xs text-[#525E55] dark:text-[#A5B5AA] font-mono tabular-nums mt-0.5">
                        {tr('Feels like', 'जाणवणारे तापमान')} {Math.round(weather.current.feelsLikeC)}°C
                      </p>
                    </div>
                  </div>
                </div>

                {/* Hairline Metric Grid (no heavy nested cards) */}
                <div className="grid grid-cols-2 border-t border-b border-[#E4E6E0] dark:border-[#243329] divide-x divide-y divide-[#E4E6E0] dark:divide-[#243329]">
                  <div className="py-3 pr-3">
                    <div className="flex items-center gap-1.5 text-xs text-[#525E55] dark:text-[#A5B5AA]">
                      <Wind className="w-3.5 h-3.5 text-[#1B5E3A] dark:text-[#4ADE80]" />
                      <span>{tr('Wind & Gusts', 'वारा व वेग')}</span>
                    </div>
                    <p className="mt-1 text-sm font-mono tabular-nums font-semibold text-[#18201B] dark:text-[#F1F5F2]">
                      {weather.current.windSpeedKmh} km/h{' '}
                      <span className="text-xs font-normal text-[#525E55] dark:text-[#A5B5AA]">
                        ({weather.current.windCardinal})
                      </span>
                    </p>
                    <p className="text-[11px] text-[#707D73] dark:text-[#8E9F94] font-mono tabular-nums">
                      {tr('Gusts up to', 'झोत वेग')} {weather.current.windGustKmh} km/h
                    </p>
                  </div>

                  <div className="py-3 pl-3">
                    <div className="flex items-center gap-1.5 text-xs text-[#525E55] dark:text-[#A5B5AA]">
                      <CloudRain className="w-3.5 h-3.5 text-[#1B5E3A] dark:text-[#4ADE80]" />
                      <span>{tr('Rainfall Probability', 'पावसाची शक्यता')}</span>
                    </div>
                    <p className="mt-1 text-sm font-mono tabular-nums font-semibold text-[#18201B] dark:text-[#F1F5F2]">
                      {weather.current.rainProbPct}%
                    </p>
                    <p className="text-[11px] text-[#707D73] dark:text-[#8E9F94] font-mono tabular-nums">
                      {weather.current.rainQpfMm} mm {tr('expected', 'अपेक्षित')}
                    </p>
                  </div>

                  <div className="py-3 pr-3">
                    <div className="flex items-center gap-1.5 text-xs text-[#525E55] dark:text-[#A5B5AA]">
                      <Droplets className="w-3.5 h-3.5 text-[#1B5E3A] dark:text-[#4ADE80]" />
                      <span>{tr('Humidity', 'आर्द्रता')}</span>
                    </div>
                    <p className="mt-1 text-sm font-mono tabular-nums font-semibold text-[#18201B] dark:text-[#F1F5F2]">
                      {weather.current.humidityPct}%
                    </p>
                    <p className="text-[11px] text-[#707D73] dark:text-[#8E9F94] font-mono tabular-nums">
                      {tr('Cloud cover', 'ढगाळ प्रमाण')} {weather.current.cloudCoverPct}%
                    </p>
                  </div>

                  <div className="py-3 pl-3">
                    <div className="flex items-center gap-1.5 text-xs text-[#525E55] dark:text-[#A5B5AA]">
                      <Sun className="w-3.5 h-3.5 text-[#1B5E3A] dark:text-[#4ADE80]" />
                      <span>{tr('UV Index', 'अतिनील निर्देशांक')}</span>
                    </div>
                    <p className="mt-1 text-sm font-mono tabular-nums font-semibold text-[#18201B] dark:text-[#F1F5F2]">
                      {weather.current.uvIndex}
                    </p>
                    <p className="text-[11px] text-[#707D73] dark:text-[#8E9F94]">
                      {weather.current.uvIndex >= 8
                        ? tr('High midday sun', 'तीव्र दुपारचे ऊन')
                        : weather.current.uvIndex >= 4
                        ? tr('Moderate sun', 'मध्यम सूर्यप्रकाश')
                        : tr('Low UV intensity', 'सौम्य ऊन')}
                    </p>
                  </div>
                </div>
              </div>

              {/* Right 7 Columns: Pesticide & Fertilizer Field Decisions */}
              <div className="lg:col-span-7 flex flex-col justify-between space-y-5 lg:border-l lg:border-[#E4E6E0] dark:lg:border-[#243329] lg:pl-8">
                {/* 1. Pesticide Spraying Guidance */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wider text-[#525E55] dark:text-[#A5B5AA]">
                      {tr('Pesticide & Foliar Spraying', 'कीटकनाशक व फवारणी')}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 text-xs font-bold ${sprayMeta.textClass}`}
                    >
                      <sprayMeta.Icon className="w-4 h-4 shrink-0" />
                      <span>
                        {weather.guidance.pesticide.status === 'favorable'
                          ? tr('Favorable', 'अनुकूल')
                          : weather.guidance.pesticide.status === 'caution'
                          ? tr('Use Caution', 'सावधगिरी बाळगा')
                          : tr('Avoid Spraying', 'फवारणी टाळा')}
                      </span>
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-[#18201B] dark:text-[#F1F5F2]">
                    {weather.guidance.pesticide.headline}
                  </h3>
                  <p className="text-sm text-[#525E55] dark:text-[#A5B5AA] leading-relaxed">
                    {weather.guidance.pesticide.detail}
                  </p>
                  <div className="flex items-start gap-2 pt-1 text-xs text-[#1B5E3A] dark:text-[#4ADE80] font-medium">
                    <Clock className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{weather.guidance.pesticide.bestWindow}</span>
                  </div>
                </div>

                {/* 2. Fertilizer Application Guidance */}
                <div className="pt-4 border-t border-[#E4E6E0] dark:border-[#243329] space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wider text-[#525E55] dark:text-[#A5B5AA]">
                      {tr('Fertilizer & Drip Fertigation', 'खत व ठिबक व्यवस्थापन')}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 text-xs font-bold ${fertMeta.textClass}`}
                    >
                      <fertMeta.Icon className="w-4 h-4 shrink-0" />
                      <span>
                        {weather.guidance.fertilizer.status === 'favorable'
                          ? tr('Favorable', 'अनुकूल')
                          : weather.guidance.fertilizer.status === 'caution'
                          ? tr('Use Caution', 'सावधगिरी बाळगा')
                          : tr('Delay Application', 'खत देणे पुढे ढकला')}
                      </span>
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-[#18201B] dark:text-[#F1F5F2]">
                    {weather.guidance.fertilizer.headline}
                  </h3>
                  <p className="text-sm text-[#525E55] dark:text-[#A5B5AA] leading-relaxed">
                    {weather.guidance.fertilizer.detail}
                  </p>
                  <div className="flex items-start gap-2 pt-1 text-xs text-[#354039] dark:text-[#D5DFD8]">
                    <Sprout className="w-4 h-4 text-[#1B5E3A] dark:text-[#4ADE80] shrink-0 mt-0.5" />
                    <span>{weather.guidance.fertilizer.dripTip}</span>
                  </div>
                </div>

                {onConsultWeather && (
                  <div className="pt-2 flex justify-end">
                    <button
                      type="button"
                      onClick={() =>
                        onConsultWeather(
                          `Local Weather Check (${weather.location.name}: ${Math.round(
                            weather.current.tempC
                          )}°C, Wind ${weather.current.windSpeedKmh} km/h, Rain ${
                            weather.current.rainProbPct
                          }%): Can you recommend the right spray/fertilizer schedule for my crop? `
                        )
                      }
                      className="min-h-[40px] inline-flex items-center gap-2 text-xs font-semibold text-[#1B5E3A] dark:text-[#4ADE80] hover:underline cursor-pointer"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>
                        {tr(
                          'Ask Agronomist About Timing & Dosage',
                          'फवारणी व खत वेळेबद्दल तज्ज्ञांना विचारा'
                        )}
                      </span>
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Bottom Hourly Spray Windows / Multi-Day Outlook */}
            <div className="border-t border-[#E4E6E0] dark:border-[#243329] bg-[#FBFBF9] dark:bg-[#18221C] p-5 sm:p-6 space-y-4 mt-auto">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-[#18201B] dark:text-[#F1F5F2]">
                    {forecastTab === 'hourly'
                      ? tr('Next 12 Hours · Hourly Spray Suitability', 'पुढील १२ तास · तासाभराची फवारणी स्थिती')
                      : tr(`${weather.daily.length}-Day Field Outlook`, `${weather.daily.length}-दिवसांचा हवामान अंदाज`)}
                  </h3>
                  <p className="text-xs text-[#525E55] dark:text-[#A5B5AA]">
                    {forecastTab === 'hourly'
                      ? tr(
                          'Plan tank mixing around low wind speeds and dry windows.',
                          'कमी वारा व कोरड्या वेळेत फवारणीचे नियोजन करा.'
                        )
                      : tr(
                          'Track upcoming rain, daytime temperature highs, and wind gusts.',
                          'आगामी पाऊस, कमाल तापमान आणि वाऱ्याचा वेग पहा.'
                        )}
                  </p>
                </div>

                <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#EEF2ED] dark:bg-[#131B16] border border-[#E4E6E0] dark:border-[#243329] self-start">
                  <button
                    type="button"
                    onClick={() => setForecastTab('hourly')}
                    className={`min-h-[36px] px-3.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      forecastTab === 'hourly'
                        ? 'bg-white dark:bg-[#1E2C23] text-[#18201B] dark:text-[#F1F5F2] shadow-sm'
                        : 'text-[#525E55] dark:text-[#A5B5AA] hover:text-[#18201B] dark:hover:text-[#F1F5F2]'
                    }`}
                  >
                    {tr('Next 12 Hours', 'पुढील १२ तास')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setForecastTab('daily')}
                    className={`min-h-[36px] px-3.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      forecastTab === 'daily'
                        ? 'bg-white dark:bg-[#1E2C23] text-[#18201B] dark:text-[#F1F5F2] shadow-sm'
                        : 'text-[#525E55] dark:text-[#A5B5AA] hover:text-[#18201B] dark:hover:text-[#F1F5F2]'
                    }`}
                  >
                    {tr(`${weather.daily.length}-Day Forecast`, `${weather.daily.length}-दिवसीय अंदाज`)}
                  </button>
                </div>
              </div>

              {forecastTab === 'hourly' ? (
                weather.hourly.length === 0 ? (
                  <p className="text-xs text-[#525E55] dark:text-[#A5B5AA]">
                    {tr('Hourly forecast unavailable.', 'तासाभराचा अंदाज उपलब्ध नाही.')}
                  </p>
                ) : (
                  <div className="flex gap-3 overflow-x-auto pb-1">
                    {weather.hourly.map((hour, idx) => {
                      const hourSpray = getSprayDisplay(hour.sprayStatus);
                      return (
                        <div
                          key={hour.startTime || idx}
                          className="min-w-[104px] flex-1 rounded-lg border border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] p-3 flex flex-col justify-between space-y-2"
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-xs font-mono tabular-nums font-semibold text-[#18201B] dark:text-[#F1F5F2]">
                              {hour.hourLabel}
                            </span>
                            {hour.iconUrl ? (
                              <img
                                src={hour.iconUrl}
                                alt={hour.conditionText}
                                className="w-5 h-5 object-contain"
                              />
                            ) : (
                              <CloudSun className="w-4 h-4 text-[#1B5E3A] dark:text-[#4ADE80]" />
                            )}
                          </div>

                          <div className="space-y-0.5">
                            <p className="text-base font-mono tabular-nums font-bold text-[#18201B] dark:text-[#F1F5F2]">
                              {Math.round(hour.tempC)}°C
                            </p>
                            <p className="text-[11px] font-mono tabular-nums text-[#525E55] dark:text-[#A5B5AA]">
                              {tr('Rain', 'पाऊस')} {hour.rainProbPct}%
                            </p>
                            <p className="text-[11px] font-mono tabular-nums text-[#525E55] dark:text-[#A5B5AA]">
                              {tr('Wind', 'वारा')} {hour.windSpeedKmh} km/h
                            </p>
                          </div>

                          <div
                            className={`pt-1.5 border-t border-[#E4E6E0] dark:border-[#243329] flex items-center gap-1 text-[11px] font-semibold ${hourSpray.textClass}`}
                          >
                            <hourSpray.Icon className="w-3 h-3 shrink-0" />
                            <span className="truncate">
                              {hour.sprayStatus === 'favorable'
                                ? tr('Spray OK', 'फवारणी योग्य')
                                : hour.sprayStatus === 'caution'
                                ? tr('Caution', 'सावध')
                                : tr('Avoid', 'टाळा')}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )
              ) : weather.daily.length === 0 ? (
                <p className="text-xs text-[#525E55] dark:text-[#A5B5AA]">
                  {tr('Multi-day outlook unavailable.', 'पुढील दिवसांचा अंदाज उपलब्ध नाही.')}
                </p>
              ) : (
                <div className="flex gap-3 overflow-x-auto pb-1">
                  {weather.daily.map((day, idx) => {
                    const daySpray = getSprayDisplay(day.sprayStatus);
                    return (
                      <div
                        key={`${day.dateLabel}-${idx}`}
                        className="min-w-[132px] flex-1 rounded-lg border border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] p-3.5 flex flex-col justify-between space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <p className="text-xs font-bold text-[#18201B] dark:text-[#F1F5F2]">
                              {idx === 0 ? tr('Today', 'आज') : day.dayName}
                            </p>
                            <p className="text-[11px] text-[#707D73] dark:text-[#8E9F94] font-mono tabular-nums">
                              {day.dateLabel}
                            </p>
                          </div>
                          {day.iconUrl ? (
                            <img
                              src={day.iconUrl}
                              alt={day.conditionText}
                              className="w-6 h-6 object-contain"
                            />
                          ) : (
                            <CloudSun className="w-5 h-5 text-[#1B5E3A] dark:text-[#4ADE80]" />
                          )}
                        </div>

                        <div>
                          <p className="text-xs text-[#354039] dark:text-[#D5DFD8] line-clamp-1">
                            {day.conditionText}
                          </p>
                          <p className="text-sm font-mono tabular-nums font-bold text-[#18201B] dark:text-[#F1F5F2] mt-1">
                            {day.maxTempC}° /{' '}
                            <span className="font-normal text-[#525E55] dark:text-[#A5B5AA]">
                              {day.minTempC}°C
                            </span>
                          </p>
                          <p className="text-[11px] font-mono tabular-nums text-[#525E55] dark:text-[#A5B5AA] mt-1">
                            {tr('Rain', 'पाऊस')} {day.rainProbPct}% · {tr('Wind', 'वारा')} {day.windSpeedKmh} km/h
                          </p>
                        </div>

                        <div
                          className={`pt-2 border-t border-[#E4E6E0] dark:border-[#243329] flex items-center gap-1.5 text-[11px] font-semibold ${daySpray.textClass}`}
                        >
                          <daySpray.Icon className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            {day.sprayStatus === 'favorable'
                              ? tr('Favorable', 'अनुकूल')
                              : day.sprayStatus === 'caution'
                              ? tr('Use Caution', 'सावधगिरी')
                              : tr('Avoid Spraying', 'फवारणी टाळा')}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        ) : null}
    </div>
  );
};

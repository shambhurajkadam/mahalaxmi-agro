import React, { useEffect, useMemo, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  Map as GoogleMap,
  InfoWindow,
  Pin,
} from '@vis.gl/react-google-maps';
import {
  Clock,
  LocateFixed,
  MapPin,
  Navigation,
  Phone,
  Search,
  Store,
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { SHOP } from '../shop';
import type { GpsLocationState } from '../hooks/useGpsLocation';
import type { DealerLocation } from '../types';

interface NearbyDealersCardProps {
  gps?: GpsLocationState;
}

interface DealersApiResponse {
  reference: {
    name: string;
    lat: number;
    lng: number;
    isCustom: boolean;
  };
  dealers: DealerLocation[];
}

const DEFAULT_CENTER = { lat: SHOP.approxLat, lng: SHOP.approxLng };

export const NearbyDealersCard: React.FC<NearbyDealersCardProps> = ({ gps }) => {
  const { language: lang, tr } = useLanguage();
  const [browserApiKey, setBrowserApiKey] = useState<string>(() =>
    (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim()
  );
  const [dealers, setDealers] = useState<DealerLocation[]>([]);
  const [reference, setReference] = useState<DealersApiResponse['reference']>({
    name: SHOP.areaEn,
    lat: SHOP.approxLat,
    lng: SHOP.approxLng,
    isCustom: false,
  });
  const [selectedDealerId, setSelectedDealerId] = useState<string>('mahalaxmi-main');
  const [infoOpenId, setInfoOpenId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState('');
  const [talukaFilter, setTalukaFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (browserApiKey) return;
    fetch('/api/maps-config')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { browserApiKey?: string } | null) => {
        if (data?.browserApiKey) {
          setBrowserApiKey(data.browserApiKey);
        }
      })
      .catch(() => {});
  }, [browserApiKey]);

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams();
    if (submittedQuery.trim()) {
      params.set('q', submittedQuery.trim());
    } else if (gps?.status === 'active' && gps.coords) {
      params.set('lat', String(gps.coords.lat));
      params.set('lng', String(gps.coords.lng));
    }
    if (talukaFilter !== 'all') {
      params.set('taluka', talukaFilter);
    }

    setLoading(true);
    fetch(`/api/dealers?${params.toString()}`)
      .then(async (res) => {
        const data = (await res.json().catch(() => null)) as
          | (DealersApiResponse & { error?: string })
          | null;
        if (!res.ok || !data) {
          throw new Error(data?.error || 'Unable to load authorized dealers.');
        }
        return data;
      })
      .then((data) => {
        if (cancelled) return;
        setDealers(data.dealers);
        setReference(data.reference);
        setError('');
        if (data.dealers.length > 0) {
          setSelectedDealerId((prev) =>
            data.dealers.some((d) => d.id === prev) ? prev : data.dealers[0].id
          );
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Unable to load distribution points.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [submittedQuery, talukaFilter, gps?.status, gps?.coords?.lat, gps?.coords?.lng]);

  const selectedDealer = useMemo(
    () => dealers.find((d) => d.id === selectedDealerId) || dealers[0] || null,
    [dealers, selectedDealerId]
  );

  // Show the map pin and raw coordinates only when the exact shop location is configured.
  const mapReady = Boolean(browserApiKey && selectedDealer?.exact);

  const mapCenter = useMemo(() => {
    if (selectedDealer) {
      return { lat: selectedDealer.lat, lng: selectedDealer.lng };
    }
    if (reference.isCustom) {
      return { lat: reference.lat, lng: reference.lng };
    }
    return DEFAULT_CENTER;
  }, [selectedDealer, reference]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittedQuery(searchQuery.trim());
  };

  const handleUseGps = async () => {
    setSearchQuery('');
    setSubmittedQuery('');
    if (gps) {
      await gps.enableGps();
    }
  };

  // Without the exact pin, send people to a text search for the shop instead of a guessed point.
  const buildDirectionsHref = (d: DealerLocation) =>
    d.exact
      ? `https://www.google.com/maps/dir/?api=1&destination=${d.lat},${d.lng}`
      : `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${d.name}, ${d.address}, Satara, Maharashtra`)}`;

  return (
    <div className="rounded-xl border border-[#D4DCD5] dark:border-[#2A3830] bg-white dark:bg-[#151D18] p-5 sm:p-7 space-y-5 shadow-[0_1px_3px_rgba(24,32,27,0.04)]">
      {/* Header + Search / GPS Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#E4E6E0] dark:border-[#243129] pb-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg bg-[#E8F3EC] dark:bg-[#1E3326] text-[#1B5E3A] dark:text-[#6EE7B7] flex items-center justify-center shrink-0">
            <Store className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-lg sm:text-xl font-bold text-[#18201B] dark:text-[#F1F5F2]">
              {tr(
                'Find Our Shop',
                'आमचे दुकान शोधा'
              )}
            </h3>
            <p className="text-xs sm:text-sm text-[#525E55] dark:text-[#A5B5AA] mt-0.5">
              {tr(
                'See where Mahalaxmi Agro Services is, how far it is from you, and get directions.',
                'महालक्ष्मी ॲग्रो सर्व्हिसेस कुठे आहे, तुमच्यापासून किती अंतरावर आहे आणि मार्ग पहा.'
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <form onSubmit={handleSearch} className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#707D73] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={tr('Enter town or taluka...', 'गाव किंवा तालुका टाका...')}
                className="min-h-[40px] w-44 sm:w-52 rounded-lg border border-[#D4DCD5] dark:border-[#2E3D34] bg-[#FBFBF9] dark:bg-[#1B251F] pl-8 pr-3 text-xs sm:text-sm text-[#18201B] dark:text-[#F1F5F2] placeholder:text-[#707D73] focus:outline-none focus:border-[#1B5E3A]"
              />
            </div>
            <button
              type="submit"
              className="min-h-[40px] rounded-lg bg-[#1B5E3A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#154A2E] transition-colors cursor-pointer"
            >
              {tr('Locate', 'शोधा')}
            </button>
          </form>

          {gps && (
            <button
              type="button"
              onClick={handleUseGps}
              disabled={gps.status === 'locating'}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-[#D4DCD5] dark:border-[#2E3D34] bg-white dark:bg-[#1B251F] px-3 py-2 text-xs font-semibold text-[#18201B] dark:text-[#E7EFE9] hover:border-[#1B5E3A] cursor-pointer disabled:opacity-60"
            >
              <LocateFixed className="w-3.5 h-3.5 text-[#1B5E3A] dark:text-[#6EE7B7]" />
              <span>
                {gps.status === 'locating'
                  ? tr('Locating...', 'शोधत आहे...')
                  : tr('Nearest to Me', 'माझ्या जवळील')}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Taluka Filter Tabs & Reference Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {([] as Array<{ id: string; en: string; mr: string }>).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setTalukaFilter(opt.id)}
              className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                talukaFilter === opt.id
                  ? 'bg-[#18201B] dark:bg-[#1B5E3A] text-white'
                  : 'bg-[#F3F5F2] dark:bg-[#1C2520] text-[#525E55] dark:text-[#C5D1C8] hover:bg-[#E5EAE3] dark:hover:bg-[#25322A]'
              }`}
            >
              {lang === 'mr' ? opt.mr : opt.en}
            </button>
          ))}
        </div>

        <span className="text-xs text-[#525E55] dark:text-[#9BB0A1]">
          {tr('Distances measured from:', 'अंतर मोजलेले ठिकाण:')}{' '}
          <strong className="text-[#18201B] dark:text-[#F1F5F2]">
            {gps?.status === 'active' && !submittedQuery && gps.place?.shortName
              ? gps.place.shortName
              : reference.name}
          </strong>
        </span>
      </div>

      {error && (
        <div className="rounded-lg border border-[#FCA5A5] bg-[#FEF2F2] dark:bg-[#2C1616] dark:border-[#7F1D1D] p-3 text-xs text-[#991B1B] dark:text-[#FCA5A5]">
          {error}
        </div>
      )}

      {/* Split Interactive Map + Dealer Directory */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left List */}
        <div className="lg:col-span-5 space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
          {loading ? (
            <div className="rounded-xl border border-[#E4E6E0] dark:border-[#26322B] p-6 text-center text-xs text-[#525E55] dark:text-[#9BB0A1]">
              {tr('Loading authorized centers...', 'अधिकृत वितरण केंद्रे शोधत आहे...')}
            </div>
          ) : dealers.length === 0 ? (
            <div className="rounded-xl border border-[#E4E6E0] dark:border-[#26322B] p-6 text-center text-xs text-[#525E55] dark:text-[#9BB0A1]">
              {tr('No dealers matched your filter.', 'या भागात कोणतेही केंद्र सापडले नाही.')}
            </div>
          ) : (
            dealers.map((dealer) => {
              const isSelected = selectedDealer?.id === dealer.id;
              return (
                <div
                  key={dealer.id}
                  className={`rounded-xl border p-3.5 transition-colors ${
                    isSelected
                      ? 'border-[#1B5E3A] bg-[#F4F8F4] dark:bg-[#1B2B21] dark:border-[#4ADE80]/50'
                      : 'border-[#E4E6E0] dark:border-[#26322B] bg-[#FBFBF9] dark:bg-[#18211C] hover:border-[#B7D6C2]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedDealerId(dealer.id);
                      setInfoOpenId(dealer.id);
                    }}
                    className="w-full text-left cursor-pointer space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-semibold uppercase tracking-wide text-[#1B5E3A] dark:text-[#6EE7B7]">
                          {lang === 'mr' ? dealer.typeMr : dealer.type}
                        </span>
                        <h4 className="text-sm font-bold text-[#18201B] dark:text-[#F1F5F2] leading-snug">
                          {lang === 'mr' ? dealer.nameMr : dealer.name}
                        </h4>
                      </div>
                      {reference.isCustom && (
                      <span className="shrink-0 font-mono text-xs font-bold text-[#18201B] dark:text-[#E7EFE9] bg-white dark:bg-[#111814] border border-[#D4DCD5] dark:border-[#2E3D34] px-2 py-0.5 rounded">
                        {dealer.distanceKm} km
                      </span>
                      )}
                    </div>

                    <p className="text-xs text-[#525E55] dark:text-[#A5B5AA] leading-relaxed">
                      {lang === 'mr' ? dealer.addressMr : dealer.address}
                    </p>
                  </button>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 mt-2 border-t border-[#E4E6E0] dark:border-[#26322B] text-xs">
                    <a
                      href={`tel:${dealer.phone.replace(/\s+/g, '')}`}
                      className="inline-flex items-center gap-1 font-mono text-[#354039] dark:text-[#CBD6CE] hover:text-[#1B5E3A]"
                    >
                      <Phone className="w-3.5 h-3.5 text-[#1B5E3A] dark:text-[#6EE7B7]" />
                      <span>{dealer.phone}</span>
                    </a>
                    <a
                      href={buildDirectionsHref(dealer)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-[#1B5E3A] dark:text-[#6EE7B7] hover:underline"
                    >
                      <Navigation className="w-3.5 h-3.5" />
                      <span>{tr('Directions', 'रस्ता पहा')}</span>
                    </a>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Right Interactive Google Map + Selected Center Detail */}
        <div className="lg:col-span-7 flex flex-col gap-3">
          {mapReady ? (
            <div className="w-full h-[360px] sm:h-[380px] rounded-xl overflow-hidden border border-[#D4DCD5] dark:border-[#2A3830] bg-[#EEF2ED] dark:bg-[#121915]">
              <APIProvider
                apiKey={browserApiKey}
                language={lang === 'mr' ? 'mr' : 'en'}
                region="IN"
              >
                <GoogleMap
                  mapId="DEMO_MAP_ID"
                  internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                  center={mapCenter}
                  defaultZoom={10}
                  gestureHandling="greedy"
                  disableDefaultUI={false}
                  style={{ width: '100%', height: '100%' }}
                >
                  {gps?.status === 'active' && gps.coords && (
                    <AdvancedMarker
                      position={{ lat: gps.coords.lat, lng: gps.coords.lng }}
                      title={tr('Your Location', 'तुमचे स्थान')}
                    >
                      <Pin
                        background="#2563EB"
                        borderColor="#1E3A8A"
                        glyphColor="#FFFFFF"
                      />
                    </AdvancedMarker>
                  )}

                  {dealers.map((dealer) => (
                    <AdvancedMarker
                      key={dealer.id}
                      position={{ lat: dealer.lat, lng: dealer.lng }}
                      title={lang === 'mr' ? dealer.nameMr : dealer.name}
                      onClick={() => {
                        setSelectedDealerId(dealer.id);
                        setInfoOpenId(dealer.id);
                      }}
                    >
                      <Pin
                        background={
                          dealer.type === 'Main Store' ? '#1B5E3A' : '#B45309'
                        }
                        borderColor={
                          dealer.type === 'Main Store' ? '#0F3D24' : '#78350F'
                        }
                        glyphColor="#FFFFFF"
                      />
                    </AdvancedMarker>
                  ))}

                  {infoOpenId &&
                    (() => {
                      const infoDealer = dealers.find((d) => d.id === infoOpenId);
                      if (!infoDealer) return null;
                      return (
                        <InfoWindow
                          position={{ lat: infoDealer.lat, lng: infoDealer.lng }}
                          onCloseClick={() => setInfoOpenId(null)}
                        >
                          <div className="p-1 max-w-[230px] text-[#18201B] space-y-1">
                            <p className="text-[10px] font-bold uppercase text-[#1B5E3A]">
                              {lang === 'mr' ? infoDealer.typeMr : infoDealer.type}
                              {reference.isCustom ? ` · ${infoDealer.distanceKm} km` : ''}
                            </p>
                            <p className="text-xs font-bold leading-snug">
                              {lang === 'mr' ? infoDealer.nameMr : infoDealer.name}
                            </p>
                            <p className="text-[11px] text-[#525E55]">
                              {lang === 'mr'
                                ? infoDealer.addressMr
                                : infoDealer.address}
                            </p>
                            <a
                              href={buildDirectionsHref(infoDealer)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-block text-[11px] font-semibold text-[#1B5E3A] underline pt-0.5"
                            >
                              {tr('Open Google Maps Directions →', 'Google Maps वर रस्ता पहा →')}
                            </a>
                          </div>
                        </InfoWindow>
                      );
                    })()}
                </GoogleMap>
              </APIProvider>
            </div>
          ) : (
            <div className="w-full min-h-[260px] rounded-xl border border-[#D4DCD5] dark:border-[#2A3830] bg-[#F4F8F4] dark:bg-[#19241D] p-5 flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#1B5E3A] dark:text-[#6EE7B7]">
                    {tr('Google Maps Network Directory', 'Google Maps वितरण नकाशा')}
                  </span>
                  <h4 className="text-base font-bold text-[#18201B] dark:text-[#F1F5F2]">
                    {selectedDealer
                      ? lang === 'mr'
                        ? selectedDealer.nameMr
                        : selectedDealer.name
                      : tr('Authorized Network', 'अधिकृत केंद्रे')}
                  </h4>
                </div>
                {selectedDealer && selectedDealer.exact && (
                  <span className="font-mono text-xs font-bold px-2.5 py-1 rounded bg-white dark:bg-[#111814] border border-[#D4DCD5] dark:border-[#2E3D34] text-[#18201B] dark:text-[#E7EFE9]">
                    {selectedDealer.lat.toFixed(4)}, {selectedDealer.lng.toFixed(4)}
                  </span>
                )}
              </div>

              {selectedDealer && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="rounded-lg bg-white dark:bg-[#131B16] border border-[#E4E6E0] dark:border-[#26322B] p-3 space-y-1">
                    <p className="font-semibold text-[#18201B] dark:text-[#F1F5F2] flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-[#1B5E3A] dark:text-[#6EE7B7]" />
                      <span>{tr('Address & Distance', 'पत्ता व अंतर')}</span>
                    </p>
                    <p className="text-[#525E55] dark:text-[#A5B5AA] leading-relaxed">
                      {lang === 'mr' ? selectedDealer.addressMr : selectedDealer.address}
                    </p>
                    {reference.isCustom && (
                      <p className="font-mono font-semibold text-[#1B5E3A] dark:text-[#6EE7B7]">
                        {selectedDealer.distanceKm} km{' '}
                        {tr('away', 'अंतरावर')}
                      </p>
                    )}
                  </div>

                  <div className="rounded-lg bg-white dark:bg-[#131B16] border border-[#E4E6E0] dark:border-[#26322B] p-3 space-y-1">
                    <p className="font-semibold text-[#18201B] dark:text-[#F1F5F2] flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-[#1B5E3A] dark:text-[#6EE7B7]" />
                      <span>{tr('Available Services', 'उपलब्ध सेवा')}</span>
                    </p>
                    <p className="text-[#525E55] dark:text-[#A5B5AA]">
                      {(lang === 'mr'
                        ? selectedDealer.servicesMr
                        : selectedDealer.services
                      ).join(' · ')}
                    </p>
                    {selectedDealer.hours && (
                      <p className="text-[11px] font-mono text-[#707D73] dark:text-[#839689]">
                        {selectedDealer.hours}
                      </p>
                    )}
                  </div>
                </div>
              )}

              {selectedDealer && (
                <div className="flex flex-wrap items-center gap-3">
                  <a
                    href={buildDirectionsHref(selectedDealer)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[42px] inline-flex items-center gap-2 rounded-lg bg-[#1B5E3A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#154A2E] transition-colors"
                  >
                    <Navigation className="w-4 h-4" />
                    <span>
                      {tr('Open Turn-by-Turn Directions in Google Maps', 'Google Maps वर मार्ग पहा')}
                    </span>
                  </a>
                  <a
                    href={`tel:${selectedDealer.phone.replace(/\s+/g, '')}`}
                    className="min-h-[42px] inline-flex items-center gap-2 rounded-lg border border-[#1B5E3A] dark:border-[#348F5C] bg-white dark:bg-[#131B16] px-4 py-2 text-xs font-semibold text-[#1B5E3A] dark:text-[#6EE7B7]"
                  >
                    <Phone className="w-4 h-4" />
                    <span>{selectedDealer.phone}</span>
                  </a>
                </div>
              )}
            </div>
          )}

          {/* Selected Center Summary Bar when interactive map is shown */}
          {selectedDealer && mapReady && (
            <div className="rounded-xl border border-[#E4E6E0] dark:border-[#26322B] bg-[#FBFBF9] dark:bg-[#18211C] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5 text-xs">
                <p className="font-bold text-[#18201B] dark:text-[#F1F5F2]">
                  {lang === 'mr' ? selectedDealer.nameMr : selectedDealer.name}
                  {reference.isCustom && (
                    <span className="font-mono text-[#1B5E3A] dark:text-[#6EE7B7]">
                      {' · '}{selectedDealer.distanceKm} km
                    </span>
                  )}
                </p>
                <p className="text-[#525E55] dark:text-[#A5B5AA]">
                  {lang === 'mr' ? selectedDealer.stockFocusMr : selectedDealer.stockFocus}
                </p>
              </div>
              <a
                href={buildDirectionsHref(selectedDealer)}
                target="_blank"
                rel="noopener noreferrer"
                className="shrink-0 min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-[#1B5E3A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#154A2E] transition-colors"
              >
                <Navigation className="w-3.5 h-3.5" />
                <span>{tr('Navigate', 'नेव्हिगेट करा')}</span>
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

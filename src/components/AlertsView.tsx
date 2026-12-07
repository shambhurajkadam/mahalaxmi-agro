import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Calendar,
  Crosshair,
  ExternalLink,
  Globe,
  Loader2,
  MapPin,
  MessageSquare,
  ShieldAlert,
  Sprout,
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import type { GpsLocationState } from '../hooks/useGpsLocation';
import type { AgriSearchResponse, AlertType, CropAlert } from '../types';
import { apiRequest } from '../utils/api';
import { SafeImage } from './SafeImage';

interface AlertsViewProps {
  alerts: CropAlert[];
  selectedAlert: CropAlert | null;
  gps?: GpsLocationState;
  onSelectAlert: (alert: CropAlert) => void;
  onConsultAlert: (alert: CropAlert) => void;
}

const ALERT_TYPE_IDS: Array<AlertType | 'all'> = [
  'all',
  'pest_outbreak',
  'crop_disease',
  'pesticide_safety',
  'weather_warning',
  'seasonal_advisory',
  'fertilizer_advisory',
];

export const AlertsView: React.FC<AlertsViewProps> = ({
  alerts,
  selectedAlert,
  gps,
  onSelectAlert,
  onConsultAlert,
}) => {
  const { language, tr, localizeAlertType } = useLanguage();
  const [typeFilter, setTypeFilter] = useState<AlertType | 'all'>('all');
  const [cropFilter, setCropFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'active' | 'all'>('active');
  const [nearGpsOnly, setNearGpsOnly] = useState(false);
  const [webAdvisoryLoading, setWebAdvisoryLoading] = useState(false);
  const [webAdvisoryError, setWebAdvisoryError] = useState('');
  const [webAdvisoryResult, setWebAdvisoryResult] = useState<{
    alertId: number;
    data: AgriSearchResponse;
  } | null>(null);

  const cropOptions = React.useMemo(() => {
    const base = ['Soybean', 'Sugarcane', 'Turmeric', 'Cotton', 'Onion', 'Maize', 'Wheat', 'Grapes'];
    const dynamic = alerts.map((a) => a.crop.trim()).filter(Boolean);
    return Array.from(new Set([...base, ...dynamic])).sort((a, b) => a.localeCompare(b));
  }, [alerts]);

  const gpsKeywords = React.useMemo(() => {
    if (!gps?.enabled || !gps.place) return [];
    const raw = [
      gps.place.village,
      gps.place.taluka,
      gps.place.district,
      ...gps.place.shortName.split(','),
    ];
    return Array.from(
      new Set(
        raw
          .map((s) => s.trim().toLowerCase())
          .filter((s) => s.length >= 3)
      )
    );
  }, [gps?.enabled, gps?.place]);

  const isNearGps = (alert: CropAlert): boolean => {
    if (gpsKeywords.length === 0) return false;
    const target = `${alert.villages} ${alert.title} ${alert.advisory}`.toLowerCase();
    return gpsKeywords.some((kw) => target.includes(kw));
  };

  const handleToggleNearGps = async () => {
    if (nearGpsOnly) {
      setNearGpsOnly(false);
      return;
    }
    if (!gps) return;
    if (!gps.enabled || !gps.place) {
      const resolved = await gps.enableGps();
      if (resolved) {
        setNearGpsOnly(true);
      }
    } else {
      setNearGpsOnly(true);
    }
  };

  const filtered = alerts.filter((a) => {
    if (statusFilter === 'active' && a.status !== 'active') return false;
    if (typeFilter !== 'all' && a.alertType !== typeFilter) return false;
    if (
      cropFilter !== 'all' &&
      !a.crop.toLowerCase().includes(cropFilter.toLowerCase()) &&
      !a.title.toLowerCase().includes(cropFilter.toLowerCase())
    ) {
      return false;
    }
    if (nearGpsOnly && gpsKeywords.length > 0 && !isNearGps(a)) return false;
    return true;
  });

  const activeDetail =
    selectedAlert && filtered.some((f) => f.id === selectedAlert.id)
      ? selectedAlert
      : filtered[0] || selectedAlert;

  useEffect(() => {
    setWebAdvisoryError('');
  }, [activeDetail?.id]);

  const handleFetchWebAdvisory = async (alert: CropAlert) => {
    setWebAdvisoryLoading(true);
    setWebAdvisoryError('');
    const loc =
      gps?.status === 'active' && gps.place?.shortName
        ? gps.place.shortName
        : 'Satara, Maharashtra';
    const query =
      language === 'mr'
        ? `${alert.crop} पिकावरील ${alert.title} साठी आयसीएआर (ICAR) आणि राहुरी कृषी विद्यापीठाचा ताजा कीड-रोग नियंत्रण व फवारणी सल्ला (${loc})`
        : `Latest ICAR, MPKV Rahuri, and Maharashtra Agriculture Department control advisory for ${alert.crop} (${alert.title}) in ${loc}`;

    try {
      const data = await apiRequest<AgriSearchResponse>('/api/agri-search', {
        method: 'POST',
        body: JSON.stringify({ query, location: loc, language }),
      });
      setWebAdvisoryResult({ alertId: alert.id, data });
    } catch (err) {
      setWebAdvisoryError(
        err instanceof Error
          ? err.message
          : tr('Unable to verify live web advisory.', 'थेट वेब सल्ला लोड होऊ शकला नाही.')
      );
    } finally {
      setWebAdvisoryLoading(false);
    }
  };

  return (
    <div className="py-8 space-y-6 pb-24 md:pb-16">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-[#18201B] dark:text-[#F1F5F2]">
            {tr('Pesticide & Crop Alert System', 'पीक संरक्षण व कीड-रोग सूचना प्रणाली')}
          </h1>
          <p className="text-sm text-[#525E55] dark:text-[#A5B5AA] mt-1">
            {tr(
              'Village-level pest outbreaks, disease symptoms, safe spray timing, and crop advisories.',
              'गावनिहाय कीड प्रादुर्भाव, रोग लक्षणे, सुरक्षित फवारणी वेळ आणि पीक सल्ला.'
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start">
          <select
            value={cropFilter}
            onChange={(e) => setCropFilter(e.target.value)}
            aria-label={tr('Filter alerts by crop', 'पिकानुसार सूचना फिल्टर करा')}
            className="min-h-[40px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#131B16] px-3 text-xs font-medium text-[#18201B] dark:text-[#F1F5F2] cursor-pointer"
          >
            <option value="all">{tr('All Crops', 'सर्व पिके')}</option>
            {cropOptions.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          {gps && (
            <button
              type="button"
              onClick={handleToggleNearGps}
              disabled={gps.status === 'locating'}
              className={`min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                nearGpsOnly && gps.enabled
                  ? 'border-[#1B5E3A] bg-[#1B5E3A] text-white'
                  : 'border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#131B16] text-[#18201B] dark:text-[#F1F5F2] hover:bg-[#F3F4F1] dark:hover:bg-[#18221C]'
              }`}
            >
              <Crosshair className="w-3.5 h-3.5" />
              <span>
                {gps.status === 'locating'
                  ? tr('Locating...', 'लोकेशन शोधत आहे...')
                  : nearGpsOnly && gps.place
                  ? `${tr('Near', 'जवळचे:')} ${gps.place.village || gps.place.shortName}`
                  : gps.enabled && gps.place
                  ? `${tr('Near My GPS', 'माझ्या GPS जवळ')} (${gps.place.village || gps.place.shortName})`
                  : tr('Filter Near My GPS', 'माझ्या GPS जवळचे पहा')}
              </span>
            </button>
          )}

          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#EEF2ED] dark:bg-[#18221C] border border-[#E4E6E0] dark:border-[#243329]">
            <button
              type="button"
              onClick={() => setStatusFilter('active')}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                statusFilter === 'active'
                  ? 'bg-white dark:bg-[#1B5E3A] text-[#18201B] dark:text-white shadow-sm'
                  : 'text-[#525E55] dark:text-[#A5B5AA]'
              }`}
            >
              {tr('Active Alerts', 'सक्रिय सूचना')}
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                statusFilter === 'all'
                  ? 'bg-white dark:bg-[#1B5E3A] text-[#18201B] dark:text-white shadow-sm'
                  : 'text-[#525E55] dark:text-[#A5B5AA]'
              }`}
            >
              {tr('Include Expired', 'जुन्या सूचनांसह')}
            </button>
          </div>
        </div>
      </div>

      {/* 6 Alert Type Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 border-b border-[#E4E6E0] dark:border-[#243329]">
        {ALERT_TYPE_IDS.map((id) => (
          <button
            key={id}
            type="button"
            onClick={() => setTypeFilter(id)}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              typeFilter === id
                ? 'bg-[#18201B] dark:bg-[#1B5E3A] text-white'
                : 'bg-[#EEF2ED] dark:bg-[#18221C] text-[#354039] dark:text-[#D5DFD8] hover:bg-[#E2E8E0] dark:hover:bg-[#223027]'
            }`}
          >
            {id === 'all' ? tr('All Advisories', 'सर्व सूचना') : localizeAlertType(id)}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] p-10 text-center space-y-3">
          <p className="text-base font-semibold text-[#18201B] dark:text-[#F1F5F2]">
            {nearGpsOnly
              ? tr(
                  `No alerts specifically matched "${gps?.place?.shortName || 'your GPS location'}"`,
                  `"${gps?.place?.shortName || 'तुमच्या GPS गावा'}" साठी स्वतंत्र सूचना सापडली नाही`
                )
              : tr('No alerts found for this crop or category', 'या पीक किंवा प्रकारात कोणतीही सूचना आढळली नाही')}
          </p>
          <p className="text-sm text-[#525E55] dark:text-[#A5B5AA]">
            {nearGpsOnly
              ? tr(
                  'Show all regional advisories for Wathar Phata, Satara, and nearby areas.',
                  'वाठार फाटा, सातारा आणि आसपासच्या सर्व विभागीय सूचना पहा.'
                )
              : tr(
                  'Select All Crops and All Advisories to review active and archived field alerts.',
                  'सर्व सक्रिय आणि जुन्या सूचना पाहण्यासाठी सर्व पिके व सर्व सूचना निवडा.'
                )}
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            {cropFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setCropFilter('all')}
                className="min-h-[40px] rounded-lg border border-[#1B5E3A] px-4 py-2 text-xs font-semibold text-[#1B5E3A] dark:text-[#4ADE80] hover:bg-[#1B5E3A] hover:text-white transition-colors cursor-pointer"
              >
                {tr('Show All Crops', 'सर्व पिके दाखवा')}
              </button>
            )}
            {nearGpsOnly && (
              <button
                type="button"
                onClick={() => setNearGpsOnly(false)}
                className="min-h-[40px] rounded-lg border border-[#1B5E3A] px-4 py-2 text-xs font-semibold text-[#1B5E3A] dark:text-[#4ADE80] hover:bg-[#1B5E3A] hover:text-white transition-colors cursor-pointer"
              >
                {tr('Show All Regional Alerts', 'सर्व विभागीय सूचना दाखवा')}
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Alert List */}
          <div className="lg:col-span-5 space-y-3">
            {filtered.map((a) => {
              const isSelected = activeDetail?.id === a.id;
              const matchesGps = gps?.enabled && isNearGps(a);
              return (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => onSelectAlert(a)}
                  className={`w-full text-left rounded-xl border p-4 transition-colors cursor-pointer space-y-1.5 ${
                    isSelected
                      ? 'border-[#1B5E3A] bg-white dark:bg-[#18221C] shadow-sm'
                      : 'border-[#E4E6E0] dark:border-[#243329] bg-[#FBFBF9] dark:bg-[#131B16] hover:bg-white dark:hover:bg-[#18221C]'
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#525E55] dark:text-[#A5B5AA]">
                    <span
                      className={`font-semibold ${
                        a.alertType === 'pest_outbreak' || a.alertType === 'crop_disease'
                          ? 'text-[#B91C1C] dark:text-[#F87171]'
                          : 'text-[#B45309] dark:text-[#FBBF24]'
                      }`}
                    >
                      {localizeAlertType(a.alertType)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{a.crop}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{a.alertDate}</span>
                    {matchesGps && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-[#1B5E3A] dark:text-[#4ADE80]">
                          {tr('Near GPS', 'GPS जवळ')}
                        </span>
                      </>
                    )}
                    {a.status === 'expired' && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#707D73] dark:text-[#8E9F94]">
                          {tr('Expired', 'मुदत संपलेली')}
                        </span>
                      </>
                    )}
                  </div>
                  <h2 className="text-base font-bold text-[#18201B] dark:text-[#F1F5F2]">
                    {a.title}
                  </h2>
                  <p className="text-xs text-[#525E55] dark:text-[#A5B5AA] line-clamp-1">
                    {tr('Villages:', 'गावे:')} {a.villages}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Full Alert Detail Panel */}
          {activeDetail && (
            <article className="lg:col-span-7 rounded-xl border border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] overflow-hidden">
              <div className="aspect-[16/9] max-h-72 w-full bg-[#F3F4F1] dark:bg-[#1A241E]">
                <SafeImage
                  src={activeDetail.imageUrl}
                  alt={activeDetail.title}
                  fallbackLabel={activeDetail.crop}
                />
              </div>

              <div className="p-6 space-y-5">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#525E55] dark:text-[#A5B5AA]">
                    <span className="font-semibold text-[#B45309] dark:text-[#FBBF24]">
                      {localizeAlertType(activeDetail.alertType)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="capitalize font-medium text-[#18201B] dark:text-[#F1F5F2]">
                      {tr('Status:', 'स्थिती:')}{' '}
                      {activeDetail.status === 'active'
                        ? tr('Active', 'सक्रिय')
                        : tr('Expired', 'संपलेली')}
                    </span>
                  </div>
                  <h2 className="text-2xl font-bold text-[#18201B] dark:text-[#F1F5F2]">
                    {activeDetail.title}
                  </h2>

                  <div className="flex flex-wrap gap-x-5 gap-y-2 pt-1 text-xs text-[#525E55] dark:text-[#A5B5AA]">
                    <span className="inline-flex items-center gap-1.5">
                      <Sprout className="w-3.5 h-3.5 text-[#1B5E3A] dark:text-[#4ADE80]" />
                      {tr('Crop:', 'पीक:')}{' '}
                      <strong className="text-[#18201B] dark:text-[#F1F5F2]">
                        {activeDetail.crop}
                      </strong>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-[#1B5E3A] dark:text-[#4ADE80]" />
                      {tr('Villages:', 'गावे:')}{' '}
                      <strong className="text-[#18201B] dark:text-[#F1F5F2]">
                        {activeDetail.villages}
                      </strong>
                    </span>
                    <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                      <Calendar className="w-3.5 h-3.5 text-[#1B5E3A] dark:text-[#4ADE80]" />
                      {tr('Published:', 'प्रसिद्ध:')} {activeDetail.alertDate} ·{' '}
                      {tr('Valid until', 'वैधता:')} {activeDetail.expiryDate}
                    </span>
                  </div>
                </div>

                <div className="space-y-4 pt-4 border-t border-[#E4E6E0] dark:border-[#243329] text-sm leading-relaxed">
                  {activeDetail.symptoms && (
                    <div>
                      <h3 className="text-xs font-semibold text-[#18201B] dark:text-[#F1F5F2]">
                        {tr('Observed Field Symptoms', 'शेतात दिसणारी लक्षणे')}
                      </h3>
                      <p className="mt-1 text-[#354039] dark:text-[#D5DFD8]">
                        {activeDetail.symptoms}
                      </p>
                    </div>
                  )}

                  <div>
                    <h3 className="text-xs font-semibold text-[#18201B] dark:text-[#F1F5F2]">
                      {tr('Agronomy Advisory', 'कृषी तज्ज्ञ सल्ला')}
                    </h3>
                    <p className="mt-1 text-[#354039] dark:text-[#D5DFD8]">
                      {activeDetail.advisory}
                    </p>
                  </div>

                  {activeDetail.recommendedManagement && (
                    <div className="rounded-lg bg-[#F4F8F4] dark:bg-[#192820] border border-[#D4E3D6] dark:border-[#2C4737] p-4">
                      <h3 className="text-xs font-semibold text-[#1B5E3A] dark:text-[#4ADE80]">
                        {tr('Recommended Management & Dosage', 'शिफारस केलेले उपाय व प्रमाण')}
                      </h3>
                      <p className="mt-1 text-sm text-[#18201B] dark:text-[#E7F0EA]">
                        {activeDetail.recommendedManagement}
                      </p>
                    </div>
                  )}

                  {activeDetail.safetyPrecautions && (
                    <div className="rounded-lg bg-[#FDF8F3] dark:bg-[#231B12] border border-[#EADBC8] dark:border-[#5C3D1E] p-4">
                      <div className="flex items-center gap-2 text-xs font-semibold text-[#92400E] dark:text-[#FBBF24]">
                        <ShieldAlert className="w-4 h-4 shrink-0" />
                        <span>{tr('Safety Precautions', 'सुरक्षिततेची काळजी')}</span>
                      </div>
                      <p className="mt-1 text-sm text-[#78350F] dark:text-[#E5D3BD]">
                        {activeDetail.safetyPrecautions}
                      </p>
                    </div>
                  )}

                  {/* Google Search Grounded Official Verification */}
                  {webAdvisoryError && (
                    <div className="rounded-lg border border-[#EADBC8] dark:border-[#5C3D1E] bg-[#FDF8F3] dark:bg-[#231B12] p-3.5 flex items-start gap-2 text-xs text-[#92400E] dark:text-[#FBBF24]">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{webAdvisoryError}</span>
                    </div>
                  )}

                  {webAdvisoryResult && webAdvisoryResult.alertId === activeDetail.id && (
                    <div className="rounded-lg border border-[#E4E6E0] dark:border-[#243329] bg-[#FBFBF9] dark:bg-[#18221C] p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[#1B5E3A] dark:text-[#4ADE80]">
                        <span className="inline-flex items-center gap-1.5">
                          <Globe className="w-4 h-4 shrink-0" />
                          {tr(
                            'Latest Web & University Update (Google Search)',
                            'ताजी वेब व कृषी विद्यापीठ माहिती (गुगल सर्च)'
                          )}
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm text-[#354039] dark:text-[#D5DFD8] whitespace-pre-line leading-relaxed">
                        {webAdvisoryResult.data.answer.replace(/\*\*/g, '')}
                      </p>
                      {webAdvisoryResult.data.sources.length > 0 && (
                        <div className="pt-2 border-t border-[#E4E6E0] dark:border-[#243329] flex flex-wrap gap-2">
                          {webAdvisoryResult.data.sources.slice(0, 4).map((src, idx) => (
                            <a
                              key={`${src.uri}-${idx}`}
                              href={src.uri}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs font-medium text-[#1B5E3A] dark:text-[#4ADE80] hover:underline"
                            >
                              <span className="truncate max-w-[200px]">{src.title}</span>
                              <ExternalLink className="w-3 h-3 shrink-0" />
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div className="pt-2 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => onConsultAlert(activeDetail)}
                    className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg bg-[#1B5E3A] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#154A2E] transition-colors cursor-pointer"
                  >
                    <MessageSquare className="w-4 h-4" />
                    <span>
                      {tr('Upload Leaf Photo & Ask Our Team', 'पानांचा फोटो पाठवा व तज्ज्ञांना विचारा')}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={webAdvisoryLoading}
                    onClick={() => handleFetchWebAdvisory(activeDetail)}
                    className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#131B16] px-4 py-2.5 text-xs sm:text-sm font-medium text-[#18201B] dark:text-[#F1F5F2] hover:border-[#1B5E3A] transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {webAdvisoryLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin text-[#1B5E3A] dark:text-[#4ADE80]" />
                    ) : (
                      <Globe className="w-4 h-4 text-[#1B5E3A] dark:text-[#4ADE80]" />
                    )}
                    <span>
                      {webAdvisoryLoading
                        ? tr('Checking Google Search...', 'वेब सल्ला शोधत आहे...')
                        : tr('Verify Latest Web Advisory', 'ताजा वेब सल्ला तपासा')}
                    </span>
                  </button>
                  <div className="inline-flex items-center gap-1.5 text-xs text-[#525E55] dark:text-[#A5B5AA]">
                    <AlertTriangle className="w-3.5 h-3.5 text-[#B45309] dark:text-[#FBBF24]" />
                    <span>
                      {tr(
                        'Verify tank water pH before mixing sprays',
                        'फवारणीपूर्वी पाण्याचा सामू (pH) तपासून घ्या'
                      )}
                    </span>
                  </div>
                </div>
              </div>
            </article>
          )}
        </div>
      )}
    </div>
  );
};

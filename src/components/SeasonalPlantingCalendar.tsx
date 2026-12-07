import React, { useMemo, useState } from 'react';
import {
  CalendarDays,
  Crosshair,
  MapPin,
  MessageSquare,
  RotateCcw,
  ShoppingBag,
  Sprout,
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import {
  PLANTING_MONTHS,
  PLANTING_SEASONS,
  PLANTING_ZONES,
  type PlantingCropEntry,
  type PlantingSeasonId,
  type PlantingZoneId,
  SEASONAL_PLANTING_CROPS,
  detectPlantingZoneFromGps,
  detectSeasonForMonth,
  getCropMonthPhase,
} from '../data/seasonalPlantingCalendar';
import type { GpsLocationState } from '../hooks/useGpsLocation';

interface SeasonalPlantingCalendarProps {
  gps?: GpsLocationState;
  onSearchCatalog?: (query: string) => void;
  onConsultCrop?: (topic: string) => void;
}

type SeasonFilter = 'all' | PlantingSeasonId;

export const SeasonalPlantingCalendar: React.FC<SeasonalPlantingCalendarProps> = ({
  gps,
  onSearchCatalog,
  onConsultCrop,
}) => {
  const { language, tr } = useLanguage();
  const currentMonthIndex = useMemo(() => new Date().getMonth(), []);
  const [selectedMonth, setSelectedMonth] = useState<number>(currentMonthIndex);
  const [manualZone, setManualZone] = useState<PlantingZoneId | null>(null);
  const [seasonFilter, setSeasonFilter] = useState<SeasonFilter>('all');
  const [selectedCropId, setSelectedCropId] = useState<string>('wheat');

  const detectedZone = useMemo(() => detectPlantingZoneFromGps(gps), [gps]);
  const activeZone: PlantingZoneId = manualZone ?? detectedZone;

  const activeZoneMeta = useMemo(
    () => PLANTING_ZONES.find((z) => z.id === activeZone) || PLANTING_ZONES[0],
    [activeZone]
  );

  const selectedMonthMeta = PLANTING_MONTHS[selectedMonth] || PLANTING_MONTHS[0];
  const activeLocalSeasonId = detectSeasonForMonth(selectedMonth);
  const activeLocalSeasonMeta =
    PLANTING_SEASONS.find((s) => s.id === activeLocalSeasonId) || PLANTING_SEASONS[0];

  const locationDisplayName =
    gps?.status === 'active' && gps.place?.shortName
      ? gps.place.shortName
      : language === 'mr'
      ? activeZoneMeta.labelMr
      : activeZoneMeta.labelEn;

  const zoneCrops = useMemo(() => {
    const filtered = SEASONAL_PLANTING_CROPS.filter((crop) => {
      const inZone = crop.zones.includes(activeZone);
      const matchesSeason =
        seasonFilter === 'all'
          ? true
          : crop.season === seasonFilter || crop.season === 'perennial';
      return inZone && matchesSeason;
    });

    // Prioritize crops active in the selected month (sowing first, then prep, then harvest)
    return [...filtered].sort((a, b) => {
      const weight = (crop: PlantingCropEntry) => {
        const phase = getCropMonthPhase(crop, selectedMonth);
        if (phase === 'sowing') return 0;
        if (phase === 'prep') return 1;
        if (phase === 'harvest') return 2;
        return 3;
      };
      return weight(a) - weight(b);
    });
  }, [activeZone, seasonFilter, selectedMonth]);

  const recommendedForMonth = useMemo(
    () =>
      zoneCrops.filter((crop) => {
        const phase = getCropMonthPhase(crop, selectedMonth);
        return phase === 'sowing' || phase === 'prep';
      }),
    [zoneCrops, selectedMonth]
  );

  const focusedCrop = useMemo(() => {
    return (
      zoneCrops.find((c) => c.id === selectedCropId) ||
      recommendedForMonth[0] ||
      zoneCrops[0] ||
      null
    );
  }, [zoneCrops, recommendedForMonth, selectedCropId]);

  const seasonLabelForCrop = (season: PlantingCropEntry['season']) => {
    if (season === 'kharif') return tr('Kharif', 'खरीप');
    if (season === 'rabi') return tr('Rabi', 'रब्बी');
    if (season === 'summer') return tr('Summer', 'उन्हाळी');
    return tr('Year-Round', 'वार्षिक');
  };

  return (
    <section
      aria-label={tr('Seasonal Planting Calendar', 'हंगामी लागवड दिनदर्शिका')}
      className="rounded-xl border border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] overflow-hidden"
    >
      {/* Top Header & Location Context */}
      <div className="bg-[#FBFBF9] dark:bg-[#18221C] border-b border-[#E4E6E0] dark:border-[#243329] p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#525E55] dark:text-[#A5B5AA]">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#1B5E3A] dark:text-[#4ADE80]">
                <CalendarDays className="w-4 h-4 shrink-0" />
                {tr('Seasonal Planting Calendar', 'हंगामी लागवड दिनदर्शिका')}
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 font-medium text-[#18201B] dark:text-[#F1F5F2]">
                <MapPin className="w-3.5 h-3.5 text-[#1B5E3A] dark:text-[#4ADE80] shrink-0" />
                {locationDisplayName}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {language === 'mr' ? selectedMonthMeta.fullMr : selectedMonthMeta.fullEn} ·{' '}
                {language === 'mr' ? activeLocalSeasonMeta.labelMr : activeLocalSeasonMeta.labelEn}
              </span>
            </div>

            <h2 className="text-xl sm:text-2xl font-bold text-[#18201B] dark:text-[#F1F5F2]">
              {tr(
                `Best Crops to Plant in ${selectedMonthMeta.fullEn}`,
                `${selectedMonthMeta.fullMr} महिन्यात लागवडीयोग्य पिके`
              )}
            </h2>
            <p className="text-xs sm:text-sm text-[#525E55] dark:text-[#A5B5AA]">
              {language === 'mr'
                ? `${activeZoneMeta.climateMr} · ${activeZoneMeta.soilMr}`
                : `${activeZoneMeta.climateEn} · ${activeZoneMeta.soilEn}`}
            </p>
          </div>

          {/* GPS Detect + Jump to Current Month */}
          <div className="flex flex-wrap items-center gap-2 self-start lg:self-center">
            {gps && gps.status !== 'active' && (
              <button
                type="button"
                onClick={() => gps.enableGps()}
                disabled={gps.status === 'locating'}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-[#1B5E3A] dark:border-[#4ADE80] bg-white dark:bg-[#131B16] px-3.5 py-2 text-xs font-semibold text-[#1B5E3A] dark:text-[#4ADE80] hover:bg-[#F4F8F4] dark:hover:bg-[#16271D] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                <Crosshair className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {gps.status === 'locating'
                    ? tr('Detecting GPS...', 'लोकेशन शोधत आहे...')
                    : tr('Use My GPS Location', 'माझे GPS ठिकाण वापरा')}
                </span>
              </button>
            )}
            {selectedMonth !== currentMonthIndex && (
              <button
                type="button"
                onClick={() => setSelectedMonth(currentMonthIndex)}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#131B16] px-3.5 py-2 text-xs font-medium text-[#18201B] dark:text-[#F1F5F2] hover:border-[#1B5E3A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                <span>{tr('Current Month', 'सध्याचा महिना')}</span>
              </button>
            )}
          </div>
        </div>

        {/* Belt Selector & Season Filter */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-3 border-t border-[#E4E6E0] dark:border-[#243329]">
          <div className="flex flex-wrap items-center gap-1.5">
            {PLANTING_ZONES.map((z) => {
              const active = activeZone === z.id;
              return (
                <button
                  key={z.id}
                  type="button"
                  onClick={() => setManualZone(z.id)}
                  className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#18201B] dark:bg-[#1B5E3A] text-white'
                      : 'bg-white dark:bg-[#131B16] border border-[#D4DCD5] dark:border-[#2C3E33] text-[#525E55] dark:text-[#A5B5AA] hover:text-[#18201B] dark:hover:text-[#F1F5F2]'
                  }`}
                >
                  {language === 'mr' ? z.labelMr : z.labelEn}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto">
            {(
              [
                { id: 'all', en: 'All Seasons', mr: 'सर्व हंगाम' },
                { id: 'kharif', en: 'Kharif', mr: 'खरीप' },
                { id: 'rabi', en: 'Rabi', mr: 'रब्बी' },
                { id: 'summer', en: 'Summer', mr: 'उन्हाळी' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setSeasonFilter(item.id)}
                className={`min-h-[32px] px-2.5 py-1 rounded-md text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  seasonFilter === item.id
                    ? 'border-[#1B5E3A] bg-[#F4F8F4] dark:bg-[#16271D] text-[#1B5E3A] dark:text-[#4ADE80]'
                    : 'border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] text-[#525E55] dark:text-[#A5B5AA]'
                }`}
              >
                {language === 'mr' ? item.mr : item.en}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="p-5 sm:p-6 space-y-6">
        {/* Interactive 12-Month Selector Strip */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs text-[#525E55] dark:text-[#A5B5AA]">
            <span className="font-medium">
              {tr('Select Month to Inspect Local Windows', 'हंगामी वेळापत्रक पाहण्यासाठी महिना निवडा')}
            </span>
            <span className="font-mono tabular-nums">
              {recommendedForMonth.length}{' '}
              {tr('active crops this month', 'या महिन्यातील पिके')}
            </span>
          </div>

          <div className="grid grid-cols-4 sm:grid-cols-6 lg:grid-cols-12 gap-1.5">
            {PLANTING_MONTHS.map((m) => {
              const isSelected = m.index === selectedMonth;
              const isTodayMonth = m.index === currentMonthIndex;
              const sowingCount = zoneCrops.filter((c) =>
                c.sowingMonths.includes(m.index)
              ).length;

              return (
                <button
                  key={m.index}
                  type="button"
                  onClick={() => setSelectedMonth(m.index)}
                  className={`min-h-[46px] px-2 py-1.5 rounded-lg border text-center transition-colors cursor-pointer flex flex-col items-center justify-center ${
                    isSelected
                      ? 'border-[#1B5E3A] dark:border-[#4ADE80] bg-[#1B5E3A] dark:bg-[#1B5E3A] text-white'
                      : isTodayMonth
                      ? 'border-[#1B5E3A]/60 dark:border-[#4ADE80]/60 bg-[#F4F8F4] dark:bg-[#16271D] text-[#18201B] dark:text-[#F1F5F2]'
                      : 'border-[#E4E6E0] dark:border-[#243329] bg-[#FBFBF9] dark:bg-[#18221C] text-[#354039] dark:text-[#D5DFD8] hover:border-[#1B5E3A]/50'
                  }`}
                >
                  <span className="text-xs font-semibold leading-tight">
                    {language === 'mr' ? m.shortMr : m.shortEn}
                  </span>
                  <span
                    className={`text-[10px] font-mono tabular-nums mt-0.5 ${
                      isSelected
                        ? 'text-white/85'
                        : 'text-[#525E55] dark:text-[#A5B5AA]'
                    }`}
                  >
                    {isTodayMonth
                      ? tr('Now', 'सध्या')
                      : `${sowingCount} ${tr('sow', 'पिके')}`}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Highlighted Recommendations for Selected Month */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#18201B] dark:text-[#F1F5F2]">
              {tr(
                `Recommended for ${selectedMonthMeta.fullEn} (${activeLocalSeasonMeta.labelEn})`,
                `${selectedMonthMeta.fullMr} महिन्यासाठी शिफारस केलेली पिके (${activeLocalSeasonMeta.labelMr})`
              )}
            </h3>
            <span className="text-xs text-[#525E55] dark:text-[#A5B5AA]">
              {tr('Click any crop to inspect seed rate & inputs', 'बियाणे प्रमाण व खतांसाठी पिकावर क्लिक करा')}
            </span>
          </div>

          {recommendedForMonth.length === 0 ? (
            <div className="rounded-lg border border-dashed border-[#D4DCD5] dark:border-[#2C3E33] p-5 text-center space-y-2">
              <p className="text-sm font-medium text-[#18201B] dark:text-[#F1F5F2]">
                {tr(
                  `No primary sowing window for the selected filter in ${selectedMonthMeta.fullEn}.`,
                  `${selectedMonthMeta.fullMr} मध्ये निवडलेल्या हंगामासाठी मुख्य पेरणी कालावधी नाही.`
                )}
              </p>
              <button
                type="button"
                onClick={() => setSeasonFilter('all')}
                className="text-xs font-semibold text-[#1B5E3A] dark:text-[#4ADE80] hover:underline cursor-pointer"
              >
                {tr('Show all seasons for this month', 'या महिन्याचे सर्व हंगाम पहा')}
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {recommendedForMonth.map((crop) => {
                const phase = getCropMonthPhase(crop, selectedMonth);
                const isSelected = focusedCrop?.id === crop.id;

                return (
                  <button
                    key={crop.id}
                    type="button"
                    onClick={() => setSelectedCropId(crop.id)}
                    className={`text-left rounded-lg border p-3.5 transition-colors cursor-pointer space-y-1.5 ${
                      isSelected
                        ? 'border-[#1B5E3A] dark:border-[#4ADE80] bg-[#F4F8F4] dark:bg-[#16271D]'
                        : 'border-[#E4E6E0] dark:border-[#243329] bg-[#FBFBF9] dark:bg-[#18221C] hover:border-[#1B5E3A]/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span
                        className={`font-semibold ${
                          phase === 'sowing'
                            ? 'text-[#1B5E3A] dark:text-[#4ADE80]'
                            : 'text-[#B45309] dark:text-[#FBBF24]'
                        }`}
                      >
                        {phase === 'sowing'
                          ? tr('Prime Sowing Window', 'मुख्य लागवड / पेरणी काळ')
                          : tr('Nursery & Field Prep', 'रोपवाटिका व पूर्वमशागत')}
                      </span>
                      <span className="font-mono tabular-nums text-[#525E55] dark:text-[#A5B5AA]">
                        {crop.durationDays} {tr('days', 'दिवस')}
                      </span>
                    </div>

                    <p className="text-sm font-bold text-[#18201B] dark:text-[#F1F5F2] line-clamp-1">
                      {language === 'mr' ? crop.nameMr : crop.nameEn}
                    </p>

                    <p className="text-xs text-[#525E55] dark:text-[#A5B5AA] line-clamp-1">
                      {language === 'mr' ? crop.categoryMr : crop.categoryEn} ·{' '}
                      <span className="font-mono tabular-nums">
                        {language === 'mr' ? crop.seedRateMr : crop.seedRateEn}
                      </span>
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* 12-Month Gantt Matrix + Focused Crop Agronomic Brief */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 pt-2 border-t border-[#E4E6E0] dark:border-[#243329]">
          {/* Left: 12-Month Timeline Matrix */}
          <div className="xl:col-span-8 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-sm font-bold text-[#18201B] dark:text-[#F1F5F2]">
                {tr('12-Month Regional Sowing & Harvest Matrix', '१२ महिन्यांचे पेरणी व काढणी वेळापत्रक')}
              </h3>
              <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#525E55] dark:text-[#A5B5AA]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-4 h-4 rounded text-[10px] font-mono font-bold bg-[#1B5E3A] text-white inline-flex items-center justify-center">
                    {tr('S', 'पे')}
                  </span>
                  {tr('Sowing / Planting', 'पेरणी / लागण')}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-4 h-4 rounded text-[10px] font-mono font-bold bg-[#FEF3C7] dark:bg-[#422E14] text-[#92400E] dark:text-[#FBBF24] border border-[#F59E0B]/40 inline-flex items-center justify-center">
                    {tr('P', 'म')}
                  </span>
                  {tr('Nursery / Prep', 'रोप / मशागत')}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-4 h-4 rounded text-[10px] font-mono font-bold bg-[#EEF2ED] dark:bg-[#233228] text-[#354039] dark:text-[#D5DFD8] border border-[#CBD5CD] dark:border-[#344A3B] inline-flex items-center justify-center">
                    {tr('H', 'का')}
                  </span>
                  {tr('Harvest Window', 'काढणी काळ')}
                </span>
              </div>
            </div>

            <div className="overflow-x-auto rounded-lg border border-[#E4E6E0] dark:border-[#243329]">
              <table className="w-full min-w-[660px] border-collapse text-xs">
                <thead>
                  <tr className="bg-[#FBFBF9] dark:bg-[#18221C] border-b border-[#E4E6E0] dark:border-[#243329]">
                    <th className="text-left font-semibold text-[#18201B] dark:text-[#F1F5F2] py-2.5 px-3 w-[195px]">
                      {tr('Crop & Season', 'पीक व हंगाम')}
                    </th>
                    {PLANTING_MONTHS.map((m) => {
                      const isSel = m.index === selectedMonth;
                      return (
                        <th
                          key={m.index}
                          className={`py-2 px-1 text-center font-mono font-semibold ${
                            isSel
                              ? 'bg-[#E8F3EC] dark:bg-[#1E3326] text-[#1B5E3A] dark:text-[#4ADE80]'
                              : 'text-[#525E55] dark:text-[#A5B5AA]'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => setSelectedMonth(m.index)}
                            className="w-full py-0.5 rounded hover:underline cursor-pointer"
                          >
                            {language === 'mr' ? m.shortMr : m.shortEn}
                          </button>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E6E0] dark:divide-[#243329]">
                  {zoneCrops.map((crop) => {
                    const isFocused = focusedCrop?.id === crop.id;
                    return (
                      <tr
                        key={crop.id}
                        onClick={() => setSelectedCropId(crop.id)}
                        className={`cursor-pointer transition-colors ${
                          isFocused
                            ? 'bg-[#F4F8F4] dark:bg-[#16271D]'
                            : 'hover:bg-[#FBFBF9] dark:hover:bg-[#18221C]'
                        }`}
                      >
                        <td className="py-2 px-3">
                          <div className="font-semibold text-[#18201B] dark:text-[#F1F5F2] line-clamp-1">
                            {language === 'mr' ? crop.nameMr : crop.nameEn}
                          </div>
                          <div className="text-[11px] text-[#525E55] dark:text-[#A5B5AA]">
                            {seasonLabelForCrop(crop.season)} ·{' '}
                            <span className="font-mono tabular-nums">{crop.durationDays}d</span>
                          </div>
                        </td>
                        {PLANTING_MONTHS.map((m) => {
                          const phase = getCropMonthPhase(crop, m.index);
                          const isSel = m.index === selectedMonth;
                          const cellTitle =
                            phase === 'sowing'
                              ? tr('Sowing / Planting', 'पेरणी / लागण')
                              : phase === 'prep'
                              ? tr('Nursery / Land Prep', 'रोपवाटिका / मशागत')
                              : phase === 'harvest'
                              ? tr('Harvest Window', 'काढणी काळ')
                              : tr('Off-window', 'इतर काळ');

                          return (
                            <td
                              key={m.index}
                              title={`${language === 'mr' ? crop.nameMr : crop.nameEn} · ${
                                language === 'mr' ? m.fullMr : m.fullEn
                              }: ${cellTitle}`}
                              className={`p-1 text-center ${
                                isSel ? 'bg-[#E8F3EC]/55 dark:bg-[#1E3326]/55' : ''
                              }`}
                            >
                              {phase === 'sowing' && (
                                <span className="w-6 h-6 mx-auto rounded bg-[#1B5E3A] text-white font-mono text-[10px] font-bold inline-flex items-center justify-center">
                                  {tr('S', 'पे')}
                                </span>
                              )}
                              {phase === 'prep' && (
                                <span className="w-6 h-6 mx-auto rounded bg-[#FEF3C7] dark:bg-[#422E14] text-[#92400E] dark:text-[#FBBF24] border border-[#F59E0B]/40 font-mono text-[10px] font-bold inline-flex items-center justify-center">
                                  {tr('P', 'म')}
                                </span>
                              )}
                              {phase === 'harvest' && (
                                <span className="w-6 h-6 mx-auto rounded bg-[#EEF2ED] dark:bg-[#233228] text-[#354039] dark:text-[#D5DFD8] border border-[#CBD5CD] dark:border-[#344A3B] font-mono text-[10px] font-bold inline-flex items-center justify-center">
                                  {tr('H', 'का')}
                                </span>
                              )}
                              {phase === 'rest' && (
                                <span
                                  aria-hidden="true"
                                  className="text-[#CBD5CD] dark:text-[#334238] font-mono text-xs"
                                >
                                  ·
                                </span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Right: Focused Crop Agronomic Brief */}
          <div className="xl:col-span-4">
            {focusedCrop && (
              <div className="rounded-xl border border-[#E4E6E0] dark:border-[#243329] bg-[#FBFBF9] dark:bg-[#18221C] p-4 sm:p-5 space-y-4 h-full flex flex-col justify-between">
                <div className="space-y-3">
                  <div className="space-y-1 border-b border-[#E4E6E0] dark:border-[#243329] pb-3">
                    <div className="flex items-center justify-between gap-2 text-xs text-[#525E55] dark:text-[#A5B5AA]">
                      <span className="inline-flex items-center gap-1 font-semibold text-[#1B5E3A] dark:text-[#4ADE80]">
                        <Sprout className="w-3.5 h-3.5 shrink-0" />
                        {language === 'mr' ? focusedCrop.categoryMr : focusedCrop.categoryEn}
                      </span>
                      <span className="font-mono tabular-nums">
                        {seasonLabelForCrop(focusedCrop.season)} · {focusedCrop.durationDays}{' '}
                        {tr('days', 'दिवस')}
                      </span>
                    </div>
                    <h4 className="text-lg font-bold text-[#18201B] dark:text-[#F1F5F2]">
                      {language === 'mr' ? focusedCrop.nameMr : focusedCrop.nameEn}
                    </h4>
                  </div>

                  <dl className="space-y-2.5 text-xs">
                    <div>
                      <dt className="text-[#525E55] dark:text-[#A5B5AA]">
                        {tr('Recommended Seed Rate', 'शिफारस केलेले बियाणे प्रमाण')}
                      </dt>
                      <dd className="font-mono tabular-nums font-semibold text-[#18201B] dark:text-[#F1F5F2] mt-0.5">
                        {language === 'mr' ? focusedCrop.seedRateMr : focusedCrop.seedRateEn}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#525E55] dark:text-[#A5B5AA]">
                        {tr('Planting Spacing', 'लागवड अंतर')}
                      </dt>
                      <dd className="font-mono tabular-nums font-semibold text-[#18201B] dark:text-[#F1F5F2] mt-0.5">
                        {language === 'mr' ? focusedCrop.spacingMr : focusedCrop.spacingEn}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#525E55] dark:text-[#A5B5AA]">
                        {tr('Ideal Soil', 'योग्य जमीन')}
                      </dt>
                      <dd className="text-[#18201B] dark:text-[#F1F5F2] mt-0.5">
                        {language === 'mr' ? focusedCrop.soilPrefMr : focusedCrop.soilPrefEn}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#525E55] dark:text-[#A5B5AA]">
                        {tr('Starter Basal Inputs', 'पेरणीवेळची प्रमुख निविष्ठा')}
                      </dt>
                      <dd className="font-semibold text-[#1B5E3A] dark:text-[#4ADE80] mt-0.5">
                        {language === 'mr'
                          ? focusedCrop.recommendedInputsMr
                          : focusedCrop.recommendedInputsEn}
                      </dd>
                    </div>
                  </dl>

                  <div className="pt-2.5 border-t border-[#E4E6E0] dark:border-[#243329]">
                    <p className="text-xs font-semibold text-[#18201B] dark:text-[#F1F5F2] mb-1">
                      {tr('Field Agronomy Tip', 'शेती सल्ला')}
                    </p>
                    <p className="text-xs text-[#354039] dark:text-[#D5DFD8] leading-relaxed">
                      {language === 'mr' ? focusedCrop.localTipMr : focusedCrop.localTipEn}
                    </p>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row xl:flex-col gap-2 pt-2">
                  {onSearchCatalog && (
                    <button
                      type="button"
                      onClick={() => onSearchCatalog(focusedCrop.catalogQuery)}
                      className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 rounded-lg bg-[#1B5E3A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#154A2E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                      <span>{tr('Find Seeds & Inputs', 'बियाणे व खते पहा')}</span>
                    </button>
                  )}
                  {onConsultCrop && (
                    <button
                      type="button"
                      onClick={() =>
                        onConsultCrop(
                          `Planting Advice (${locationDisplayName} · ${selectedMonthMeta.fullEn}): Planning ${focusedCrop.nameEn} sowing — need seed variety & basal dose.`
                        )
                      }
                      className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#131B16] px-4 py-2 text-xs font-semibold text-[#18201B] dark:text-[#F1F5F2] hover:border-[#1B5E3A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <MessageSquare className="w-3.5 h-3.5 text-[#1B5E3A] dark:text-[#4ADE80] shrink-0" />
                      <span>{tr('Ask Agronomist', 'तज्ज्ञांचा सल्ला घ्या')}</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};

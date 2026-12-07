import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Leaf,
  MessageSquare,
  RotateCcw,
  ShoppingBag,
  Sprout,
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import {
  type AgriculturalSeason,
  SOIL_CROP_CYCLES,
  SOIL_HEALTH_PRACTICES,
  SOIL_SEASONS,
  type SoilCropCycle,
  detectCurrentSeason,
} from '../data/soilHealthPractices';

interface SoilHealthCardProps {
  onSearchCatalog?: (query: string) => void;
  onConsultSoil?: (topic: string) => void;
}

const CHECKLIST_STORAGE_KEY = 'mahalaxmi_soil_checklist_v1';

export const SoilHealthCard: React.FC<SoilHealthCardProps> = ({
  onSearchCatalog,
  onConsultSoil,
}) => {
  const { language: lang, tr } = useLanguage();
  const [season, setSeason] = useState<AgriculturalSeason>(() => detectCurrentSeason());
  const [cropCycle, setCropCycle] = useState<SoilCropCycle>('all');
  const [completedIds, setCompletedIds] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem(CHECKLIST_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(CHECKLIST_STORAGE_KEY, JSON.stringify(completedIds));
    } catch {
      // Ignore storage errors
    }
  }, [completedIds]);

  const seasonMeta = useMemo(
    () => SOIL_SEASONS.find((s) => s.id === season) || SOIL_SEASONS[0],
    [season]
  );

  const visiblePractices = useMemo(() => {
    return SOIL_HEALTH_PRACTICES.filter((p) => {
      const matchSeason = p.season === season || p.season === 'all';
      const matchCrop =
        cropCycle === 'all' ? true : p.cropCycle === cropCycle || p.cropCycle === 'all';
      return matchSeason && matchCrop;
    });
  }, [season, cropCycle]);

  const toggleDone = (id: string) => {
    setCompletedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const completedVisibleCount = visiblePractices.filter((p) =>
    completedIds.includes(p.id)
  ).length;

  return (
    <div className="rounded-xl border border-[#D4DCD5] dark:border-[#2A3830] bg-white dark:bg-[#151D18] p-5 sm:p-7 space-y-5 shadow-[0_1px_3px_rgba(24,32,27,0.04)]">
      {/* Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#E4E6E0] dark:border-[#243129] pb-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg bg-[#E8F3EC] dark:bg-[#1E3326] text-[#1B5E3A] dark:text-[#6EE7B7] flex items-center justify-center shrink-0">
            <Sprout className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-lg sm:text-xl font-bold text-[#18201B] dark:text-[#F1F5F2]">
                {tr(
                  'Seasonal Soil Health & Enrichment Plan',
                  'हंगामानुसार माती आरोग्य व सुपीकता योजना'
                )}
              </h3>
              <span className="text-xs font-mono font-semibold text-[#1B5E3A] dark:text-[#6EE7B7] bg-[#EEF6F0] dark:bg-[#1C3023] px-2 py-0.5 rounded">
                {completedVisibleCount}/{visiblePractices.length} {tr('Done', 'पूर्ण')}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-[#525E55] dark:text-[#A5B5AA] mt-0.5">
              {tr(
                'Simple, recurring soil biology practices matched to your local season and crop cycle.',
                'स्थानिक हंगाम आणि पीक चक्रानुसार जमिनीचा पोत व सेंद्रिय कर्ब वाढविणारे सोपे उपाय.'
              )}
            </p>
          </div>
        </div>

        {/* Crop Cycle Dropdown */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <label
            htmlFor="soil-crop-cycle"
            className="text-xs font-medium text-[#525E55] dark:text-[#A5B5AA]"
          >
            {tr('Crop Cycle:', 'पीक चक्र:')}
          </label>
          <select
            id="soil-crop-cycle"
            value={cropCycle}
            onChange={(e) => setCropCycle(e.target.value as SoilCropCycle)}
            className="min-h-[40px] rounded-lg border border-[#D4DCD5] dark:border-[#2E3D34] bg-[#FBFBF9] dark:bg-[#1B251F] px-3 text-xs sm:text-sm text-[#18201B] dark:text-[#F1F5F2] focus:outline-none focus:border-[#1B5E3A]"
          >
            {SOIL_CROP_CYCLES.map((c) => (
              <option key={c.id} value={c.id}>
                {lang === 'mr' ? c.labelMr : c.labelEn}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Season Selector Tabs & Focus Callout */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          {SOIL_SEASONS.map((s) => {
            const active = s.id === season;
            const isCurrent = s.id === detectCurrentSeason();
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setSeason(s.id)}
                className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                  active
                    ? 'bg-[#1B5E3A] text-white'
                    : 'bg-[#F3F5F2] dark:bg-[#1C2520] text-[#354039] dark:text-[#C5D1C8] hover:bg-[#E4EAE3] dark:hover:bg-[#25322A]'
                }`}
              >
                <span>{lang === 'mr' ? s.labelMr : s.labelEn}</span>
                <span className="opacity-80 font-mono text-[11px]">
                  ({lang === 'mr' ? s.monthsMr : s.monthsEn})
                </span>
                {isCurrent && (
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded ${
                      active
                        ? 'bg-white/20 text-white'
                        : 'bg-[#DCECE1] dark:bg-[#243B2C] text-[#1B5E3A] dark:text-[#6EE7B7]'
                    }`}
                  >
                    {tr('Now', 'सध्या')}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="rounded-lg border border-[#DCE8DF] dark:border-[#24362B] bg-[#F4F8F4] dark:bg-[#19261E] px-4 py-3 flex items-start gap-2.5 text-xs text-[#2B4232] dark:text-[#C7DDD0]">
          <Leaf className="w-4 h-4 text-[#1B5E3A] dark:text-[#6EE7B7] shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            <strong className="font-semibold">
              {tr('Season Priority:', 'हंगामी प्राधान्य:')}{' '}
            </strong>
            {lang === 'mr' ? seasonMeta.focusMr : seasonMeta.focusEn}
          </p>
        </div>
      </div>

      {/* Practice Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {visiblePractices.map((practice) => {
          const isDone = completedIds.includes(practice.id);
          return (
            <div
              key={practice.id}
              className={`rounded-xl border p-4 flex flex-col justify-between gap-3 transition-colors ${
                isDone
                  ? 'border-[#86C5A0] dark:border-[#2D6245] bg-[#F3F9F5] dark:bg-[#182B20]'
                  : 'border-[#E4E6E0] dark:border-[#26322B] bg-[#FBFBF9] dark:bg-[#19221D]'
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => toggleDone(practice.id)}
                    className="flex items-start gap-2.5 text-left cursor-pointer group flex-1"
                  >
                    {isDone ? (
                      <CheckCircle2 className="w-5 h-5 text-[#1B5E3A] dark:text-[#6EE7B7] shrink-0 mt-0.5" />
                    ) : (
                      <Circle className="w-5 h-5 text-[#707D73] dark:text-[#839689] group-hover:text-[#1B5E3A] shrink-0 mt-0.5" />
                    )}
                    <div>
                      <h4
                        className={`text-sm font-bold leading-snug ${
                          isDone
                            ? 'text-[#1B5E3A] dark:text-[#86EFAC]'
                            : 'text-[#18201B] dark:text-[#F1F5F2]'
                        }`}
                      >
                        {lang === 'mr' ? practice.titleMr : practice.titleEn}
                      </h4>
                      <span className="inline-block text-[11px] font-mono font-semibold text-[#9A5B13] dark:text-[#FCD34D] mt-0.5">
                        {lang === 'mr' ? practice.cadenceMr : practice.cadenceEn}
                      </span>
                    </div>
                  </button>
                </div>

                <p className="text-xs text-[#354039] dark:text-[#CBD6CE] leading-relaxed">
                  {lang === 'mr' ? practice.actionMr : practice.actionEn}
                </p>

                <div className="rounded-lg bg-white dark:bg-[#121915] border border-[#E4E6E0] dark:border-[#26322B] p-2.5 space-y-1 text-[11px]">
                  <p className="text-[#525E55] dark:text-[#9BB0A1]">
                    <span className="font-semibold text-[#18201B] dark:text-[#E7EFE9]">
                      {tr('Inputs:', 'निविष्ठा:')}{' '}
                    </span>
                    {lang === 'mr'
                      ? practice.recommendedInputsMr
                      : practice.recommendedInputsEn}
                  </p>
                  <p className="text-[#1B5E3A] dark:text-[#6EE7B7]">
                    <span className="font-semibold">
                      {tr('Soil Benefit:', 'फायदा:')}{' '}
                    </span>
                    {lang === 'mr' ? practice.benefitMr : practice.benefitEn}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                {onSearchCatalog && (
                  <button
                    type="button"
                    onClick={() => onSearchCatalog(practice.catalogQuery)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1B5E3A] dark:text-[#6EE7B7] hover:underline cursor-pointer"
                  >
                    <ShoppingBag className="w-3.5 h-3.5" />
                    <span>{tr('Check Stock in Catalog', 'दुकानात साठा पहा')}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => toggleDone(practice.id)}
                  className={`text-xs font-medium px-2.5 py-1 rounded border cursor-pointer transition-colors ${
                    isDone
                      ? 'border-[#1B5E3A]/30 bg-white dark:bg-[#121915] text-[#1B5E3A] dark:text-[#6EE7B7]'
                      : 'border-[#D4DCD5] dark:border-[#2E3D34] bg-white dark:bg-[#151D18] text-[#525E55] dark:text-[#C5D1C8] hover:border-[#1B5E3A]'
                  }`}
                >
                  {isDone ? tr('Completed ✓', 'पूर्ण ✓') : tr('Mark Done', 'पूर्ण करा')}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Footer Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E4E6E0] dark:border-[#243129]">
        {completedIds.length > 0 ? (
          <button
            type="button"
            onClick={() => setCompletedIds([])}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#525E55] dark:text-[#9BB0A1] hover:text-[#18201B] dark:hover:text-white cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{tr('Reset Checklist', 'यादी रीसेट करा')}</span>
          </button>
        ) : (
          <span className="text-xs text-[#525E55] dark:text-[#9BB0A1]">
            {tr(
              'Checklist saves automatically on this device.',
              'तुमची यादी या डिव्हाइसवर आपोआप जतन होते.'
            )}
          </span>
        )}

        {onConsultSoil && (
          <button
            type="button"
            onClick={() =>
              onConsultSoil(
                `Soil health guidance for ${seasonMeta.labelEn} (${
                  SOIL_CROP_CYCLES.find((c) => c.id === cropCycle)?.labelEn || 'All Crops'
                })`
              )
            }
            className="min-h-[38px] inline-flex items-center gap-2 rounded-lg border border-[#1B5E3A] dark:border-[#348F5C] px-3.5 py-1.5 text-xs font-semibold text-[#1B5E3A] dark:text-[#6EE7B7] hover:bg-[#F3F8F4] dark:hover:bg-[#1D2E24] transition-colors cursor-pointer"
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>{tr('Ask Agronomist About Soil Report', 'माती परीक्षणाबाबत सल्ला घ्या')}</span>
          </button>
        )}
      </div>
    </div>
  );
};

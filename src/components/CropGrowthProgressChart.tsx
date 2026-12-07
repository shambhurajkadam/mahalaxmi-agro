import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Calendar,
  MapPin,
  MessageSquare,
  ShoppingBag,
  Sprout,
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { useTheme } from '../contexts/ThemeContext';
import type { GpsLocationState } from '../hooks/useGpsLocation';

type RegionalZoneId = 'deccan' | 'shirala' | 'walwa' | 'karad' | 'shahuwadi';
type CropSeasonFilter = 'all' | 'kharif' | 'rabi' | 'annual';
type ChartViewMode = 'progress' | 'stages';

interface CropStageWindow {
  key: 'establishment' | 'vegetative' | 'reproductive' | 'maturity';
  labelEn: string;
  labelMr: string;
  days: number;
}

interface RegionalCropProgressEntry {
  id: string;
  nameEn: string;
  nameMr: string;
  season: 'kharif' | 'rabi' | 'annual';
  zones: RegionalZoneId[];
  typicalPlantingMonthIndex: number; // 0 = Jan ... 11 = Dec
  stages: [CropStageWindow, CropStageWindow, CropStageWindow, CropStageWindow];
  progressShiftByZone: Partial<Record<RegionalZoneId, number>>;
  fieldFocusEn: string;
  fieldFocusMr: string;
  catalogQuery: string;
}

interface CropChartRow {
  id: string;
  cropName: string;
  seasonLabel: string;
  progressPct: number;
  elapsedDays: number;
  totalDays: number;
  currentStageIndex: number;
  currentStageLabel: string;
  stage1Days: number;
  stage2Days: number;
  stage3Days: number;
  stage4Days: number;
  stageColors: string[];
  fieldFocus: string;
  catalogQuery: string;
  stages: CropStageWindow[];
}

const REGIONAL_ZONES: Array<{
  id: RegionalZoneId;
  labelEn: string;
  labelMr: string;
  districtEn: string;
  districtMr: string;
}> = [
  {
    id: 'deccan',
    labelEn: 'Western & Central Maharashtra',
    labelMr: 'पश्चिम व मध्य महाराष्ट्र पट्टा',
    districtEn: 'Satara East / Phaltan side',
    districtMr: 'पूर्व सातारा / फलटण बाजू',
  },
  {
    id: 'shirala',
    labelEn: 'Shirala & Warna Belt',
    labelMr: 'शिराळा व वारणा खोरे',
    districtEn: 'Sangli West',
    districtMr: 'पश्चिम सांगली',
  },
  {
    id: 'walwa',
    labelEn: 'Walwa / Islampur Basin',
    labelMr: 'वाळवा / इस्लामपूर पट्टा',
    districtEn: 'Krishna Valley',
    districtMr: 'कृष्णा काठ',
  },
  {
    id: 'karad',
    labelEn: 'Karad / Patan Belt',
    labelMr: 'कराड / पाटण विभाग',
    districtEn: 'Satara South',
    districtMr: 'दक्षिण सातारा',
  },
  {
    id: 'shahuwadi',
    labelEn: 'Shahuwadi / Malkapur',
    labelMr: 'शाहूवाडी / मलकापूर',
    districtEn: 'Kolhapur North',
    districtMr: 'उत्तर कोल्हापूर',
  },
];

const REGIONAL_CROPS: RegionalCropProgressEntry[] = [
  {
    id: 'sugarcane',
    nameEn: 'Sugarcane',
    nameMr: 'ऊस (लागण/खोडवा)',
    season: 'annual',
    zones: ['deccan', 'shirala', 'walwa', 'karad', 'shahuwadi'],
    typicalPlantingMonthIndex: 1, // Feb Suru / ongoing cycle
    stages: [
      { key: 'establishment', labelEn: 'Germination', labelMr: 'उगवण', days: 45 },
      { key: 'vegetative', labelEn: 'Tillering', labelMr: 'फुटवा', days: 75 },
      { key: 'reproductive', labelEn: 'Grand Growth', labelMr: 'जोमदार वाढ', days: 120 },
      { key: 'maturity', labelEn: 'Ripening', labelMr: 'पक्वता', days: 110 },
    ],
    progressShiftByZone: { walwa: 6, karad: 3, shahuwadi: -4 },
    fieldFocusEn: 'Earthing-up & 0:0:50 / 13:0:45 drip schedule for Brix & cane girth',
    fieldFocusMr: 'ऊस बांधणी व साखर उताऱ्यासाठी ०:०:५० / १३:०:४५ ठिबक नियोजन',
    catalogQuery: 'Potash',
  },
  {
    id: 'soybean',
    nameEn: 'Soybean',
    nameMr: 'सोयाबीन',
    season: 'kharif',
    zones: ['deccan', 'shirala', 'walwa', 'karad', 'shahuwadi'],
    typicalPlantingMonthIndex: 6, // July
    stages: [
      { key: 'establishment', labelEn: 'Emergence', labelMr: 'उगवण', days: 20 },
      { key: 'vegetative', labelEn: 'Branching', labelMr: 'फांद्या वाढ', days: 25 },
      { key: 'reproductive', labelEn: 'Flowering & Pod', labelMr: 'फुलोरा व शेंगा', days: 30 },
      { key: 'maturity', labelEn: 'Pod Fill & Harvest', labelMr: 'दाणे भरणे', days: 30 },
    ],
    progressShiftByZone: { walwa: 4, karad: 2, shahuwadi: -3 },
    fieldFocusEn: 'Watch stem fly, spodoptera & 0:52:34 + Boron spray during flowering',
    fieldFocusMr: 'खोडमाशी व अळी निरीक्षण तसेच फुलोऱ्यात ०:५२:३४ + बोरॉन फवारणी',
    catalogQuery: '0:52:34',
  },
  {
    id: 'turmeric',
    nameEn: 'Turmeric',
    nameMr: 'हळद',
    season: 'annual',
    zones: ['deccan', 'walwa', 'karad', 'shirala'],
    typicalPlantingMonthIndex: 4, // May
    stages: [
      { key: 'establishment', labelEn: 'Sprouting', labelMr: 'कंद उगवण', days: 45 },
      { key: 'vegetative', labelEn: 'Leaf Flush', labelMr: 'पाने व फुटवा', days: 75 },
      { key: 'reproductive', labelEn: 'Rhizome Bulking', labelMr: 'हळकुंड पोसणे', days: 80 },
      { key: 'maturity', labelEn: 'Curing & Digging', labelMr: 'पक्वता व काढणी', days: 60 },
    ],
    progressShiftByZone: { walwa: 5, karad: 4 },
    fieldFocusEn: 'Raised-bed drainage & high-potash drip feed for firm finger development',
    fieldFocusMr: 'गादी वाफ्यावर पाण्याचा निचरा व हळकुंड पोसण्यासाठी पोटॅश व्यवस्थापन',
    catalogQuery: 'Micronutrient',
  },
  {
    id: 'wheat',
    nameEn: 'Wheat',
    nameMr: 'गहू (रब्बी)',
    season: 'rabi',
    zones: ['deccan', 'shirala', 'walwa', 'karad'],
    typicalPlantingMonthIndex: 10, // Nov
    stages: [
      { key: 'establishment', labelEn: 'CRI Root Stage', labelMr: 'मुकुट मूळ (CRI)', days: 25 },
      { key: 'vegetative', labelEn: 'Tillering', labelMr: 'फुटवा अवस्था', days: 30 },
      { key: 'reproductive', labelEn: 'Booting & Ear', labelMr: 'ओंबी बाहेर पडणे', days: 30 },
      { key: 'maturity', labelEn: 'Grain Hardening', labelMr: 'दाणे भरणे', days: 35 },
    ],
    progressShiftByZone: { karad: 5, walwa: 3 },
    fieldFocusEn: 'Critical 21-day CRI irrigation + balanced Urea split & Zinc spray',
    fieldFocusMr: '२१ दिवसांनी पहिले पाणी व झिंक/युरिया खताचा संतुलित हप्ता',
    catalogQuery: 'Urea',
  },
  {
    id: 'onion',
    nameEn: 'Onion',
    nameMr: 'कांदा',
    season: 'rabi',
    zones: ['deccan', 'shirala', 'walwa', 'karad'],
    typicalPlantingMonthIndex: 10, // Nov
    stages: [
      { key: 'establishment', labelEn: 'Transplant', labelMr: 'रोप लागवड', days: 25 },
      { key: 'vegetative', labelEn: 'Tubular Leaves', labelMr: 'पातीची वाढ', days: 30 },
      { key: 'reproductive', labelEn: 'Bulb Swelling', labelMr: 'कांदा पोसणे', days: 35 },
      { key: 'maturity', labelEn: 'Neck Fall', labelMr: 'मान पडणे', days: 30 },
    ],
    progressShiftByZone: { walwa: 6, shirala: 2 },
    fieldFocusEn: 'Thrips + Purple Blotch shield and 0:52:34 / 0:0:50 + Sulphur for tight skin',
    fieldFocusMr: 'फुलकिडे व करपा नियंत्रण; मजबूत पत्तीसाठी सल्फर व ०:०:५० वापर',
    catalogQuery: 'Sulphur',
  },
  {
    id: 'grapes',
    nameEn: 'Grapes',
    nameMr: 'द्राक्षे',
    season: 'rabi',
    zones: ['deccan', 'walwa', 'karad', 'shirala'],
    typicalPlantingMonthIndex: 9, // Oct fruit pruning
    stages: [
      { key: 'establishment', labelEn: 'Bud Break', labelMr: 'फूट अवस्था', days: 25 },
      { key: 'vegetative', labelEn: 'Pre-Bloom', labelMr: 'फुलोरा पूर्व', days: 30 },
      { key: 'reproductive', labelEn: 'Berry Sizing', labelMr: 'मणी पोसणे', days: 40 },
      { key: 'maturity', labelEn: 'Veraison & Brix', labelMr: 'गोडी व काढणी', days: 45 },
    ],
    progressShiftByZone: { walwa: 8 },
    fieldFocusEn: 'Downy mildew morning check, Calcium-Boron drip & 0:0:50 Brix build',
    fieldFocusMr: 'डाऊनी मिल्ड्यू तपासणी, कॅल्शियम-बोरॉन व ०:०:५० गोडी वाढ नियोजन',
    catalogQuery: 'Calcium',
  },
  {
    id: 'maize',
    nameEn: 'Maize',
    nameMr: 'मका',
    season: 'kharif',
    zones: ['deccan', 'shirala', 'walwa', 'karad', 'shahuwadi'],
    typicalPlantingMonthIndex: 6, // July / Nov rabi
    stages: [
      { key: 'establishment', labelEn: 'Seedling', labelMr: 'रोप अवस्था', days: 22 },
      { key: 'vegetative', labelEn: 'Knee-High', labelMr: 'गुडघ्याएवढी वाढ', days: 30 },
      { key: 'reproductive', labelEn: 'Tassel & Silk', labelMr: 'तुरा व कणीस', days: 28 },
      { key: 'maturity', labelEn: 'Grain Fill', labelMr: 'दाणे भरणे', days: 30 },
    ],
    progressShiftByZone: { shahuwadi: -3, karad: 3 },
    fieldFocusEn: 'Early Fall Armyworm whorl check & Zinc Sulphate basal correction',
    fieldFocusMr: 'पोंग्यात लष्करी अळी तपासणी व झिंक सल्फेट बेसल वापर',
    catalogQuery: 'Zinc',
  },
];

function detectZoneFromGps(gps?: GpsLocationState): RegionalZoneId | null {
  const haystack = `${gps?.place?.shortName || ''} ${gps?.place?.taluka || ''} ${
    gps?.place?.district || ''
  }`.toLowerCase();
  if (!haystack.trim()) return null;
  if (haystack.includes('walwa') || haystack.includes('islampur') || haystack.includes('ashta')) {
    return 'walwa';
  }
  if (
    haystack.includes('wathar') ||
    haystack.includes('phaltan') ||
    haystack.includes('satara') ||
    haystack.includes('baramati') ||
    haystack.includes('pune')
  ) {
    return 'deccan';
  }
  if (haystack.includes('karad') || haystack.includes('patan')) {
    return 'karad';
  }
  if (haystack.includes('shahuwadi') || haystack.includes('kolhapur') || haystack.includes('malkapur')) {
    return 'shahuwadi';
  }
  if (haystack.includes('shirala') || haystack.includes('sangli') || haystack.includes('kokrud')) {
    return 'shirala';
  }
  return null;
}

function estimateDaysElapsedInRegionalCycle(
  crop: RegionalCropProgressEntry,
  zoneId: RegionalZoneId,
  now: Date
): number {
  const totalDays = crop.stages.reduce((sum, s) => sum + s.days, 0);
  const shiftDays = crop.progressShiftByZone[zoneId] || 0;

  // Approximate days since regional sowing/pruning month start (15th of planting month)
  const currentYear = now.getFullYear();
  let plantDate = new Date(currentYear, crop.typicalPlantingMonthIndex, 15);
  if (plantDate.getTime() > now.getTime()) {
    plantDate = new Date(currentYear - 1, crop.typicalPlantingMonthIndex, 15);
  }
  let rawDays = Math.round((now.getTime() - plantDate.getTime()) / 86400000) + shiftDays;

  // For seasonal crops that recently completed cycle, wrap smoothly into early preparation or post-harvest
  if (rawDays > totalDays) {
    if (crop.season === 'annual') {
      rawDays = rawDays % totalDays;
    } else {
      rawDays = totalDays;
    }
  }
  return Math.max(8, Math.min(totalDays, rawDays));
}

interface CropGrowthProgressChartProps {
  gps?: GpsLocationState;
  onSearchCatalog?: (query: string) => void;
  onConsultCrop?: (topic: string) => void;
}

export const CropGrowthProgressChart: React.FC<CropGrowthProgressChartProps> = ({
  gps,
  onSearchCatalog,
  onConsultCrop,
}) => {
  const { language, tr } = useLanguage();
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const detectedZone = useMemo(() => detectZoneFromGps(gps), [gps]);
  const [selectedZone, setSelectedZone] = useState<RegionalZoneId>(
    () => detectedZone || 'deccan'
  );
  const [seasonFilter, setSeasonFilter] = useState<CropSeasonFilter>('all');
  const [viewMode, setViewMode] = useState<ChartViewMode>('progress');
  const [selectedCropId, setSelectedCropId] = useState<string>('sugarcane');

  const activeZone = detectedZone && selectedZone === 'deccan' ? detectedZone : selectedZone;
  const activeZoneMeta =
    REGIONAL_ZONES.find((z) => z.id === activeZone) || REGIONAL_ZONES[0];

  const areaDisplayName =
    gps?.status === 'active' && gps.place?.shortName
      ? gps.place.shortName
      : language === 'mr'
      ? activeZoneMeta.labelMr
      : activeZoneMeta.labelEn;

  const chartRows: CropChartRow[] = useMemo(() => {
    const now = new Date();
    const stageColorsLight = ['#84CC16', '#22C55E', '#15803D', '#D97706'];
    const stageColorsDark = ['#A3E635', '#4ADE80', '#22C55E', '#FBBF24'];
    const palette = isDark ? stageColorsDark : stageColorsLight;

    return REGIONAL_CROPS.filter((crop) => {
      const zoneOk = crop.zones.includes(activeZone);
      const seasonOk = seasonFilter === 'all' || crop.season === seasonFilter;
      return zoneOk && seasonOk;
    }).map((crop) => {
      const totalDays = crop.stages.reduce((s, st) => s + st.days, 0);
      const elapsedDays = estimateDaysElapsedInRegionalCycle(crop, activeZone, now);
      const progressPct = Math.min(100, Math.max(5, Math.round((elapsedDays / totalDays) * 100)));

      let acc = 0;
      let currentStageIndex = 0;
      for (let i = 0; i < crop.stages.length; i += 1) {
        acc += crop.stages[i].days;
        if (elapsedDays <= acc || i === crop.stages.length - 1) {
          currentStageIndex = i;
          break;
        }
      }

      const currentStage = crop.stages[currentStageIndex];
      const seasonLabel =
        crop.season === 'kharif'
          ? tr('Kharif', 'खरीप')
          : crop.season === 'rabi'
          ? tr('Rabi', 'रब्बी')
          : tr('Annual', 'वार्षिक');

      return {
        id: crop.id,
        cropName: language === 'mr' ? crop.nameMr : crop.nameEn,
        seasonLabel,
        progressPct,
        elapsedDays,
        totalDays,
        currentStageIndex,
        currentStageLabel: language === 'mr' ? currentStage.labelMr : currentStage.labelEn,
        stage1Days: crop.stages[0].days,
        stage2Days: crop.stages[1].days,
        stage3Days: crop.stages[2].days,
        stage4Days: crop.stages[3].days,
        stageColors: palette,
        fieldFocus: language === 'mr' ? crop.fieldFocusMr : crop.fieldFocusEn,
        catalogQuery: crop.catalogQuery,
        stages: crop.stages,
      };
    });
  }, [activeZone, seasonFilter, language, isDark, tr]);

  const focusedCrop = useMemo(
    () => chartRows.find((r) => r.id === selectedCropId) || chartRows[0] || null,
    [chartRows, selectedCropId]
  );

  const stagePalette = isDark
    ? ['#A3E635', '#4ADE80', '#16A34A', '#FBBF24']
    : ['#84CC16', '#22C55E', '#15803D', '#D97706'];

  const renderTooltip = (props: {
    active?: boolean;
    payload?: ReadonlyArray<{ payload?: CropChartRow }>;
  }) => {
    const row = props.payload?.[0]?.payload;
    if (!props.active || !row) return null;
    return (
      <div className="rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#131B16] p-3 shadow-lg text-xs max-w-[260px] space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="font-bold text-[#18201B] dark:text-[#F1F5F2]">
            {row.cropName}
          </span>
          <span className="font-mono text-[11px] text-[#525E55] dark:text-[#A5B5AA]">
            {row.seasonLabel}
          </span>
        </div>
        {viewMode === 'progress' ? (
          <>
            <p className="text-[#1B5E3A] dark:text-[#4ADE80] font-semibold">
              {tr('Current Stage:', 'सध्याचा टप्पा:')} {row.currentStageLabel}
            </p>
            <p className="font-mono tabular-nums text-[#354039] dark:text-[#D5DFD8]">
              {row.progressPct}% · {tr('Day', 'दिवस')} {row.elapsedDays} / {row.totalDays}
            </p>
          </>
        ) : (
          <div className="space-y-0.5 text-[11px] text-[#354039] dark:text-[#D5DFD8]">
            {row.stages.map((st, idx) => (
              <div key={st.key} className="flex items-center justify-between gap-3">
                <span>
                  {idx + 1}. {language === 'mr' ? st.labelMr : st.labelEn}
                </span>
                <span className="font-mono tabular-nums font-semibold">
                  {st.days} {tr('days', 'दिवस')}
                </span>
              </div>
            ))}
          </div>
        )}
        <p className="text-[11px] text-[#525E55] dark:text-[#A5B5AA] pt-1 border-t border-[#E4E6E0] dark:border-[#243329]">
          {row.fieldFocus}
        </p>
      </div>
    );
  };

  return (
    <section
      aria-label={tr('Crop Growth Progress', 'पीक वाढीची प्रगती')}
      className="rounded-xl border border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] overflow-hidden"
    >
      {/* Header & Controls */}
      <div className="bg-[#FBFBF9] dark:bg-[#18221C] border-b border-[#E4E6E0] dark:border-[#243329] p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#525E55] dark:text-[#A5B5AA]">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#1B5E3A] dark:text-[#4ADE80]">
                <Sprout className="w-4 h-4" />
                {tr('Crop Growth Progress', 'पीक वाढीची प्रगती')}
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 font-medium text-[#18201B] dark:text-[#F1F5F2]">
                <MapPin className="w-3.5 h-3.5 text-[#1B5E3A] dark:text-[#4ADE80]" />
                {areaDisplayName}
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-[#18201B] dark:text-[#F1F5F2]">
              {tr(
                'Regional Crop Developmental Stages',
                'तुमच्या भागातील प्रमुख पिकांचे वाढीचे टप्पे'
              )}
            </h2>
            <p className="text-xs sm:text-sm text-[#525E55] dark:text-[#A5B5AA]">
              {tr(
                'Interactive Recharts view of seasonal progression and stage duration across major crops in your local belt.',
                'स्थानिक पट्ट्यातील प्रमुख पिकांची हंगामी प्रगती व टप्प्यांनुसार दिवसांचा कालावधी.'
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start lg:self-center">
            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#EEF2ED] dark:bg-[#131B16] border border-[#E4E6E0] dark:border-[#243329]">
              <button
                type="button"
                onClick={() => setViewMode('progress')}
                className={`min-h-[36px] px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  viewMode === 'progress'
                    ? 'bg-white dark:bg-[#1E2C23] text-[#18201B] dark:text-[#F1F5F2] shadow-sm'
                    : 'text-[#525E55] dark:text-[#A5B5AA] hover:text-[#18201B] dark:hover:text-[#F1F5F2]'
                }`}
              >
                {tr('Area Progress (%)', 'सध्याची प्रगती (%)')}
              </button>
              <button
                type="button"
                onClick={() => setViewMode('stages')}
                className={`min-h-[36px] px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  viewMode === 'stages'
                    ? 'bg-white dark:bg-[#1E2C23] text-[#18201B] dark:text-[#F1F5F2] shadow-sm'
                    : 'text-[#525E55] dark:text-[#A5B5AA] hover:text-[#18201B] dark:hover:text-[#F1F5F2]'
                }`}
              >
                {tr('Stage Days', 'टप्पा कालावधी (दिवस)')}
              </button>
            </div>
          </div>
        </div>

        {/* Regional Zone + Season Filters */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-2 border-t border-[#E4E6E0] dark:border-[#243329]">
          <div className="flex flex-wrap items-center gap-1.5">
            {REGIONAL_ZONES.map((z) => {
              const active = activeZone === z.id;
              return (
                <button
                  key={z.id}
                  type="button"
                  onClick={() => setSelectedZone(z.id)}
                  className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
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
                { id: 'annual', en: 'Annual', mr: 'वार्षिक' },
              ] as const
            ).map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setSeasonFilter(s.id)}
                className={`min-h-[32px] px-2.5 py-1 rounded-md text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  seasonFilter === s.id
                    ? 'border-[#1B5E3A] bg-[#F4F8F4] dark:bg-[#16271D] text-[#1B5E3A] dark:text-[#4ADE80]'
                    : 'border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] text-[#525E55] dark:text-[#A5B5AA]'
                }`}
              >
                {language === 'mr' ? s.mr : s.en}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Recharts Visualization + Stage Breakdown */}
      <div className="p-5 sm:p-6 space-y-6">
        {chartRows.length === 0 ? (
          <div className="py-10 text-center text-sm text-[#525E55] dark:text-[#A5B5AA]">
            {tr(
              'No crops match this season filter in the selected belt.',
              'निवडलेल्या भागात व हंगामात पिकांची नोंद नाही.'
            )}
          </div>
        ) : (
          <div className="w-full h-[290px] sm:h-[320px]">
            <ResponsiveContainer width="100%" height="100%">
              {viewMode === 'progress' ? (
                <BarChart
                  data={chartRows}
                  layout="vertical"
                  margin={{ top: 8, right: 24, left: 10, bottom: 8 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    horizontal={false}
                    stroke={isDark ? '#243329' : '#E4E6E0'}
                  />
                  <XAxis
                    type="number"
                    domain={[0, 100]}
                    tickFormatter={(v) => `${v}%`}
                    tick={{ fill: isDark ? '#A5B5AA' : '#525E55', fontSize: 11 }}
                    stroke={isDark ? '#2C3E33' : '#D4DCD5'}
                  />
                  <YAxis
                    type="category"
                    dataKey="cropName"
                    width={110}
                    tick={{ fill: isDark ? '#F1F5F2' : '#18201B', fontSize: 12, fontWeight: 600 }}
                    stroke={isDark ? '#2C3E33' : '#D4DCD5'}
                  />
                  <Tooltip content={renderTooltip} cursor={{ fill: isDark ? '#18221C' : '#F4F8F4' }} />
                  <Bar
                    dataKey="progressPct"
                    name={tr('Cycle Progress (%)', 'वाढ प्रगती (%)')}
                    radius={[0, 6, 6, 0]}
                    barSize={22}
                    onClick={(entry) => {
                      if (entry && typeof entry.id === 'string') {
                        setSelectedCropId(entry.id);
                      }
                    }}
                    className="cursor-pointer"
                  >
                    {chartRows.map((row) => (
                      <Cell
                        key={row.id}
                        fill={stagePalette[row.currentStageIndex] || stagePalette[1]}
                        opacity={focusedCrop && focusedCrop.id !== row.id ? 0.65 : 1}
                      />
                    ))}
                  </Bar>
                </BarChart>
              ) : (
                <BarChart
                  data={chartRows}
                  layout="vertical"
                  margin={{ top: 8, right: 24, left: 10, bottom: 8 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    horizontal={false}
                    stroke={isDark ? '#243329' : '#E4E6E0'}
                  />
                  <XAxis
                    type="number"
                    tickFormatter={(v) => `${v}d`}
                    tick={{ fill: isDark ? '#A5B5AA' : '#525E55', fontSize: 11 }}
                    stroke={isDark ? '#2C3E33' : '#D4DCD5'}
                  />
                  <YAxis
                    type="category"
                    dataKey="cropName"
                    width={110}
                    tick={{ fill: isDark ? '#F1F5F2' : '#18201B', fontSize: 12, fontWeight: 600 }}
                    stroke={isDark ? '#2C3E33' : '#D4DCD5'}
                  />
                  <Tooltip content={renderTooltip} cursor={{ fill: isDark ? '#18221C' : '#F4F8F4' }} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar
                    dataKey="stage1Days"
                    stackId="stages"
                    name={tr('1. Emergence / Root', '१. उगवण / मूळ')}
                    fill={stagePalette[0]}
                    barSize={22}
                    onClick={(entry) => entry?.id && setSelectedCropId(String(entry.id))}
                    className="cursor-pointer"
                  />
                  <Bar
                    dataKey="stage2Days"
                    stackId="stages"
                    name={tr('2. Vegetative Growth', '२. शाखीय वाढ')}
                    fill={stagePalette[1]}
                    barSize={22}
                    onClick={(entry) => entry?.id && setSelectedCropId(String(entry.id))}
                    className="cursor-pointer"
                  />
                  <Bar
                    dataKey="stage3Days"
                    stackId="stages"
                    name={tr('3. Flowering / Bulking', '३. फुलोरा / पोसणे')}
                    fill={stagePalette[2]}
                    barSize={22}
                    onClick={(entry) => entry?.id && setSelectedCropId(String(entry.id))}
                    className="cursor-pointer"
                  />
                  <Bar
                    dataKey="stage4Days"
                    stackId="stages"
                    name={tr('4. Maturity / Harvest', '४. पक्वता / काढणी')}
                    fill={stagePalette[3]}
                    radius={[0, 6, 6, 0]}
                    barSize={22}
                    onClick={(entry) => entry?.id && setSelectedCropId(String(entry.id))}
                    className="cursor-pointer"
                  />
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
        )}

        {/* Interactive Stage Legend & Selected Crop Milestone Detail */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#525E55] dark:text-[#A5B5AA] pt-2 border-t border-[#E4E6E0] dark:border-[#243329]">
          <div className="flex flex-wrap items-center gap-4">
            {[
              { color: stagePalette[0], label: tr('1. Emergence', '१. उगवण') },
              { color: stagePalette[1], label: tr('2. Vegetative', '२. वाढ') },
              { color: stagePalette[2], label: tr('3. Flowering / Bulking', '३. फुलोरा / पोसणे') },
              { color: stagePalette[3], label: tr('4. Maturity Window', '४. पक्वता') },
            ].map((item) => (
              <span key={item.label} className="inline-flex items-center gap-1.5">
                <span
                  className="w-2.5 h-2.5 rounded-sm shrink-0"
                  style={{ backgroundColor: item.color }}
                />
                <span>{item.label}</span>
              </span>
            ))}
          </div>
          <span className="inline-flex items-center gap-1 font-mono text-[11px]">
            <Calendar className="w-3.5 h-3.5" />
            {tr('Click any crop bar to inspect stages', 'तपशील पाहण्यासाठी पिकावर क्लिक करा')}
          </span>
        </div>

        {focusedCrop && (
          <div className="rounded-xl border border-[#E4E6E0] dark:border-[#243329] bg-[#FBFBF9] dark:bg-[#18221C] p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#525E55] dark:text-[#A5B5AA]">
                  <span className="font-semibold text-[#1B5E3A] dark:text-[#4ADE80]">
                    {focusedCrop.currentStageLabel}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{focusedCrop.seasonLabel}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {tr('Day', 'दिवस')} {focusedCrop.elapsedDays} / {focusedCrop.totalDays} (
                    {focusedCrop.progressPct}%)
                  </span>
                </div>
                <h3 className="text-base sm:text-lg font-bold text-[#18201B] dark:text-[#F1F5F2] mt-0.5">
                  {focusedCrop.cropName} — {tr('Developmental Timeline', 'वाढीचे टप्पे')}
                </h3>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {onSearchCatalog && (
                  <button
                    type="button"
                    onClick={() => onSearchCatalog(focusedCrop.catalogQuery)}
                    className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#131B16] px-3 py-1.5 text-xs font-semibold text-[#18201B] dark:text-[#F1F5F2] hover:border-[#1B5E3A] cursor-pointer"
                  >
                    <ShoppingBag className="w-3.5 h-3.5 text-[#1B5E3A] dark:text-[#4ADE80]" />
                    <span>{tr('Stage Inputs', 'टप्पा निविष्ठा')}</span>
                  </button>
                )}
                {onConsultCrop && (
                  <button
                    type="button"
                    onClick={() =>
                      onConsultCrop(
                        `${focusedCrop.cropName} (${areaDisplayName}) — Current regional stage: ${focusedCrop.currentStageLabel} (Day ${focusedCrop.elapsedDays}/${focusedCrop.totalDays}). Need stage care advice.`
                      )
                    }
                    className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-[#1B5E3A] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#154A2E] cursor-pointer"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>{tr('Ask Specialist', 'तज्ज्ञांना विचारा')}</span>
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {focusedCrop.stages.map((st, idx) => {
                const isActive = idx === focusedCrop.currentStageIndex;
                return (
                  <div
                    key={st.key}
                    className={`rounded-lg border p-3 text-xs transition-colors ${
                      isActive
                        ? 'border-[#1B5E3A] dark:border-[#4ADE80]/60 bg-white dark:bg-[#131B16]'
                        : 'border-[#E4E6E0] dark:border-[#243329] bg-white/60 dark:bg-[#131B16]/60'
                    }`}
                  >
                    <p className="text-[11px] font-mono tabular-nums text-[#525E55] dark:text-[#A5B5AA]">
                      {tr(`Stage ${idx + 1}`, `टप्पा ${idx + 1}`)} · {st.days}{' '}
                      {tr('days', 'दिवस')}
                    </p>
                    <p
                      className={`font-bold mt-0.5 ${
                        isActive
                          ? 'text-[#1B5E3A] dark:text-[#4ADE80]'
                          : 'text-[#18201B] dark:text-[#F1F5F2]'
                      }`}
                    >
                      {language === 'mr' ? st.labelMr : st.labelEn}
                    </p>
                  </div>
                );
              })}
            </div>

            <p className="text-xs text-[#354039] dark:text-[#D5DFD8]">
              <strong className="text-[#18201B] dark:text-[#F1F5F2]">
                {tr('Regional Field Focus:', 'स्थानिक शेतकरी सल्ला:')}{' '}
              </strong>
              {focusedCrop.fieldFocus}
            </p>
          </div>
        )}
      </div>
    </section>
  );
};

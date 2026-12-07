import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Calendar,
  Droplets,
  MessageSquare,
  RotateCcw,
  Scale,
  ShoppingBag,
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import type { Product } from '../types';
import { formatINR } from '../utils/api';

type LandUnit = 'acre' | 'guntha' | 'hectare';
type CropSeason = 'kharif' | 'rabi' | 'summer';
type ManagementMode = 'rainfed' | 'protective' | 'drip';

interface CropYieldProfile {
  id: string;
  nameEn: string;
  nameMr: string;
  unitDisplay: 'tonnes' | 'quintals';
  /** Base expected yield per acre in Quintals (100 kg) under standard protective conditions */
  baseQuintalPerAcre: {
    low: number;
    expected: number;
    high: number;
  };
  /** Seasonal adjustment factors */
  seasonFactors: Record<CropSeason, { factor: number; fit: 'optimal' | 'moderate' | 'off_season' }>;
  /** Reference seasonal APMC / MSP rate in INR per quintal */
  benchmarkRatePerQuintal: {
    min: number;
    max: number;
  };
  harvestWindowEn: string;
  harvestWindowMr: string;
  yieldTipEn: string;
  yieldTipMr: string;
  catalogKeywords: string[];
}

const UNIT_TO_ACRE: Record<LandUnit, number> = {
  acre: 1,
  guntha: 0.025, // 40 Guntha = 1 Acre
  hectare: 2.47105,
};

const MANAGEMENT_MULTIPLIER: Record<ManagementMode, number> = {
  rainfed: 0.82,
  protective: 1.0,
  drip: 1.22,
};

function detectCurrentSeason(): CropSeason {
  const m = new Date().getMonth() + 1;
  if (m >= 6 && m <= 10) return 'kharif';
  if (m >= 11 || m <= 2) return 'rabi';
  return 'summer';
}

const CROP_YIELD_PROFILES: CropYieldProfile[] = [
  {
    id: 'sugarcane',
    nameEn: 'Sugarcane',
    nameMr: 'ऊस (लागण / खोडवा)',
    unitDisplay: 'tonnes',
    baseQuintalPerAcre: { low: 420, expected: 500, high: 580 }, // 42–58 MT/acre
    seasonFactors: {
      rabi: { factor: 1.06, fit: 'optimal' }, // Pre-seasonal Oct-Nov planting
      kharif: { factor: 1.12, fit: 'optimal' }, // Adsali
      summer: { factor: 0.92, fit: 'moderate' }, // Late Suru
    },
    benchmarkRatePerQuintal: { min: 315, max: 350 }, // ~₹3,150–3,500/MT FRP
    harvestWindowEn: '12–15 months after planting',
    harvestWindowMr: 'लागणीनंतर १२–१५ महिने',
    yieldTipEn:
      'Drip fertigation with split potash (0:0:50) + Acetobacter sett dip raises cane girth and Brix recovery.',
    yieldTipMr:
      'ठिबकद्वारे पालाश (०:०:५०) व ॲसिटोबॅक्टर बेणे प्रक्रिया केल्यास उसाची जाडी व साखर उतारा वाढतो.',
    catalogKeywords: ['10:26:26', '0:0:50', 'Humic', 'Potash'],
  },
  {
    id: 'soybean',
    nameEn: 'Soybean',
    nameMr: 'सोयाबीन',
    unitDisplay: 'quintals',
    baseQuintalPerAcre: { low: 8, expected: 10.5, high: 13 },
    seasonFactors: {
      kharif: { factor: 1.0, fit: 'optimal' },
      rabi: { factor: 0.85, fit: 'moderate' },
      summer: { factor: 0.72, fit: 'off_season' },
    },
    benchmarkRatePerQuintal: { min: 4500, max: 5050 },
    harvestWindowEn: '95–105 days after sowing',
    harvestWindowMr: 'पेरणीपासून ९५–१०५ दिवस',
    yieldTipEn:
      'BBF furrow sowing + Rhizobium/PSB treatment and 0:52:34 + Boron at pod set maximize 3-seed pods.',
    yieldTipMr:
      'बीबीएफ पेरणी, रायझोबियम बीजप्रक्रिया आणि शेंगा भरताना ०:५२:३४ + बोरॉन फवारणीमुळे तीन दाण्यांच्या शेंगा वाढतात.',
    catalogKeywords: ['Soybean', 'DAP', '0:52:34', 'Sulphur'],
  },
  {
    id: 'wheat',
    nameEn: 'Wheat',
    nameMr: 'गहू',
    unitDisplay: 'quintals',
    baseQuintalPerAcre: { low: 14, expected: 17.5, high: 21 },
    seasonFactors: {
      rabi: { factor: 1.0, fit: 'optimal' },
      kharif: { factor: 0.65, fit: 'off_season' },
      summer: { factor: 0.7, fit: 'off_season' },
    },
    benchmarkRatePerQuintal: { min: 2350, max: 2800 },
    harvestWindowEn: '110–120 days after sowing',
    harvestWindowMr: 'पेरणीपासून ११०–१२० दिवस',
    yieldTipEn:
      'Irrigate at Crown Root Initiation (21 days) and milking stage; add Zinc Sulphate for bold grain weight.',
    yieldTipMr:
      '२१ दिवसांनी (मुकुट मुळे) व दाणे भरताना पाणी द्या; टपोऱ्या दाण्यांसाठी झिंक सल्फेट वापरा.',
    catalogKeywords: ['Wheat', 'DAP', 'Zinc', 'Urea'],
  },
  {
    id: 'chickpea',
    nameEn: 'Chickpea (Gram)',
    nameMr: 'हरभरा',
    unitDisplay: 'quintals',
    baseQuintalPerAcre: { low: 7.5, expected: 9.5, high: 12 },
    seasonFactors: {
      rabi: { factor: 1.0, fit: 'optimal' },
      kharif: { factor: 0.65, fit: 'off_season' },
      summer: { factor: 0.72, fit: 'off_season' },
    },
    benchmarkRatePerQuintal: { min: 5400, max: 6200 },
    harvestWindowEn: '100–110 days after sowing',
    harvestWindowMr: 'पेरणीपासून १००–११० दिवस',
    yieldTipEn:
      'Seed coat with Trichoderma to prevent wilt and apply light sprinkler irrigation at pre-flowering (35 days).',
    yieldTipMr:
      'मर रोग टाळण्यासाठी ट्रायकोडर्मा बीजप्रक्रिया करा व कळी अवस्थेत (३५ दिवस) हलके पाणी द्या.',
    catalogKeywords: ['Trichoderma', 'DAP', 'Sulphur', '0:52:34'],
  },
  {
    id: 'onion',
    nameEn: 'Onion',
    nameMr: 'कांदा',
    unitDisplay: 'quintals',
    baseQuintalPerAcre: { low: 95, expected: 120, high: 150 },
    seasonFactors: {
      rabi: { factor: 1.08, fit: 'optimal' },
      kharif: { factor: 0.85, fit: 'moderate' },
      summer: { factor: 0.9, fit: 'moderate' },
    },
    benchmarkRatePerQuintal: { min: 1500, max: 2600 },
    harvestWindowEn: '120–135 days after transplanting',
    harvestWindowMr: 'लागवडीनंतर १२०–१३५ दिवस',
    yieldTipEn:
      'Rabi bulbs store longest; stop Nitrogen after 55 DAT and switch to 0:0:50 + Bentonite Sulphur.',
    yieldTipMr:
      'रब्बी कांदा अधिक काळ टिकतो; ५५ दिवसांनंतर नत्र बंद करून ०:०:५० व सल्फर वापरा.',
    catalogKeywords: ['Sulphur', '0:0:50', '0:52:34', '10:26:26'],
  },
  {
    id: 'maize',
    nameEn: 'Maize',
    nameMr: 'मका',
    unitDisplay: 'quintals',
    baseQuintalPerAcre: { low: 20, expected: 26, high: 32 },
    seasonFactors: {
      rabi: { factor: 1.08, fit: 'optimal' },
      kharif: { factor: 1.0, fit: 'optimal' },
      summer: { factor: 0.86, fit: 'moderate' },
    },
    benchmarkRatePerQuintal: { min: 2150, max: 2450 },
    harvestWindowEn: '105–115 days after sowing',
    harvestWindowMr: 'पेरणीपासून १०५–११५ दिवस',
    yieldTipEn:
      'Rabi maize gives heavy cobs with lower disease pressure; apply Zinc at sowing and guard whorl early.',
    yieldTipMr:
      'रब्बी मक्यात कणसे टपोरी भरतात; पेरणीत झिंक द्या आणि पोंग्याचे अळीपासून संरक्षण करा.',
    catalogKeywords: ['Maize', 'Zinc', 'Urea', '19:19:19'],
  },
  {
    id: 'turmeric',
    nameEn: 'Turmeric (Dry Cured)',
    nameMr: 'हळद (वाळलेली)',
    unitDisplay: 'quintals',
    baseQuintalPerAcre: { low: 20, expected: 26, high: 33 },
    seasonFactors: {
      kharif: { factor: 1.0, fit: 'optimal' },
      rabi: { factor: 0.78, fit: 'off_season' },
      summer: { factor: 0.92, fit: 'moderate' }, // May pre-monsoon planting
    },
    benchmarkRatePerQuintal: { min: 11500, max: 15500 },
    harvestWindowEn: '8–9 months after bed planting',
    harvestWindowMr: 'लागणीनंतर ८–९ महिने',
    yieldTipEn:
      'Raised-bed drip with Neem cake + Potash + Micronutrients protects rhizomes from rot and increases curcumin.',
    yieldTipMr:
      'गादी वाफ्यावर ठिबक, निंबोळी पेंड व पालाश वापरल्यास कंदकूज टळून हळकुंड वजन व उतारा वाढतो.',
    catalogKeywords: ['Humic', '10:26:26', '0:0:50', 'Magnesium'],
  },
  {
    id: 'paddy',
    nameEn: 'Paddy (Rice)',
    nameMr: 'भात (तांदूळ)',
    unitDisplay: 'quintals',
    baseQuintalPerAcre: { low: 18, expected: 23, high: 28 },
    seasonFactors: {
      kharif: { factor: 1.0, fit: 'optimal' },
      summer: { factor: 0.94, fit: 'moderate' },
      rabi: { factor: 0.75, fit: 'off_season' },
    },
    benchmarkRatePerQuintal: { min: 2300, max: 2950 },
    harvestWindowEn: '120–130 days after sowing',
    harvestWindowMr: 'पेरणीपासून १२०–१३० दिवस',
    yieldTipEn:
      'Char-sutri line transplanting with Urea-DAP briquettes and Zinc Sulphate lifts panicle grain count.',
    yieldTipMr:
      'चारसूत्री लागण, युरिया-डीएपी ब्रिकेट्स व झिंक सल्फेटमुळे लोंबीतील दाणे पूर्ण भरतात.',
    catalogKeywords: ['Urea', 'Zinc', 'DAP', 'Trichoderma'],
  },
  {
    id: 'groundnut',
    nameEn: 'Groundnut (Pods)',
    nameMr: 'भुईमूग (शेंगा)',
    unitDisplay: 'quintals',
    baseQuintalPerAcre: { low: 8, expected: 10.5, high: 13.5 },
    seasonFactors: {
      summer: { factor: 1.1, fit: 'optimal' },
      kharif: { factor: 1.0, fit: 'optimal' },
      rabi: { factor: 0.88, fit: 'moderate' },
    },
    benchmarkRatePerQuintal: { min: 6200, max: 7100 },
    harvestWindowEn: '105–115 days after sowing',
    harvestWindowMr: 'पेरणीपासून १०५–११५ दिवस',
    yieldTipEn:
      'Summer groundnut with Gypsum (200 kg/acre) at pegging delivers clean, high-oil filled pods.',
    yieldTipMr:
      'उन्हाळी भुईमुगात आऱ्या सुटताना एकरी २०० किलो जिप्सम दिल्यास शेंगा टपोऱ्या भरतात.',
    catalogKeywords: ['Calcium', 'Sulphur', 'Boron', '0:52:34'],
  },
  {
    id: 'grapes',
    nameEn: 'Grapes',
    nameMr: 'द्राक्षे',
    unitDisplay: 'tonnes',
    baseQuintalPerAcre: { low: 85, expected: 110, high: 135 }, // 8.5–13.5 MT/acre
    seasonFactors: {
      rabi: { factor: 1.04, fit: 'optimal' }, // Oct-Nov pruning -> Feb-Mar harvest
      kharif: { factor: 0.72, fit: 'off_season' },
      summer: { factor: 0.9, fit: 'moderate' },
    },
    benchmarkRatePerQuintal: { min: 3500, max: 5800 },
    harvestWindowEn: '130–145 days from fruit pruning',
    harvestWindowMr: 'खरड/गोडी छाटणीनंतर १३०–१४५ दिवस',
    yieldTipEn:
      'Consistent Calcium-Boron drip and 0:0:50 at veraison build berry crunch, weight, and 18+ Brix.',
    yieldTipMr:
      'मणी सेटिंगवेळी कॅल्शियम-बोरॉन व उतरणीवेळी ०:०:५० मुळे घड वजन व गोडी वाढते.',
    catalogKeywords: ['Calcium', '0:0:50', '0:52:34', '13:0:45'],
  },
  {
    id: 'tomato',
    nameEn: 'Tomato',
    nameMr: 'टोमॅटो',
    unitDisplay: 'tonnes',
    baseQuintalPerAcre: { low: 140, expected: 180, high: 230 }, // 14–23 MT/acre
    seasonFactors: {
      rabi: { factor: 1.06, fit: 'optimal' },
      kharif: { factor: 0.94, fit: 'moderate' },
      summer: { factor: 0.85, fit: 'moderate' },
    },
    benchmarkRatePerQuintal: { min: 1100, max: 2200 },
    harvestWindowEn: '70–130 days (multi-picking)',
    harvestWindowMr: '७०–१३० दिवस (टप्प्याटप्प्याने तोडणी)',
    yieldTipEn:
      'Mulching, staking, and Calcium Nitrate + 13:0:45 fertigation prevent blossom-end rot and boost fruit gloss.',
    yieldTipMr:
      'मल्चिंग, आधार काठ्या व कॅल्शियम नायट्रेट + १३:०:४५ मुळे फळांचे वजन व चमक वाढते.',
    catalogKeywords: ['Calcium', '19:19:19', '13:0:45', '0:52:34'],
  },
];

const STORAGE_KEY = 'mahalaxmi_yield_estimator_v1';

interface HarvestYieldEstimatorProps {
  products: Product[];
  onSelectProduct: (product: Product) => void;
  onSearchCatalog: (query: string) => void;
  onConsultYield?: (summary: string) => void;
}

export const HarvestYieldEstimator: React.FC<HarvestYieldEstimatorProps> = ({
  products,
  onSelectProduct,
  onSearchCatalog,
  onConsultYield,
}) => {
  const { language, tr } = useLanguage();

  const saved = useMemo(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }, []);

  const [cropId, setCropId] = useState<string>(() =>
    typeof saved?.cropId === 'string' && CROP_YIELD_PROFILES.some((c) => c.id === saved.cropId)
      ? saved.cropId
      : 'wheat'
  );
  const [plotInput, setPlotInput] = useState<string>(() =>
    typeof saved?.plotInput === 'string' ? saved.plotInput : '2'
  );
  const [unit, setUnit] = useState<LandUnit>(() =>
    saved?.unit === 'guntha' || saved?.unit === 'hectare' ? saved.unit : 'acre'
  );
  const [season, setSeason] = useState<CropSeason>(() =>
    saved?.season === 'kharif' || saved?.season === 'rabi' || saved?.season === 'summer'
      ? saved.season
      : detectCurrentSeason()
  );
  const [management, setManagement] = useState<ManagementMode>(() =>
    saved?.management === 'rainfed' || saved?.management === 'drip'
      ? saved.management
      : 'protective'
  );

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ cropId, plotInput, unit, season, management })
      );
    } catch {
      // Ignore storage errors
    }
  }, [cropId, plotInput, unit, season, management]);

  const crop = useMemo(
    () => CROP_YIELD_PROFILES.find((c) => c.id === cropId) || CROP_YIELD_PROFILES[0],
    [cropId]
  );

  const parsedPlot = Number(plotInput);
  const validPlot = Number.isFinite(parsedPlot) && parsedPlot > 0 ? Math.min(parsedPlot, 1000) : 0;
  const acres = validPlot * UNIT_TO_ACRE[unit];

  const seasonMeta = crop.seasonFactors[season];
  const combinedFactor = seasonMeta.factor * MANAGEMENT_MULTIPLIER[management];

  const estimate = useMemo(() => {
    const lowQ = crop.baseQuintalPerAcre.low * acres * combinedFactor;
    const expectedQ = crop.baseQuintalPerAcre.expected * acres * combinedFactor;
    const highQ = crop.baseQuintalPerAcre.high * acres * combinedFactor;

    const minRev = Math.round(lowQ * crop.benchmarkRatePerQuintal.min);
    const maxRev = Math.round(highQ * crop.benchmarkRatePerQuintal.max);

    return {
      lowQuintals: Math.round(lowQ * 10) / 10,
      expectedQuintals: Math.round(expectedQ * 10) / 10,
      highQuintals: Math.round(highQ * 10) / 10,
      lowTonnes: Math.round((lowQ / 10) * 100) / 100,
      expectedTonnes: Math.round((expectedQ / 10) * 100) / 100,
      highTonnes: Math.round((highQ / 10) * 100) / 100,
      perAcreExpectedQ: Math.round(crop.baseQuintalPerAcre.expected * combinedFactor * 10) / 10,
      perAcreExpectedT: Math.round((crop.baseQuintalPerAcre.expected * combinedFactor / 10) * 10) / 10,
      minRev,
      maxRev,
    };
  }, [crop, acres, combinedFactor]);

  const matchedProducts = useMemo(() => {
    const lowerKeywords = crop.catalogKeywords.map((k) => k.toLowerCase());
    return products
      .filter((p) => {
        const hay = `${p.name} ${p.brand} ${p.details} ${p.description}`.toLowerCase();
        return lowerKeywords.some((kw) => hay.includes(kw));
      })
      .slice(0, 3);
  }, [products, crop.catalogKeywords]);

  const unitLabel = (u: LandUnit) => {
    if (u === 'acre') return tr('Acres', 'एकर');
    if (u === 'guntha') return tr('Guntha', 'गुंठे');
    return tr('Hectares', 'हेक्टर');
  };

  const seasonLabel = (s: CropSeason) => {
    if (s === 'kharif') return tr('Kharif (Monsoon)', 'खरीप (पावसाळा)');
    if (s === 'rabi') return tr('Rabi (Winter)', 'रब्बी (हिवाळा)');
    return tr('Summer (Zaid)', 'उन्हाळी');
  };

  const fitNotice = useMemo(() => {
    if (seasonMeta.fit === 'optimal') {
      return {
        color: 'text-[#1B5E3A] dark:text-[#4ADE80]',
        text: tr('Optimal Seasonal Window', 'सर्वोत्तम हंगाम कालावधी'),
      };
    }
    if (seasonMeta.fit === 'moderate') {
      return {
        color: 'text-[#B45309] dark:text-[#FBBF24]',
        text: tr('Moderate Seasonal Fit (Requires Careful Moisture)', 'मध्यम हंगाम (पाण्याचे योग्य नियोजन आवश्यक)'),
      };
    }
    return {
      color: 'text-[#B91C1C] dark:text-[#F87171]',
      text: tr('Off-Season Warning — Lower Yield Potential', 'बिगर-हंगामी इशारा — उत्पादनात घट होऊ शकते'),
    };
  }, [seasonMeta.fit, tr]);

  const handleReset = () => {
    setCropId('wheat');
    setPlotInput('2');
    setUnit('acre');
    setSeason(detectCurrentSeason());
    setManagement('protective');
  };

  return (
    <section
      aria-label={tr('Seasonal Harvest Yield Estimator', 'हंगामानुसार संभाव्य पीक उत्पादन अंदाज')}
      className="rounded-xl border border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] overflow-hidden"
    >
      {/* Header */}
      <div className="bg-[#FBFBF9] dark:bg-[#18221C] border-b border-[#E4E6E0] dark:border-[#243329] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#525E55] dark:text-[#A5B5AA]">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#1B5E3A] dark:text-[#4ADE80]">
              <Scale className="w-4 h-4 shrink-0" />
              {tr('Harvest Yield Estimator', 'पीक उत्पादन अंदाज यंत्र')}
            </span>
            <span aria-hidden="true">·</span>
            <span>{tr('Seasonal & Management Benchmarks', 'हंगाम व व्यवस्थापन मानके')}</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-[#18201B] dark:text-[#F1F5F2]">
            {tr(
              'Estimate Potential Harvest Yield by Plot & Season',
              'क्षेत्र व हंगामानुसार संभाव्य पीक उत्पादनाचा अंदाज घ्या'
            )}
          </h2>
          <p className="text-xs sm:text-sm text-[#525E55] dark:text-[#A5B5AA]">
            {tr(
              'Enter your plot size, crop, planting season, and irrigation method to project conservative, expected, and top harvest tonnage.',
              'जमिनीचे क्षेत्रफळ, पीक, हंगाम आणि सिंचन पद्धत निवडून अंदाजित उत्पादन (क्विंटल व टनात) पहा.'
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={handleReset}
          className="min-h-[40px] self-start sm:self-center inline-flex items-center gap-1.5 rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#131B16] px-3.5 py-2 text-xs font-medium text-[#18201B] dark:text-[#F1F5F2] hover:border-[#1B5E3A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5 shrink-0" />
          <span>{tr('Reset', 'रीसेट करा')}</span>
        </button>
      </div>

      {/* Body Split: Inputs Left, Estimate Right */}
      <div className="p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Inputs (5 cols) */}
        <div className="lg:col-span-5 space-y-5">
          {/* Crop Type */}
          <div className="space-y-1.5">
            <label
              htmlFor="yield-crop-select"
              className="block text-xs font-semibold text-[#18201B] dark:text-[#F1F5F2]"
            >
              {tr('1. Select Crop Type', '१. पीक निवडा')}
            </label>
            <select
              id="yield-crop-select"
              value={cropId}
              onChange={(e) => setCropId(e.target.value)}
              className="w-full min-h-[44px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#18221C] px-3.5 text-sm text-[#18201B] dark:text-[#F1F5F2] focus:outline-none focus:border-[#1B5E3A]"
            >
              {CROP_YIELD_PROFILES.map((item) => (
                <option key={item.id} value={item.id}>
                  {language === 'mr' ? item.nameMr : item.nameEn}
                </option>
              ))}
            </select>
          </div>

          {/* Plot Size + Unit */}
          <div className="space-y-1.5">
            <label
              htmlFor="yield-plot-input"
              className="block text-xs font-semibold text-[#18201B] dark:text-[#F1F5F2]"
            >
              {tr('2. Plot Size & Unit', '२. जमिनीचे क्षेत्रफळ')}
            </label>
            <div className="flex gap-2">
              <input
                id="yield-plot-input"
                type="number"
                min="0.1"
                max="1000"
                step="0.1"
                value={plotInput}
                onChange={(e) => setPlotInput(e.target.value)}
                className="flex-1 min-h-[44px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#18221C] px-3.5 text-sm font-mono tabular-nums text-[#18201B] dark:text-[#F1F5F2] focus:outline-none focus:border-[#1B5E3A]"
              />
              <select
                aria-label={tr('Land Unit', 'जमिनीचे एकक')}
                value={unit}
                onChange={(e) => setUnit(e.target.value as LandUnit)}
                className="min-h-[44px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#18221C] px-3 text-sm text-[#18201B] dark:text-[#F1F5F2] focus:outline-none focus:border-[#1B5E3A]"
              >
                <option value="acre">{unitLabel('acre')}</option>
                <option value="guntha">{unitLabel('guntha')}</option>
                <option value="hectare">{unitLabel('hectare')}</option>
              </select>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              {[
                { label: tr('20 Guntha', '२० गुंठे'), v: '20', u: 'guntha' as LandUnit },
                { label: tr('1 Acre', '१ एकर'), v: '1', u: 'acre' as LandUnit },
                { label: tr('2.5 Acres', '२.५ एकर'), v: '2.5', u: 'acre' as LandUnit },
                { label: tr('5 Acres', '५ एकर'), v: '5', u: 'acre' as LandUnit },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setPlotInput(preset.v);
                    setUnit(preset.u);
                  }}
                  className="px-2.5 py-1 rounded border border-[#E4E6E0] dark:border-[#243329] bg-[#FBFBF9] dark:bg-[#18221C] text-[11px] font-medium text-[#525E55] dark:text-[#A5B5AA] hover:border-[#1B5E3A] hover:text-[#18201B] dark:hover:text-[#F1F5F2] transition-colors cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Season Selector */}
          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-[#18201B] dark:text-[#F1F5F2]">
              {tr('3. Planting Season', '३. लागवड / पेरणी हंगाम')}
            </span>
            <div className="grid grid-cols-3 gap-2">
              {(['kharif', 'rabi', 'summer'] as const).map((s) => {
                const active = season === s;
                return (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSeason(s)}
                    className={`min-h-[40px] px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? 'border-[#1B5E3A] bg-[#1B5E3A] text-white'
                        : 'border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#18221C] text-[#354039] dark:text-[#D5DFD8] hover:border-[#1B5E3A]/60'
                    }`}
                  >
                    {s === 'kharif'
                      ? tr('Kharif', 'खरीप')
                      : s === 'rabi'
                      ? tr('Rabi', 'रब्बी')
                      : tr('Summer', 'उन्हाळी')}
                  </button>
                );
              })}
            </div>
            <p className={`text-xs font-medium pt-0.5 ${fitNotice.color}`}>
              {fitNotice.text}
            </p>
          </div>

          {/* Irrigation & Nutrition Management */}
          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-[#18201B] dark:text-[#F1F5F2]">
              {tr('4. Water & Crop Care Level', '४. सिंचन व पीक व्यवस्थापन')}
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(
                [
                  {
                    id: 'rainfed',
                    en: 'Rainfed',
                    mr: 'कोरडवाहू',
                    noteEn: '0.82×',
                  },
                  {
                    id: 'protective',
                    en: 'Irrigated',
                    mr: 'ओलित / पाटपाणी',
                    noteEn: '1.00×',
                  },
                  {
                    id: 'drip',
                    en: 'Drip + Feed',
                    mr: 'ठिबक + विद्राव्य',
                    noteEn: '1.22×',
                  },
                ] as const
              ).map((m) => {
                const active = management === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setManagement(m.id)}
                    className={`min-h-[42px] px-3 py-1.5 rounded-lg border text-left transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                      active
                        ? 'border-[#1B5E3A] dark:border-[#4ADE80] bg-[#F4F8F4] dark:bg-[#16271D] text-[#1B5E3A] dark:text-[#4ADE80]'
                        : 'border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#18221C] text-[#354039] dark:text-[#D5DFD8]'
                    }`}
                  >
                    <span className="text-xs font-semibold truncate">
                      {language === 'mr' ? m.mr : m.en}
                    </span>
                    <span className="text-[11px] font-mono tabular-nums opacity-75 shrink-0">
                      {m.noteEn}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Estimation Panel (7 cols) */}
        <div className="lg:col-span-7 space-y-5">
          {validPlot <= 0 ? (
            <div className="rounded-xl border border-dashed border-[#D4DCD5] dark:border-[#2C3E33] p-8 text-center text-sm text-[#525E55] dark:text-[#A5B5AA]">
              {tr(
                'Enter a plot size above 0 to calculate your seasonal harvest projection.',
                'उत्पादन अंदाज पाहण्यासाठी ० पेक्षा जास्त क्षेत्रफळ भरा.'
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-[#E4E6E0] dark:border-[#243329] bg-[#FBFBF9] dark:bg-[#18221C] p-5 space-y-5">
              {/* Top Metric Summary */}
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#E4E6E0] dark:border-[#243329] pb-4">
                <div className="space-y-1">
                  <p className="text-xs text-[#525E55] dark:text-[#A5B5AA] font-mono tabular-nums">
                    {language === 'mr' ? crop.nameMr : crop.nameEn} ·{' '}
                    {validPlot} {unitLabel(unit)} ({Math.round(acres * 100) / 100}{' '}
                    {tr('acres', 'एकर')}) · {seasonLabel(season)}
                  </p>
                  <div className="flex items-baseline gap-2.5">
                    <span className="text-3xl sm:text-4xl font-bold font-mono tabular-nums text-[#1B5E3A] dark:text-[#4ADE80]">
                      {crop.unitDisplay === 'tonnes'
                        ? `${estimate.expectedTonnes} ${tr('MT', 'मे. टन')}`
                        : `${estimate.expectedQuintals} ${tr('qtl', 'क्विंटल')}`}
                    </span>
                    <span className="text-xs font-medium text-[#525E55] dark:text-[#A5B5AA]">
                      {tr('Expected Harvest', 'अपेक्षित उत्पादन')}
                    </span>
                  </div>
                </div>

                <div className="text-left sm:text-right text-xs font-mono tabular-nums text-[#354039] dark:text-[#D5DFD8] space-y-0.5">
                  <p>
                    {crop.unitDisplay === 'tonnes'
                      ? `${estimate.expectedQuintals} ${tr('Quintals total', 'एकूण क्विंटल')}`
                      : `${estimate.expectedTonnes} ${tr('Metric Tonnes', 'मेट्रिक टन')}`}
                  </p>
                  <p className="text-[#525E55] dark:text-[#A5B5AA]">
                    {tr('Rate/Acre:', 'प्रति एकर:')}{' '}
                    {crop.unitDisplay === 'tonnes'
                      ? `${estimate.perAcreExpectedT} ${tr('MT/ac', 'मे.टन/एकर')}`
                      : `${estimate.perAcreExpectedQ} ${tr('qtl/ac', 'क्विंटल/एकर')}`}
                  </p>
                </div>
              </div>

              {/* 3-Tier Range Strip + Visual Bar */}
              <div className="space-y-3">
                <div className="grid grid-cols-3 gap-3 text-center">
                  <div className="rounded-lg border border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] p-3">
                    <p className="text-[11px] text-[#525E55] dark:text-[#A5B5AA]">
                      {tr('Conservative', 'किमान अंदाज')}
                    </p>
                    <p className="text-base font-bold font-mono tabular-nums text-[#18201B] dark:text-[#F1F5F2] mt-0.5">
                      {crop.unitDisplay === 'tonnes'
                        ? `${estimate.lowTonnes} ${tr('MT', 'टन')}`
                        : `${estimate.lowQuintals} ${tr('qtl', 'क्विंटल')}`}
                    </p>
                  </div>
                  <div className="rounded-lg border border-[#1B5E3A] dark:border-[#4ADE80] bg-[#F4F8F4] dark:bg-[#16271D] p-3">
                    <p className="text-[11px] font-semibold text-[#1B5E3A] dark:text-[#4ADE80]">
                      {tr('Expected Target', 'सरासरी अपेक्षित')}
                    </p>
                    <p className="text-base font-bold font-mono tabular-nums text-[#1B5E3A] dark:text-[#4ADE80] mt-0.5">
                      {crop.unitDisplay === 'tonnes'
                        ? `${estimate.expectedTonnes} ${tr('MT', 'टन')}`
                        : `${estimate.expectedQuintals} ${tr('qtl', 'क्विंटल')}`}
                    </p>
                  </div>
                  <div className="rounded-lg border border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] p-3">
                    <p className="text-[11px] text-[#525E55] dark:text-[#A5B5AA]">
                      {tr('Optimal Potential', 'उच्चतम क्षमता')}
                    </p>
                    <p className="text-base font-bold font-mono tabular-nums text-[#18201B] dark:text-[#F1F5F2] mt-0.5">
                      {crop.unitDisplay === 'tonnes'
                        ? `${estimate.highTonnes} ${tr('MT', 'टन')}`
                        : `${estimate.highQuintals} ${tr('qtl', 'क्विंटल')}`}
                    </p>
                  </div>
                </div>

                {/* Proportional Visual Range Track */}
                <div className="space-y-1">
                  <div className="h-2.5 w-full rounded-full bg-[#E4E6E0] dark:bg-[#243329] overflow-hidden flex">
                    <div
                      className="h-full bg-[#84CC16] dark:bg-[#65A30D]"
                      style={{
                        width: `${Math.round(
                          (estimate.lowQuintals / Math.max(estimate.highQuintals, 0.1)) * 100
                        )}%`,
                      }}
                    />
                    <div
                      className="h-full bg-[#1B5E3A] dark:bg-[#4ADE80]"
                      style={{
                        width: `${Math.max(
                          0,
                          Math.round(
                            ((estimate.expectedQuintals - estimate.lowQuintals) /
                              Math.max(estimate.highQuintals, 0.1)) *
                              100
                          )
                        )}%`,
                      }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[#525E55] dark:text-[#A5B5AA]">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3 h-3 shrink-0" />
                      {tr('Harvest Window:', 'काढणी काळ:')}{' '}
                      {language === 'mr' ? crop.harvestWindowMr : crop.harvestWindowEn}
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                      <BarChart3 className="w-3 h-3 shrink-0" />
                      {tr('Est. Gross Value:', 'अंदाजे मूल्य:')}{' '}
                      {formatINR(estimate.minRev)} – {formatINR(estimate.maxRev)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Yield Boosting Tip */}
              <div className="rounded-lg border border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] p-3.5 flex items-start gap-2.5 text-xs leading-relaxed">
                <Droplets className="w-4 h-4 text-[#1B5E3A] dark:text-[#4ADE80] shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-[#18201B] dark:text-[#F1F5F2]">
                    {tr('Seasonal Yield Driver:', 'उत्पादन वाढीचा सल्ला:')}{' '}
                  </span>
                  <span className="text-[#354039] dark:text-[#D5DFD8]">
                    {language === 'mr' ? crop.yieldTipMr : crop.yieldTipEn}
                  </span>
                </div>
              </div>

              {/* Matching Store Inputs */}
              {matchedProducts.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-[#18201B] dark:text-[#F1F5F2]">
                    {tr('Recommended Inputs at Mahalaxmi Agro', 'उत्पादन वाढीसाठी उपलब्ध निविष्ठा')}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {matchedProducts.map((prod) => (
                      <button
                        key={prod.id}
                        type="button"
                        onClick={() => onSelectProduct(prod)}
                        className="text-left rounded-lg border border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] px-3 py-2 hover:border-[#1B5E3A] transition-colors cursor-pointer"
                      >
                        <p className="text-xs font-semibold text-[#18201B] dark:text-[#F1F5F2] line-clamp-1">
                          {prod.name}
                        </p>
                        <p className="text-[11px] font-mono tabular-nums text-[#1B5E3A] dark:text-[#4ADE80] mt-0.5">
                          {formatINR(prod.price)} / {prod.unit}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Actions */}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => onSearchCatalog(crop.catalogKeywords[0] || crop.nameEn)}
                  className="min-h-[42px] inline-flex items-center gap-2 rounded-lg bg-[#1B5E3A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#154A2E] transition-colors cursor-pointer"
                >
                  <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                  <span>{tr('Browse Yield Inputs', 'खते व टॉनिक पहा')}</span>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                </button>
                {onConsultYield && (
                  <button
                    type="button"
                    onClick={() =>
                      onConsultYield(
                        `Harvest Yield Plan (${validPlot} ${unitLabel(unit)} · ${crop.nameEn} · ${season.toUpperCase()}): Targeting ${
                          crop.unitDisplay === 'tonnes'
                            ? `${estimate.expectedTonnes} MT`
                            : `${estimate.expectedQuintals} qtl`
                        } — need stage-wise nutrition plan.`
                      )
                    }
                    className="min-h-[42px] inline-flex items-center gap-2 rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#131B16] px-4 py-2 text-xs font-semibold text-[#18201B] dark:text-[#F1F5F2] hover:border-[#1B5E3A] transition-colors cursor-pointer"
                  >
                    <MessageSquare className="w-3.5 h-3.5 text-[#1B5E3A] dark:text-[#4ADE80] shrink-0" />
                    <span>{tr('Consult Agronomist for Target Yield', 'तज्ज्ञांकडून नियोजन घ्या')}</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};

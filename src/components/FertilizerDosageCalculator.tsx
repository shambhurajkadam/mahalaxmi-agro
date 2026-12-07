import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Calculator,
  FlaskConical,
  Info,
  MessageSquare,
  RotateCcw,
  Sprout,
} from 'lucide-react';
import type { Product } from '../types';
import { useLanguage } from '../contexts/LanguageContext';
import { formatINR, formatStockLabel } from '../utils/api';

type LandUnit = 'acre' | 'hectare' | 'guntha';
type FertilizerBlend = 'dap_urea_mop' | 'ssp_urea_mop' | 'complex_10_26_26';
type SoilFertility = 'low' | 'medium' | 'high';

interface CropNpkProfile {
  id: string;
  name: string;
  seasonHint: string;
  /** Standard recommended elemental NPK in kg per Acre (N : P2O5 : K2O) */
  npkPerAcre: {
    n: number;
    p: number;
    k: number;
  };
  micronutrientNote: string;
  splitGuide: {
    basal: string;
    firstTopDress: string;
    secondTopDress: string;
  };
  catalogKeywords: string[];
}

const CROP_NPK_PROFILES: CropNpkProfile[] = [
  {
    id: 'soybean',
    name: 'Soybean',
    seasonHint: 'Kharif Oilseed · Basal + Nodulation Focus',
    npkPerAcre: { n: 20, p: 30, k: 12 },
    micronutrientNote: 'Add Sulphur (10 kg/acre) & Zinc Sulphate (5 kg/acre) if using DAP.',
    splitGuide: {
      basal: '100% N, P & K at sowing along with Rhizobium + PSB seed treatment.',
      firstTopDress: 'Foliar 19:19:19 (5 g/L) at 30 DAS if branching looks slow.',
      secondTopDress: 'Foliar 0:52:34 (5 g/L) + Boron at flowering for pod setting.',
    },
    catalogKeywords: ['DAP', 'Sulphur', '19:19:19', '0:52:34', 'Zinc'],
  },
  {
    id: 'sugarcane',
    name: 'Sugarcane',
    seasonHint: 'Suru / Adsali · High-Biomass Split Schedule',
    npkPerAcre: { n: 100, p: 45, k: 45 },
    micronutrientNote: 'Apply Zinc Sulphate (10 kg/acre) + Ferrous Sulphate (10 kg/acre) with FYM.',
    splitGuide: {
      basal: '10% N + 50% P + 50% K in furrows at planting.',
      firstTopDress: '40% N at 6–8 weeks (tillering) + 50% P & 50% K at big earthing-up.',
      secondTopDress: 'Remaining 50% N split between 12–16 weeks; stop N after 220 DAP.',
    },
    catalogKeywords: ['Urea', 'DAP', 'Potash', '10:26:26', '19:19:19'],
  },
  {
    id: 'turmeric',
    name: 'Turmeric',
    seasonHint: 'Raised-Bed Rhizome Crop · High Potash Demand',
    npkPerAcre: { n: 80, p: 40, k: 48 },
    micronutrientNote: 'Supplement Magnesium Sulphate (10 kg/acre) + Chelated Fe/Zn on calcareous beds.',
    splitGuide: {
      basal: '100% P + 50% K + FYM & Neem cake during bed preparation.',
      firstTopDress: '50% N at 45 DAP after weeding & gentle earthing-up.',
      secondTopDress: 'Remaining 50% N + 50% K at 90 DAP during rhizome initiation.',
    },
    catalogKeywords: ['10:26:26', 'DAP', 'Potash', '0:0:50', 'Magnesium'],
  },
  {
    id: 'maize',
    name: 'Maize',
    seasonHint: 'Kharif / Rabi Hybrid · Knee-High & Tassel Peaks',
    npkPerAcre: { n: 48, p: 24, k: 16 },
    micronutrientNote: 'Basal Zinc Sulphate (10 kg/acre) prevents white-bud zinc striping.',
    splitGuide: {
      basal: '33% N + 100% P + 100% K placed 5 cm beside seed row at sowing.',
      firstTopDress: '33% N at 25–30 DAS (knee-high stage) after weeding.',
      secondTopDress: 'Remaining 34% N just before tasseling (45–50 DAS).',
    },
    catalogKeywords: ['Urea', 'DAP', 'Zinc', '19:19:19', 'Potash'],
  },
  {
    id: 'onion',
    name: 'Onion',
    seasonHint: 'Kharif / Rangda / Rabi · Sulphur-Loving Bulb Crop',
    npkPerAcre: { n: 40, p: 20, k: 40 },
    micronutrientNote: 'Use SSP or add Elemental Sulphur (15 kg/acre) for pungency & storage life.',
    splitGuide: {
      basal: '50% N + 100% P + 50% K before transplanting seedlings.',
      firstTopDress: '25% N at 30 DAT during vegetative leaf flush.',
      secondTopDress: '25% N + 50% K at 45–50 DAT; zero N after 55 DAT.',
    },
    catalogKeywords: ['10:26:26', 'Sulphur', 'Potash', '0:52:34', '0:0:50'],
  },
  {
    id: 'grapes',
    name: 'Grapes',
    seasonHint: 'Fruit Pruning Cycle · Drip Fertigation Recommended',
    npkPerAcre: { n: 120, p: 60, k: 120 },
    micronutrientNote: 'Balance Calcium Nitrate, Magnesium, and Boron across flowering & berry set.',
    splitGuide: {
      basal: '30% N + 60% P + 25% K from bud break to pre-bloom (0–35 DAP).',
      firstTopDress: '40% N + 40% P + 35% K across berry set & 6–10 mm sizing.',
      secondTopDress: '30% N (early) + 40% K (0:0:50) through veraison for Brix & firmness.',
    },
    catalogKeywords: ['12:61:0', '0:52:34', '0:0:50', '13:0:45', 'Calcium'],
  },
  {
    id: 'cotton',
    name: 'Cotton',
    seasonHint: 'Irrigated Bt · Square & Boll Retention Focus',
    npkPerAcre: { n: 48, p: 24, k: 24 },
    micronutrientNote: 'Spray Magnesium Sulphate (10 g/L) at squaring to avoid leaf reddening.',
    splitGuide: {
      basal: '25% N + 100% P + 50% K at sowing.',
      firstTopDress: '35% N + 50% K at 35–40 DAS (square initiation).',
      secondTopDress: 'Remaining 40% N at 65–70 DAS (peak flowering).',
    },
    catalogKeywords: ['10:26:26', 'Urea', 'DAP', 'Magnesium', 'Potash'],
  },
  {
    id: 'wheat',
    name: 'Wheat',
    seasonHint: 'Rabi Irrigated · CRI Stage Critical',
    npkPerAcre: { n: 48, p: 24, k: 16 },
    micronutrientNote: 'Add Zinc Sulphate (8–10 kg/acre) in light or repeatedly cropped soils.',
    splitGuide: {
      basal: '50% N + 100% P + 100% K drilled below seed at sowing.',
      firstTopDress: '25% N just before first irrigation at 21 DAS (CRI stage).',
      secondTopDress: 'Remaining 25% N at 40–45 DAS (late tillering irrigation).',
    },
    catalogKeywords: ['DAP', 'Urea', 'Zinc', '19:19:19', '0:52:34'],
  },
  {
    id: 'groundnut',
    name: 'Groundnut',
    seasonHint: 'Pod Pegging · Calcium + Sulphur Essential',
    npkPerAcre: { n: 10, p: 20, k: 12 },
    micronutrientNote: 'Prefer SSP (provides 11% S & 21% Ca) + Gypsum (200 kg/acre) at pegging.',
    splitGuide: {
      basal: '100% N, P & K mixed into soil at sowing.',
      firstTopDress: 'Gypsum application at flowering/pegging (35–40 DAS) for filled pods.',
      secondTopDress: 'Foliar 0:52:34 + Boron at pod development if needed.',
    },
    catalogKeywords: ['Sulphur', 'Boron', 'DAP', '0:52:34', 'Potash'],
  },
  {
    id: 'paddy',
    name: 'Paddy (Rice)',
    seasonHint: 'Transplanted Kharif · Active Tillering & Panicle Initiation',
    npkPerAcre: { n: 40, p: 20, k: 20 },
    micronutrientNote: 'Apply Zinc Sulphate (10 kg/acre) in puddle before transplanting to prevent Khaira.',
    splitGuide: {
      basal: '50% N + 100% P + 50% K incorporated in last puddling.',
      firstTopDress: '25% N at 21–25 DAT (active tillering) after draining excess standing water.',
      secondTopDress: '25% N + 50% K at 45–50 DAT (panicle initiation).',
    },
    catalogKeywords: ['Urea', 'DAP', 'Zinc', 'Potash', '10:26:26'],
  },
];

interface FertilizerLineItem {
  id: string;
  name: string;
  grade: string;
  kg: number;
  bagWeightKg: 45 | 50;
  bags: number;
  role: string;
}

const STORAGE_KEY = 'mahalaxmi_fertilizer_calc_v1';

const UNIT_TO_ACRE: Record<LandUnit, number> = {
  acre: 1,
  hectare: 2.47105,
  guntha: 0.025, // 1 Acre = 40 Guntha
};

const UNIT_LABELS: Record<LandUnit, string> = {
  acre: 'Acres',
  hectare: 'Hectares',
  guntha: 'Guntha',
};

const FERTILITY_MULTIPLIER: Record<SoilFertility, number> = {
  low: 1.25,
  medium: 1.0,
  high: 0.75,
};

function roundOne(val: number): number {
  return Math.round(val * 10) / 10;
}

interface FertilizerDosageCalculatorProps {
  products: Product[];
  onSelectProduct: (product: Product) => void;
  onSearchCatalog: (query: string) => void;
  onConsultFertilizer?: (summary: string) => void;
}

const CROP_NAME_MR: Record<string, string> = {
  soybean: 'सोयाबीन',
  sugarcane: 'ऊस',
  turmeric: 'हळद',
  maize: 'मका',
  onion: 'कांदा',
  grapes: 'द्राक्षे',
  cotton: 'कापूस',
  wheat: 'गहू',
  groundnut: 'भुईमूग',
  paddy: 'भात (तांदूळ)',
};

const UNIT_LABELS_MR: Record<LandUnit, string> = {
  acre: 'एकर',
  hectare: 'हेक्टर',
  guntha: 'गुंठे',
};

export const FertilizerDosageCalculator: React.FC<FertilizerDosageCalculatorProps> = ({
  products,
  onSelectProduct,
  onSearchCatalog,
  onConsultFertilizer,
}) => {
  const { tr, language, localizeStock } = useLanguage();
  const unitLabel = (u: LandUnit) => (language === 'mr' ? UNIT_LABELS_MR[u] : UNIT_LABELS[u]);
  const cropDisplayName = (c: CropNpkProfile) =>
    language === 'mr' ? CROP_NAME_MR[c.id] || c.name : c.name;
  const saved = useMemo(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }, []);

  const [cropId, setCropId] = useState<string>(() =>
    saved?.cropId &&
    (saved.cropId === 'all' || CROP_NPK_PROFILES.some((c) => c.id === saved.cropId))
      ? saved.cropId
      : 'sugarcane'
  );
  const [areaInput, setAreaInput] = useState<string>(() =>
    typeof saved?.areaInput === 'string' && saved.areaInput ? saved.areaInput : '2'
  );
  const [landUnit, setLandUnit] = useState<LandUnit>(() =>
    saved?.landUnit === 'hectare' || saved?.landUnit === 'guntha' ? saved.landUnit : 'acre'
  );
  const [blendMode, setBlendMode] = useState<FertilizerBlend>(() =>
    saved?.blendMode === 'ssp_urea_mop' || saved?.blendMode === 'complex_10_26_26'
      ? saved.blendMode
      : 'dap_urea_mop'
  );
  const [soilLevel, setSoilLevel] = useState<SoilFertility>(() =>
    saved?.soilLevel === 'low' || saved?.soilLevel === 'high' ? saved.soilLevel : 'medium'
  );

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ cropId, areaInput, landUnit, blendMode, soilLevel })
      );
    } catch {
      // Ignore storage errors
    }
  }, [cropId, areaInput, landUnit, blendMode, soilLevel]);

  const isAllCrops = cropId === 'all';

  const crop = useMemo(
    () => CROP_NPK_PROFILES.find((c) => c.id === cropId) || CROP_NPK_PROFILES[0],
    [cropId]
  );

  const parsedArea = useMemo(() => {
    const num = Number.parseFloat(areaInput);
    if (!Number.isFinite(num) || num <= 0) return 0;
    return Math.min(num, 5000);
  }, [areaInput]);

  const areaInAcres = useMemo(
    () => parsedArea * UNIT_TO_ACRE[landUnit],
    [parsedArea, landUnit]
  );

  const computePlanForCrop = (profile: CropNpkProfile) => {
    const factor = FERTILITY_MULTIPLIER[soilLevel];
    const targetN = roundOne(profile.npkPerAcre.n * areaInAcres * factor);
    const targetP = roundOne(profile.npkPerAcre.p * areaInAcres * factor);
    const targetK = roundOne(profile.npkPerAcre.k * areaInAcres * factor);

    const items: FertilizerLineItem[] = [];

    if (blendMode === 'dap_urea_mop') {
      const dapKg = targetP / 0.46;
      const nFromDap = dapKg * 0.18;
      const ureaKg = Math.max(0, targetN - nFromDap) / 0.46;
      const mopKg = targetK / 0.6;

      items.push({
        id: 'dap',
        name: 'DAP (Di-Ammonium Phosphate)',
        grade: '18-46-0',
        kg: roundOne(dapKg),
        bagWeightKg: 50,
        bags: roundOne(dapKg / 50),
        role: 'Supplies 100% Phosphorus + starter Nitrogen',
      });
      items.push({
        id: 'urea',
        name: 'Neem-Coated Urea',
        grade: '46-0-0',
        kg: roundOne(ureaKg),
        bagWeightKg: 45,
        bags: roundOne(ureaKg / 45),
        role: 'Completes vegetative & split Nitrogen dose',
      });
      items.push({
        id: 'mop',
        name: 'MOP (Muriate of Potash)',
        grade: '0-0-60',
        kg: roundOne(mopKg),
        bagWeightKg: 50,
        bags: roundOne(mopKg / 50),
        role: 'Supplies Potassium for grain weight & stalk strength',
      });
    } else if (blendMode === 'ssp_urea_mop') {
      const sspKg = targetP / 0.16;
      const ureaKg = targetN / 0.46;
      const mopKg = targetK / 0.6;

      items.push({
        id: 'ssp',
        name: 'SSP (Single Super Phosphate)',
        grade: '0-16-0 + 11% S',
        kg: roundOne(sspKg),
        bagWeightKg: 50,
        bags: roundOne(sspKg / 50),
        role: 'Supplies Phosphorus plus Sulphur & Calcium',
      });
      items.push({
        id: 'urea',
        name: 'Neem-Coated Urea',
        grade: '46-0-0',
        kg: roundOne(ureaKg),
        bagWeightKg: 45,
        bags: roundOne(ureaKg / 45),
        role: 'Full split Nitrogen requirement',
      });
      items.push({
        id: 'mop',
        name: 'MOP (Muriate of Potash)',
        grade: '0-0-60',
        kg: roundOne(mopKg),
        bagWeightKg: 50,
        bags: roundOne(mopKg / 50),
        role: 'Full Potassium requirement',
      });
    } else {
      const complexKg = Math.min(targetP / 0.26, targetK / 0.26);
      const pRemaining = Math.max(0, targetP - complexKg * 0.26);
      const kRemaining = Math.max(0, targetK - complexKg * 0.26);
      const extraDapKg = pRemaining > 0.1 ? pRemaining / 0.46 : 0;
      const extraMopKg = kRemaining > 0.1 ? kRemaining / 0.6 : 0;
      const nSupplied = complexKg * 0.1 + extraDapKg * 0.18;
      const ureaKg = Math.max(0, targetN - nSupplied) / 0.46;

      items.push({
        id: 'complex',
        name: 'NPK 10:26:26 Complex',
        grade: '10-26-26',
        kg: roundOne(complexKg),
        bagWeightKg: 50,
        bags: roundOne(complexKg / 50),
        role: 'Balanced basal NPK complex',
      });
      if (extraDapKg > 0.5) {
        items.push({
          id: 'extra_dap',
          name: 'DAP Top-up',
          grade: '18-46-0',
          kg: roundOne(extraDapKg),
          bagWeightKg: 50,
          bags: roundOne(extraDapKg / 50),
          role: 'Balances higher Phosphorus target',
        });
      }
      if (extraMopKg > 0.5) {
        items.push({
          id: 'extra_mop',
          name: 'MOP Top-up',
          grade: '0-0-60',
          kg: roundOne(extraMopKg),
          bagWeightKg: 50,
          bags: roundOne(extraMopKg / 50),
          role: 'Balances higher Potassium target',
        });
      }
      items.push({
        id: 'urea',
        name: 'Neem-Coated Urea',
        grade: '46-0-0',
        kg: roundOne(ureaKg),
        bagWeightKg: 45,
        bags: roundOne(ureaKg / 45),
        role: 'Top-dressing Nitrogen after basal complex',
      });
    }

    const totalFertilizerKg = roundOne(items.reduce((sum, item) => sum + item.kg, 0));

    return {
      targetN,
      targetP,
      targetK,
      items,
      totalFertilizerKg,
    };
  };

  const result = useMemo(
    () => computePlanForCrop(crop),
    [areaInAcres, blendMode, crop, soilLevel]
  );

  const allCropPlans = useMemo(
    () =>
      CROP_NPK_PROFILES.map((profile) => ({
        profile,
        plan: computePlanForCrop(profile),
      })),
    [areaInAcres, blendMode, soilLevel]
  );

  const matchedProducts = useMemo(() => {
    const kws = isAllCrops
      ? ['urea', 'dap', 'potash', '10:26:26', '19:19:19']
      : crop.catalogKeywords.map((k) => k.toLowerCase());
    const scored = products
      .map((product) => {
        const text =
          `${product.name} ${product.brand} ${product.description} ${product.details}`.toLowerCase();
        let score = 0;
        for (const kw of kws) {
          if (text.includes(kw)) score += 2;
        }
        if (
          text.includes('urea') ||
          text.includes('dap') ||
          text.includes('potash') ||
          text.includes('npk') ||
          text.includes('fertilizer')
        ) {
          score += 1;
        }
        if (product.stockStatus === 'in_stock') score += 1;
        return { product, score };
      })
      .filter((entry) => entry.score >= 2)
      .sort((a, b) => b.score - a.score);

    return scored.slice(0, 3).map((entry) => entry.product);
  }, [crop, isAllCrops, products]);

  const handleReset = () => {
    setCropId('sugarcane');
    setAreaInput('2');
    setLandUnit('acre');
    setBlendMode('dap_urea_mop');
    setSoilLevel('medium');
  };

  const handleConsultClick = () => {
    if (!onConsultFertilizer || parsedArea <= 0) return;
    if (isAllCrops) {
      const summary = `All-Crops Fertilizer Enquiry — Land: ${parsedArea} ${UNIT_LABELS[landUnit]} (${roundOne(
        areaInAcres
      )} acres), Soil Fertility: ${soilLevel.toUpperCase()}, Preferred Blend: ${blendMode.toUpperCase()}. Please suggest the optimal fertilizer stock for my seasonal crop rotation.`;
      onConsultFertilizer(summary);
      return;
    }
    const planText = result.items
      .map((item) => `${item.name}: ${item.kg} kg (~${item.bags} bags)`)
      .join(', ');
    const summary = `Fertilizer Dosage Enquiry — Crop: ${crop.name}, Land: ${parsedArea} ${UNIT_LABELS[landUnit]} (${roundOne(
      areaInAcres
    )} acres), Soil Fertility: ${soilLevel.toUpperCase()}, Target NPK: ${result.targetN}:${result.targetP}:${
      result.targetK
    } kg. Calculated Schedule: ${planText}. Please verify basal and split dosage timing.`;
    onConsultFertilizer(summary);
  };

  const quickAreaPresets =
    landUnit === 'guntha'
      ? ['10', '20', '40', '80']
      : landUnit === 'hectare'
      ? ['0.5', '1', '2', '4']
      : ['0.5', '1', '2', '5'];

  return (
    <section
      aria-label="Fertilizer Dosage Calculator"
      className="rounded-xl border border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] overflow-hidden"
    >
      {/* Header & Input Controls */}
      <div className="bg-[#FBFBF9] dark:bg-[#18221C] border-b border-[#E4E6E0] dark:border-[#243329] p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#1B5E3A] dark:text-[#4ADE80]">
              <Calculator className="w-4 h-4 shrink-0" />
              <span>{tr('Fertilizer Dosage Calculator', 'खत मात्रा कॅल्क्युलेटर')}</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#525E55] dark:text-[#A5B5AA] font-normal">
                {tr('NPK crop requirement & bag planner', 'NPK पीक गरज व गोणी नियोजन')}
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-[#18201B] dark:text-[#F1F5F2]">
              {isAllCrops
                ? tr('All Crops NPK Comparison', 'सर्व पिकांची NPK खत तुलना')
                : `${cropDisplayName(crop)} ${tr('NPK Fertilizer Plan', 'NPK खत वेळापत्रक')}`}
            </h2>
            <p className="text-xs sm:text-sm text-[#525E55] dark:text-[#A5B5AA]">
              {isAllCrops ? (
                tr(
                  `Compare recommended NPK and bag counts across all ${CROP_NPK_PROFILES.length} major crops for ${parsedArea || 0} ${unitLabel(
                    landUnit
                  )}.`,
                  `${parsedArea || 0} ${unitLabel(landUnit)} जमिनीसाठी सर्व ${CROP_NPK_PROFILES.length} पिकांची खत मात्रा व गोण्यांची तुलना पहा.`
                )
              ) : (
                <>
                  {crop.seasonHint} · {tr('Standard N:P:K', 'मानक N:P:K')}{' '}
                  <span className="font-mono tabular-nums font-medium text-[#18201B] dark:text-[#F1F5F2]">
                    {crop.npkPerAcre.n}:{crop.npkPerAcre.p}:{crop.npkPerAcre.k}{' '}
                    {tr('kg/acre', 'किलो/एकर')}
                  </span>
                </>
              )}
            </p>
          </div>

          <button
            type="button"
            onClick={handleReset}
            className="self-start lg:self-end min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#131B16] px-3.5 py-2 text-xs font-medium text-[#354039] dark:text-[#D5DFD8] hover:border-[#1B5E3A]/50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{tr('Reset', 'रीसेट')}</span>
          </button>
        </div>

        {/* Inputs Row: Crop, Land Area + Unit, Soil Fertility */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 pt-1">
          <div className="md:col-span-4">
            <label
              htmlFor="fert-crop-select"
              className="block text-[11px] font-semibold uppercase tracking-wider text-[#525E55] dark:text-[#A5B5AA] mb-1.5"
            >
              {tr('Crop Type', 'पीक प्रकार')}
            </label>
            <div className="relative">
              <Sprout className="w-4 h-4 text-[#1B5E3A] dark:text-[#4ADE80] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                id="fert-crop-select"
                value={cropId}
                onChange={(e) => setCropId(e.target.value)}
                className="w-full min-h-[44px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#0D1310] pl-9 pr-3 text-sm font-medium text-[#18201B] dark:text-[#F1F5F2] focus:outline-none focus:border-[#1B5E3A] cursor-pointer"
              >
                <option value="all">
                  {tr('All Crops (Compare NPK)', 'सर्व पिके (NPK तुलना पहा)')}
                </option>
                {CROP_NPK_PROFILES.map((profile) => (
                  <option key={profile.id} value={profile.id}>
                    {cropDisplayName(profile)} ({profile.npkPerAcre.n}:{profile.npkPerAcre.p}:
                    {profile.npkPerAcre.k} {tr('kg/acre', 'कि./एकर')})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="md:col-span-4">
            <label
              htmlFor="fert-land-area"
              className="block text-[11px] font-semibold uppercase tracking-wider text-[#525E55] dark:text-[#A5B5AA] mb-1.5"
            >
              {tr('Land Area', 'जमीन क्षेत्र')} ({unitLabel(landUnit)})
            </label>
            <div className="flex gap-2">
              <input
                id="fert-land-area"
                type="number"
                inputMode="decimal"
                min="0.05"
                max="5000"
                step="0.25"
                value={areaInput}
                onChange={(e) => setAreaInput(e.target.value)}
                placeholder={tr('e.g. 2', 'उदा. 2')}
                className="w-28 sm:w-32 min-h-[44px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#0D1310] px-3 text-sm font-mono tabular-nums font-semibold text-[#18201B] dark:text-[#F1F5F2] focus:outline-none focus:border-[#1B5E3A]"
              />
              <div
                role="group"
                aria-label={tr('Land area unit', 'जमीन क्षेत्रफळ एकक')}
                className="flex-1 inline-flex items-center gap-1 p-1 rounded-lg bg-[#EEF2ED] dark:bg-[#0D1310] border border-[#E4E6E0] dark:border-[#243329]"
              >
                {(['acre', 'hectare', 'guntha'] as LandUnit[]).map((unit) => (
                  <button
                    key={unit}
                    type="button"
                    onClick={() => setLandUnit(unit)}
                    className={`flex-1 min-h-[36px] px-2 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      landUnit === unit
                        ? 'bg-white dark:bg-[#1B5E3A] text-[#18201B] dark:text-white shadow-sm'
                        : 'text-[#525E55] dark:text-[#A5B5AA] hover:text-[#18201B] dark:hover:text-[#F1F5F2]'
                    }`}
                  >
                    {unitLabel(unit)}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="md:col-span-4">
            <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#525E55] dark:text-[#A5B5AA] mb-1.5">
              {tr('Soil Fertility Status', 'जमिनीची सुपीकता')}
            </span>
            <div
              role="group"
              aria-label={tr('Soil fertility level', 'जमीन सुपीकता पातळी')}
              className="inline-flex w-full items-center gap-1 p-1 rounded-lg bg-[#EEF2ED] dark:bg-[#0D1310] border border-[#E4E6E0] dark:border-[#243329]"
            >
              {(
                [
                  { id: 'low', label: tr('Low (+25%)', 'कमी (+25%)') },
                  { id: 'medium', label: tr('Medium (Std)', 'मध्यम (मानक)') },
                  { id: 'high', label: tr('High (-25%)', 'जास्त (-25%)') },
                ] as { id: SoilFertility; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSoilLevel(opt.id)}
                  className={`flex-1 min-h-[36px] px-2 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    soilLevel === opt.id
                      ? 'bg-white dark:bg-[#1B5E3A] text-[#18201B] dark:text-white shadow-sm'
                      : 'text-[#525E55] dark:text-[#A5B5AA] hover:text-[#18201B] dark:hover:text-[#F1F5F2]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Quick Area Presets + Fertilizer Blend Selector */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-2 border-t border-[#E4E6E0] dark:border-[#243329]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-[#525E55] dark:text-[#A5B5AA] mr-1">
              {tr('Quick area:', 'त्वरित क्षेत्र:')}
            </span>
            {quickAreaPresets.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setAreaInput(preset)}
                className={`min-h-[34px] px-2.5 py-1 rounded-md text-xs font-mono tabular-nums font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  areaInput === preset
                    ? 'border-[#1B5E3A] bg-[#1B5E3A] text-white'
                    : 'border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#131B16] text-[#354039] dark:text-[#D5DFD8] hover:border-[#1B5E3A]/50'
                }`}
              >
                {preset} {unitLabel(landUnit)}
              </button>
            ))}
            {parsedArea > 0 && landUnit !== 'acre' && (
              <span className="text-xs font-mono tabular-nums text-[#525E55] dark:text-[#A5B5AA] ml-1.5">
                = {roundOne(areaInAcres)} {tr('Acres', 'एकर')}
              </span>
            )}
          </div>

          <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#EEF2ED] dark:bg-[#0D1310] border border-[#E4E6E0] dark:border-[#243329] self-start md:self-auto">
            {(
              [
                { id: 'dap_urea_mop', label: 'DAP + Urea + MOP' },
                { id: 'ssp_urea_mop', label: 'SSP + Urea + MOP' },
                { id: 'complex_10_26_26', label: '10:26:26 + Urea' },
              ] as { id: FertilizerBlend; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setBlendMode(opt.id)}
                className={`min-h-[34px] px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  blendMode === opt.id
                    ? 'bg-white dark:bg-[#1B5E3A] text-[#18201B] dark:text-white shadow-sm'
                    : 'text-[#525E55] dark:text-[#A5B5AA] hover:text-[#18201B] dark:hover:text-[#F1F5F2]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Calculation Output Body */}
      <div className="p-5 sm:p-6 space-y-6">
        {parsedArea <= 0 ? (
          <div className="rounded-lg border border-[#E7C89C] dark:border-[#6B4A23] bg-[#FDF8F3] dark:bg-[#231B12] p-4 text-sm text-[#92400E] dark:text-[#FCD34D] flex items-center gap-2.5">
            <Info className="w-4 h-4 shrink-0" />
            <span>
              {tr(
                'Enter a valid positive land area above to calculate your crop NPK and fertilizer bag quantities.',
                'खतांची मात्रा व गोण्या मोजण्यासाठी वरील रकान्यात अचूक जमीन क्षेत्र टाका.'
              )}
            </span>
          </div>
        ) : isAllCrops ? (
          <>
            <div className="overflow-x-auto rounded-lg border border-[#E4E6E0] dark:border-[#243329]">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="bg-[#FBFBF9] dark:bg-[#18221C] border-b border-[#E4E6E0] dark:border-[#243329] text-[11px] uppercase tracking-wider text-[#525E55] dark:text-[#A5B5AA]">
                    <th className="py-3 px-4">{tr('Crop', 'पीक')}</th>
                    <th className="py-3 px-3 text-right">{tr('N:P:K (kg)', 'नत्र:स्फुरद:पालाश')}</th>
                    <th className="py-3 px-3">{tr('Fertilizer Breakdown', 'खत विभागणी')}</th>
                    <th className="py-3 px-3 text-right">{tr('Total Wt', 'एकूण')}</th>
                    <th className="py-3 px-4 text-right">{tr('Split Plan', 'वेळापत्रक')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E6E0] dark:divide-[#243329]">
                  {allCropPlans.map(({ profile, plan }) => (
                    <tr
                      key={profile.id}
                      className="hover:bg-[#FBFBF9] dark:hover:bg-[#18221C] transition-colors"
                    >
                      <td className="py-3 px-4">
                        <p className="font-bold text-[#18201B] dark:text-[#F1F5F2]">
                          {cropDisplayName(profile)}
                        </p>
                        <p className="text-[11px] text-[#525E55] dark:text-[#A5B5AA]">
                          {profile.npkPerAcre.n}:{profile.npkPerAcre.p}:{profile.npkPerAcre.k} / ac
                        </p>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-[#18201B] dark:text-[#F1F5F2] whitespace-nowrap">
                        {plan.targetN}:{plan.targetP}:{plan.targetK}
                      </td>
                      <td className="py-3 px-3 text-xs text-[#354039] dark:text-[#D5DFD8]">
                        {plan.items
                          .map((i) => `${i.id.replace('extra_', '').toUpperCase()}: ${i.kg}kg`)
                          .join(' · ')}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-[#1B5E3A] dark:text-[#4ADE80] whitespace-nowrap">
                        {plan.totalFertilizerKg} kg
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setCropId(profile.id)}
                          className="text-xs font-semibold text-[#1B5E3A] dark:text-[#4ADE80] hover:underline cursor-pointer"
                        >
                          {tr('Open Plan →', 'तपशील →')}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="pt-2 border-t border-[#E4E6E0] dark:border-[#243329] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-2 flex-1 min-w-0">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-semibold text-[#525E55] dark:text-[#A5B5AA]">
                    {tr(
                      'Popular Fertilizers & Nutrients in Kendra Stock',
                      'कृषी केंद्रात उपलब्ध खते व अन्नद्रव्ये'
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={() => onSearchCatalog('Fertilizer')}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#1B5E3A] dark:text-[#4ADE80] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>{tr('Browse Fertilizers', 'सर्व खते पहा')}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
                {matchedProducts.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {matchedProducts.map((product) => (
                      <button
                        key={product.id}
                        type="button"
                        onClick={() => onSelectProduct(product)}
                        className="text-left rounded-lg border border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#18221C] px-3 py-2.5 hover:border-[#1B5E3A] transition-colors cursor-pointer min-w-0"
                      >
                        <p className="text-xs font-bold text-[#18201B] dark:text-[#F1F5F2] truncate">
                          {product.name}
                        </p>
                        <div className="flex items-center justify-between gap-2 mt-1 text-[11px] text-[#525E55] dark:text-[#A5B5AA]">
                          <span className="font-mono tabular-nums font-semibold text-[#18201B] dark:text-[#F1F5F2]">
                            {formatINR(product.price)}
                          </span>
                          <span className="truncate text-[#1B5E3A] dark:text-[#4ADE80]">
                            {localizeStock(product.stockStatus) || formatStockLabel(product.stockStatus)}
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {onConsultFertilizer && (
                <button
                  type="button"
                  onClick={handleConsultClick}
                  className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg bg-[#1B5E3A] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#154A2E] transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start lg:self-end"
                >
                  <MessageSquare className="w-4 h-4 shrink-0" />
                  <span>{tr('Confirm Dosage With Agronomist', 'तज्ज्ञांकडून मात्रा तपासा')}</span>
                </button>
              )}
            </div>
          </>
        ) : (
          <>
            {/* Elemental NPK Target Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pb-5 border-b border-[#E4E6E0] dark:border-[#243329]">
              <div>
                <p className="text-xs text-[#525E55] dark:text-[#A5B5AA]">
                  {tr('Nitrogen (N) Needed', 'लागणारे नत्र (N)')}
                </p>
                <p className="mt-1 text-xl sm:text-2xl font-mono tabular-nums font-bold text-[#18201B] dark:text-[#F1F5F2]">
                  {result.targetN}{' '}
                  <span className="text-xs font-sans font-normal text-[#525E55] dark:text-[#A5B5AA]">
                    {tr('kg', 'किलो')}
                  </span>
                </p>
              </div>
              <div>
                <p className="text-xs text-[#525E55] dark:text-[#A5B5AA]">
                  {tr('Phosphorus (P₂O₅)', 'स्फुरद (P₂O₅)')}
                </p>
                <p className="mt-1 text-xl sm:text-2xl font-mono tabular-nums font-bold text-[#18201B] dark:text-[#F1F5F2]">
                  {result.targetP}{' '}
                  <span className="text-xs font-sans font-normal text-[#525E55] dark:text-[#A5B5AA]">
                    {tr('kg', 'किलो')}
                  </span>
                </p>
              </div>
              <div>
                <p className="text-xs text-[#525E55] dark:text-[#A5B5AA]">
                  {tr('Potassium (K₂O)', 'पालाश (K₂O)')}
                </p>
                <p className="mt-1 text-xl sm:text-2xl font-mono tabular-nums font-bold text-[#18201B] dark:text-[#F1F5F2]">
                  {result.targetK}{' '}
                  <span className="text-xs font-sans font-normal text-[#525E55] dark:text-[#A5B5AA]">
                    {tr('kg', 'किलो')}
                  </span>
                </p>
              </div>
              <div>
                <p className="text-xs text-[#525E55] dark:text-[#A5B5AA]">
                  {tr('Total Fertilizer Weight', 'एकूण खत वजन')}
                </p>
                <p className="mt-1 text-xl sm:text-2xl font-mono tabular-nums font-bold text-[#1B5E3A] dark:text-[#4ADE80]">
                  {result.totalFertilizerKg}{' '}
                  <span className="text-xs font-sans font-normal text-[#525E55] dark:text-[#A5B5AA]">
                    {tr('kg', 'किलो')}
                  </span>
                </p>
              </div>
            </div>

            {/* Recommended Fertilizer Quantities Grid */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm sm:text-base font-bold text-[#18201B] dark:text-[#F1F5F2] flex items-center gap-2">
                  <FlaskConical className="w-4 h-4 text-[#1B5E3A] dark:text-[#4ADE80] shrink-0" />
                  <span>
                    {tr(
                      `Recommended Quantities for ${parsedArea} ${unitLabel(landUnit)} of ${cropDisplayName(crop)}`,
                      `${parsedArea} ${unitLabel(landUnit)} ${cropDisplayName(crop)} साठी शिफारस केलेली खत मात्रा`
                    )}
                  </span>
                </h3>
                <span className="text-xs text-[#525E55] dark:text-[#A5B5AA]">
                  {tr(
                    'Standard bag weights: Urea 45 kg · DAP / SSP / MOP / Complex 50 kg',
                    'मानक गोणी वजन: युरिया ४५ किलो · DAP / SSP / MOP / मिश्र खत ५० किलो'
                  )}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {result.items.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-lg border border-[#E4E6E0] dark:border-[#243329] bg-[#FBFBF9] dark:bg-[#18221C] p-4 flex flex-col justify-between space-y-2.5"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 text-xs text-[#525E55] dark:text-[#A5B5AA]">
                        <span className="font-mono font-semibold text-[#1B5E3A] dark:text-[#4ADE80]">
                          NPK {item.grade}
                        </span>
                        <span className="font-mono tabular-nums">
                          {item.bagWeightKg} {tr('kg bag', 'कि. गोणी')}
                        </span>
                      </div>
                      <h4 className="mt-1 text-sm font-bold text-[#18201B] dark:text-[#F1F5F2]">
                        {item.name}
                      </h4>
                      <p className="mt-1 text-xs text-[#525E55] dark:text-[#A5B5AA]">
                        {item.role}
                      </p>
                    </div>

                    <div className="pt-2.5 border-t border-[#E4E6E0] dark:border-[#243329] flex items-baseline justify-between">
                      <span className="text-lg font-mono tabular-nums font-bold text-[#18201B] dark:text-[#F1F5F2]">
                        {item.kg} {tr('kg', 'किलो')}
                      </span>
                      <span className="text-xs font-mono tabular-nums font-semibold text-[#1B5E3A] dark:text-[#4ADE80]">
                        ~{item.bags}{' '}
                        {tr(item.bags === 1 ? 'bag' : 'bags', 'गोण्या')}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Split Application & Micronutrient Guidance */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-2">
              <div className="lg:col-span-8 rounded-lg border border-[#E4E6E0] dark:border-[#243329] bg-[#FBFBF9] dark:bg-[#18221C] p-4 space-y-2.5">
                <p className="text-xs font-bold text-[#18201B] dark:text-[#F1F5F2]">
                  {tr(
                    `Recommended Application Split for ${cropDisplayName(crop)}`,
                    `${cropDisplayName(crop)} साठी खत देण्याचे टप्पे`
                  )}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs text-[#354039] dark:text-[#D5DFD8]">
                  <div>
                    <p className="font-semibold text-[#1B5E3A] dark:text-[#4ADE80]">
                      {tr('1. Basal Dose', '१. लागवड / पेरणी डोस')}
                    </p>
                    <p className="mt-0.5 leading-relaxed">{crop.splitGuide.basal}</p>
                  </div>
                  <div>
                    <p className="font-semibold text-[#1B5E3A] dark:text-[#4ADE80]">
                      {tr('2. First Top-Dress', '२. पहिला वरखत हप्ता')}
                    </p>
                    <p className="mt-0.5 leading-relaxed">{crop.splitGuide.firstTopDress}</p>
                  </div>
                  <div>
                    <p className="font-semibold text-[#1B5E3A] dark:text-[#4ADE80]">
                      {tr('3. Final Stage', '३. शेवटचा हप्ता')}
                    </p>
                    <p className="mt-0.5 leading-relaxed">{crop.splitGuide.secondTopDress}</p>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-4 rounded-lg border border-[#E4E6E0] dark:border-[#5C3D1E] bg-[#FDF8F3] dark:bg-[#231B12] p-4 flex flex-col justify-between space-y-2">
                <div>
                  <p className="text-xs font-bold text-[#92400E] dark:text-[#FBBF24]">
                    {tr('Micronutrient Tip', 'सूक्ष्म अन्नद्रव्य सल्ला')}
                  </p>
                  <p className="mt-1 text-xs text-[#354039] dark:text-[#E5D3BD] leading-relaxed">
                    {crop.micronutrientNote}
                  </p>
                </div>
                <p className="text-[11px] text-[#525E55] dark:text-[#A5B5AA]">
                  {tr(
                    'Adjust final dose with a soil test report where available.',
                    'शक्य असल्यास माती परीक्षण अहवालानुसार अंतिम मात्रेत बदल करा.'
                  )}
                </p>
              </div>
            </div>

            {/* Matching Kendra Products & Agronomist CTA */}
            <div className="pt-4 border-t border-[#E4E6E0] dark:border-[#243329] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-2 flex-1 min-w-0">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-semibold text-[#525E55] dark:text-[#A5B5AA]">
                    {tr(
                      'Available Fertilizers & Nutrients in Kendra Catalog',
                      'कृषी केंद्रात उपलब्ध खते व अन्नद्रव्ये'
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={() => onSearchCatalog(crop.catalogKeywords[0] || 'Fertilizer')}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#1B5E3A] dark:text-[#4ADE80] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>{tr('Browse Fertilizers', 'सर्व खते पहा')}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {matchedProducts.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {matchedProducts.map((product) => (
                      <button
                        key={product.id}
                        type="button"
                        onClick={() => onSelectProduct(product)}
                        className="text-left rounded-lg border border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#18221C] px-3 py-2.5 hover:border-[#1B5E3A] transition-colors cursor-pointer min-w-0"
                      >
                        <p className="text-xs font-bold text-[#18201B] dark:text-[#F1F5F2] truncate">
                          {product.name}
                        </p>
                        <div className="flex items-center justify-between gap-2 mt-1 text-[11px] text-[#525E55] dark:text-[#A5B5AA]">
                          <span className="font-mono tabular-nums font-semibold text-[#18201B] dark:text-[#F1F5F2]">
                            {formatINR(product.price)}
                          </span>
                          <span className="truncate text-[#1B5E3A] dark:text-[#4ADE80]">
                            {localizeStock(product.stockStatus) ||
                              formatStockLabel(product.stockStatus)}
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {onConsultFertilizer && (
                <button
                  type="button"
                  onClick={handleConsultClick}
                  className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg bg-[#1B5E3A] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#154A2E] transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start lg:self-end"
                >
                  <MessageSquare className="w-4 h-4 shrink-0" />
                  <span>
                    {tr('Confirm Dosage With Agronomist', 'तज्ज्ञांकडून मात्रा तपासा')}
                  </span>
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </section>
  );
};

import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Bug,
  Calendar,
  CheckCircle2,
  Droplets,
  FlaskConical,
  MessageSquare,
  RotateCcw,
  Sprout,
} from 'lucide-react';
import type { Product } from '../types';
import { useLanguage } from '../contexts/LanguageContext';
import { formatINR, formatStockLabel } from '../utils/api';

interface GrowthStageDetail {
  id: string;
  title: string;
  startDay: number;
  endDay: number;
  summary: string;
  fertilizerAdvice: string;
  pestWatch: string;
  irrigationAdvice: string;
  catalogKeywords: string[];
}

interface CropGrowthProfile {
  id: string;
  name: string;
  varietyHint: string;
  dateLabel: string;
  maturityMinDays: number;
  maturityMaxDays: number;
  stages: GrowthStageDetail[];
}

const CROP_PROFILES: CropGrowthProfile[] = [
  {
    id: 'soybean',
    name: 'Soybean',
    varietyHint: 'JS 335 / KDS 726 (Phule Sangam)',
    dateLabel: 'Sowing Date',
    maturityMinDays: 95,
    maturityMaxDays: 110,
    stages: [
      {
        id: 'emergence',
        title: 'Emergence & Seedling',
        startDay: 0,
        endDay: 20,
        summary: 'Ensure uniform plant stand and protect tender cotyledons from early stem fly.',
        fertilizerAdvice:
          'Apply basal NPK 12:32:16 or DAP + Sulphur 10 kg/acre if missed at sowing; seed treatment with Rhizobium & PSB boosts nodulation.',
        pestWatch:
          'Scout for Stem Fly and early Leaf Miner; use yellow sticky traps and preventive Neem oil 1500 ppm if damage exceeds 5%.',
        irrigationAdvice:
          'Maintain light soil moisture without waterlogging. Avoid excess standing water in heavy black cotton soil.',
        catalogKeywords: ['DAP', 'Sulphur', 'Neem', 'Rhizobium', 'Humic'],
      },
      {
        id: 'vegetative',
        title: 'Vegetative Branching',
        startDay: 21,
        endDay: 45,
        summary: 'Canopy expansion and root nodule fixation build the pod-bearing framework.',
        fertilizerAdvice:
          'Foliar spray of water-soluble NPK 19:19:19 (5 g/L) + Chelated Zinc & Micronutrient mix at 30–35 DAS for vigorous branching.',
        pestWatch:
          'Inspect undersides of leaves for Spodoptera caterpillars, Semilooper, and girdle beetle; clear bund weeds promptly.',
        irrigationAdvice:
          'Perform inter-cultivation or hoeing at 25–30 DAS to aerate roots and conserve soil moisture before canopy closure.',
        catalogKeywords: ['19:19:19', 'Zinc', 'Micronutrient', 'Herbicide', 'Emamectin'],
      },
      {
        id: 'flowering',
        title: 'Flowering & Pod Initiation',
        startDay: 46,
        endDay: 75,
        summary: 'Critical moisture and boron/phosphorus phase governing flower retention and pod set.',
        fertilizerAdvice:
          'Spray NPK 0:52:34 (5 g/L) + Boron (1 g/L) at bud-to-flower initiation to reduce flower drop and improve pod setting.',
        pestWatch:
          'Monitor closely for Pod Borer, Whitefly (Yellow Mosaic vector), and Rust pustules during humid weather.',
        irrigationAdvice:
          'Provide protective irrigation immediately if a dry spell exceeds 10 days during flowering or early pod initiation.',
        catalogKeywords: ['0:52:34', 'Boron', 'Imidacloprid', 'Azoxystrobin', 'Chlorantraniliprole'],
      },
      {
        id: 'pod-fill',
        title: 'Pod Filling & Maturity',
        startDay: 76,
        endDay: 110,
        summary: 'Seed weight gain and physiological yellowing prior to clean harvesting.',
        fertilizerAdvice:
          'Apply NPK 0:0:50 (Potash, 5 g/L) at early seed-fill for bold grain weight; stop all nitrogen sprays after 80 DAS.',
        pestWatch:
          'Watch for Green Stink Bug and Anthracnose pod blight; observe pre-harvest safety interval strictly before any spray.',
        irrigationAdvice:
          'Provide one last light irrigation at grain filling if dry, then withhold water 12–15 days before harvest as pods turn yellow-brown.',
        catalogKeywords: ['0:0:50', 'Potash', 'Mancozeb', 'Fungicide'],
      },
    ],
  },
  {
    id: 'sugarcane',
    name: 'Sugarcane',
    varietyHint: 'Co 86032 / CoM 0265 (Suru & Adsali)',
    dateLabel: 'Planting Date',
    maturityMinDays: 330,
    maturityMaxDays: 365,
    stages: [
      {
        id: 'germination',
        title: 'Germination & Settling',
        startDay: 0,
        endDay: 45,
        summary: 'Bud sprouting and sett root establishment determine uniform cane population.',
        fertilizerAdvice:
          'Apply basal Phosphorus (SSP/DAP) and Potash along furrows with Humic Acid drip drench at 20 DAP for rapid root strike.',
        pestWatch:
          'Monitor for Termites, White Grub adults, and Sett Rot; ensure sett treatment with Carbendazim + Imidacloprid was completed.',
        irrigationAdvice:
          'Give light, frequent irrigations every 5–7 days in ridges or daily short drip pulses to keep buds moist without crusting.',
        catalogKeywords: ['DAP', 'Humic', 'Imidacloprid', 'Carbendazim', 'Drip'],
      },
      {
        id: 'tillering',
        title: 'Tillering & Shoot Formation',
        startDay: 46,
        endDay: 120,
        summary: 'Active tillering phase builds millable cane count; control Early Shoot Borer.',
        fertilizerAdvice:
          'Split Nitrogen (Urea + Ammonium Sulphate) + 19:19:19 fertigation along with Ferrous Sulphate & Zinc Sulphate for lush tillers.',
        pestWatch:
          'High alert for Early Shoot Borer (dead hearts) and Pyrilla; practice light earthing-up at 75–90 DAP to suppress late shoots.',
        irrigationAdvice:
          'Maintain steady root-zone moisture at 8–10 day intervals (or 2-hour drip cycles) to support synchronous tillering.',
        catalogKeywords: ['Urea', '19:19:19', 'Zinc', 'Chlorantraniliprole', 'Chlorpyrifos'],
      },
      {
        id: 'grand-growth',
        title: 'Grand Growth & Earthing-Up',
        startDay: 121,
        endDay: 240,
        summary: 'Peak internode elongation and cane weight build-up following final earthing-up.',
        fertilizerAdvice:
          'Complete final Nitrogen + Potash basal dose during big earthing-up; supplement drip with 13:0:45 and Calcium Nitrate.',
        pestWatch:
          'Scout for Woolly Aphid, Top Shoot Borer, and Pokkah Boeng fungal twisting during monsoon humidity.',
        irrigationAdvice:
          'Ensure high water availability through peak elongation; clear furrow drains before heavy monsoon rains to prevent lodging.',
        catalogKeywords: ['Potash', '13:0:45', 'Calcium', 'Azoxystrobin', 'Mancozeb'],
      },
      {
        id: 'ripening',
        title: 'Ripening & Sucrose Build',
        startDay: 241,
        endDay: 365,
        summary: 'Vegetative growth slows and sugar (Brix) accumulates across upper internodes.',
        fertilizerAdvice:
          'Stop Nitrogen completely after 210–240 DAP. Apply 0:0:50 (SOP) via drip or foliar spray to maximize sugar recovery.',
        pestWatch:
          'Watch for Rodents, Scale Insects, and Red Rot patches; detrashe lower dry leaves to improve airflow and stalk sunlight.',
        irrigationAdvice:
          'Gradually widen irrigation interval and withdraw irrigation 15–20 days prior to harvesting for higher Brix readings.',
        catalogKeywords: ['0:0:50', 'Potash', 'Sulphur', 'Tool'],
      },
    ],
  },
  {
    id: 'turmeric',
    name: 'Turmeric',
    varietyHint: 'Salem / Rajapuri (Raised Bed)',
    dateLabel: 'Planting Date',
    maturityMinDays: 240,
    maturityMaxDays: 270,
    stages: [
      {
        id: 'sprouting',
        title: 'Rhizome Sprouting',
        startDay: 0,
        endDay: 45,
        summary: 'Mother rhizome activation and uniform emergence across raised beds.',
        fertilizerAdvice:
          'Incorporate well-decomposed FYM + Trichoderma, Basal DAP/SSP, and Magnesium Sulphate at bed preparation.',
        pestWatch:
          'Inspect beds for early Rhizome Fly and Pythium damping-off in poorly drained pockets.',
        irrigationAdvice:
          'Use micro-sprinkler or inline drip for uniform, gentle wetting; never let water stagnate between beds.',
        catalogKeywords: ['DAP', 'Magnesium', 'Trichoderma', 'Drip', 'Copper'],
      },
      {
        id: 'vegetative-leaf',
        title: 'Vegetative Leaf Flush',
        startDay: 46,
        endDay: 120,
        summary: 'Pseudostem thickening and broad leaf expansion fuel future rhizome size.',
        fertilizerAdvice:
          'Fertigate with 19:19:19 + Ferrous & Zinc EDTA (to prevent interveinal yellowing in calcareous soil) plus Neem cake earthing.',
        pestWatch:
          'Scout for Shoot Borer and Leaf Blotch (Taphrina) / Colletotrichum leaf spot as monsoon rains set in.',
        irrigationAdvice:
          'Carry out weeding and gentle earthing-up at 60 and 90 DAP to keep emerging daughter rhizomes covered.',
        catalogKeywords: ['19:19:19', 'Zinc', 'Neem', 'Mancozeb', 'Azoxystrobin'],
      },
      {
        id: 'rhizome-bulking',
        title: 'Active Rhizome Bulking',
        startDay: 121,
        endDay: 200,
        summary: 'Rapid finger development and curcumin pigment accumulation underground.',
        fertilizerAdvice:
          'Shift nutrition to 12:61:0 / 0:52:34 and high-potash 0:0:50 + Micronutrients via drip every 7–10 days.',
        pestWatch:
          'Strict vigilance for Rhizome Rot (Pythium) and Scale Insect; drench Copper Oxychloride or Metalaxyl if yellowing patches appear.',
        irrigationAdvice:
          'Keep raised bed soil evenly friable; avoid cracking or saturation stress during finger expansion.',
        catalogKeywords: ['0:52:34', '0:0:50', 'Copper', 'Fungicide', 'Potash'],
      },
      {
        id: 'curing',
        title: 'Maturity & Leaf Senescence',
        startDay: 201,
        endDay: 270,
        summary: 'Foliage naturally dries down as nutrients translocate into firm, aromatic fingers.',
        fertilizerAdvice:
          'Discontinue all fertilizers 40 days before harvest so rhizome skin hardens cleanly without watery weight.',
        pestWatch:
          'Remove diseased dried clumps separately before harvest so healthy seed rhizomes remain clean for storage.',
        irrigationAdvice:
          'Stop irrigation completely 15–20 days prior to digging so soil crumbles cleanly off harvested rhizomes.',
        catalogKeywords: ['Tool', 'Harvest', 'Storage'],
      },
    ],
  },
  {
    id: 'maize',
    name: 'Maize',
    varietyHint: 'Kharif / Rabi Single-Cross Hybrid',
    dateLabel: 'Sowing Date',
    maturityMinDays: 100,
    maturityMaxDays: 115,
    stages: [
      {
        id: 'seedling',
        title: 'Seedling Establishment',
        startDay: 0,
        endDay: 22,
        summary: 'Early whorl formation (V1–V4); weed-free start is decisive for cob yield.',
        fertilizerAdvice:
          'Ensure basal NPK + Zinc Sulphate (10 kg/acre) at sowing; Zinc deficiency causes characteristic white-bud striping.',
        pestWatch:
          'High alert for Fall Armyworm (FAW) ragged windowpane feeding in the whorl; act immediately at 5% whorl damage.',
        irrigationAdvice:
          'Avoid water stagnation in the first 20 days; keep furrows open for drainage during heavy rain.',
        catalogKeywords: ['Zinc', 'DAP', 'Emamectin', 'Spinetoram', 'Chlorantraniliprole'],
      },
      {
        id: 'knee-high',
        title: 'Knee-High & Stalk Growth',
        startDay: 23,
        endDay: 52,
        summary: 'Rapid stem elongation and cob row number determination inside the whorl.',
        fertilizerAdvice:
          'Top-dress Urea split dose around 30–35 DAS along with 19:19:19 + Micronutrient foliar spray.',
        pestWatch:
          'Continue Fall Armyworm and Stem Borer scouting inside leaf funnels; spray directed into the whorl during calm morning/evening.',
        irrigationAdvice:
          'Knee-high stage is sensitive to moisture stress; irrigate promptly if topsoil dries and leaves begin rolling at noon.',
        catalogKeywords: ['Urea', '19:19:19', 'Emamectin', 'Herbicide'],
      },
      {
        id: 'tasseling',
        title: 'Tasseling & Silking',
        startDay: 53,
        endDay: 80,
        summary: 'Pollination window; heat or drought here directly causes barren cob tips.',
        fertilizerAdvice:
          'Apply final Urea + Potash split prior to tasseling and spray 0:52:34 + Boron to enhance pollen viability and silk receptivity.',
        pestWatch:
          'Scout for Cob Borer, Aphids on tassels, and Turcicum Leaf Blight lesions.',
        irrigationAdvice:
          'Most critical irrigation period — keep soil moisture optimal from tassel emergence through complete silking.',
        catalogKeywords: ['0:52:34', 'Boron', 'Potash', 'Azoxystrobin', 'Imidacloprid'],
      },
      {
        id: 'grain-fill',
        title: 'Milk Stage & Maturity',
        startDay: 81,
        endDay: 115,
        summary: 'Kernel starch deposition from milk to dent stage until black-layer maturity.',
        fertilizerAdvice:
          'Optional 0:0:50 foliar spray at early dough stage improves kernel density and stalk standability.',
        pestWatch:
          'Watch for Stalk Rot and ear-feeding birds/worms as husks begin drying.',
        irrigationAdvice:
          'Maintain moisture through dough stage, then withdraw water once husks turn straw-colored and kernels dent.',
        catalogKeywords: ['0:0:50', 'Mancozeb', 'Fungicide'],
      },
    ],
  },
  {
    id: 'onion',
    name: 'Onion',
    varietyHint: 'N-53 / Bhima Super / Gavran',
    dateLabel: 'Transplant Date',
    maturityMinDays: 105,
    maturityMaxDays: 125,
    stages: [
      {
        id: 'establishment',
        title: 'Transplant Establishment',
        startDay: 0,
        endDay: 25,
        summary: 'Root recovery and upright tubular leaf initiation after transplanting.',
        fertilizerAdvice:
          'Apply basal NPK 10:26:26 + Sulphur + Humic Acid root drench at 7–10 DAT for fast white-root growth.',
        pestWatch:
          'Monitor for early Thrips inside leaf sheaths and damping-off / root rot in wet beds.',
        irrigationAdvice:
          'Give light irrigation immediately after transplanting and every 4–5 days until roots anchor firmly.',
        catalogKeywords: ['10:26:26', 'Sulphur', 'Humic', 'Carbendazim', 'Fipronil'],
      },
      {
        id: 'vegetative-leaves',
        title: 'Vegetative Leaf Growth',
        startDay: 26,
        endDay: 55,
        summary: 'Every healthy green leaf produced now builds a thicker bulb scale layer later.',
        fertilizerAdvice:
          'Apply split Nitrogen + 19:19:19 + Magnesium/Zinc spray at 30 and 45 DAT; avoid excess Urea after 55 DAT.',
        pestWatch:
          'Aggressive scouting for Thrips (silvery streaks) and Purple Blotch / Stemphylium blight after dew or drizzle.',
        irrigationAdvice:
          'Maintain uniform moisture via drip or flat beds; alternate wet-dry stress causes split or double bulbs.',
        catalogKeywords: ['19:19:19', 'Fipronil', 'Mancozeb', 'Azoxystrobin', 'Zinc'],
      },
      {
        id: 'bulb-swelling',
        title: 'Bulb Initiation & Swelling',
        startDay: 56,
        endDay: 90,
        summary: 'Photosynthates shift downward into bulb enlargement and skin thickness.',
        fertilizerAdvice:
          'Switch to 0:52:34 followed by 0:0:50 (Potash) + Calcium & Boron for firm bulbs and tight outer skin.',
        pestWatch:
          'Continue Thrips + Purple Blotch rotation with sticker/spreader; watch for Basal Rot in warm damp soil.',
        irrigationAdvice:
          'Ensure consistent moisture during rapid swelling without over-flooding necks.',
        catalogKeywords: ['0:52:34', '0:0:50', 'Boron', 'Calcium', 'Spreader'],
      },
      {
        id: 'neck-fall',
        title: 'Neck Fall & Curing',
        startDay: 91,
        endDay: 125,
        summary: 'Natural top-fall signals bulb maturity and readiness for field curing.',
        fertilizerAdvice:
          'Zero nitrogen or foliar growth boosters in this phase to prevent thick-necked bolters and storage rot.',
        pestWatch:
          'Avoid late overhead sprays; keep harvested bulbs shaded during field windrow curing to stop sunscald.',
        irrigationAdvice:
          'Stop irrigation completely once 50–70% of tops fall over naturally (about 12–15 days before lifting).',
        catalogKeywords: ['Tool', 'Harvest', 'Fungicide'],
      },
    ],
  },
  {
    id: 'grapes',
    name: 'Grapes',
    varietyHint: 'Thompson / Sonaka (Foundation / Fruit Pruning)',
    dateLabel: 'Pruning Date',
    maturityMinDays: 130,
    maturityMaxDays: 145,
    stages: [
      {
        id: 'bud-break',
        title: 'Bud Break & Shoot Growth',
        startDay: 0,
        endDay: 25,
        summary: 'Uniform bud burst and tender cluster emergence on pruned canes.',
        fertilizerAdvice:
          'Start drip with 12:61:0 (MAP) + Phosphoric/Humic acid + Zinc/Boron for strong cluster elongation.',
        pestWatch:
          'High vigilance for Flea Beetle (Udadya) chewing swollen buds and Thrips scarring tender shoots.',
        irrigationAdvice:
          'Apply calibrated drip cycles as shoots reach 4–5 leaf stage; avoid wet foliage overnight.',
        catalogKeywords: ['12:61:0', 'Humic', 'Boron', 'Imidacloprid', 'Fipronil'],
      },
      {
        id: 'pre-bloom',
        title: 'Pre-Bloom & Flowering',
        startDay: 26,
        endDay: 55,
        summary: 'Inflorescence differentiation, thinning window, and cap-fall pollination.',
        fertilizerAdvice:
          'Supply 19:19:19 + Calcium Nitrate + Boron/Zinc prior to flowering; avoid heavy N during active bloom.',
        pestWatch:
          'Critical Downy Mildew and Powdery Mildew window — inspect early morning dew & cloudy forecasts before spraying.',
        irrigationAdvice:
          'Reduce irrigation slightly during full bloom to prevent excessive vegetative vigor and flower shatter.',
        catalogKeywords: ['19:19:19', 'Calcium', 'Azoxystrobin', 'Sulphur', 'Mancozeb'],
      },
      {
        id: 'berry-set',
        title: 'Berry Set & Sizing',
        startDay: 56,
        endDay: 95,
        summary: 'Rapid cell division and berry elongation (4 mm to 10+ mm stage).',
        fertilizerAdvice:
          'Step up Potash (13:0:45 / 0:52:34), Calcium, and Magnesium fertigation alongside scheduled PGR/GA3 dipping.',
        pestWatch:
          'Monitor for Mealybug under bark, Berry Thrips, and Powdery Mildew on shaded inner bunches.',
        irrigationAdvice:
          'Maintain steady drip moisture daily during rapid berry expansion to prevent cracking later.',
        catalogKeywords: ['0:52:34', '13:0:45', 'Gibberellic', 'PGR', 'Buprofezin'],
      },
      {
        id: 'veraison',
        title: 'Veraison & Brix Rise',
        startDay: 96,
        endDay: 145,
        summary: 'Berry softening, sugar accumulation, and clean residue-free harvest prep.',
        fertilizerAdvice:
          'Switch strictly to 0:0:50 (SOP) + Magnesium for uniform color, firmness, and 18+ Brix sweetness.',
        pestWatch:
          'Check Mealybug honeydew and bunch rot; follow strict PHI (Pre-Harvest Interval) and use only approved bio/low-PHI options.',
        irrigationAdvice:
          'Taper drip volume gently near harvest to concentrate sugars without shriveling berries.',
        catalogKeywords: ['0:0:50', 'Magnesium', 'Potash', 'Bio', 'Neem'],
      },
    ],
  },
  {
    id: 'cotton',
    name: 'Cotton',
    varietyHint: 'Bt Bollgard II (Medium-Long Staple)',
    dateLabel: 'Sowing Date',
    maturityMinDays: 150,
    maturityMaxDays: 175,
    stages: [
      {
        id: 'seedling',
        title: 'Seedling & Root Anchor',
        startDay: 0,
        endDay: 30,
        summary: 'Taproot elongation and early leaf establishment without sucking-pest check.',
        fertilizerAdvice:
          'Apply basal NPK 10:26:26 or DAP + Magnesium Sulphate; drench Humic Acid if seedling vigor looks slow.',
        pestWatch:
          'Monitor for Thrips, Aphids, and Jassids on young leaves; install yellow/blue sticky traps early.',
        irrigationAdvice:
          'Provide light irrigation if dry spell hits post-emergence; drain excess rainwater quickly.',
        catalogKeywords: ['DAP', '10:26:26', 'Imidacloprid', 'Thiamethoxam', 'Humic'],
      },
      {
        id: 'squaring',
        title: 'Squaring & Branching',
        startDay: 31,
        endDay: 70,
        summary: 'Sympodial fruiting branches and floral squares determine boll potential.',
        fertilizerAdvice:
          'Top-dress Urea + Potash at 35–45 DAS; spray 19:19:19 + Magnesium Sulphate (prevent leaf reddening) + Boron.',
        pestWatch:
          'Watch for Whitefly, Jassids, and early Pink Bollworm moths in pheromone traps (set 4–5 traps/acre at 45 DAS).',
        irrigationAdvice:
          'Carry out inter-cultivation and ridge formation for moisture conservation.',
        catalogKeywords: ['Urea', '19:19:19', 'Magnesium', 'Boron', 'Diafenthiuron'],
      },
      {
        id: 'boll-dev',
        title: 'Flowering & Boll Development',
        startDay: 71,
        endDay: 120,
        summary: 'Peak square retention and boll filling phase; nutrient and Pink Bollworm critical.',
        fertilizerAdvice:
          'Apply final Nitrogen + Potash dose plus foliar 13:0:45 or 0:52:34 + Planofix/NAA if square drop is noticed.',
        pestWatch:
          'Check rosette flowers weekly for Pink Bollworm larvae; rotate sucking pest & fungal boll-rot sprays carefully.',
        irrigationAdvice:
          'Never allow moisture stress at peak flowering/boll fill — drought here triggers severe square and young boll shedding.',
        catalogKeywords: ['0:52:34', '13:0:45', 'PGR', 'Profenofos', 'Azoxystrobin'],
      },
      {
        id: 'picking',
        title: 'Boll Burst & Picking',
        startDay: 121,
        endDay: 175,
        summary: 'Lower to upper bolls burst cleanly into white lint for staged picking.',
        fertilizerAdvice:
          'Spray 0:0:50 at early boll burst if late bolls are still filling; avoid fresh Nitrogen which invites late aphids/sooty mold.',
        pestWatch:
          'Protect open lint from Cotton Stainer bugs and late Pink Bollworm; avoid picking wet morning cotton.',
        irrigationAdvice:
          'Stop irrigation once ~30% bolls open so upper bolls burst cleanly and cleanly dry in field sun.',
        catalogKeywords: ['0:0:50', 'Potash', 'Tool'],
      },
    ],
  },
  {
    id: 'wheat',
    name: 'Wheat',
    varietyHint: 'HD 2189 / Lokwan / MACS 6222 (Rabi)',
    dateLabel: 'Sowing Date',
    maturityMinDays: 110,
    maturityMaxDays: 125,
    stages: [
      {
        id: 'cri',
        title: 'Crown Root Initiation (CRI)',
        startDay: 0,
        endDay: 25,
        summary: '21 DAS Crown Root Initiation is the single most decisive stage for wheat tillers.',
        fertilizerAdvice:
          'Apply half Nitrogen + full Phosphorus/Potash at sowing; apply first Urea top-dressing right before the 21 DAS CRI irrigation.',
        pestWatch:
          'Check soil for Termites and early Aphid colonies along field borders.',
        irrigationAdvice:
          'Mandatory first irrigation at 20–22 DAS (CRI stage) — missing this reduces tiller count permanently.',
        catalogKeywords: ['DAP', 'Urea', 'Zinc', 'Chlorpyrifos'],
      },
      {
        id: 'tillering-jointing',
        title: 'Tillering & Jointing',
        startDay: 26,
        endDay: 55,
        summary: 'Productive ear-bearing tillers elongate and set spikelet potential.',
        fertilizerAdvice:
          'Apply remaining Urea split at 40–45 DAS along with 19:19:19 + Zinc/Sulphur foliar feed if growth appears pale.',
        pestWatch:
          'Control broad-leaf & narrow-leaf weeds before 35 DAS and watch for stem aphid build-up.',
        irrigationAdvice:
          'Provide second irrigation at late tillering (40–45 DAS) and third at late jointing (60 DAS).',
        catalogKeywords: ['Urea', '19:19:19', 'Herbicide', 'Sulphur', 'Imidacloprid'],
      },
      {
        id: 'booting-heading',
        title: 'Booting & Ear Emergence',
        startDay: 56,
        endDay: 85,
        summary: 'Flag leaf protection and ear emergence drive grain number per spike.',
        fertilizerAdvice:
          'Foliar spray of 0:52:34 (5 g/L) at booting strengthens flag leaf longevity and pollen fertilization.',
        pestWatch:
          'Inspect flag leaves for Leaf Rust / Stem Rust orange pustules and Aphids sucking developing spikes.',
        irrigationAdvice:
          'Ensure irrigation at flowering/booting (70–75 DAS) without strong afternoon winds to avoid lodging.',
        catalogKeywords: ['0:52:34', 'Azoxystrobin', 'Propiconazole', 'Imidacloprid'],
      },
      {
        id: 'grain-ripening',
        title: 'Milk, Dough & Hardening',
        startDay: 86,
        endDay: 125,
        summary: 'Starch translocation fills bold amber grains ahead of threshing.',
        fertilizerAdvice:
          'Foliar 0:0:50 or 13:0:45 at early milk stage helps mitigate terminal heat stress and boosts 1000-grain weight.',
        pestWatch:
          'Keep birds away at dough stage; confirm grains crack crisply under teeth (<12% moisture) before combine harvesting.',
        irrigationAdvice:
          'Give light irrigation at milk/dough stage on calm mornings, then stop water 15 days before harvest.',
        catalogKeywords: ['0:0:50', '13:0:45', 'Tool'],
      },
    ],
  },
];

const STORAGE_KEY = 'mahalaxmi_growth_tracker_v1';

function toLocalDateStr(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getRelativeDateStr(daysAgo: number): string {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - daysAgo);
  return toLocalDateStr(d);
}

function parseLocalDate(dateStr: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const [y, m, d] = dateStr.split('-').map(Number);
  const parsed = new Date(y, m - 1, d);
  if (
    parsed.getFullYear() !== y ||
    parsed.getMonth() !== m - 1 ||
    parsed.getDate() !== d
  ) {
    return null;
  }
  parsed.setHours(0, 0, 0, 0);
  return parsed;
}

function addDaysFormatted(base: Date, days: number): string {
  const d = new Date(base);
  d.setDate(d.getDate() + days);
  return d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

interface GrowthStageTrackerProps {
  products: Product[];
  onSelectProduct: (product: Product) => void;
  onSearchCatalog: (query: string) => void;
  onConsultStage?: (summary: string) => void;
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
};

export const GrowthStageTracker: React.FC<GrowthStageTrackerProps> = ({
  products,
  onSelectProduct,
  onSearchCatalog,
  onConsultStage,
}) => {
  const { tr, language, localizeStock } = useLanguage();
  const [cropId, setCropId] = useState<string>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (
          parsed.cropId &&
          (parsed.cropId === 'all' || CROP_PROFILES.some((c) => c.id === parsed.cropId))
        ) {
          return parsed.cropId;
        }
      }
    } catch {
      // Ignore storage errors
    }
    return 'soybean';
  });

  const [plantingDate, setPlantingDate] = useState<string>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.plantingDate && parseLocalDate(parsed.plantingDate)) {
          return parsed.plantingDate;
        }
      }
    } catch {
      // Ignore storage errors
    }
    return getRelativeDateStr(48);
  });

  const [inspectedStageId, setInspectedStageId] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ cropId, plantingDate })
      );
    } catch {
      // Ignore storage errors
    }
  }, [cropId, plantingDate]);

  const isAllCrops = cropId === 'all';

  const crop = useMemo(
    () => CROP_PROFILES.find((c) => c.id === cropId) || CROP_PROFILES[0],
    [cropId]
  );

  const computeCropCalc = (profile: CropGrowthProfile) => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const parsedPlant = parseLocalDate(plantingDate) || today;
    const diffMs = today.getTime() - parsedPlant.getTime();
    const das = Math.round(diffMs / (1000 * 60 * 60 * 24));

    const isFuture = das < 0;
    const isHarvestReady = das > profile.maturityMaxDays;
    const isInHarvestWindow =
      das >= profile.maturityMinDays && das <= profile.maturityMaxDays;

    const currentStageIndex = isFuture
      ? 0
      : isHarvestReady
      ? profile.stages.length - 1
      : Math.max(
          0,
          profile.stages.findIndex((s) => das >= s.startDay && das <= s.endDay)
        );

    const safeStageIndex =
      currentStageIndex === -1 ? profile.stages.length - 1 : currentStageIndex;
    const activeStage = profile.stages[safeStageIndex];

    const progressPct = isFuture
      ? 0
      : Math.min(100, Math.max(0, Math.round((das / profile.maturityMaxDays) * 100)));

    const daysToMinHarvest = profile.maturityMinDays - das;
    const daysToMaxHarvest = profile.maturityMaxDays - das;

    const harvestStartStr = addDaysFormatted(parsedPlant, profile.maturityMinDays);
    const harvestEndStr = addDaysFormatted(parsedPlant, profile.maturityMaxDays);

    return {
      parsedPlant,
      das,
      isFuture,
      isHarvestReady,
      isInHarvestWindow,
      activeStage,
      activeStageIndex: safeStageIndex,
      progressPct,
      daysToMinHarvest,
      daysToMaxHarvest,
      harvestStartStr,
      harvestEndStr,
    };
  };

  const calculation = useMemo(
    () => computeCropCalc(crop),
    [crop, plantingDate]
  );

  const allCropsOverview = useMemo(
    () =>
      CROP_PROFILES.map((profile) => ({
        profile,
        calc: computeCropCalc(profile),
      })),
    [plantingDate]
  );

  const displayedStage = useMemo(() => {
    if (inspectedStageId) {
      const found = crop.stages.find((s) => s.id === inspectedStageId);
      if (found) return found;
    }
    return calculation.activeStage;
  }, [crop, inspectedStageId, calculation.activeStage]);

  const isPreviewingOtherStage =
    displayedStage.id !== calculation.activeStage.id;

  // Match real catalog products for the displayed growth stage
  const recommendedProducts = useMemo(() => {
    const kws = displayedStage.catalogKeywords.map((k) => k.toLowerCase());
    const scored = products
      .map((product) => {
        const haystack = `${product.name} ${product.brand} ${product.description} ${product.details}`.toLowerCase();
        let score = 0;
        for (const kw of kws) {
          if (haystack.includes(kw)) score += 2;
        }
        if (product.stockStatus === 'in_stock') score += 1;
        return { product, score };
      })
      .filter((item) => item.score >= 2)
      .sort((a, b) => b.score - a.score);

    if (scored.length > 0) {
      return scored.slice(0, 3).map((s) => s.product);
    }
    return products
      .filter((p) => p.stockStatus === 'in_stock')
      .slice(0, 3);
  }, [displayedStage, products]);

  const handleCropChange = (newCropId: string) => {
    setCropId(newCropId);
    setInspectedStageId(null);
  };

  const handleDateChange = (newDate: string) => {
    setPlantingDate(newDate);
    setInspectedStageId(null);
  };

  const handleConsultClick = () => {
    if (!onConsultStage) return;
    if (isAllCrops) {
      const summary = `Multi-Crop Growth Stage Enquiry — Sowing/Planting Date: ${plantingDate} (${
        calculation.isFuture
          ? `starts in ${Math.abs(calculation.das)} days`
          : `${calculation.das} days since sowing`
      }). Looking for stage-wise care & spray schedule across crops.`;
      onConsultStage(summary);
      return;
    }
    const statusText = calculation.isFuture
      ? `Scheduled planting in ${Math.abs(calculation.das)} days (${plantingDate})`
      : `${calculation.das} days after ${crop.dateLabel.toLowerCase()} (${plantingDate})`;
    const summary = `Crop Stage Advice Request — Crop: ${crop.name} (${crop.varietyHint}), ${statusText}, Current Stage: ${calculation.activeStage.title} (Days ${calculation.activeStage.startDay}–${calculation.activeStage.endDay}), Est. Harvest Window: ${calculation.harvestStartStr} – ${calculation.harvestEndStr}. Please confirm the right fertilizer & spray schedule.`;
    onConsultStage(summary);
  };

  const quickPresets = [
    { label: 'Today', daysAgo: 0 },
    { label: '20d ago', daysAgo: 20 },
    { label: '48d ago', daysAgo: 48 },
    { label: '85d ago', daysAgo: 85 },
    { label: '140d ago', daysAgo: 140 },
  ];

  return (
    <section
      aria-label="Crop Growth Stage Tracker"
      className="rounded-xl border border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] overflow-hidden"
    >
      {/* Top Control & Summary Bar */}
      <div className="bg-[#FBFBF9] dark:bg-[#18221C] border-b border-[#E4E6E0] dark:border-[#243329] p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#1B5E3A] dark:text-[#4ADE80]">
              <Sprout className="w-4 h-4 shrink-0" />
              <span>{tr('Crop Growth Stage Tracker', 'पीक वाढीचा टप्पा मार्गदर्शक')}</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#525E55] dark:text-[#A5B5AA] font-normal">
                {tr('Stage-by-stage care & harvest estimate', 'टप्प्यानुसार काळजी व काढणी अंदाज')}
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-[#18201B] dark:text-[#F1F5F2]">
              {isAllCrops
                ? tr('All Crops Growth Overview', 'सर्व पिकांचे वाढीचे वेळापत्रक')
                : `${language === 'mr' ? CROP_NAME_MR[crop.id] || crop.name : crop.name} ${tr(
                    'Field Schedule',
                    'पीक वेळापत्रक'
                  )}`}
            </h2>
            <p className="text-xs sm:text-sm text-[#525E55] dark:text-[#A5B5AA]">
              {isAllCrops
                ? tr(
                    `Compare current growth stages & harvest windows across ${CROP_PROFILES.length} local crops for your selected sowing date.`,
                    `निवडलेल्या लागवड तारखेनुसार ${CROP_PROFILES.length} पिकांचे टप्पे व काढणी कालावधी पहा.`
                  )
                : `${crop.varietyHint} · ${crop.maturityMinDays}–${crop.maturityMaxDays} ${tr(
                    'day cycle',
                    'दिवसांचा कालावधी'
                  )}`}
            </p>
          </div>

          {/* Crop & Planting Date Inputs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full lg:w-auto lg:min-w-[440px]">
            <div>
              <label
                htmlFor="growth-crop-select"
                className="block text-[11px] font-semibold uppercase tracking-wider text-[#525E55] dark:text-[#A5B5AA] mb-1.5"
              >
                {tr('Select Crop', 'पीक निवडा')}
              </label>
              <select
                id="growth-crop-select"
                value={cropId}
                onChange={(e) => handleCropChange(e.target.value)}
                className="w-full min-h-[44px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#0D1310] px-3 text-sm font-medium text-[#18201B] dark:text-[#F1F5F2] focus:outline-none focus:border-[#1B5E3A] cursor-pointer"
              >
                <option value="all">
                  {tr('All Crops (Compare Stages)', 'सर्व पिके (तुलना पहा)')}
                </option>
                {CROP_PROFILES.map((profile) => (
                  <option key={profile.id} value={profile.id}>
                    {language === 'mr' ? CROP_NAME_MR[profile.id] || profile.name : profile.name} (
                    {profile.maturityMinDays}–{profile.maturityMaxDays}
                    {tr('d', ' दिवस')})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="growth-planting-date"
                className="block text-[11px] font-semibold uppercase tracking-wider text-[#525E55] dark:text-[#A5B5AA] mb-1.5"
              >
                {isAllCrops
                  ? tr('Sowing / Planting Date', 'पेरणी / लागवड दिनांक')
                  : tr(crop.dateLabel, 'लागवड / पेरणी दिनांक')}
              </label>
              <div className="relative">
                <Calendar className="w-4 h-4 text-[#525E55] dark:text-[#A5B5AA] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="growth-planting-date"
                  type="date"
                  value={plantingDate}
                  onChange={(e) => handleDateChange(e.target.value)}
                  className="w-full min-h-[44px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#0D1310] pl-9 pr-3 text-sm font-mono tabular-nums text-[#18201B] dark:text-[#F1F5F2] focus:outline-none focus:border-[#1B5E3A]"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Quick Planting Presets + Key Metrics Strip */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pt-2 border-t border-[#E4E6E0] dark:border-[#243329]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-[#525E55] dark:text-[#A5B5AA] mr-1">
              {tr('Quick set:', 'त्वरित निवडा:')}
            </span>
            {quickPresets.map((preset) => {
              const targetDate = getRelativeDateStr(preset.daysAgo);
              const isSelected = plantingDate === targetDate;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => handleDateChange(targetDate)}
                  className={`min-h-[34px] px-2.5 py-1 rounded-md text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isSelected
                      ? 'border-[#1B5E3A] bg-[#1B5E3A] text-white'
                      : 'border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#131B16] text-[#354039] dark:text-[#D5DFD8] hover:border-[#1B5E3A]/50'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          {!isAllCrops && (
            <div className="grid grid-cols-3 gap-4 sm:gap-6 text-left md:text-right">
              <div>
                <p className="text-[11px] text-[#525E55] dark:text-[#A5B5AA]">
                  {tr('Crop Age', 'पिकाचे वय')}
                </p>
                <p className="text-sm sm:text-base font-mono tabular-nums font-bold text-[#18201B] dark:text-[#F1F5F2]">
                  {calculation.isFuture
                    ? `${tr('Starts in', 'सुरुवात')} ${Math.abs(calculation.das)}d`
                    : `${tr('Day', 'दिवस')} ${calculation.das}`}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-[#525E55] dark:text-[#A5B5AA]">
                  {tr('Maturity', 'पक्वता')}
                </p>
                <p className="text-sm sm:text-base font-mono tabular-nums font-bold text-[#1B5E3A] dark:text-[#4ADE80]">
                  {calculation.progressPct}%
                </p>
              </div>
              <div>
                <p className="text-[11px] text-[#525E55] dark:text-[#A5B5AA]">
                  {calculation.isHarvestReady
                    ? tr('Harvest Status', 'काढणी स्थिती')
                    : calculation.isInHarvestWindow
                    ? tr('Harvest Window', 'काढणी वेळ')
                    : tr('To Maturity', 'काढणीस बाकी')}
                </p>
                <p className="text-sm sm:text-base font-mono tabular-nums font-bold text-[#18201B] dark:text-[#F1F5F2]">
                  {calculation.isHarvestReady
                    ? tr('Ready Now', 'काढणीस तयार')
                    : calculation.isInHarvestWindow
                    ? tr('In Window', 'काढणी कालावधीत')
                    : calculation.isFuture
                    ? `${crop.maturityMinDays}–${crop.maturityMaxDays}d`
                    : `${Math.max(0, calculation.daysToMinHarvest)}–${Math.max(
                        0,
                        calculation.daysToMaxHarvest
                      )}d`}
                </p>
              </div>
            </div>
          )}
        </div>

        {!isAllCrops && (
          <div className="space-y-2">
            <div className="h-2 w-full rounded-sm bg-[#E4E6E0] dark:bg-[#243329] overflow-hidden">
              <div
                className="h-full bg-[#1B5E3A] dark:bg-[#2E8555] transition-all duration-300"
                style={{ width: `${calculation.progressPct}%` }}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#525E55] dark:text-[#A5B5AA]">
              <span>
                {tr('Current Stage:', 'सध्याचा टप्पा:')}{' '}
                <strong className="text-[#18201B] dark:text-[#F1F5F2]">
                  {calculation.isFuture
                    ? tr(
                        `Pre-Planting (Stage 1 begins ${addDaysFormatted(calculation.parsedPlant, 0)})`,
                        `लागवड पूर्व (पहिला टप्पा ${addDaysFormatted(calculation.parsedPlant, 0)})`
                      )
                    : calculation.activeStage.title}
                </strong>
              </span>
              <span className="font-mono tabular-nums">
                {tr('Est. Harvest Window:', 'अंदाजे काढणी:')} {calculation.harvestStartStr} –{' '}
                {calculation.harvestEndStr}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Body: All Crops Comparison Grid OR Single Crop 4-Stage Stepper */}
      {isAllCrops ? (
        <div className="p-5 sm:p-6 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {allCropsOverview.map(({ profile, calc }) => (
              <div
                key={profile.id}
                className="rounded-xl border border-[#E4E6E0] dark:border-[#243329] bg-[#FBFBF9] dark:bg-[#18221C] p-4 flex flex-col justify-between space-y-3"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold text-[#18201B] dark:text-[#F1F5F2]">
                        {language === 'mr' ? CROP_NAME_MR[profile.id] || profile.name : profile.name}
                      </h3>
                      <p className="text-[11px] text-[#525E55] dark:text-[#A5B5AA] line-clamp-1">
                        {profile.varietyHint}
                      </p>
                    </div>
                    <span className="text-xs font-mono tabular-nums font-bold text-[#1B5E3A] dark:text-[#4ADE80] shrink-0">
                      {calc.progressPct}%
                    </span>
                  </div>

                  <div className="h-1.5 w-full rounded-sm bg-[#E4E6E0] dark:bg-[#243329] overflow-hidden">
                    <div
                      className="h-full bg-[#1B5E3A] dark:bg-[#2E8555]"
                      style={{ width: `${calc.progressPct}%` }}
                    />
                  </div>

                  <div className="text-xs space-y-1">
                    <p className="font-semibold text-[#18201B] dark:text-[#F1F5F2]">
                      {calc.isFuture
                        ? tr('Pre-Planting', 'लागवड पूर्व')
                        : calc.isHarvestReady
                        ? tr('Ready for Harvest', 'काढणीस तयार')
                        : calc.activeStage.title}
                    </p>
                    <p className="text-[11px] text-[#525E55] dark:text-[#A5B5AA] line-clamp-2">
                      {calc.activeStage.summary}
                    </p>
                  </div>
                </div>

                <div className="pt-3 border-t border-[#E4E6E0] dark:border-[#243329] flex items-center justify-between gap-2">
                  <span className="text-[11px] font-mono tabular-nums text-[#525E55] dark:text-[#A5B5AA]">
                    {profile.maturityMinDays}–{profile.maturityMaxDays}d
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCropChange(profile.id)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#1B5E3A] dark:text-[#4ADE80] hover:underline cursor-pointer"
                  >
                    <span>{tr('Open Schedule', 'वेळापत्रक पहा')}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {onConsultStage && (
            <div className="pt-4 border-t border-[#E4E6E0] dark:border-[#243329] flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-[#525E55] dark:text-[#A5B5AA]">
                {tr(
                  'Click any crop card above to inspect detailed fertilizer, pest, and irrigation windows.',
                  'सविस्तर खत, कीड व पाणी व्यवस्थापन पाहण्यासाठी वरील कोणत्याही पिकावर क्लिक करा.'
                )}
              </p>
              <button
                type="button"
                onClick={handleConsultClick}
                className="min-h-[42px] inline-flex items-center gap-2 rounded-lg bg-[#1B5E3A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#154A2E] transition-colors cursor-pointer"
              >
                <MessageSquare className="w-4 h-4" />
                <span>{tr('Ask Agronomist About Crop Plan', 'पीक नियोजनाबद्दल सल्ला घ्या')}</span>
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="p-5 sm:p-6 space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {crop.stages.map((stage, index) => {
              const isCurrent =
                !calculation.isFuture && stage.id === calculation.activeStage.id;
              const isSelected = stage.id === displayedStage.id;
              const isCompleted =
                !calculation.isFuture && index < calculation.activeStageIndex;

              return (
                <button
                  key={stage.id}
                  type="button"
                  onClick={() => setInspectedStageId(stage.id)}
                  className={`text-left rounded-lg border p-3.5 transition-colors cursor-pointer flex flex-col justify-between min-h-[88px] ${
                    isSelected
                      ? 'border-[#1B5E3A] bg-[#F3F8F4] dark:bg-[#1A2A20]'
                      : isCurrent
                      ? 'border-[#1B5E3A]/60 bg-white dark:bg-[#18221C]'
                      : 'border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#18221C] hover:border-[#1B5E3A]/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
                    <span className="text-[#525E55] dark:text-[#A5B5AA]">
                      {tr('Stage', 'टप्पा')} {index + 1} · D{stage.startDay}–{stage.endDay}
                    </span>
                    {isCurrent ? (
                      <span className="font-sans font-semibold text-[#1B5E3A] dark:text-[#4ADE80]">
                        {tr('Current', 'सध्याचा')}
                      </span>
                    ) : isCompleted ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#1B5E3A] dark:text-[#4ADE80] shrink-0" />
                    ) : null}
                  </div>
                  <p className="mt-2 text-sm font-bold text-[#18201B] dark:text-[#F1F5F2] leading-snug">
                    {stage.title}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Selected Stage Notice Banner */}
          {(isPreviewingOtherStage || calculation.isFuture || calculation.isHarvestReady) && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E4E6E0] dark:border-[#243329] bg-[#FBFBF9] dark:bg-[#18221C] px-4 py-2.5 text-xs text-[#354039] dark:text-[#D5DFD8]">
              <span>
                {isPreviewingOtherStage ? (
                  <>
                    {tr('Previewing', 'पाहत आहात')} <strong>{displayedStage.title}</strong> (
                    {tr('Days', 'दिवस')}{' '}
                    <span className="font-mono tabular-nums">
                      {displayedStage.startDay}–{displayedStage.endDay}
                    </span>
                    ). {tr('Your crop is currently in', 'तुमचे पीक सध्या या टप्प्यात आहे:')}{' '}
                    <strong>
                      {calculation.isFuture
                        ? tr('Pre-Planting', 'लागवड पूर्व')
                        : calculation.activeStage.title}
                    </strong>
                    .
                  </>
                ) : calculation.isFuture ? (
                  <>
                    {tr('Scheduled planting in', 'नियोजित लागवड:')}{' '}
                    <strong className="font-mono tabular-nums">
                      {Math.abs(calculation.das)} {tr('days', 'दिवसांत')}
                    </strong>
                    .{' '}
                    {tr(
                      'Prepare seed treatment and basal nutrients below ahead of Stage 1.',
                      'पहिल्या टप्प्यापूर्वी बीजप्रक्रिया व पायाभूत खते तयार ठेवा.'
                    )}
                  </>
                ) : (
                  <>
                    {tr(`Your ${crop.name} has crossed`, `${CROP_NAME_MR[crop.id] || crop.name} पिकाने पूर्ण केले:`)}{' '}
                    <strong className="font-mono tabular-nums">
                      {crop.maturityMaxDays} {tr('days', 'दिवस')}
                    </strong>
                    .{' '}
                    {tr(
                      'Inspect crop moisture and pre-harvest safety intervals before harvesting.',
                      'काढणीपूर्वी धान्यातील ओलावा व काढणीपूर्व सुरक्षित कालावधी तपासा.'
                    )}
                  </>
                )}
              </span>
              {isPreviewingOtherStage && (
                <button
                  type="button"
                  onClick={() => setInspectedStageId(null)}
                  className="inline-flex items-center gap-1.5 font-semibold text-[#1B5E3A] dark:text-[#4ADE80] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{tr('Return to Current Stage', 'सध्याच्या टप्प्यावर या')}</span>
                </button>
              )}
            </div>
          )}

          {/* Stage Care Summary & 3-Column Agronomic Action Grid */}
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-base sm:text-lg font-bold text-[#18201B] dark:text-[#F1F5F2]">
                  {displayedStage.title} — {tr('Field Care Plan', 'पीक व्यवस्थापन सल्ला')}
                </h3>
                <p className="text-sm text-[#525E55] dark:text-[#A5B5AA] mt-0.5">
                  {displayedStage.summary}
                </p>
              </div>
              <span className="text-xs font-mono tabular-nums text-[#525E55] dark:text-[#A5B5AA] shrink-0">
                {tr('Window: Day', 'कालावधी: दिवस')} {displayedStage.startDay} – {displayedStage.endDay}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
              <div className="rounded-lg border border-[#E4E6E0] dark:border-[#243329] bg-[#FBFBF9] dark:bg-[#18221C] p-4 space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-[#1B5E3A] dark:text-[#4ADE80]">
                  <FlaskConical className="w-4 h-4 shrink-0" />
                  <span>{tr('Nutrition & Fertilizer Schedule', 'खत व अन्नद्रव्य वेळापत्रक')}</span>
                </div>
                <p className="text-xs sm:text-sm text-[#354039] dark:text-[#D5DFD8] leading-relaxed">
                  {displayedStage.fertilizerAdvice}
                </p>
              </div>

              <div className="rounded-lg border border-[#E4E6E0] dark:border-[#243329] bg-[#FBFBF9] dark:bg-[#18221C] p-4 space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-[#92400E] dark:text-[#FBBF24]">
                  <Bug className="w-4 h-4 shrink-0" />
                  <span>{tr('Pest & Disease Watch', 'कीड व रोग नियंत्रण')}</span>
                </div>
                <p className="text-xs sm:text-sm text-[#354039] dark:text-[#D5DFD8] leading-relaxed">
                  {displayedStage.pestWatch}
                </p>
              </div>

              <div className="rounded-lg border border-[#E4E6E0] dark:border-[#243329] bg-[#FBFBF9] dark:bg-[#18221C] p-4 space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-[#18201B] dark:text-[#F1F5F2]">
                  <Droplets className="w-4 h-4 text-[#1B5E3A] dark:text-[#4ADE80] shrink-0" />
                  <span>{tr('Irrigation & Field Care', 'पाणी व्यवस्थापन व मशागत')}</span>
                </div>
                <p className="text-xs sm:text-sm text-[#354039] dark:text-[#D5DFD8] leading-relaxed">
                  {displayedStage.irrigationAdvice}
                </p>
              </div>
            </div>
          </div>

          {/* Matched Kendra Inputs + Agronomist Consultation CTA */}
          <div className="pt-4 border-t border-[#E4E6E0] dark:border-[#243329] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-2 flex-1 min-w-0">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-semibold text-[#525E55] dark:text-[#A5B5AA]">
                  {tr('Recommended Kendra Inputs for', 'या टप्प्यासाठी उपयुक्त उत्पादने:')}{' '}
                  {displayedStage.title}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onSearchCatalog(displayedStage.catalogKeywords[0] || crop.name)
                  }
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#1B5E3A] dark:text-[#4ADE80] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>{tr('Browse Catalog', 'उत्पादने पहा')}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {recommendedProducts.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {recommendedProducts.map((product) => (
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

            {onConsultStage && (
              <button
                type="button"
                onClick={handleConsultClick}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg bg-[#1B5E3A] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#154A2E] transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start lg:self-end"
              >
                <MessageSquare className="w-4 h-4 shrink-0" />
                <span>{tr('Ask Agronomist About This Stage', 'या टप्प्याबद्दल सल्ला घ्या')}</span>
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
};

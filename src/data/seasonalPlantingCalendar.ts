import type { GpsLocationState } from '../hooks/useGpsLocation';

export type PlantingZoneId = 'shirala' | 'walwa' | 'karad' | 'shahuwadi' | 'deccan';
export type PlantingSeasonId = 'kharif' | 'rabi' | 'summer';
export type MonthPhase = 'sowing' | 'prep' | 'harvest' | 'rest';

export interface PlantingZoneMeta {
  id: PlantingZoneId;
  labelEn: string;
  labelMr: string;
  climateEn: string;
  climateMr: string;
  soilEn: string;
  soilMr: string;
  lat: number;
  lng: number;
}

export interface PlantingMonthMeta {
  index: number; // 0..11
  shortEn: string;
  shortMr: string;
  fullEn: string;
  fullMr: string;
  season: PlantingSeasonId;
}

export interface PlantingCropEntry {
  id: string;
  nameEn: string;
  nameMr: string;
  categoryEn: string;
  categoryMr: string;
  season: PlantingSeasonId | 'perennial';
  zones: PlantingZoneId[];
  sowingMonths: number[];
  prepMonths: number[];
  harvestMonths: number[];
  durationDays: number;
  seedRateEn: string;
  seedRateMr: string;
  spacingEn: string;
  spacingMr: string;
  soilPrefEn: string;
  soilPrefMr: string;
  recommendedInputsEn: string;
  recommendedInputsMr: string;
  localTipEn: string;
  localTipMr: string;
  catalogQuery: string;
}

export const PLANTING_ZONES: PlantingZoneMeta[] = [
  {
    id: 'shirala',
    labelEn: 'Shirala & Warna Belt',
    labelMr: 'शिराळा व वारणा खोरे',
    climateEn: 'Medium-High Rainfall · 950–1,400 mm',
    climateMr: 'मध्यम-जास्त पाऊस · ९५०–१,४०० मिमी',
    soilEn: 'Reddish-brown laterite & medium black soil',
    soilMr: 'तांबडी-तपकिरी व मध्यम काळी जमीन',
    lat: 16.985,
    lng: 74.129,
  },
  {
    id: 'walwa',
    labelEn: 'Walwa / Krishna Basin',
    labelMr: 'वाळवा / कृष्णा काठ पट्टा',
    climateEn: 'Assured Canal & Lift Irrigation · 650–850 mm',
    climateMr: 'बारमाही सिंचन पट्टा · ६५०–८५० मिमी',
    soilEn: 'Deep fertile alluvial black cotton soil',
    soilMr: 'खोल सुपीक काळी कसदार जमीन',
    lat: 17.049,
    lng: 74.265,
  },
  {
    id: 'karad',
    labelEn: 'Karad & Patan Belt',
    labelMr: 'कराड व पाटण विभाग',
    climateEn: 'Sub-humid Transition Zone · 750–1,100 mm',
    climateMr: 'संक्रमण पर्जन्यमान पट्टा · ७५०–१,१०० मिमी',
    soilEn: 'Medium black & river-bank loam',
    soilMr: 'मध्यम काळी व नदीकाठची गाळाची जमीन',
    lat: 17.289,
    lng: 74.181,
  },
  {
    id: 'shahuwadi',
    labelEn: 'Shahuwadi / Sahyadri Foothills',
    labelMr: 'शाहूवाडी / सह्याद्री पायथा',
    climateEn: 'Heavy Monsoon Zone · 1,600–2,400 mm',
    climateMr: 'अतिवृष्टी डोंगराळ भाग · १,६००–२,४०० मिमी',
    soilEn: 'Well-drained acidic red laterite',
    soilMr: 'निचऱ्याची तांबडी जांभ्याची जमीन',
    lat: 16.906,
    lng: 73.947,
  },
  {
    id: 'deccan',
    labelEn: 'Western & Central Maharashtra',
    labelMr: 'पश्चिम व मध्य महाराष्ट्र पट्टा',
    climateEn: 'Semi-Arid to Sub-Humid · 550–900 mm',
    climateMr: 'अर्ध-कोरडवाहू व बागायती · ५५०–९०० मिमी',
    soilEn: 'Basaltic medium to deep black soil',
    soilMr: 'बेसॉल्टयुक्त मध्यम ते भारी काळी जमीन',
    lat: 18.52,
    lng: 73.856,
  },
];

export const PLANTING_MONTHS: PlantingMonthMeta[] = [
  { index: 0, shortEn: 'Jan', shortMr: 'जाने', fullEn: 'January', fullMr: 'जानेवारी', season: 'rabi' },
  { index: 1, shortEn: 'Feb', shortMr: 'फेब्रु', fullEn: 'February', fullMr: 'फेब्रुवारी', season: 'rabi' },
  { index: 2, shortEn: 'Mar', shortMr: 'मार्च', fullEn: 'March', fullMr: 'मार्च', season: 'summer' },
  { index: 3, shortEn: 'Apr', shortMr: 'एप्रि', fullEn: 'April', fullMr: 'एप्रिल', season: 'summer' },
  { index: 4, shortEn: 'May', shortMr: 'मे', fullEn: 'May', fullMr: 'मे', season: 'summer' },
  { index: 5, shortEn: 'Jun', shortMr: 'जून', fullEn: 'June', fullMr: 'जून', season: 'kharif' },
  { index: 6, shortEn: 'Jul', shortMr: 'जुलै', fullEn: 'July', fullMr: 'जुलै', season: 'kharif' },
  { index: 7, shortEn: 'Aug', shortMr: 'ऑग', fullEn: 'August', fullMr: 'ऑगस्ट', season: 'kharif' },
  { index: 8, shortEn: 'Sep', shortMr: 'सप्टें', fullEn: 'September', fullMr: 'सप्टेंबर', season: 'kharif' },
  { index: 9, shortEn: 'Oct', shortMr: 'ऑक्टो', fullEn: 'October', fullMr: 'ऑक्टोबर', season: 'kharif' },
  { index: 10, shortEn: 'Nov', shortMr: 'नोव्हें', fullEn: 'November', fullMr: 'नोव्हेंबर', season: 'rabi' },
  { index: 11, shortEn: 'Dec', shortMr: 'डिसें', fullEn: 'December', fullMr: 'डिसेंबर', season: 'rabi' },
];

export const PLANTING_SEASONS: Array<{
  id: PlantingSeasonId;
  labelEn: string;
  labelMr: string;
  windowEn: string;
  windowMr: string;
}> = [
  {
    id: 'kharif',
    labelEn: 'Kharif (Monsoon)',
    labelMr: 'खरीप (पावसाळी)',
    windowEn: 'Jun – Oct',
    windowMr: 'जून – ऑक्टो',
  },
  {
    id: 'rabi',
    labelEn: 'Rabi (Winter)',
    labelMr: 'रब्बी (हिवाळी)',
    windowEn: 'Nov – Feb',
    windowMr: 'नोव्हें – फेब्रु',
  },
  {
    id: 'summer',
    labelEn: 'Summer (Zaid)',
    labelMr: 'उन्हाळी हंगाम',
    windowEn: 'Mar – May',
    windowMr: 'मार्च – मे',
  },
];

export function detectSeasonForMonth(monthIndex: number): PlantingSeasonId {
  if (monthIndex >= 5 && monthIndex <= 9) return 'kharif';
  if (monthIndex >= 2 && monthIndex <= 4) return 'summer';
  return 'rabi';
}

export function detectPlantingZoneFromGps(gps?: GpsLocationState): PlantingZoneId {
  const haystack = `${gps?.place?.shortName || ''} ${gps?.place?.village || ''} ${
    gps?.place?.taluka || ''
  } ${gps?.place?.district || ''}`.toLowerCase();

  if (haystack.trim()) {
    if (
      haystack.includes('walwa') ||
      haystack.includes('islampur') ||
      haystack.includes('ashta') ||
      haystack.includes('miraj') ||
      haystack.includes('tasgaon')
    ) {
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
    if (
      haystack.includes('karad') ||
      haystack.includes('patan') ||
      haystack.includes('wai')
    ) {
      return 'karad';
    }
    if (
      haystack.includes('shahuwadi') ||
      haystack.includes('malkapur') ||
      haystack.includes('kolhapur') ||
      haystack.includes('panhala') ||
      haystack.includes('radhanagari')
    ) {
      return 'shahuwadi';
    }
    if (
      haystack.includes('shirala') ||
      haystack.includes('sangli') ||
      haystack.includes('kokrud') ||
      haystack.includes('charan')
    ) {
      return 'shirala';
    }
  }

  // If raw GPS coordinates exist, match nearest local belt if within ~110km, otherwise Deccan general
  if (gps?.coords) {
    const { lat, lng } = gps.coords;
    // East of the Krishna basin (Phaltan / Baramati / Pune side) is the Deccan belt.
    if (lat >= 17.6 && lng >= 74.2) return 'deccan';
    let nearestId: PlantingZoneId = 'deccan';
    let bestSqDist = Infinity;

    for (const z of PLANTING_ZONES) {
      if (z.id === 'deccan') continue;
      const dLat = lat - z.lat;
      const dLng = lng - z.lng;
      const sq = dLat * dLat + dLng * dLng;
      if (sq < bestSqDist) {
        bestSqDist = sq;
        nearestId = z.id;
      }
    }

    // ~1 deg ~ 110 km -> sq <= 1.0 keeps close western Maharashtra zones accurate
    if (bestSqDist <= 1.0) {
      return nearestId;
    }
    return 'deccan';
  }

  return 'deccan';
}

export function getCropMonthPhase(crop: PlantingCropEntry, monthIndex: number): MonthPhase {
  if (crop.sowingMonths.includes(monthIndex)) return 'sowing';
  if (crop.prepMonths.includes(monthIndex)) return 'prep';
  if (crop.harvestMonths.includes(monthIndex)) return 'harvest';
  return 'rest';
}

export const SEASONAL_PLANTING_CROPS: PlantingCropEntry[] = [
  {
    id: 'sugarcane',
    nameEn: 'Sugarcane (Pre-Seasonal / Suru)',
    nameMr: 'ऊस (पूर्वहंगामी व सुरू लागण)',
    categoryEn: 'Cash Crop',
    categoryMr: 'नगदी पीक',
    season: 'perennial',
    zones: ['shirala', 'walwa', 'karad', 'shahuwadi', 'deccan'],
    sowingMonths: [6, 7, 9, 10, 0, 1], // Jul-Aug Adsali, Oct-Nov Pre-seasonal, Jan-Feb Suru
    prepMonths: [5, 8, 11],
    harvestMonths: [10, 11, 0, 1, 2],
    durationDays: 365,
    seedRateEn: '10,000–12,000 two-bud setts / acre',
    seedRateMr: '१०,००० ते १२,००० दोन डोळ्यांची टिपरी / एकर',
    spacingEn: '4 × 1.5 ft (paired row drip)',
    spacingMr: '४ × १.५ फूट (जोड ओळ ठिबक)',
    soilPrefEn: 'Deep to medium well-drained black soil (pH 6.5–7.8)',
    soilPrefMr: 'मध्यम ते भारी निचऱ्याची काळी जमीन (सामू ६.५–७.८)',
    recommendedInputsEn: '10:26:26 Basal + Humic + Acetobacter sett dip',
    recommendedInputsMr: '१०:२६:२६ बेसल + ह्युमिक + ॲसिटोबॅक्टर बेणे प्रक्रिया',
    localTipEn:
      'Treat CO-86032 or CO-265 setts with fungicide + Acetobacter before planting; November pre-seasonal planting gives 15–20% higher cane tonnage.',
    localTipMr:
      'को-८६०३२ किंवा को-२६५ बेण्याला बुरशीनाशक व ॲसिटोबॅक्टरची प्रक्रिया करा; नोव्हेंबर पूर्वहंगामी लागणीतून १५–२०% अधिक उत्पादन मिळते.',
    catalogQuery: '10:26:26',
  },
  {
    id: 'wheat',
    nameEn: 'Wheat (Lokwan / Phule Samadhan)',
    nameMr: 'गहू (लोकवन / फुले समाधान)',
    categoryEn: 'Rabi Cereal',
    categoryMr: 'रब्बी तृणधान्य',
    season: 'rabi',
    zones: ['shirala', 'walwa', 'karad', 'deccan'],
    sowingMonths: [10, 11], // Nov-Dec
    prepMonths: [9],
    harvestMonths: [2, 3], // Mar-Apr
    durationDays: 115,
    seedRateEn: '40–45 kg / acre',
    seedRateMr: '४० ते ४५ किलो / एकर',
    spacingEn: '20–22.5 cm row spacing',
    spacingMr: '२० ते २२.५ सेंमी ओळीतील अंतर',
    soilPrefEn: 'Well-drained medium to heavy black loam',
    soilPrefMr: 'मध्यम ते भारी काळी कसदार जमीन',
    recommendedInputsEn: '19:19:19 / DAP + Azotobacter + Zinc Sulphate',
    recommendedInputsMr: '१९:१९:१९ / डीएपी + ॲझोटोबॅक्टर + झिंक सल्फेट',
    localTipEn:
      'Complete sowing before mid-December so grain filling avoids March heat; apply critical irrigation at Crown Root Initiation (21 days).',
    localTipMr:
      'डिसेंबरच्या मध्यापूर्वी पेरणी पूर्ण करा; पेरणीनंतर २१ दिवसांनी (मुकुट मुळे फुटण्याच्या वेळी) पहिले महत्त्वाचे पाणी द्या.',
    catalogQuery: 'Wheat',
  },
  {
    id: 'chickpea',
    nameEn: 'Chickpea / Gram (Digvijay / Vijay)',
    nameMr: 'हरभरा (दिग्विजय / विजय)',
    categoryEn: 'Rabi Pulse',
    categoryMr: 'रब्बी कडधान्य',
    season: 'rabi',
    zones: ['shirala', 'walwa', 'karad', 'deccan'],
    sowingMonths: [9, 10], // Oct-Nov
    prepMonths: [8],
    harvestMonths: [1, 2], // Feb-Mar
    durationDays: 105,
    seedRateEn: '28–32 kg / acre',
    seedRateMr: '२८ ते ३२ किलो / एकर',
    spacingEn: '30 × 10 cm',
    spacingMr: '३० × १० सेंमी',
    soilPrefEn: 'Residual-moisture medium black soil without waterlogging',
    soilPrefMr: 'ओलावा टिकवणारी मध्यम काळी जमीन (पाणी न साचणारी)',
    recommendedInputsEn: 'Rhizobium + Trichoderma Seed Coat + DAP + Sulphur',
    recommendedInputsMr: 'रायझोबियम + ट्रायकोडर्मा बीजप्रक्रिया + डीएपी + सल्फर',
    localTipEn:
      'Treat seeds with Trichoderma & Rhizobium to prevent wilt; give light sprinkler irrigation at pre-flowering (35 days) and pod filling (55 days).',
    localTipMr:
      'मर रोग टाळण्यासाठी ट्रायकोडर्मा व रायझोबियम बीजप्रक्रिया करा; फुलोरा (३५ दिवस) व घाटे भरताना (५५ दिवस) हलके पाणी द्या.',
    catalogQuery: 'Trichoderma',
  },
  {
    id: 'rabi_onion',
    nameEn: 'Rabi Onion (Bhima Shakti / N-53)',
    nameMr: 'रब्बी कांदा (भीमा शक्ती / एन-५३)',
    categoryEn: 'Vegetable',
    categoryMr: 'भाजीपाला',
    season: 'rabi',
    zones: ['walwa', 'karad', 'shirala', 'deccan'],
    sowingMonths: [10, 11, 0], // Transplanting Nov-Jan
    prepMonths: [9, 10], // Nursery Oct-Nov
    harvestMonths: [2, 3, 4], // Mar-May
    durationDays: 130,
    seedRateEn: '3.5–4 kg nursery seed / acre',
    seedRateMr: '३.५ ते ४ किलो रोपवाटिका बियाणे / एकर',
    spacingEn: '15 × 10 cm on raised flat beds',
    spacingMr: '१५ × १० सेंमी गादी वाफ्यावर लागण',
    soilPrefEn: 'Sandy loam to medium black soil (rich in organic matter)',
    soilPrefMr: 'भुसभुशीत, उत्तम निचऱ्याची मध्यम जमीन',
    recommendedInputsEn: 'Sulphur + 10:26:26 + 0:52:34 + Thrips Shield',
    recommendedInputsMr: 'सल्फर + १०:२६:२६ + ०:५२:३४ + फुलकिडे नियंत्रण',
    localTipEn:
      'Transplant 45-day healthy seedlings after dipping roots in Carbendazim + Humic solution; add Bentonite Sulphur for storage shelf life.',
    localTipMr:
      '४५ दिवसांची निरोगी रोपे बुरशीनाशक व ह्युमिकच्या द्रावणात बुडवून लावा; कांदा टिकाऊ होण्यासाठी सल्फरचा वापर करा.',
    catalogQuery: 'Sulphur',
  },
  {
    id: 'rabi_jowar',
    nameEn: 'Rabi Sorghum / Jowar (Phule Vasudha)',
    nameMr: 'रब्बी ज्वारी (फुले वसुधा / मालदांडी)',
    categoryEn: 'Rabi Cereal',
    categoryMr: 'रब्बी धान्य',
    season: 'rabi',
    zones: ['shirala', 'walwa', 'karad', 'deccan'],
    sowingMonths: [8, 9, 10], // Sep-Nov
    prepMonths: [7, 8],
    harvestMonths: [1, 2], // Feb-Mar
    durationDays: 120,
    seedRateEn: '4–5 kg / acre',
    seedRateMr: '४ ते ५ किलो / एकर',
    spacingEn: '45 × 15 cm',
    spacingMr: '४५ × १५ सेंमी',
    soilPrefEn: 'Medium to deep black rainfed or protective-irrigated soil',
    soilPrefMr: 'मध्यम ते खोल काळी कोरडवाहू किंवा संरक्षित सिंचन जमीन',
    recommendedInputsEn: '10:26:26 + Azospirillum + Zinc',
    recommendedInputsMr: '१०:२६:२६ + ॲझोस्पिरिलम + झिंक',
    localTipEn:
      'Conserve soil moisture by shallow inter-cultivation at 25 and 45 days; thin plants early for bold earheads and nutritious fodder.',
    localTipMr:
      'ओलावा टिकवण्यासाठी २५ व ४५ दिवसांनी कोळपणी करा; टपोरे दाणे व सकस कडब्यासाठी वेळेवर विरळणी करा.',
    catalogQuery: 'Zinc',
  },
  {
    id: 'maize',
    nameEn: 'Maize (Kharif & Rabi Hybrid)',
    nameMr: 'मका (खरीप व रब्बी संकरित)',
    categoryEn: 'Cereal / Fodder',
    categoryMr: 'धान्य / चारा पीक',
    season: 'rabi',
    zones: ['shirala', 'walwa', 'karad', 'shahuwadi', 'deccan'],
    sowingMonths: [5, 6, 9, 10, 1], // Jun-Jul Kharif, Oct-Nov Rabi, Feb Summer
    prepMonths: [4, 8, 0],
    harvestMonths: [8, 9, 1, 2, 4],
    durationDays: 110,
    seedRateEn: '7–8 kg / acre',
    seedRateMr: '७ ते ८ किलो / एकर',
    spacingEn: '60 × 20 cm',
    spacingMr: '६० × २० सेंमी',
    soilPrefEn: 'Fertile, well-aerated sandy loam to medium black soil',
    soilPrefMr: 'भुसभुशीत, उत्तम निचऱ्याची सुपीक जमीन',
    recommendedInputsEn: 'Zinc Sulphate + 19:19:19 + Whorl Pest Control',
    recommendedInputsMr: 'झिंक सल्फेट + १९:१९:१९ + लष्करी अळी नियंत्रण',
    localTipEn:
      'Apply Zinc Sulphate basal dose at sowing and monitor whorl closely from day 15 for early Fall Armyworm control.',
    localTipMr:
      'पेरणीसोबत झिंक सल्फेट बेसल खत द्या आणि १५ दिवसांपासून लष्करी अळीसाठी पोंग्याची नियमित पाहणी करा.',
    catalogQuery: 'Maize',
  },
  {
    id: 'soybean',
    nameEn: 'Soybean (JS-335 / Phule Sangam)',
    nameMr: 'सोयाबीन (जेएस-३३५ / फुले संगम)',
    categoryEn: 'Kharif Oilseed',
    categoryMr: 'खरीप गळीत धान्य',
    season: 'kharif',
    zones: ['shirala', 'walwa', 'karad', 'shahuwadi', 'deccan'],
    sowingMonths: [5, 6], // Jun-Jul
    prepMonths: [4],
    harvestMonths: [8, 9], // Sep-Oct
    durationDays: 100,
    seedRateEn: '26–30 kg / acre',
    seedRateMr: '२६ ते ३० किलो / एकर',
    spacingEn: '45 × 5–7 cm (BBF ridges)',
    spacingMr: '४५ × ५–७ सेंमी (बीबीएफ सरी वरंबा)',
    soilPrefEn: 'Medium black soil on broad-bed furrows (BBF)',
    soilPrefMr: 'बीबीएफ गादी वाफ्यावरील मध्यम काळी जमीन',
    recommendedInputsEn: 'DAP + Sulphur + Rhizobium + PSB Seed Treat',
    recommendedInputsMr: 'डीएपी + सल्फर + रायझोबियम + पीएसबी बीजप्रक्रिया',
    localTipEn:
      'Sow only after 75–100 mm good monsoon rain using BBF planter so excess monsoon water drains cleanly.',
    localTipMr:
      '७५ ते १०० मिमी पावसाची ओल झाल्यावरच बीबीएफ पद्धतीने पेरणी करा जेणेकरून अतिरिक्त पावसाचे पाणी निघून जाईल.',
    catalogQuery: 'Soybean',
  },
  {
    id: 'paddy',
    nameEn: 'Paddy / Rice (Indrayani / Ratnagiri-24)',
    nameMr: 'भात (इंद्रायणी / रत्नागिरी-२४)',
    categoryEn: 'Kharif Cereal',
    categoryMr: 'खरीप तृणधान्य',
    season: 'kharif',
    zones: ['shirala', 'shahuwadi', 'karad'],
    sowingMonths: [5, 6], // Jun-Jul transplanting
    prepMonths: [4, 5], // May nursery
    harvestMonths: [9, 10], // Oct-Nov
    durationDays: 125,
    seedRateEn: '12–15 kg / acre (line transplanting)',
    seedRateMr: '१२ ते १५ किलो / एकर (चारसूत्री लागण)',
    spacingEn: '20 × 15 cm (Char-sutri)',
    spacingMr: '२० × १५ सेंमी (चारसूत्री पद्धत)',
    soilPrefEn: 'Clay loam & terraced paddy bunds',
    soilPrefMr: 'चिकणमाती व बांधाची खाचरे असलेली जमीन',
    recommendedInputsEn: 'Urea-DAP Briquettes + Zinc + Trichoderma',
    recommendedInputsMr: 'युरिया-डीएपी ब्रिकेट्स + झिंक + ट्रायकोडर्मा',
    localTipEn:
      'Adopt four-point (Char-sutri) transplanting and place Urea-DAP briquettes in root zone for 30% nitrogen saving.',
    localTipMr:
      'चारसूत्री भात लागवड पद्धतीचा अवलंब करा व युरिया-डीएपी ब्रिकेट्स मुळांजवळ खचून ३०% खत बचत करा.',
    catalogQuery: 'Urea',
  },
  {
    id: 'turmeric',
    nameEn: 'Turmeric (Salem / Phule Swarupa)',
    nameMr: 'हळद (सेलम / फुले स्वरूपा)',
    categoryEn: 'Spice Crop',
    categoryMr: 'मसाला पीक',
    season: 'kharif',
    zones: ['walwa', 'shirala', 'karad', 'deccan'],
    sowingMonths: [4, 5], // May-Jun
    prepMonths: [3, 4],
    harvestMonths: [0, 1, 2], // Jan-Mar
    durationDays: 255,
    seedRateEn: '800–1,000 kg mother rhizomes / acre',
    seedRateMr: '८०० ते १,००० किलो बेणे (गड्डे) / एकर',
    spacingEn: '4 × 1 ft on raised beds',
    spacingMr: '४ × १ फूट गादी वाफ्यावर लागण',
    soilPrefEn: 'Well-drained loamy black or red soil (zero stagnation)',
    soilPrefMr: 'उत्तम निचऱ्याची भुसभुशीत काळी किंवा तांबडी जमीन',
    recommendedInputsEn: 'Neem Cake + 10:26:26 + Humic + Micronutrients',
    recommendedInputsMr: 'निंबोळी पेंड + १०:२६:२६ + ह्युमिक + सूक्ष्म अन्नद्रव्ये',
    localTipEn:
      'Dip rhizomes in Quinalphos + Carbendazim for 15 minutes before planting on raised beds with inline drip.',
    localTipMr:
      'लागणीपूर्वी हळद बेणे कीटकनाशक व बुरशीनाशक द्रावणात १५ मिनिटे बुडवून गादी वाफ्यावर ठिबकसह लावा.',
    catalogQuery: 'Humic',
  },
  {
    id: 'groundnut',
    nameEn: 'Groundnut (TAG-24 / Phule Pragati)',
    nameMr: 'भुईमूग (टीएजी-२४ / फुले प्रगती)',
    categoryEn: 'Oilseed',
    categoryMr: 'गळीत धान्य',
    season: 'summer',
    zones: ['shirala', 'walwa', 'karad', 'shahuwadi', 'deccan'],
    sowingMonths: [5, 6, 0, 1], // Jun-Jul Kharif & Jan-Feb Summer
    prepMonths: [4, 11],
    harvestMonths: [8, 9, 3, 4],
    durationDays: 110,
    seedRateEn: '40–45 kg kernels / acre',
    seedRateMr: '४० ते ४५ किलो शेंगदाणा बियाणे / एकर',
    spacingEn: '30 × 10 cm',
    spacingMr: '३० × १० सेंमी',
    soilPrefEn: 'Friable sandy loam or light red soil for easy pegging',
    soilPrefMr: 'आऱ्या सहज जमिनीत जाण्यासाठी भुसभुशीत पोयट्याची जमीन',
    recommendedInputsEn: 'Gypsum (Calcium + Sulphur) + Boron + Rhizobium',
    recommendedInputsMr: 'जिप्सम (कॅल्शियम + सल्फर) + बोरॉन + रायझोबियम',
    localTipEn:
      'Apply 200 kg Gypsum/acre at flowering (35–40 days) during earthing up so pods fill cleanly without pops.',
    localTipMr:
      'फुलोऱ्यानंतर (३५–४० दिवसांनी) भर घालताना एकरी २०० किलो जिप्सम द्या, ज्यामुळे शेंगा टपोऱ्या भरतात.',
    catalogQuery: 'Calcium',
  },
  {
    id: 'tomato_chilli',
    nameEn: 'Tomato & Chilli (Hybrid Vegetables)',
    nameMr: 'टोमॅटो व मिरची (संकरित भाजीपाला)',
    categoryEn: 'Horticulture',
    categoryMr: 'फळभाज्या',
    season: 'rabi',
    zones: ['shirala', 'walwa', 'karad', 'shahuwadi', 'deccan'],
    sowingMonths: [5, 6, 9, 10, 1], // Multi-season transplanting
    prepMonths: [4, 8, 0],
    harvestMonths: [7, 8, 11, 0, 1, 3, 4],
    durationDays: 135,
    seedRateEn: '50–60 g hybrid seed / acre (pro-tray nursery)',
    seedRateMr: '५० ते ६० ग्रॅम संकरित बियाणे / एकर (रोपवाटिका)',
    spacingEn: '4 × 1.5 ft with silver-black mulch',
    spacingMr: '४ × १.५ फूट मल्चिंग पेपरसह लागवड',
    soilPrefEn: 'Loamy soil on raised beds with drip & mulch',
    soilPrefMr: 'ठिबक व मल्चिंगसह गादी वाफ्यावरील भुसभुशीत जमीन',
    recommendedInputsEn: '19:19:19 + 13:0:45 + Calcium Nitrate + Yellow Sticky Traps',
    recommendedInputsMr: '१९:१९:१९ + १३:०:४५ + कॅल्शियम नायट्रेट + पिवळे चिकट सापळे',
    localTipEn:
      'Install 15 yellow/blue sticky traps per acre from day 1 of transplanting to curb whitefly and leaf-curl virus early.',
    localTipMr:
      'लागवडीच्या पहिल्या दिवसापासून एकरी १५ पिवळे/निळे चिकट सापळे लावून पांढरी माशी व बोकड्या रोगापासून बचाव करा.',
    catalogQuery: '19:19:19',
  },
  {
    id: 'summer_moong',
    nameEn: 'Summer Green Gram (Moong)',
    nameMr: 'उन्हाळी मूग (वैभव / पीकेव्ही एकेएम-४)',
    categoryEn: 'Summer Pulse',
    categoryMr: 'उन्हाळी कडधान्य',
    season: 'summer',
    zones: ['walwa', 'karad', 'shirala', 'deccan'],
    sowingMonths: [1, 2, 5], // Feb-Mar summer & Jun kharif
    prepMonths: [0, 4],
    harvestMonths: [3, 4, 7], // Apr-May
    durationDays: 68,
    seedRateEn: '6–7 kg / acre',
    seedRateMr: '६ ते ७ किलो / एकर',
    spacingEn: '30 × 10 cm',
    spacingMr: '३० × १० सेंमी',
    soilPrefEn: 'Light to medium well-drained irrigated soil',
    soilPrefMr: 'हलकी ते मध्यम ओलिताची जमीन',
    recommendedInputsEn: 'Rhizobium + DAP + 19:19:19 Foliar Spray',
    recommendedInputsMr: 'रायझोबियम + डीएपी + १९:१९:१९ फवारणी',
    localTipEn:
      'Short 65–70 day summer catch crop adds natural nitrogen before Kharif sugarcane or soybean.',
    localTipMr:
      '६५–७० दिवसांचे हे उन्हाळी पीक खरीप पेरणीपूर्वी जमिनीत नैसर्गिक नत्र व सेंद्रिय कर्ब वाढवते.',
    catalogQuery: '19:19:19',
  },
  {
    id: 'watermelon',
    nameEn: 'Watermelon & Muskmelon',
    nameMr: 'कलिंगड व खरबूज (उन्हाळी)',
    categoryEn: 'Summer Fruit',
    categoryMr: 'उन्हाळी फळपीक',
    season: 'summer',
    zones: ['walwa', 'karad', 'shirala', 'deccan'],
    sowingMonths: [10, 11, 0, 1], // Nov-Feb for peak summer harvest
    prepMonths: [9, 10],
    harvestMonths: [1, 2, 3, 4],
    durationDays: 80,
    seedRateEn: '300–350 g hybrid seed / acre',
    seedRateMr: '३०० ते ३५० ग्रॅम संकरित बियाणे / एकर',
    spacingEn: '5 × 1.5 ft with mulch',
    spacingMr: '५ × १.५ फूट मल्चिंगसह',
    soilPrefEn: 'Warm sandy loam with good drainage',
    soilPrefMr: 'उत्तम निचऱ्याची भुसभुशीत व उबदार जमीन',
    recommendedInputsEn: '0:52:34 + 0:0:50 + Boron + Fruit Fly Trap',
    recommendedInputsMr: '०:५२:३४ + ०:०:५० + बोरॉन + फळमाशी सापळा',
    localTipEn:
      'November–January planting hits peak March–April market rates; switch to 0:0:50 + Boron during fruit sizing for sweet red flesh.',
    localTipMr:
      'नोव्हेंबर–जानेवारी लागवड केल्यास मार्च–एप्रिलमध्ये उत्तम बाजारभाव मिळतो; फळ पोसताना ०:०:५० व बोरॉन द्या.',
    catalogQuery: '0:0:50',
  },
];

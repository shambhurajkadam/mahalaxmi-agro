export type AgriculturalSeason = 'kharif' | 'rabi' | 'summer';

export type SoilCropCycle =
  | 'all'
  | 'sugarcane'
  | 'soybean_pulses'
  | 'vegetables_onion'
  | 'orchards_grapes';

export interface SoilSeasonMeta {
  id: AgriculturalSeason;
  labelEn: string;
  labelMr: string;
  monthsEn: string;
  monthsMr: string;
  focusEn: string;
  focusMr: string;
}

export interface SoilHealthPractice {
  id: string;
  season: AgriculturalSeason | 'all';
  cropCycle: SoilCropCycle;
  titleEn: string;
  titleMr: string;
  cadenceEn: string;
  cadenceMr: string;
  actionEn: string;
  actionMr: string;
  recommendedInputsEn: string;
  recommendedInputsMr: string;
  benefitEn: string;
  benefitMr: string;
  catalogQuery: string;
}

export const SOIL_SEASONS: SoilSeasonMeta[] = [
  {
    id: 'kharif',
    labelEn: 'Kharif (Monsoon)',
    labelMr: 'खरीप (पावसाळा)',
    monthsEn: 'Jun – Oct',
    monthsMr: 'जून – ऑक्टो',
    focusEn: 'Prevent root-zone waterlogging, build microbial activity & slow nitrogen leaching.',
    focusMr: 'मुळांभोवती पाणी साचणे टाळा, जिवाणू वाढवा आणि नत्र वाहून जाणे रोखा.',
  },
  {
    id: 'rabi',
    labelEn: 'Rabi (Winter)',
    labelMr: 'रब्बी (हिवाळा)',
    monthsEn: 'Nov – Feb',
    monthsMr: 'नोव्हें – फेब्रु',
    focusEn: 'Unlock bound phosphorus, maintain soil moisture & boost root warmth during cool nights.',
    focusMr: 'स्थिर स्फुरद मोकळे करा, जमिनीत ओलावा टिकवा आणि थंडीत मुळांची वाढ सुधारा.',
  },
  {
    id: 'summer',
    labelEn: 'Summer / Pre-Monsoon',
    labelMr: 'उन्हाळी / पूर्व-हंगामी',
    monthsEn: 'Mar – May',
    monthsMr: 'मार्च – मे',
    focusEn: 'Deep-plough to expose pupae, raise organic carbon & buffer soil before first rains.',
    focusMr: 'खोल नांगरटीने किडीचे कोष नष्ट करा, सेंद्रिय कर्ब वाढवा व पेरणीपूर्व मशागत करा.',
  },
];

export const SOIL_CROP_CYCLES: Array<{
  id: SoilCropCycle;
  labelEn: string;
  labelMr: string;
}> = [
  { id: 'all', labelEn: 'All Crops (General Cycle)', labelMr: 'सर्व पिके (सामान्य चक्र)' },
  { id: 'sugarcane', labelEn: 'Sugarcane & Ratoon Cycle', labelMr: 'ऊस व खोडवा चक्र' },
  { id: 'soybean_pulses', labelEn: 'Soybean, Maize & Pulses', labelMr: 'सोयाबीन, मका व कडधान्ये' },
  { id: 'vegetables_onion', labelEn: 'Onion, Tomato & Vegetables', labelMr: 'कांदा, टोमॅटो व भाजीपाला' },
  { id: 'orchards_grapes', labelEn: 'Grapes, Turmeric & Orchards', labelMr: 'द्राक्षे, हळद व फळबागा' },
];

export function detectCurrentSeason(date = new Date()): AgriculturalSeason {
  const month = date.getMonth() + 1;
  if (month >= 6 && month <= 10) return 'kharif';
  if (month >= 11 || month <= 2) return 'rabi';
  return 'summer';
}

export const SOIL_HEALTH_PRACTICES: SoilHealthPractice[] = [
  {
    id: 'kharif-trichoderma-compost',
    season: 'kharif',
    cropCycle: 'all',
    titleEn: 'Enrich FYM with Trichoderma Before Sowing',
    titleMr: 'पेरणीपूर्वी शेणखतात ट्रायकोडर्मा मिसळा',
    cadenceEn: 'Once per monsoon start',
    cadenceMr: 'प्रत्येक खरीप हंगामात एकदा',
    actionEn:
      'Mix 2 kg Trichoderma viride into 500 kg well-decomposed farmyard manure (FYM) under shade for 7 days and broadcast along rows before sowing.',
    actionMr:
      '५०० किलो कुजलेल्या शेणखतात २ किलो ट्रायकोडर्मा सावलीत ७ दिवस मुरवून पेरणीपूर्वी सरीतून द्या.',
    recommendedInputsEn: 'Trichoderma Viride + Well-rotted FYM + Vermicompost',
    recommendedInputsMr: 'ट्रायकोडर्मा व्हिरिडी + कुजलेले शेणखत + गांडूळ खत',
    benefitEn: 'Suppresses root rot, collar rot, and soil-borne wilt during heavy rains.',
    benefitMr: 'अतिपावसात होणारी मुळकुज, कॉलर रॉट आणि मर रोग नैसर्गिकरीत्या नियंत्रित करते.',
    catalogQuery: 'Bio',
  },
  {
    id: 'kharif-rhizobium-psb',
    season: 'kharif',
    cropCycle: 'soybean_pulses',
    titleEn: 'Rhizobium + PSB Seed & Soil Inoculation',
    titleMr: 'रायझोबियम व PSB जिवाणू बीजप्रक्रिया',
    cadenceEn: 'Every pulse/soybean sowing',
    cadenceMr: 'प्रत्येक सोयाबीन/कडधान्य पेरणीला',
    actionEn:
      'Coat soybean, tur, or gram seeds with Rhizobium & Phosphate Solubilizing Bacteria (PSB) 30 minutes before sowing under shade.',
    actionMr:
      'पेरणीपूर्वी ३० मिनिटे सावलीत सोयाबीन किंवा तूर बियाण्याला रायझोबियम व PSB चोळा.',
    recommendedInputsEn: 'Rhizobium Liquid + PSB Consortium',
    recommendedInputsMr: 'रायझोबियम द्रव + PSB जिवाणू खत',
    benefitEn: 'Fixes atmospheric nitrogen naturally in root nodules and cuts DAP need by 15–20%.',
    benefitMr: 'मुळावरील गाठीतून नत्र स्थिरीकरण वाढते आणि DAP खताची १५–२०% बचत होते.',
    catalogQuery: 'Bio',
  },
  {
    id: 'kharif-cane-trash-decomposer',
    season: 'kharif',
    cropCycle: 'sugarcane',
    titleEn: 'In-Situ Cane Trash & Bio-Decomposer Cycle',
    titleMr: 'उसाचे पाचट कुजविणे व जिवाणू संवर्धन',
    cadenceEn: 'Every 45 days in wet soil',
    cadenceMr: 'ओलाव्याच्या वेळी दर ४५ दिवसांनी',
    actionEn:
      'Retain sugarcane trash between ridges and drench with decomposing culture + 25 kg single super phosphate per acre instead of burning.',
    actionMr:
      'पाचट न जाळता सरीत दाबून त्यावर वेस्ट डिकंपोजर व प्रति एकर २५ किलो SSP फवारा/सोडा.',
    recommendedInputsEn: 'Bio-Decomposer Culture + SSP + Humic Acid',
    recommendedInputsMr: 'पाचट कुजविणारे जिवाणू + SSP + ह्युमिक अ‍ॅसिड',
    benefitEn: 'Adds 2–3 tonnes organic humus/acre, protects moisture, and feeds earthworms.',
    benefitMr: 'एकरी २–३ टन सेंद्रिय कर्ब मिळतो, ओलावा टिकतो व गांडुळांची संख्या वाढते.',
    catalogQuery: 'Humic',
  },
  {
    id: 'rabi-humic-fulvic-drip',
    season: 'rabi',
    cropCycle: 'all',
    titleEn: 'Humic + Fulvic Acid Root-Zone Drench',
    titleMr: 'ह्युमिक व फुल्व्हिक अ‍ॅसिड आळवणी',
    cadenceEn: 'Every 25–30 days',
    cadenceMr: 'दर २५–३० दिवसांनी',
    actionEn:
      'Run 500 g potassium humate (98%) per acre through drip irrigation or drenching during early vegetative stages to stimulate white root growth.',
    actionMr:
      'वाढीच्या अवस्थेत ठिबकद्वारे किंवा आळवणीतून एकरी ५०० ग्रॅम पोटॅशियम ह्युमेट सोडा.',
    recommendedInputsEn: 'Potassium Humate + Seaweed Extract',
    recommendedInputsMr: 'पोटॅशियम ह्युमेट + सीव्हीड अर्क',
    benefitEn: 'Chelate locked phosphorus and micronutrients in alkaline soils during cool winter months.',
    benefitMr: 'थंडीत जमिनीत अडकलेले स्फुरद व सूक्ष्म अन्नद्रव्ये पिकास सहज उपलब्ध होतात.',
    catalogQuery: 'Humic',
  },
  {
    id: 'rabi-onion-sulphur-mycorrhiza',
    season: 'rabi',
    cropCycle: 'vegetables_onion',
    titleEn: 'VAM Mycorrhiza + Elemental Sulphur Conditioning',
    titleMr: 'मायकोरायझा (VAM) व गंधक वापर',
    cadenceEn: 'At transplanting & 35 DAT',
    cadenceMr: 'लागवडीवेळी व ३५ दिवसांनी',
    actionEn:
      'Apply 4 kg granular Mycorrhiza mixed with 10 kg Bentonite Sulphur per acre at transplanting for onion, garlic, chilli, and tomato plots.',
    actionMr:
      'कांदा, लसूण, मिरची व टोमॅटो लागवडीत एकरी ४ किलो मायकोरायझा व १० किलो सल्फर दाणेदार द्या.',
    recommendedInputsEn: 'VAM Mycorrhiza + Bentonite Sulphur 90%',
    recommendedInputsMr: 'व्हीएएम मायकोरायझा + सल्फर ९०%',
    benefitEn: 'Extends feeder roots deeper, improves onion pungency/shelf life, and balances pH.',
    benefitMr: 'पांढरी मुळी खोल जाते, कांद्याची साठवणूक क्षमता व गुणवत्ता सुधारते व सामू संतुलित राहतो.',
    catalogQuery: 'Sulphur',
  },
  {
    id: 'rabi-orchard-mulch-potash',
    season: 'rabi',
    cropCycle: 'orchards_grapes',
    titleEn: 'Organic Mulching + Compost Tea Basin Recharge',
    titleMr: 'सेंद्रिय आच्छादन व आळ्यातील कर्ब संवर्धन',
    cadenceEn: 'Every 30 days in fruiting belt',
    cadenceMr: 'फळधारणेच्या काळात दर ३० दिवसांनी',
    actionEn:
      'Cover grape, pomegranate, or turmeric beds with dry paddy straw mulch and apply 200 L/acre jeevamrut or enriched bio-slurry via venturi.',
    actionMr:
      'द्राक्ष, डाळिंब किंवा हळद बेडवर भाताच्या पेंढ्याचे आच्छादन करून दर महिन्याला जिवामृत/स्लरी सोडा.',
    recommendedInputsEn: 'Bio-Consortium + Neem Cake + Micronutrient Grade II',
    recommendedInputsMr: 'जिवाणू संमिश्र + निंबोळी पेंड + सूक्ष्म अन्नद्रव्ये',
    benefitEn: 'Prevents root-zone temperature spikes and reduces irrigation frequency by up to 25%.',
    benefitMr: 'मुळांभोवती तापमान स्थिर राहते आणि २५% पर्यंत पाण्याची बचत होते.',
    catalogQuery: 'Micronutrient',
  },
  {
    id: 'summer-deep-ploughing-dhaincha',
    season: 'summer',
    cropCycle: 'all',
    titleEn: 'Summer Deep Ploughing & Dhaincha Green Manuring',
    titleMr: 'उन्हाळी खोल नांगरट व धैंचा हिरवळीचे खत',
    cadenceEn: 'Annually (April – May)',
    cadenceMr: 'दरवर्षी उन्हाळ्यात (एप्रिल–मे)',
    actionEn:
      'Plough fields 20–25 cm deep in April for 15 days of solarization. After pre-monsoon showers, sow Dhaincha or Sunhemp and plough under at 40 days.',
    actionMr:
      'एप्रिलमध्ये खोल नांगरट करून जमीन १५ दिवस तापू द्या; वळवाच्या पावसानंतर धैंचा पेरून ४० दिवसांनी गाडा.',
    recommendedInputsEn: 'Dhaincha / Sunhemp Seed + Gypsum / Neem Cake',
    recommendedInputsMr: 'धैंचा / ताग बियाणे + जिप्सम / निंबोळी पेंड',
    benefitEn: 'Destroys white grub & bollworm pupae while adding 40+ kg/ha natural nitrogen.',
    benefitMr: 'हुमणी व बोंडअळीचे कोष नष्ट होतात व जमिनीत नैसर्गिक नत्र व सेंद्रिय कर्ब वाढतो.',
    catalogQuery: 'Neem',
  },
  {
    id: 'summer-neem-cake-nematode',
    season: 'summer',
    cropCycle: 'vegetables_onion',
    titleEn: 'Neem Cake + Paecilomyces Soil Solarization',
    titleMr: 'निंबोळी पेंड व सूत्रकृमी नियंत्रण प्रक्रिया',
    cadenceEn: 'Before pre-monsoon beds',
    cadenceMr: 'पावसाळी लागवडीपूर्वी १५ दिवस',
    actionEn:
      'Incorporate 100 kg/acre de-oiled Neem Cake mixed with Paecilomyces lilacinus into raised vegetable beds before laying drip laterals.',
    actionMr:
      'गादीवाफे तयार करताना प्रति एकर १०० किलो निंबोळी पेंड व पॅसिलोमायसिस जमिनीत मिसळा.',
    recommendedInputsEn: 'Organic Neem Cake + Bio-Nematicide',
    recommendedInputsMr: 'सेंद्रिय निंबोळी पेंड + जैविक सूत्रकृमी नाशक',
    benefitEn: 'Breaks root-knot nematode cycles and releases slow nitrogen for the first 35 days.',
    benefitMr: 'मुळांवरील गाठी (निमॅटोड) नष्ट होतात व पिकास सुरुवातीचे ३५ दिवस संतुलित नत्र मिळते.',
    catalogQuery: 'Neem',
  },
  {
    id: 'summer-gypsum-drainage',
    season: 'summer',
    cropCycle: 'sugarcane',
    titleEn: 'Gypsum Conditioning for Heavy Black & Saline Soils',
    titleMr: 'काळ्या व क्षारपड जमिनीसाठी जिप्सम प्रक्रिया',
    cadenceEn: 'Every 2 years in summer',
    cadenceMr: 'दर २ वर्षांनी उन्हाळ्यात',
    actionEn:
      'Where black cotton soil turns hard or white salt crusts appear, apply 200–400 kg/acre agricultural Gypsum during summer harrowing.',
    actionMr:
      'चोपण किंवा क्षारपड जमिनीवर उन्हाळी वखरणीवेळी प्रति एकर २००–४०० किलो कृषी जिप्सम मिसळा.',
    recommendedInputsEn: 'Agricultural Gypsum + Elemental Sulphur',
    recommendedInputsMr: 'कृषी जिप्सम + गंधक',
    benefitEn: 'Flocculates tight clay soil, flushes excess sodium during rains, and prevents waterlogging.',
    benefitMr: 'कठीण जमीन भुसभुशीत होते, अतिरिक्त क्षार निचरून जातात आणि मुळांना हवा खेळती राहते.',
    catalogQuery: 'Fertilizer',
  },
  {
    id: 'yearround-soil-testing',
    season: 'all',
    cropCycle: 'all',
    titleEn: 'Annual Soil Health Card & EC/pH Check',
    titleMr: 'वार्षिक माती परीक्षण व pH/EC तपासणी',
    cadenceEn: 'Once every 12 months post-harvest',
    cadenceMr: 'पीक काढणीनंतर दर वर्षी एकदा',
    actionEn:
      'Collect V-shaped composite soil cores (6 inches deep) from 6–8 spots per plot post-harvest and adjust basal NPK & micronutrient doses based on pH/EC.',
    actionMr:
      'पीक निघाल्यावर शेतातील ६–८ ठिकाणांहून ६ इंच खोल माती नमुना तपासून त्यानुसार बेसल खत मात्रा ठरवा.',
    recommendedInputsEn: 'Zinc EDTA + Boron + Ferrous Sulphate (if pH > 7.8)',
    recommendedInputsMr: 'चिलेटेड झिंक + बोरॉन + फेरस सल्फेट',
    benefitEn: 'Stops wasteful over-application of urea/DAP and catches hidden zinc or iron lockup early.',
    benefitMr: 'अनावश्यक रासायनिक खत खर्च वाचतो आणि झिंक व लोहाची कमतरता वेळेत समजते.',
    catalogQuery: 'Micronutrient',
  },
];

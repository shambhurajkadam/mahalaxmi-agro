import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

export type AppLanguage = 'en' | 'mr';

const STORAGE_KEY = 'mahalaxmi_lang_v1';

interface LanguageContextValue {
  language: AppLanguage;
  isMarathi: boolean;
  setLanguage: (lang: AppLanguage) => void;
  toggleLanguage: () => void;
  tr: (en: string, mr: string) => string;
  localizeStock: (status: string) => string;
  localizeAlertType: (alertType: string) => string;
  localizeCategoryName: (name: string) => string;
}

const CATEGORY_MR: Record<string, string> = {
  Fertilizers: 'खते',
  'NPK & Water Soluble': 'NPK व विद्राव्य खते',
  Pesticides: 'कीटकनाशके',
  Fungicides: 'बुरशीनाशके',
  Herbicides: 'तणनाशके',
  Seeds: 'बियाणे',
  'Micronutrients & PGR': 'सूक्ष्म अन्नद्रव्ये व संजीवके',
  'Drip & Irrigation': 'ठिबक व सिंचन साहित्य',
  'Sprayers & Pumps': 'फवारणी पंप व नोझल',
  'Farm Tools': 'शेती अवजारे',
  'Bio & Organic': 'सेंद्रिय व जैविक उत्पादने',
  'Soil Conditioners': 'जमीन सुधारक',
};

const LanguageContext = createContext<LanguageContextValue | null>(null);

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [language, setLanguageState] = useState<AppLanguage>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === 'mr' || saved === 'en') return saved;
    } catch {
      // Ignore storage access failures
    }
    return 'en';
  });

  useEffect(() => {
    document.documentElement.lang = language;
    try {
      localStorage.setItem(STORAGE_KEY, language);
    } catch {
      // Ignore storage errors
    }
  }, [language]);

  const setLanguage = useCallback((lang: AppLanguage) => {
    setLanguageState(lang);
  }, []);

  const toggleLanguage = useCallback(() => {
    setLanguageState((prev) => (prev === 'en' ? 'mr' : 'en'));
  }, []);

  const tr = useCallback(
    (en: string, mr: string) => (language === 'mr' ? mr : en),
    [language]
  );

  const localizeStock = useCallback(
    (status: string) => {
      if (language === 'mr') {
        switch (status) {
          case 'in_stock':
            return 'उपलब्ध';
          case 'low_stock':
            return 'कमी साठा';
          case 'out_of_stock':
            return 'संपले आहे';
          default:
            return status;
        }
      }
      switch (status) {
        case 'in_stock':
          return 'In Stock';
        case 'low_stock':
          return 'Low Stock';
        case 'out_of_stock':
          return 'Out of Stock';
        default:
          return status;
      }
    },
    [language]
  );

  const localizeAlertType = useCallback(
    (alertType: string) => {
      if (language === 'mr') {
        switch (alertType) {
          case 'pest_outbreak':
            return 'कीड प्रादुर्भाव';
          case 'crop_disease':
            return 'पीक रोग';
          case 'pesticide_safety':
            return 'कीटकनाशक सुरक्षितता';
          case 'weather_warning':
            return 'हवामान इशारा';
          case 'seasonal_advisory':
            return 'हंगामी सल्ला';
          case 'fertilizer_advisory':
            return 'खत मार्गदर्शन';
          default:
            return alertType;
        }
      }
      switch (alertType) {
        case 'pest_outbreak':
          return 'Pest Outbreak';
        case 'crop_disease':
          return 'Crop Disease';
        case 'pesticide_safety':
          return 'Pesticide Safety';
        case 'weather_warning':
          return 'Weather Warning';
        case 'seasonal_advisory':
          return 'Seasonal Advisory';
        case 'fertilizer_advisory':
          return 'Fertilizer Advisory';
        default:
          return alertType;
      }
    },
    [language]
  );

  const localizeCategoryName = useCallback(
    (name: string) => {
      if (language !== 'mr') return name;
      return CATEGORY_MR[name] || name;
    },
    [language]
  );

  return (
    <LanguageContext.Provider
      value={{
        language,
        isMarathi: language === 'mr',
        setLanguage,
        toggleLanguage,
        tr,
        localizeStock,
        localizeAlertType,
        localizeCategoryName,
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
};

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    return {
      language: 'en',
      isMarathi: false,
      setLanguage: () => {},
      toggleLanguage: () => {},
      tr: (en: string) => en,
      localizeStock: (s: string) => s,
      localizeAlertType: (a: string) => a,
      localizeCategoryName: (n: string) => n,
    };
  }
  return ctx;
}

import React from 'react';
import { Languages } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';

export const LanguageToggle: React.FC = () => {
  const { language, setLanguage, tr } = useLanguage();

  return (
    <div
      role="group"
      aria-label={tr('Switch language between English and Marathi', 'इंग्रजी व मराठी भाषा निवडा')}
      className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-[#EEF2ED] dark:bg-[#19221D] border border-[#D4DCD5] dark:border-[#2C3A31] shrink-0"
    >
      <span
        aria-hidden="true"
        className="hidden sm:inline-flex items-center justify-center pl-1.5 pr-0.5 text-[#1B5E3A] dark:text-[#6EE7B7]"
      >
        <Languages className="w-3.5 h-3.5" />
      </span>
      <button
        type="button"
        onClick={() => setLanguage('en')}
        aria-pressed={language === 'en'}
        className={`min-h-[34px] px-2.5 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          language === 'en'
            ? 'bg-white dark:bg-[#25332B] text-[#18201B] dark:text-[#F1F5F2] shadow-sm'
            : 'text-[#525E55] dark:text-[#9BB0A1] hover:text-[#18201B] dark:hover:text-white'
        }`}
      >
        EN
      </button>
      <button
        type="button"
        onClick={() => setLanguage('mr')}
        aria-pressed={language === 'mr'}
        className={`min-h-[34px] px-2.5 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          language === 'mr'
            ? 'bg-white dark:bg-[#25332B] text-[#1B5E3A] dark:text-[#6EE7B7] shadow-sm'
            : 'text-[#525E55] dark:text-[#9BB0A1] hover:text-[#18201B] dark:hover:text-white'
        }`}
      >
        मराठी
      </button>
    </div>
  );
};

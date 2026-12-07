import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { useTheme } from '../contexts/ThemeContext';

export const ThemeToggle: React.FC = () => {
  const { isDark, toggleTheme } = useTheme();
  const { tr } = useLanguage();

  return (
    <button
      type="button"
      onClick={toggleTheme}
      className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-[#D4DCD5] dark:border-[#2C3A31] bg-white dark:bg-[#19221D] px-2.5 py-1.5 text-xs font-semibold text-[#18201B] dark:text-[#E7EFE9] hover:border-[#1B5E3A] hover:bg-[#F3F8F4] dark:hover:bg-[#223027] transition-colors cursor-pointer shrink-0"
      aria-label={
        isDark
          ? tr('Switch to Light Mode', 'लाइट मोडवर जा')
          : tr('Switch to Dark Mode', 'डार्क मोडवर जा')
      }
      title={
        isDark
          ? tr('Light Mode', 'लाइट मोड')
          : tr('Dark Mode', 'डार्क मोड')
      }
    >
      {isDark ? (
        <Sun className="w-3.5 h-3.5 text-[#FBBF24] shrink-0" />
      ) : (
        <Moon className="w-3.5 h-3.5 text-[#1B5E3A] shrink-0" />
      )}
      <span className="hidden sm:inline">
        {isDark ? tr('Light', 'लाइट') : tr('Dark', 'डार्क')}
      </span>
    </button>
  );
};

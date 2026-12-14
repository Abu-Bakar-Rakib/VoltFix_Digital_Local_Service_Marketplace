import React, { useState, useRef, useEffect } from 'react';
import { useLanguage } from '../../contexts/LanguageContext';
import { Globe, ChevronDown, Check } from 'lucide-react';

interface LanguageSwitcherProps {
  className?: string;
  compact?: boolean;
}

export const LanguageSwitcher: React.FC<LanguageSwitcherProps> = ({ className = '' }) => {
  const { language, setLanguage } = useLanguage();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const selectLanguage = (lang: 'en' | 'bn') => {
    setLanguage(lang);
    setOpen(false);
  };

  return (
    <div ref={containerRef} className={`relative inline-block ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={language === 'en' ? 'Switch language' : 'ভাষা পরিবর্তন করুন'}
        title={language === 'en' ? 'Switch to বাংলা' : 'Switch to English'}
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-white/10 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-700/80 shadow-sm transition-all"
      >
        <Globe className="w-3.5 h-3.5 text-volt-500 dark:text-cyan-400" />
        <span>{language === 'en' ? 'EN' : 'বাং'}</span>
        <ChevronDown className={`w-3 h-3 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="absolute right-0 mt-1.5 w-36 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-lg py-1 z-50">
          <button
            type="button"
            onClick={() => selectLanguage('en')}
            className={`w-full flex items-center justify-between px-3 py-1.5 text-xs font-semibold transition-colors ${
              language === 'en'
                ? 'text-volt-600 dark:text-cyan-400 bg-slate-50 dark:bg-slate-800/70'
                : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <span>English (EN)</span>
            {language === 'en' && <Check className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => selectLanguage('bn')}
            className={`w-full flex items-center justify-between px-3 py-1.5 text-xs font-semibold transition-colors ${
              language === 'bn'
                ? 'text-volt-600 dark:text-cyan-400 bg-slate-50 dark:bg-slate-800/70'
                : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <span>বাংলা (বাং)</span>
            {language === 'bn' && <Check className="w-3.5 h-3.5" />}
          </button>
        </div>
      )}
    </div>
  );
};

import React, { useState, useRef, useEffect } from 'react';
import { Globe, Search, Check, ChevronDown, Sparkles, X } from 'lucide-react';
import { SUPPORTED_LANGUAGES, type Language } from '../../i18n/languages';
import { useLanguageStore } from '../../store/languageStore';

import { stopSpeaking } from '../../lib/speech';

export default function LanguageSelector({ variant = 'header' }: { variant?: 'header' | 'sidebar' | 'compact' }) {
  const { language, setLanguage, t } = useLanguageStore();
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const dropdownRef = useRef<HTMLDivElement>(null);

  const currentLang = SUPPORTED_LANGUAGES.find(l => l.code === language) || SUPPORTED_LANGUAGES[0];

  // Close dropdown on outside click
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filteredLanguages = SUPPORTED_LANGUAGES.filter(l =>
    l.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    l.nativeName.toLowerCase().includes(searchQuery.toLowerCase()) ||
    l.code.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleSelectLanguage = (code: string) => {
    stopSpeaking();
    setLanguage(code);
    setIsOpen(false);
    setSearchQuery('');
  };

  const popularLanguages = ['en', 'hi', 'gu', 'mr', 'bn', 'ta', 'te', 'ar'];
  const isSidebar = variant === 'sidebar';

  return (
    <div className={`relative ${isSidebar ? 'w-full' : 'inline-block'}`} ref={dropdownRef}>
      {/* Trigger Button */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={`${
          isSidebar ? 'w-full justify-between' : 'justify-center'
        } flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-bold transition-all shadow-xs ${
          isOpen
            ? 'bg-[#125B50] text-white border-[#125B50] ring-2 ring-[#125B50]/20'
            : 'bg-white/90 dark:bg-[#1C3337] border-slate-200 dark:border-[#244146] text-slate-800 dark:text-[#F4F8F6] hover:border-[#125B50]'
        }`}
        title="Select Language / ભાષા પસંદ કરો / भाषा चुनें"
      >
        <div className="flex items-center gap-2 truncate">
          <Globe className={`w-3.5 h-3.5 flex-shrink-0 ${isOpen ? 'text-white' : 'text-[#125B50]'}`} />
          <span className="font-extrabold truncate">{currentLang.nativeName}</span>
          <span className="text-[10px] text-slate-400 font-semibold hidden sm:inline">({currentLang.name})</span>
        </div>
        <ChevronDown className={`w-3 h-3 flex-shrink-0 transition-transform ${isOpen ? 'rotate-180 text-white' : 'text-slate-400'}`} />
      </button>

      {/* Dropdown Modal */}
      {isOpen && (
        <div
          className={`absolute ${
            isSidebar ? 'left-0' : 'right-0'
          } top-full mt-2 w-72 sm:w-80 max-w-[calc(100vw-32px)] bg-white dark:bg-[#142427] border border-slate-200 dark:border-[#244146] rounded-2xl shadow-2xl z-[100] p-3 space-y-3 animate-in fade-in zoom-in-95 duration-150`}
        >
          {/* Header & Search */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-bold text-slate-800 dark:text-slate-200 pb-1 border-b border-slate-100 dark:border-[#1F363A]">
              <div className="flex items-center gap-1.5 text-[#125B50]">
                <Globe className="w-4 h-4" />
                <span className="uppercase tracking-wider text-[11px]">{t('lang.selector_label', 'Select Language / ભાષા')}</span>
              </div>
              <button
                onClick={() => setIsOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t('lang.search_placeholder', 'Search language (e.g. Hindi, ગુજરાતી)...')}
                className="w-full pl-9 pr-3 py-1.5 bg-slate-50 dark:bg-[#1C3337] border border-slate-200 dark:border-[#244146] rounded-xl text-xs text-slate-800 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#125B50]/30 font-medium"
              />
            </div>
          </div>

          {/* Quick Select Popular Chips */}
          {!searchQuery && (
            <div>
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block mb-1.5">
                {t('lang.popular', 'Quick Regional Select')}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {popularLanguages.map(code => {
                  const langItem = SUPPORTED_LANGUAGES.find(l => l.code === code);
                  if (!langItem) return null;
                  const isSelected = language === code;
                  return (
                    <button
                      key={code}
                      onClick={() => handleSelectLanguage(code)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-[#125B50] text-white shadow-xs font-black'
                          : 'bg-slate-100 dark:bg-[#1C3337] text-slate-700 dark:text-slate-200 hover:bg-[#125B50]/10 hover:text-[#125B50]'
                      }`}
                    >
                      {langItem.nativeName}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Languages List */}
          <div className="max-h-60 overflow-y-auto space-y-1 pr-1">
            {filteredLanguages.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-400">
                {t('common.no_results', 'No matching results found')}
              </div>
            ) : (
              filteredLanguages.map(l => {
                const isSelected = language === l.code;
                return (
                  <button
                    key={l.code}
                    onClick={() => handleSelectLanguage(l.code)}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-teal-50 dark:bg-[#1C3337] text-[#125B50] dark:text-teal-300 font-extrabold border border-teal-200 dark:border-teal-700/50'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#1C3337]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="text-sm">{l.flag}</span>
                      <div className="text-left">
                        <span className="font-extrabold text-slate-900 dark:text-white block leading-tight">
                          {l.nativeName}
                        </span>
                        <span className="text-[10px] text-slate-400 font-medium">{l.name}</span>
                      </div>
                    </div>

                    {isSelected && (
                      <span className="w-5 h-5 rounded-full bg-[#125B50] text-white flex items-center justify-center">
                        <Check className="w-3 h-3" />
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

import React, { useState, useMemo, useEffect } from 'react';
import { Languages, Loader2, RotateCcw } from 'lucide-react';
import {
  translateTexts,
  getDefaultTranslateLang,
  getAvailableQuickLangs,
  getLangShortLabel,
  type SupportedTranslateLang,
} from '../services/translationService';

interface TranslateControlProps {
  /** Array of text fields to translate together (e.g. [title, description]) */
  texts: string[];
  /** Called with translated array when active, or null when reverted to original */
  onTranslated: (translated: string[] | null, lang?: SupportedTranslateLang) => void;
  /** Preserve Markdown formatting (headings, bold, links, lists) */
  preserveMarkdown?: boolean;
  /** Optional reset identifier (e.g. item id) to clear active state when item changes */
  itemKey?: string | number;
  /** Optional external active language to keep synced across collapsed/expanded views */
  externalActiveLang?: SupportedTranslateLang | null;
  /** Visual density */
  size?: 'xs' | 'sm';
  /** Optional alignment/extra styling */
  className?: string;
}

export const TranslateControl: React.FC<TranslateControlProps> = ({
  texts,
  onTranslated,
  preserveMarkdown = true,
  itemKey,
  externalActiveLang,
  size = 'sm',
  className = '',
}) => {
  const defaultLang = useMemo(() => getDefaultTranslateLang(), []);
  const quickLangs = useMemo(() => getAvailableQuickLangs(), []);

  const [internalLang, setInternalLang] = useState<SupportedTranslateLang | null>(externalActiveLang ?? null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const activeLang = externalActiveLang !== undefined ? externalActiveLang : internalLang;
  const setActiveLang = (lang: SupportedTranslateLang | null) => setInternalLang(lang);

  // Reset if the underlying item changes (e.g. opening a different Ad modal)
  useEffect(() => {
    setInternalLang(externalActiveLang ?? null);
    setErrorMsg(null);
    setIsLoading(false);
  }, [itemKey]);

  const hasTranslatableContent = texts.some((t) => typeof t === 'string' && t.trim().length > 0);
  if (!hasTranslatableContent) return null;

  const runTranslate = async (lang: SupportedTranslateLang, e: React.MouseEvent) => {
    e.stopPropagation();
    if (isLoading) return;

    setIsLoading(true);
    setErrorMsg(null);
    try {
      const result = await translateTexts(texts, lang, preserveMarkdown);
      setActiveLang(lang);
      onTranslated(result, lang);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Translation failed');
    } finally {
      setIsLoading(false);
    }
  };

  const handleRevert = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isLoading) return;
    setActiveLang(null);
    setErrorMsg(null);
    onTranslated(null);
  };

  const isCompact = size === 'xs';

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className={`inline-flex flex-wrap items-center gap-1.5 ${className}`}
    >
      {!activeLang ? (
        <button
          type="button"
          disabled={isLoading}
          onClick={(e) => runTranslate(defaultLang, e)}
          title={`Translate to ${getLangShortLabel(defaultLang)}`}
          className={`inline-flex items-center gap-1.5 font-semibold text-slate-500 hover:text-brand-blue transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0 rounded-lg hover:bg-slate-100/80 ${
            isCompact ? 'text-[11px] px-2 py-1 min-h-[28px]' : 'text-xs px-2.5 py-1.5 min-h-[34px]'
          }`}
        >
          {isLoading ? (
            <Loader2 className={isCompact ? 'w-3 h-3 animate-spin text-brand-blue' : 'w-3.5 h-3.5 animate-spin text-brand-blue'} />
          ) : (
            <Languages className={isCompact ? 'w-3 h-3 text-slate-400' : 'w-3.5 h-3.5 text-slate-400'} />
          )}
          <span>{isLoading ? 'Translating…' : 'Translate'}</span>
        </button>
      ) : (
        <div className="inline-flex flex-wrap items-center gap-1">
          <button
            type="button"
            disabled={isLoading}
            onClick={handleRevert}
            title="Show original text"
            className={`inline-flex items-center gap-1 font-semibold text-brand-blue hover:text-brand-navy bg-brand-blue/8 hover:bg-brand-blue/12 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0 rounded-lg ${
              isCompact ? 'text-[11px] px-2 py-1 min-h-[28px]' : 'text-xs px-2.5 py-1.5 min-h-[34px]'
            }`}
          >
            {isLoading ? (
              <Loader2 className={isCompact ? 'w-3 h-3 animate-spin' : 'w-3.5 h-3.5 animate-spin'} />
            ) : (
              <RotateCcw className={isCompact ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
            )}
            <span>Original</span>
          </button>

          <span aria-hidden="true" className="text-slate-300 text-xs select-none px-0.5">·</span>

          <div className="inline-flex items-center gap-0.5" role="group" aria-label="Translation language">
            {quickLangs.map((lang) => {
              const isSelected = activeLang === lang.code;
              return (
                <button
                  key={lang.code}
                  type="button"
                  disabled={isLoading}
                  onClick={(e) => {
                    if (isSelected) {
                      e.stopPropagation();
                      return;
                    }
                    runTranslate(lang.code, e);
                  }}
                  title={`Translate to ${lang.name}`}
                  className={`font-bold uppercase tracking-wide rounded-md transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0 ${
                    isCompact ? 'text-[10px] px-1.5 py-0.5 min-h-[24px]' : 'text-[11px] px-2 py-1 min-h-[28px]'
                  } ${
                    isSelected
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  {lang.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {errorMsg && (
        <span className="text-[11px] text-rose-600 font-medium">{errorMsg}</span>
      )}
    </div>
  );
};

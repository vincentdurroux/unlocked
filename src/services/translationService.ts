export type SupportedTranslateLang = 'fr' | 'en' | 'es' | 'de' | 'it' | 'pt' | 'nl';

export const QUICK_TRANSLATE_LANGS: { code: SupportedTranslateLang; label: string; name: string }[] = [
  { code: 'fr', label: 'FR', name: 'Français' },
  { code: 'en', label: 'EN', name: 'English' },
  { code: 'es', label: 'ES', name: 'Español' },
];

const EXTRA_LANG_META: Record<SupportedTranslateLang, { label: string; name: string }> = {
  fr: { label: 'FR', name: 'Français' },
  en: { label: 'EN', name: 'English' },
  es: { label: 'ES', name: 'Español' },
  de: { label: 'DE', name: 'Deutsch' },
  it: { label: 'IT', name: 'Italiano' },
  pt: { label: 'PT', name: 'Português' },
  nl: { label: 'NL', name: 'Nederlands' },
};

const SUPPORTED_SET = new Set<string>(Object.keys(EXTRA_LANG_META));

export function getDefaultTranslateLang(): SupportedTranslateLang {
  try {
    if (typeof navigator !== 'undefined') {
      const langs = Array.isArray(navigator.languages) && navigator.languages.length > 0
        ? navigator.languages
        : [navigator.language];
      for (const raw of langs) {
        if (!raw) continue;
        const base = raw.toLowerCase().split('-')[0];
        if (SUPPORTED_SET.has(base)) {
          return base as SupportedTranslateLang;
        }
      }
    }
  } catch {
    // Fallback below
  }
  return 'en';
}

export function getLangShortLabel(code: SupportedTranslateLang): string {
  return EXTRA_LANG_META[code]?.label || code.toUpperCase();
}

export function getAvailableQuickLangs(): { code: SupportedTranslateLang; label: string; name: string }[] {
  const browserLang = getDefaultTranslateLang();
  if (QUICK_TRANSLATE_LANGS.some((l) => l.code === browserLang)) {
    return QUICK_TRANSLATE_LANGS;
  }
  return [
    { code: browserLang, label: EXTRA_LANG_META[browserLang].label, name: EXTRA_LANG_META[browserLang].name },
    ...QUICK_TRANSLATE_LANGS,
  ];
}

// Fast in-memory + sessionStorage cache so toggling Original/Translated is instant and free
const memoryCache = new Map<string, string[]>();
const SESSION_CACHE_PREFIX = 'unlocked_tr_v1_';

function hashString(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

function buildCacheKey(texts: string[], targetLang: SupportedTranslateLang, preserveMarkdown: boolean): string {
  const joined = texts.join('\u001f');
  return `${targetLang}_${preserveMarkdown ? 'md' : 'txt'}_${texts.length}_${joined.length}_${hashString(joined)}`;
}

function readCached(key: string): string[] | null {
  const mem = memoryCache.get(key);
  if (mem) return mem;
  try {
    const raw = sessionStorage.getItem(SESSION_CACHE_PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      memoryCache.set(key, parsed);
      return parsed;
    }
  } catch {
    // Ignore storage quota or SSR errors
  }
  return null;
}

function writeCached(key: string, translations: string[]): void {
  memoryCache.set(key, translations);
  try {
    sessionStorage.setItem(SESSION_CACHE_PREFIX + key, JSON.stringify(translations));
  } catch {
    // Ignore sessionStorage full errors
  }
}

export async function translateTexts(
  texts: string[],
  targetLang: SupportedTranslateLang,
  preserveMarkdown = true
): Promise<string[]> {
  const safeTexts = texts.map((t) => (typeof t === 'string' ? t : ''));
  if (safeTexts.every((t) => !t.trim())) {
    return safeTexts;
  }

  const cacheKey = buildCacheKey(safeTexts, targetLang, preserveMarkdown);
  const cached = readCached(cacheKey);
  if (cached && cached.length === safeTexts.length) {
    return cached;
  }

  const res = await fetch('/api/translate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      texts: safeTexts,
      targetLang,
      preserveMarkdown,
    }),
  });

  if (!res.ok) {
    let errMsg = 'Could not translate right now.';
    try {
      const data = await res.json();
      if (data?.error) errMsg = data.error;
    } catch {
      // Ignore parse error
    }
    throw new Error(errMsg);
  }

  const data = await res.json();
  if (!Array.isArray(data?.translations) || data.translations.length !== safeTexts.length) {
    throw new Error('Unexpected translation response.');
  }

  writeCached(cacheKey, data.translations);
  return data.translations;
}

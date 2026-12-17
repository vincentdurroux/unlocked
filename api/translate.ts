import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";

const TRANSLATE_LANG_NAMES: Record<string, string> = {
  fr: "French",
  en: "English",
  es: "Spanish",
  de: "German",
  it: "Italian",
  pt: "Portuguese",
  nl: "Dutch",
};

const translateCache = new Map<string, { translations: string[]; ts: number }>();
const TRANSLATE_CACHE_TTL_MS = 1000 * 60 * 60 * 24;
const TRANSLATE_CACHE_MAX = 300;

export default async function handler(req: any, res: any) {
  if (req.method === "OPTIONS") {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    return res.status(200).end();
  }

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed. Use POST." });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(503).json({ error: "Translation service is not configured." });
  }

  let body = req.body;
  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch {
      body = {};
    }
  }

  const rawTargetLang = typeof body?.targetLang === "string" ? body.targetLang.trim().toLowerCase() : "";
  const preserveMarkdown = body?.preserveMarkdown !== false;
  const rawTexts = body?.texts;

  if (!TRANSLATE_LANG_NAMES[rawTargetLang]) {
    return res.status(400).json({ error: "Unsupported target language." });
  }
  if (!Array.isArray(rawTexts) || rawTexts.length === 0 || rawTexts.length > 10) {
    return res.status(400).json({ error: "texts must be a non-empty array of up to 10 strings." });
  }

  const sanitizedTexts = rawTexts.map((t: any) => (typeof t === "string" ? t : "")).map((t: string) => t.slice(0, 10000));
  const totalChars = sanitizedTexts.reduce((acc: number, s: string) => acc + s.length, 0);
  if (totalChars === 0) {
    return res.status(200).json({ translations: sanitizedTexts, targetLang: rawTargetLang });
  }
  if (totalChars > 14000) {
    return res.status(400).json({ error: "Text content exceeds maximum translation length." });
  }

  const cacheKey = `v1_tr_${rawTargetLang}_${preserveMarkdown ? "md" : "txt"}_${sanitizedTexts.join("\u001f")}`;
  const cached = translateCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < TRANSLATE_CACHE_TTL_MS) {
    return res.status(200).json({ translations: cached.translations, targetLang: rawTargetLang, cached: true });
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });

  const targetLangName = TRANSLATE_LANG_NAMES[rawTargetLang];
  const sysInstruction = `You are a precise, natural translator for "MyCityUnlocked", a local expat and community guide app in Valencia, Spain.
Translate each string in the provided JSON array into natural, idiomatic ${targetLangName}.

RULES:
1. Return an array "translations" of the EXACT SAME LENGTH and ORDER as the input array.
2. Keep empty strings as empty strings "".
3. If an item is already written in ${targetLangName}, return it cleanly as-is without adding commentary or quotes.
4. ${preserveMarkdown
    ? "PRESERVE ALL MARKDOWN FORMATTING EXACTLY (# headings, **bold**, *italic*, bullet lists, numbered lists, line breaks, and [label](url) links — translate only the readable link label, NEVER alter URLs)."
    : "Preserve paragraph breaks and line breaks naturally without adding Markdown."
  }
5. Keep proper nouns (business names, street addresses, Valencia neighborhood names), prices, phone numbers, email addresses, and emojis intact.
6. Never add preambles, notes, or explanations — return ONLY the JSON object.`;

  const models = ["gemini-3.1-flash-lite", "gemini-4-hydrogen"];
  let lastError: any = null;

  for (const model of models) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: `Target language: ${targetLangName}\nInput JSON array (${sanitizedTexts.length} items):\n${JSON.stringify(sanitizedTexts)}`,
        config: {
          systemInstruction: sysInstruction,
          responseMimeType: "application/json",
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          temperature: 0.1,
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              translations: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: ["translations"],
          },
        },
      });

      const cleaned = (response.text || "{}").replace(/```json/gi, "").replace(/```/g, "").trim();
      const parsed = JSON.parse(cleaned || "{}");
      if (!Array.isArray(parsed?.translations) || parsed.translations.length !== sanitizedTexts.length) {
        continue;
      }

      const finalTranslations = parsed.translations.map((t: any, idx: number) =>
        typeof t === "string" && sanitizedTexts[idx].trim() ? t : sanitizedTexts[idx]
      );

      if (translateCache.size >= TRANSLATE_CACHE_MAX) {
        const oldestKey = translateCache.keys().next().value;
        if (oldestKey) translateCache.delete(oldestKey);
      }
      translateCache.set(cacheKey, { translations: finalTranslations, ts: Date.now() });

      return res.status(200).json({ translations: finalTranslations, targetLang: rawTargetLang });
    } catch (err: any) {
      lastError = err;
    }
  }

  console.error("[api/translate] Failed:", lastError?.message || lastError);
  return res.status(502).json({ error: "Could not translate this content right now." });
}

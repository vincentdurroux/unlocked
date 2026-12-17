import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";

function detectRequestedLanguages(query: string): string[] {
  if (!query || typeof query !== "string") return [];
  const q = query.toLowerCase();
  const detected: string[] = [];

  if (/\b(fran[cç]ais|fran[cç]aise|fran[cç]aises|french|francophone|francophones)\b/i.test(q)) {
    detected.push("French");
  }
  if (/\b(anglais|anglaise|anglaises|english|anglophone|anglophones|ingles|inglés)\b/i.test(q)) {
    detected.push("English");
  }
  if (/\b(espagnol|espagnole|espagnols|espagnoles|spanish|español|espanol|hispanophone|hispanophones|hispano|castellano|castillan)\b/i.test(q)) {
    detected.push("Spanish");
  }
  if (/\b(allemand|allemande|allemands|allemandes|german|deutsch|germanophone)\b/i.test(q)) {
    detected.push("German");
  }
  if (/\b(italien|italienne|italiens|italiennes|italian|italiano|italophone)\b/i.test(q)) {
    detected.push("Italian");
  }
  if (/\b(portugais|portugaise|portugaises|portuguese|portugu[eê]s|lusophone)\b/i.test(q)) {
    detected.push("Portuguese");
  }
  if (/\b(n[ée]erlandais|n[ée]erlandaise|dutch|hollandais|hollandaise|nederlands)\b/i.test(q)) {
    detected.push("Dutch");
  }
  if (/\b(russe|russes|russian|russophone|ruso)\b/i.test(q)) {
    detected.push("Russian");
  }
  if (/\b(arabe|arabes|arabic|arabophone|[aá]rabe)\b/i.test(q)) {
    detected.push("Arabic");
  }
  if (/\b(chinois|chinoise|chinoises|chinese|mandarin|canton[a-z]+|sinophone)\b/i.test(q)) {
    detected.push("Chinese");
  }
  if (/\b(japonais|japonaise|japonaises|japanese|japone?s)\b/i.test(q)) {
    detected.push("Japanese");
  }

  return detected;
}

function proSpeaksAnyLanguage(pro: any, requestedLanguages: string[]): boolean {
  if (!pro || !Array.isArray(pro.languages) || requestedLanguages.length === 0) return false;

  const proLangs = pro.languages.map((l: any) => (typeof l === "string" ? l.trim().toLowerCase() : ""));

  return requestedLanguages.some(targetLang => {
    const t = targetLang.toLowerCase();
    return proLangs.some((lang: string) => {
      if (!lang) return false;
      if (lang === t) return true;
      if (t === "french" && (lang.includes("fran") || lang.includes("french"))) return true;
      if (t === "english" && (lang.includes("angl") || lang.includes("engl") || lang.includes("ingl"))) return true;
      if (t === "spanish" && (lang.includes("esp") || lang.includes("span") || lang.includes("cast"))) return true;
      if (t === "german" && (lang.includes("allem") || lang.includes("germ") || lang.includes("deutsch"))) return true;
      if (t === "italian" && lang.includes("ital")) return true;
      if (t === "portuguese" && lang.includes("portug")) return true;
      if (t === "dutch" && (lang.includes("dutch") || lang.includes("neerl") || lang.includes("néerl") || lang.includes("holl"))) return true;
      if (t === "russian" && lang.includes("russ")) return true;
      if (t === "arabic" && lang.includes("arab")) return true;
      if (t === "chinese" && lang.includes("chin")) return true;
      if (t === "japanese" && (lang.includes("japon") || lang.includes("japan"))) return true;
      return false;
    });
  });
}

function isQuotaOrRateLimitError(error: any): boolean {
  if (!error) return false;
  const status = error.status || error.statusCode || error.code;
  if (status === 429 || status === 503) return true;
  const str = `${error.message || ""} ${error.stack || ""} ${JSON.stringify(error)}`.toLowerCase();
  return (
    str.includes("429") ||
    str.includes("503") ||
    str.includes("unavailable") ||
    str.includes("high demand") ||
    str.includes("quota") ||
    str.includes("exhausted") ||
    str.includes("resource_exhausted") ||
    str.includes("rate limit") ||
    str.includes("too many requests") ||
    str.includes("overloaded") ||
    str.includes("capacity")
  );
}

// Global in-memory cache for fast repeated queries
const searchCache = new Map<string, { data: any; timestamp: number }>();
const CACHE_TTL_MS = 1000 * 60 * 60 * 2; // 2 hours
const MAX_CACHE_SIZE = 250;

function getCachedResult(key: string): any | null {
  const entry = searchCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.timestamp > CACHE_TTL_MS) {
    searchCache.delete(key);
    return null;
  }
  return entry.data;
}

function setCachedResult(key: string, data: any) {
  if (searchCache.size >= MAX_CACHE_SIZE) {
    const oldest = searchCache.keys().next().value;
    if (oldest) searchCache.delete(oldest);
  }
  searchCache.set(key, { data, timestamp: Date.now() });
}

export async function processSearch(
  query: string,
  professionals: any[],
  conversationHistory: { role: "user" | "jane"; text: string }[] = [],
  learningRules: any[] = []
) {
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    const missingErr: any = new Error("GEMINI_API_KEY is not configured on the server.");
    missingErr.status = 503;
    throw missingErr;
  }

  const trimmedQuery = typeof query === "string" ? query.trim().slice(0, 400) : "";
  if (!trimmedQuery || !professionals || !Array.isArray(professionals)) {
    return { exactMatchFound: false, summaryMessage: null, followUpQuestion: "", suggestedReplies: [], results: [] };
  }

  const safeHistory = Array.isArray(conversationHistory)
    ? conversationHistory
        .filter((t) => t && (t.role === "user" || t.role === "jane") && typeof t.text === "string" && t.text.trim())
        .slice(-8)
        .map((t) => ({ role: t.role, text: t.text.replace(/[\r\n]+/g, " ").trim().slice(0, 280) }))
    : [];

  const activeRules = Array.isArray(learningRules)
    ? learningRules
        .filter((r) => r && r.active !== false && typeof r.trigger === "string" && r.trigger.trim())
        .slice(0, 25)
    : [];

  const fullUserConversation = [
    ...safeHistory.filter((t) => t.role === "user").map((t) => t.text),
    trimmedQuery,
  ].join(" ");

  const cleanKey = fullUserConversation.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const rulesSig = activeRules.map((r: any) => String(r.id || r.trigger || "").slice(0, 18)).join(",");
  const cacheKey = `v9_ml_chat_${cleanKey}__${professionals.length}__${rulesSig.slice(0, 60)}`;
  const cached = getCachedResult(cacheKey);
  if (cached) {
    return cached;
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const cleanCell = (val: any, maxLen = 190) =>
    String(val ?? '')
      .replace(/[|\r\n]+/g, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim()
      .slice(0, maxLen);

  const directoryRows = professionals.slice(0, 300).map((p: any) => {
    const cats = Array.isArray(p.categories) && p.categories.length > 0
      ? p.categories.join(', ')
      : (p.category || p.profession || '');
    const langs = Array.isArray(p.languages) ? p.languages.join(', ') : '';
    const quals = Array.isArray(p.top_qualities) ? p.top_qualities.slice(0, 3).join(', ') : '';
    return [
      cleanCell(p.id, 40),
      cleanCell(p.name, 55),
      cleanCell(p.company_name, 45),
      cleanCell(cats, 55),
      cleanCell(langs, 45),
      cleanCell(p.location, 40),
      p.is_recommended === false ? '0' : '1',
      cleanCell(quals, 65),
      cleanCell(p.bio || p.description, 190)
    ].join('|');
  }).join('\n');

  const rulesBlock = activeRules.length > 0
    ? `\n\nADMIN LEARNED RULES:\n${activeRules.map((r: any, idx: number) => `${idx + 1}. When user asks about "${cleanCell(r.trigger, 120)}": ${cleanCell(r.instruction, 220)}`).join('\n')}`
    : '';

  const userTurnCount = safeHistory.filter((t) => t.role === "user").length + 1;
  const isRefinementTurn = safeHistory.length > 0;

  const sysInstruction = `You are Jane, the AI matching & conversational refinement assistant for "MyCityUnlocked", a local professionals directory in Valencia, Spain.
Match ALL relevant professionals from the pipe-delimited directory (ID|Name|Company|Category|Languages|Location|Rec|Qualities|Bio) to the user's FULL conversation.

RULES:
1. NO REVIEW BIAS: Score purely on objective specialty, symptom/need fit, location, qualities, and language.
2. CONVERSATION MEMORY: Combine ALL prior user requirements with the latest refinement turn.
3. MULTILINGUAL SYNONYMS (EN/FR/ES/CA): Recognize all translations across English, French, Spanish, and Catalan.
4. SPOKEN LANGUAGE (HIGHEST PRIORITY): If a spoken language is requested anywhere in the conversation and matching pros speak it, ONLY return those speakers (score 75-100).
5. COMPREHENSIVE SCORING: Return ALL matching pros (Rec=1 at 85-95, Rec=0 at 70-80, adjacent 20-50). Omit score 0 entries.
6. CONVERSATIONAL FOLLOW-UP: Provide 1 short clarifying question ("followUpQuestion", max 16 words) and 2-4 short clickable "suggestedReplies" (2-4 words each) in the EXACT SAME LANGUAGE as the user's conversation ONLY when narrowing down would help and turn < 4. Never re-ask already specified criteria.
7. MULTILINGUAL LANGUAGE MIRRORING & CONCISE OUTPUT: Detect the language of the user's conversation (French, Spanish, English, German, Italian, Portuguese, Dutch, etc.) and ALWAYS write "summaryMessage" (max 24 words), "followUpQuestion", "suggestedReplies", and each "reasonUrlExcerpt" (max 15 words) in that EXACT SAME USER LANGUAGE (defaulting to English only if completely language-neutral). Set exactMatchFound=true if any result has score >= 40.${rulesBlock}`;

  const models = isRefinementTurn
    ? ["gemini-4-hydrogen", "gemini-3.1-flash-lite"]
    : ["gemini-3.1-flash-lite", "gemini-4-hydrogen"];
  let lastError: any = null;
  let responseText = "";

  const isTransient503 = (err: any) => {
    const st = err?.status || err?.statusCode || err?.code;
    if (st === 503) return true;
    const msg = String(err?.message || "").toLowerCase();
    return msg.includes("503") || msg.includes("unavailable") || msg.includes("high demand");
  };

  const historyText = safeHistory.length > 0
    ? `CONVERSATION HISTORY:\n${safeHistory.map((t) => `${t.role === "user" ? "User" : "Jane"}: ${t.text}`).join("\n")}\n\nLATEST USER REFINEMENT: "${trimmedQuery}"`
    : `Query: "${trimmedQuery}"`;

  const callWithTimeout = async (modelName: string, timeoutMs: number) => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const timeoutPromise = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        const timeoutErr: any = new Error(`Model ${modelName} timed out after ${timeoutMs}ms`);
        timeoutErr.status = 504;
        reject(timeoutErr);
      }, timeoutMs);
    });
    const thinkingLevel = modelName.startsWith("gemini-4") ? ThinkingLevel.LOW : ThinkingLevel.MINIMAL;
    try {
      return await Promise.race([
        ai.models.generateContent({
          model: modelName,
          contents: `${historyText}\n\nID|Name|Company|Category|Languages|Location|Rec|Qualities|Bio\n${directoryRows}`,
          config: {
            systemInstruction: sysInstruction,
            responseMimeType: "application/json",
            thinkingConfig: { thinkingLevel },
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                exactMatchFound: { type: Type.BOOLEAN },
                summaryMessage: { type: Type.STRING },
                followUpQuestion: { type: Type.STRING },
                suggestedReplies: { type: Type.ARRAY, items: { type: Type.STRING } },
                results: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      id: { type: Type.STRING },
                      score: { type: Type.INTEGER },
                      reasonUrlExcerpt: { type: Type.STRING }
                    },
                    required: ["id", "score", "reasonUrlExcerpt"]
                  }
                }
              },
              required: ["exactMatchFound", "summaryMessage", "followUpQuestion", "suggestedReplies", "results"]
            }
          }
        }),
        timeoutPromise,
      ]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  };

  for (let i = 0; i < models.length && !responseText; i++) {
    const modelName = models[i];
    const maxTries = 2;
    const timeoutMs = modelName === "gemini-3.1-flash-lite" ? 9000 : 14000;

    for (let attempt = 1; attempt <= maxTries; attempt++) {
      try {
        const response = await callWithTimeout(modelName, timeoutMs);
        if (response && response.text) {
          responseText = response.text;
          break;
        }
      } catch (err: any) {
        lastError = err;
        if (attempt < maxTries && isTransient503(err)) {
          const backoffMs = i === 0 ? 800 : 1200;
          await new Promise((resolve) => setTimeout(resolve, backoffMs));
          continue;
        }
        break;
      }
    }
  }

  if (!responseText) {
    throw lastError || new Error("Jane AI model failed to generate a response.");
  }

  let parsedData: any = {};
  try {
    const cleaned = responseText.replace(/```json/gi, "").replace(/```/g, "").trim();
    parsedData = JSON.parse(cleaned || "{}");
  } catch {
    const firstBrace = responseText.indexOf("{");
    const lastBrace = responseText.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      parsedData = JSON.parse(responseText.slice(firstBrace, lastBrace + 1));
    }
  }

  let results: any[] = Array.isArray(parsedData?.results) ? parsedData.results : [];
  let exactMatchFound = typeof parsedData?.exactMatchFound === "boolean" ? parsedData.exactMatchFound : true;
  let summaryMessage: string | null = parsedData?.summaryMessage || null;
  let followUpQuestion: string = typeof parsedData?.followUpQuestion === "string" ? parsedData.followUpQuestion.trim().slice(0, 140) : "";
  let suggestedReplies: string[] = Array.isArray(parsedData?.suggestedReplies)
    ? parsedData.suggestedReplies.filter((s: any) => typeof s === "string" && s.trim()).map((s: string) => s.trim().slice(0, 42)).slice(0, 4)
    : [];

  results = results.filter((r: any) => r && r.id != null && (Number(r.score) || 0) > 0);

  const requestedLangs = detectRequestedLanguages(fullUserConversation);
  if (requestedLangs.length > 0) {
    const proLookup: Record<string, any> = {};
    professionals.forEach((p: any) => {
      if (p && p.id != null) proLookup[String(p.id)] = p;
    });

    const matchingSpeakers = results.filter((r: any) => {
      if ((r.score || 0) <= 0) return false;
      const pro = proLookup[String(r.id)];
      return pro && proSpeaksAnyLanguage(pro, requestedLangs);
    });

    if (matchingSpeakers.length > 0) {
      results = results
        .filter((r: any) => {
          const pro = proLookup[String(r.id)];
          return pro && proSpeaksAnyLanguage(pro, requestedLangs);
        })
        .map((r: any) => ({ ...r, score: Math.max(r.score || 0, 75) }));
      exactMatchFound = true;
    }
  }

  if (!results.some((r: any) => (r.score || 0) >= 40)) {
    exactMatchFound = false;
  }

  if (results.length <= 2 || userTurnCount >= 4) {
    followUpQuestion = "";
    suggestedReplies = [];
  }

  const outputPayload = { exactMatchFound, summaryMessage, followUpQuestion, suggestedReplies, results };
  setCachedResult(cacheKey, outputPayload);
  return outputPayload;
}

// Vercel Serverless Function handler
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

  let body = req.body;
  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch {
      body = {};
    }
  }

  const { query, professionals, conversationHistory, learningRules } = body || {};

  try {
    const result = await processSearch(query, professionals, conversationHistory, learningRules);
    return res.status(200).json(result);
  } catch (error: any) {
    console.error("[api/search] Jane Gemini AI matching error:", error?.message || error);
    const status = Number(error?.status || error?.statusCode) || 500;
    const errLower = String(error?.message || "").toLowerCase();
    if (status === 503 || errLower.includes("503") || errLower.includes("unavailable") || errLower.includes("high demand")) {
      return res.status(503).json({
        error: "Jane is experiencing high demand right now! Please wait a few seconds and try again."
      });
    }
    if (isQuotaOrRateLimitError(error)) {
      return res.status(429).json({
        error: "Jane is currently very busy! Please wait a few seconds and try again."
      });
    }
    if (status === 504) {
      return res.status(504).json({
        error: "Jane is taking longer than expected right now. Please try again in a few seconds."
      });
    }
    const safeStatus = status >= 400 && status < 600 ? status : 500;
    return res.status(safeStatus).json({
      error: error?.message || "Jane AI search is temporarily unavailable. Please try again shortly."
    });
  }
}

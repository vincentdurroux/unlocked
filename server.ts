import express from "express";
import http from "http";
import path from "path";
import fs from "fs";
import type { ViteDevServer } from "vite";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";
import type { Resend } from "resend";
import dotenv from "dotenv";

dotenv.config();

// Language helper functions for AI matching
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
  const str = `${error.message || ""} ${error.stack || ""}`.toLowerCase();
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
    str.includes("capacity") ||
    str.includes("resource has been exhausted")
  );
}

function extractJsonFromModelResponse(rawText: string): any {
  if (!rawText) return {};
  try {
    return JSON.parse(rawText);
  } catch (_) {}
  const match = rawText.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
  if (match) {
    try {
      return JSON.parse(match[1]);
    } catch (_) {}
  }
  const firstBrace = rawText.indexOf('{');
  const lastBrace = rawText.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    try {
      return JSON.parse(rawText.slice(firstBrace, lastBrace + 1));
    } catch (_) {}
  }
  return {};
}

async function startServer() {
  const app = express();
  const portArgIdx = process.argv.indexOf("--port");
  const portEqualsArg = process.argv.find((arg) => arg.startsWith("--port="));
  const cliPort =
    portArgIdx !== -1
      ? Number(process.argv[portArgIdx + 1])
      : portEqualsArg
        ? Number(portEqualsArg.slice("--port=".length))
        : NaN;
  const PORT = Number.isFinite(cliPort) && cliPort > 0
    ? cliPort
    : (process.env.NODE_ENV === "production" ? (Number(process.env.PORT) || 3000) : 3000);

  app.use(express.json({ limit: "10mb" }));
  app.use(express.urlencoded({ extended: true, limit: "10mb" }));

  // Lazily initialize Gemini to prevent the server from crashing on boot if the API key is missing
  let aiClient: GoogleGenAI | null = null;
  const getAiClient = (): GoogleGenAI => {
    if (!aiClient) {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        throw new Error("La clé d'API Google Gemini est manquante. Veuillez la configurer dans l'onglet des Paramètres.");
      }
      aiClient = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          }
        }
      });
    }
    return aiClient;
  };

  // In-memory query cache for AI matching to save 100% of tokens and quota on identical or repeated queries
  const aiSearchCache = new Map<string, { data: any; timestamp: number }>();
  const AI_CACHE_TTL_MS = 1000 * 60 * 60 * 6; // 6 hours cache TTL
  const MAX_CACHE_ENTRIES = 300;

  const getCachedSearch = (key: string): any | null => {
    const entry = aiSearchCache.get(key);
    if (!entry) return null;
    if (Date.now() - entry.timestamp > AI_CACHE_TTL_MS) {
      aiSearchCache.delete(key);
      return null;
    }
    return entry.data;
  };

  const setCachedSearch = (key: string, data: any) => {
    if (aiSearchCache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = aiSearchCache.keys().next().value;
      if (oldestKey) aiSearchCache.delete(oldestKey);
    }
    aiSearchCache.set(key, { data, timestamp: Date.now() });
  };

  // Deduplicate identical concurrent in-flight AI searches to prevent duplicate Gemini calls
  const inFlightAiSearches = new Map<string, Promise<any>>();

  // Highly robust Gemini content generator with seamless multi-model fallback
  const generateContentWithFallback = async (
    params: {
      contents: any;
      config?: any;
    },
    customModels?: string[]
  ): Promise<any> => {
    // Fast, high-quota fallback chain:
    // 1. gemini-3.1-flash-lite (ThinkingLevel.MINIMAL): fastest (1-3s) & highest free-tier RPM/RPD quota
    // 2. gemini-4-hydrogen (ThinkingLevel.LOW): deep semantic fallback when Flash Lite has a 503 demand spike
    // 3. gemini-4-neon (ThinkingLevel.LOW): secondary fallback if both Flash Lite and Hydrogen are overloaded
    const models = customModels || ["gemini-3.1-flash-lite", "gemini-4-hydrogen", "gemini-4-neon"];
    let lastError: any = null;

    const buildConfigForModel = (modelName: string, rawConfig?: any) => {
      if (!rawConfig) return undefined;
      const cfg = { ...rawConfig };
      if (modelName.startsWith("gemini-4")) {
        delete cfg.temperature;
        delete cfg.topP;
        delete cfg.topK;
        delete cfg.candidateCount;
        // Gemini 4 does not support ThinkingLevel.MINIMAL (returns 400) — clamp to LOW
        if (cfg.thinkingConfig?.thinkingLevel === ThinkingLevel.MINIMAL) {
          cfg.thinkingConfig = { ...cfg.thinkingConfig, thinkingLevel: ThinkingLevel.LOW };
        }
      } else if (modelName === "gemini-3.1-flash-lite") {
        // Flash Lite is fastest and cheapest with MINIMAL (no thinking overhead)
        if (cfg.thinkingConfig) {
          cfg.thinkingConfig = { ...cfg.thinkingConfig, thinkingLevel: ThinkingLevel.MINIMAL };
        }
      }
      return cfg;
    };

    const callModelWithTimeout = async (modelName: string, timeoutMs: number) => {
      const abortCtrl = new AbortController();
      let timer: ReturnType<typeof setTimeout> | null = null;
      const timeoutPromise = new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          abortCtrl.abort();
          const timeoutErr: any = new Error(`Model ${modelName} timed out after ${timeoutMs}ms`);
          timeoutErr.status = 504;
          reject(timeoutErr);
        }, timeoutMs);
      });
      try {
        const modelConfig = buildConfigForModel(modelName, params.config) || {};
        return await Promise.race([
          getAiClient().models.generateContent({
            ...params,
            config: {
              ...modelConfig,
              abortSignal: abortCtrl.signal,
            },
            model: modelName,
          }),
          timeoutPromise,
        ]);
      } finally {
        if (timer) clearTimeout(timer);
      }
    };

    const isRetryableTransient = (err: any) => {
      const st = err?.status || err?.statusCode || err?.code;
      if (st === 503 || st === 504) return true;
      const msg = String(err?.message || "").toLowerCase();
      return (
        msg.includes("503") ||
        msg.includes("504") ||
        msg.includes("timed out") ||
        msg.includes("unavailable") ||
        msg.includes("high demand")
      );
    };

    const attempts: { model: string; status: number | string; ms: number; message: string }[] = [];

    // Try primary model first (with 1 fast backoff retry on transient 503/504 spikes),
    // then seamlessly fall back to the next model in the chain if unavailable or rate-limited
    for (let i = 0; i < models.length; i++) {
      const modelName = models[i];
      const maxTries = 2;
      const timeoutMs = modelName === "gemini-3.1-flash-lite" ? 9000 : 12000;

      for (let attempt = 1; attempt <= maxTries; attempt++) {
        const t0 = Date.now();
        try {
          const response = await callModelWithTimeout(modelName, timeoutMs);
          if (response && response.text) {
            console.log(`[ai] Model ${modelName} succeeded in ${Date.now() - t0}ms`);
            return response;
          }
        } catch (err: any) {
          lastError = err;
          const elapsed = Date.now() - t0;
          const errStatus = err?.status || err?.statusCode || err?.code || "ERR";
          const errMsg = String(err?.message || err).slice(0, 240);
          attempts.push({ model: modelName, status: errStatus, ms: elapsed, message: errMsg });

          if (attempt < maxTries && isRetryableTransient(err)) {
            const backoffMs = i === 0 ? 500 : 900;
            console.warn(`[ai] Model ${modelName} hit transient ${errStatus} in ${elapsed}ms, retrying once in ${backoffMs}ms...`);
            await new Promise((resolve) => setTimeout(resolve, backoffMs));
            continue;
          }

          const nextModel = models[i + 1];
          if (nextModel) {
            console.warn(`[ai] Model ${modelName} failed in ${elapsed}ms (${errStatus}): ${errMsg} -> trying fallback: ${nextModel}`);
          } else {
            console.warn(`[ai] Model ${modelName} failed in ${elapsed}ms (${errStatus}): ${errMsg}`);
          }
          break;
        }
      }
    }

    if (lastError && typeof lastError === "object") {
      lastError.modelAttempts = attempts;
    }
    throw lastError;
  };

  // Lazily initialize Resend to prevent the server from crashing on boot if the API key is missing
  let resendInstance: Resend | null = null;
  const getResendInstance = async (): Promise<Resend> => {
    if (!resendInstance) {
      const apiKey = process.env.RESEND_API_KEY;
      if (!apiKey) {
        throw new Error("La clé d'API Resend est manquante. Veuillez configurer la variable d'environnement RESEND_API_KEY.");
      }
      const { Resend: ResendCtor } = await import("resend");
      resendInstance = new ResendCtor(apiKey);
    }
    return resendInstance;
  };

  // Health check endpoint
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok" });
  });

  // Status check for AI Events Agent configuration
  app.get("/api/search-config", (req, res) => {
    const hasGemini = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim());
    res.json({
      gemini_configured: hasGemini,
      agent_mode: "live-valencia-web-grounding"
    });
  });

  // Resend Email Sending Endpoint
  app.post("/api/send-email", async (req, res) => {
    const { to, subject, html, from } = req.body;

    if (!to || !subject || !html) {
      return res.status(400).json({ error: "Les champs 'to', 'subject' et 'html' sont requis." });
    }

    try {
      const resend = await getResendInstance();
      const sender = from || process.env.RESEND_FROM_EMAIL || "onboarding@resend.dev";
      
      const response = await resend.emails.send({
        from: sender,
        to,
        subject,
        html,
      });

      if (response.error) {
        console.error("[api] Resend API error:", response.error);
        
        // Handle sandbox limits specifically
        const errorMsg = response.error.message || "";
        const isSandboxLimit = errorMsg.toLowerCase().includes("send to") || 
                              errorMsg.toLowerCase().includes("verify your domain") || 
                              response.error.name === "validation_error";

        if (isSandboxLimit) {
          return res.status(400).json({ 
            error: `Resend Sandbox Limit Encountered: "${errorMsg}". Note: Under Resend's free tier sandbox mode, you can only send emails to the email address linked to your Resend account. To send emails to any recipient, you need to verify your custom domain in your Resend Dashboard.`
          });
        }

        return res.status(400).json({ error: errorMsg || "Failed to send email via Resend" });
      }

      return res.json({ success: true, data: response.data });
    } catch (error: any) {
      console.error("[api] Resend email sending error:", error);
      return res.status(500).json({ error: error.message || "La configuration de Resend est incomplète ou erronée." });
    }
  });

  // AI-powered pro matching & conversational refinement endpoint (supports both /api/search and /api/ai-search)
  app.post(["/api/search", "/api/ai-search"], async (req, res) => {
    const rawQuery = typeof req.body?.query === "string" ? req.body.query.trim().slice(0, 400) : "";
    const professionals = Array.isArray(req.body?.professionals) ? req.body.professionals : null;

    if (!rawQuery || !professionals) {
      return res.json({ exactMatchFound: false, summaryMessage: null, followUpQuestion: "", suggestedReplies: [], results: [] });
    }

    // Sanitize optional multi-turn refinement history (max 8 prior turns)
    const rawHistory = Array.isArray(req.body?.conversationHistory) ? req.body.conversationHistory : [];
    const safeHistory: { role: "user" | "jane"; text: string }[] = rawHistory
      .filter((t: any) => t && (t.role === "user" || t.role === "jane") && typeof t.text === "string" && t.text.trim())
      .slice(-8)
      .map((t: any) => ({
        role: t.role === "jane" ? "jane" : "user",
        text: String(t.text).replace(/[\r\n]+/g, " ").trim().slice(0, 280),
      }));

    // Sanitize optional active Admin learning rules (max 25 rules)
    const rawRules = Array.isArray(req.body?.learningRules) ? req.body.learningRules : [];
    const activeRules: {
      id: string;
      trigger: string;
      instruction: string;
      preferredCategories: string[];
      preferredProIds: string[];
      excludedCategories: string[];
    }[] = rawRules
      .filter((r: any) => r && r.active !== false && typeof r.trigger === "string" && r.trigger.trim())
      .slice(0, 25)
      .map((r: any) => ({
        id: String(r.id || "").slice(0, 60),
        trigger: String(r.trigger).replace(/[\r\n|]+/g, " ").trim().slice(0, 160),
        instruction: String(r.instruction || "").replace(/[\r\n|]+/g, " ").trim().slice(0, 280),
        preferredCategories: Array.isArray(r.preferredCategories)
          ? r.preferredCategories.map((c: any) => String(c || "").trim().slice(0, 60)).filter(Boolean).slice(0, 6)
          : [],
        preferredProIds: Array.isArray(r.preferredProIds)
          ? r.preferredProIds.map((id: any) => String(id || "").trim().slice(0, 60)).filter(Boolean).slice(0, 6)
          : [],
        excludedCategories: Array.isArray(r.excludedCategories)
          ? r.excludedCategories.map((c: any) => String(c || "").trim().slice(0, 60)).filter(Boolean).slice(0, 6)
          : [],
      }));

    const query = rawQuery;
    const isRefinementTurn = safeHistory.length > 0;
    const userTurnCount = safeHistory.filter((t) => t.role === "user").length + 1;

    // Combined conversation string (all user turns + latest query) for language, neighborhood, and token matching
    const fullUserConversation = [
      ...safeHistory.filter((t) => t.role === "user").map((t) => t.text),
      query,
    ].join(" ");

    try {
      const qLower = query.toLowerCase().trim();
      const normalizeCatKey = (raw: string) =>
        String(raw || "")
          .trim()
          .toLowerCase()
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "");

      const convNormalized = normalizeCatKey(fullUserConversation);
      const rulesFingerprint = activeRules.map((r) => `${r.id}:${r.trigger.slice(0, 20)}`).join(",");

      // Versioned cache key including directory size, conversation context, and active learning rules
      const cacheKey = `v12_ml_chat_${convNormalized}__${professionals.length}__${rulesFingerprint.length}_${rulesFingerprint.slice(0, 80)}`;
      const cached = getCachedSearch(cacheKey);
      if (cached) {
        console.log(`[ai] Returning cached Jane search result for: "${qLower}"`);
        return res.json(cached);
      }

      // Lightweight language hint strictly for server-side deterministic fallbacks (LLM itself mirrors ANY language)
      const detectUserLangHint = (text: string): "fr" | "es" | "en" => {
        const t = String(text || "").toLowerCase();
        if (/\b(je|j'ai|cherche|besoin|avec|pour|dans|près|pres|parle|parlant|français|francais|médecin|medecin|kiné|kine|plombier|avocat|coiffeur|dentiste|ostéopathe|osteopathe|déménagement|demenagement|fuite|dos|enfants|urgent|quartier|bon|meilleur|recommand)\b|[éèêëàâùûîïôçœ]/i.test(t)) {
          if (/\b(busco|necesito|quiero|para|con|cerca|habla|español|espanol|fontanero|abogado|peluquero|médico|fisioterapeuta|niños|barrio|buen|mejor|recomend)\b|[ñ¿¡]/i.test(t)) {
            return "es";
          }
          return "fr";
        }
        if (/\b(busco|necesito|quiero|para|con|cerca|habla|español|espanol|fontanero|abogado|peluquero|fisioterapeuta|niños|barrio|urgente|dolor|espalda)\b|[ñ¿¡]/i.test(t)) {
          return "es";
        }
        return "en";
      };
      const userLangHint = detectUserLangHint(fullUserConversation);

      const cleanCell = (val: any, maxLen = 190) =>
        String(val ?? "")
          .replace(/[|\r\n]+/g, " ")
          .replace(/\s{2,}/g, " ")
          .trim()
          .slice(0, maxLen);

      const extractProCategories = (p: any): string[] => {
        const out: string[] = [];
        if (Array.isArray(p?.categories)) {
          p.categories.forEach((c: any) => {
            const s = String(c || "").trim();
            if (s) out.push(s);
          });
        }
        if (typeof p?.category === "string" && p.category.trim()) {
          p.category.split(",").forEach((c: string) => {
            const s = c.trim();
            if (s) out.push(s);
          });
        }
        if (typeof p?.profession === "string" && p.profession.trim()) {
          p.profession.split(",").forEach((c: string) => {
            const s = c.trim();
            if (s) out.push(s);
          });
        }
        return Array.from(new Set(out));
      };

      // 1. Collect all unique categories across the entire directory
      const uniqueCategoriesMap = new Map<string, string>();
      professionals.forEach((p: any) => {
        extractProCategories(p).forEach((cat) => {
          const key = normalizeCatKey(cat);
          if (key && !uniqueCategoriesMap.has(key)) {
            uniqueCategoriesMap.set(key, cat);
          }
        });
      });
      const directoryCategories = Array.from(uniqueCategoriesMap.values()).sort();

      // 2. Determine which Admin Learning Rules match this conversation for deterministic boosting + prompt inclusion
      const matchedLearningRules = activeRules.filter((rule) => {
        const triggerTerms = normalizeCatKey(rule.trigger)
          .split(/[,;/|]+/)
          .map((t) => t.trim())
          .filter((t) => t.length >= 2);
        return triggerTerms.some((term) => {
          if (convNormalized.includes(term)) return true;
          const words = term.split(/\s+/).filter((w) => w.length >= 3);
          return words.length > 0 && words.every((w) => convNormalized.includes(w));
        });
      });

      const rulePreferredProIds = new Set<string>();
      const rulePreferredCatKeys = new Set<string>();
      const ruleExcludedCatKeys = new Set<string>();
      matchedLearningRules.forEach((rule) => {
        rule.preferredProIds.forEach((id) => rulePreferredProIds.add(String(id)));
        rule.preferredCategories.forEach((c) => {
          const k = normalizeCatKey(c);
          if (k) rulePreferredCatKeys.add(k);
        });
        rule.excludedCategories.forEach((c) => {
          const k = normalizeCatKey(c);
          if (k) ruleExcludedCatKeys.add(k);
        });
      });

      // 3. Build a richer, smarter shortlist of individual pros across the ENTIRE directory
      const convTokens = Array.from(
        new Set(
          convNormalized
            .split(/[\s,.'"-?!]+/)
            .filter((t: string) => t.length >= 3)
        )
      );

      const recommendedPros = professionals.filter((p: any) => p && p.is_recommended !== false);
      const nonRecommendedPros = professionals.filter((p: any) => p && p.is_recommended === false);

      const scoreProForShortlist = (p: any): number => {
        if (!p) return 0;
        let s = 0;
        if (rulePreferredProIds.has(String(p.id))) s += 100;
        const cats = extractProCategories(p);
        if (cats.some((c) => rulePreferredCatKeys.has(normalizeCatKey(c)))) s += 30;
        if (convTokens.length > 0) {
          const quals = Array.isArray(p.top_qualities) ? p.top_qualities.join(" ") : "";
          const langs = Array.isArray(p.languages) ? p.languages.join(" ") : "";
          const hay = normalizeCatKey(
            `${p.name || ""} ${p.company_name || ""} ${cats.join(" ")} ${quals} ${langs} ${p.location || ""} ${p.bio || p.description || ""}`
          );
          for (const tok of convTokens) {
            if (hay.includes(tok)) s += 10;
          }
        }
        return s;
      };

      const featuredProsMap = new Map<string, any>();

      // Always include pros explicitly favored by matched admin learning rules first
      professionals.forEach((p: any) => {
        if (p?.id != null && rulePreferredProIds.has(String(p.id))) {
          featuredProsMap.set(String(p.id), p);
        }
      });

      // Include top keyword/specialty matches across ALL pros (recommended and Google)
      const rankedMatches = [...professionals]
        .map((p) => ({ p, s: scoreProForShortlist(p) }))
        .filter((x) => x.s > 0)
        .sort((a, b) => b.s - a.s)
        .slice(0, 55);

      rankedMatches.forEach(({ p }) => {
        if (p?.id != null && !featuredProsMap.has(String(p.id))) {
          featuredProsMap.set(String(p.id), p);
        }
      });

      // Fill remaining shortlist slots with recommended pros (up to 110 total featured pros)
      for (const p of recommendedPros) {
        if (featuredProsMap.size >= 110) break;
        if (p?.id != null && !featuredProsMap.has(String(p.id))) {
          featuredProsMap.set(String(p.id), p);
        }
      }

      // If still small, fill with remaining non-recommended pros
      for (const p of nonRecommendedPros) {
        if (featuredProsMap.size >= 115) break;
        if (p?.id != null && !featuredProsMap.has(String(p.id))) {
          featuredProsMap.set(String(p.id), p);
        }
      }

      const featuredRows = Array.from(featuredProsMap.values()).map((p: any) => {
        const cats = extractProCategories(p).join(", ");
        const langs = Array.isArray(p.languages) ? p.languages.join(", ") : "";
        const quals = Array.isArray(p.top_qualities) ? p.top_qualities.slice(0, 3).join(", ") : "";
        return [
          cleanCell(p.id, 40),
          cleanCell(p.name, 45),
          cleanCell(cats, 45),
          cleanCell(langs, 35),
          cleanCell(p.location, 35),
          cleanCell(quals, 65),
          cleanCell(p.bio || p.description, 190),
        ].join("|");
      }).join("\n");

      const learningRulesSection = activeRules.length > 0
        ? [
            ``,
            `ADMIN LEARNED RULES & COMMUNITY INSIGHTS (follow these strictly when relevant to the user's need):`,
            ...activeRules.map((r, idx) => {
              const extras: string[] = [];
              if (r.preferredCategories.length > 0) extras.push(`Prefer categories: ${r.preferredCategories.join(", ")}`);
              if (r.preferredProIds.length > 0) extras.push(`Prefer pro IDs: ${r.preferredProIds.join(", ")}`);
              if (r.excludedCategories.length > 0) extras.push(`Avoid categories: ${r.excludedCategories.join(", ")}`);
              return `${idx + 1}. When user mentions "${r.trigger}": ${r.instruction || "Apply preference."}${extras.length > 0 ? ` [${extras.join(" | ")}]` : ""}`;
            }),
          ].join("\n")
        : "";

      const sysInstruction = `You are Jane, the AI matching & conversational refinement assistant for "MyCityUnlocked", a local professionals directory in Valencia, Spain.
Given a user query (plus any prior refinement turns), the AVAILABLE CATEGORIES in our directory, and a rich list of FEATURED PROS (ID|Name|Categories|Languages|Location|Qualities|Bio), determine which categories and/or specific pros best match the user's FULL request, and optionally ask 1 short clarifying follow-up question to narrow down the results further.

RULES:
1. CATEGORY-FIRST + SPECIALTY MATCHING: Use "matchedCategories" (choosing ONLY exact names from AVAILABLE CATEGORIES) whenever the user wants a profession, trade, or symptom-based specialty:
   - Back/neck/muscle/joint pain ("mal de dos", "back pain", "sciatica", "hernia"): match Physiotherapist/Kiné/Fisio, Osteopath, Chiropractor, Doctor/GP, Therapeutic Massage/Acupuncture (score 75-95).
   - Stress/anxiety/burnout/mental health: match Psychologist, Therapist, Counselor, Life Coach.
   - Home leaks/repairs/renovation ("fuite d'eau", "water leak"): match Plumber, Handyman, Electrician, Contractor (never wellness/massage).
   - Relocation/moving ("déménagement", "moving"): match Mover, Real Estate, Relocation, Gestor, Handyman.
   - Legal/tax/business/visa ("autonomo", "NIE", "taxes"): match Lawyer, Gestor, Tax Advisor, Accountant, Notary.
   - Dental/teeth: match Dentist, Orthodontist, Oral Surgeon.
2. SPECIFIC PRO MATCHES: Use "matchedProIds" when a specific pro from FEATURED PROS matches by personal/company name OR clearly fits a niche specialty/constraint in their Bio or Qualities (e.g., pediatric, home visits, curly hair, specific language/neighborhood, or referenced by an Admin Learned Rule). Up to 15 items.
3. CONVERSATION MEMORY: If CONVERSATION HISTORY is provided, combine ALL prior user requirements with the latest refinement turn (never forget the original trade/need when the user answers a follow-up like "French speaking" or "in Ruzafa" or "for kids").
4. MULTILINGUAL SYNONYMS (EN/FR/ES/CA): Recognize all translations (coiffeur/peluquero/hairdresser; médecin/médico/doctor; plombier/fontanero/plumber; serrurier/cerrajero/locksmith; avocat/abogado/lawyer; kiné/fisioterapeuta/physiotherapist; jardin/jardinier/paysagiste/jardinero/gardener/landscaper; piscine/piscina/pool; clim/aire acondicionado/HVAC; bricoleur/manitas/handyman).
5. SPECIFIC NEIGHBORHOODS: If the conversation mentions a specific neighborhood/town (e.g. "Ruzafa", "Carmen", "Paterna", "Alboraya"), put it in "requestedNeighborhoods" (do NOT include generic "Valencia" or "Spain").
6. CONVERSATIONAL FOLLOW-UP ("followUpQuestion" & "suggestedReplies"):
   - Ask 1 crisp, friendly follow-up question (max 16 words) in the EXACT SAME LANGUAGE as the user's conversation ONLY when narrowing down would genuinely help (e.g. multiple sub-specialties, spoken language not yet specified, neighborhood preference, adult vs child, urgent/home visit).
   - Provide 2 to 4 short clickable "suggestedReplies" (2-4 words each) in that SAME user language, grounded in real options available in the directory (e.g., if user wrote in French: "Parle français", "Parle anglais", "À Ruzafa"; if in Spanish: "Habla español", "Habla inglés", "En Ruzafa"; if in English: "French speaking", "English speaking", "In Ruzafa").
   - Never re-ask a constraint the user ALREADY specified in the conversation!
   - If the search is already ultra-specific (direct pro name match, or turn >= 3, or 0 results with no obvious clarification), set "followUpQuestion" to "" and "suggestedReplies" to [].
7. MULTILINGUAL LANGUAGE MIRRORING & CONCISE OUTPUT:
   - Detect the language of the user's conversation (French, Spanish, English, German, Italian, Portuguese, Dutch, etc.).
   - ALWAYS write "summaryMessage" (1-2 friendly sentences, max 24 words), "followUpQuestion", "suggestedReplies", and every "reason" (max 13 words) in that EXACT SAME USER LANGUAGE!
   - On follow-up turns, keep the language established by the user across the conversation (even if the latest reply is just a neighborhood name like "Ruzafa"). Default to English ONLY if the query is completely language-neutral (e.g. a single proper name).
   - Keep "matchedCategories[].category" as the EXACT category string from AVAILABLE CATEGORIES without translating the category key itself.
   - Set exactMatchFound=true only if at least one category or pro matches with score >= 40.${learningRulesSection}`;

      const existingInFlight = inFlightAiSearches.get(cacheKey);
      if (existingInFlight) {
        const sharedPayload = await existingInFlight;
        return res.json(sharedPayload);
      }

      const searchPromise = (async () => {
      const historyBlock = safeHistory.length > 0
        ? [
            `CONVERSATION HISTORY (previous turns in this refinement chat):`,
            ...safeHistory.map((t) => `${t.role === "user" ? "User" : "Jane"}: ${t.text}`),
            ``,
            `LATEST USER REFINEMENT (Turn ${userTurnCount}): "${query}"`,
          ].join("\n")
        : `USER QUERY (Turn 1): "${query}"`;

      const promptContents = [
        historyBlock,
        ``,
        `AVAILABLE CATEGORIES (${directoryCategories.length}):`,
        directoryCategories.join(", ") || "(none)",
        ``,
        `FEATURED PROS (ID|Name|Categories|Languages|Location|Qualities|Bio):`,
        featuredRows || "(none)",
      ].join("\n");

      // Use Gemini 4 Hydrogen first on multi-turn refinement for sharper nuance, Flash Lite first on Turn 1 for speed
      const modelOrder = isRefinementTurn
        ? ["gemini-4-hydrogen", "gemini-3.1-flash-lite"]
        : ["gemini-3.1-flash-lite", "gemini-4-hydrogen"];

      const response = await generateContentWithFallback(
        {
          contents: promptContents,
          config: {
            systemInstruction: sysInstruction,
            responseMimeType: "application/json",
            thinkingConfig: { thinkingLevel: isRefinementTurn ? ThinkingLevel.LOW : ThinkingLevel.MINIMAL },
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                exactMatchFound: { type: Type.BOOLEAN, description: "True if at least one direct match (score >= 40) exists in directory." },
                summaryMessage: { type: Type.STRING, description: "Short, friendly 1-2 sentence explanation (max 24 words) from Jane in the EXACT same language as the user's conversation." },
                followUpQuestion: { type: Type.STRING, description: "1 short clarifying question (max 16 words) in the user's language to refine results, or empty string if already narrow." },
                suggestedReplies: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: "0 to 4 short clickable reply options (2-4 words each) in the user's language for followUpQuestion."
                },
                matchedCategories: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      category: { type: Type.STRING, description: "Exact category name from AVAILABLE CATEGORIES (do not translate key)" },
                      score: { type: Type.INTEGER, description: "Relevancy score 1-100" },
                      reason: { type: Type.STRING, description: "Concise reason (max 13 words) in the user's language" }
                    },
                    required: ["category", "score", "reason"]
                  }
                },
                matchedProIds: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      id: { type: Type.STRING, description: "Specific pro ID from FEATURED PROS" },
                      score: { type: Type.INTEGER, description: "Relevancy score 1-100" },
                      reason: { type: Type.STRING, description: "Concise reason (max 13 words) in the user's language" }
                    },
                    required: ["id", "score", "reason"]
                  }
                },
                requestedNeighborhoods: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING }
                }
              },
              required: ["exactMatchFound", "summaryMessage", "followUpQuestion", "suggestedReplies", "matchedCategories", "matchedProIds", "requestedNeighborhoods"]
            }
          }
        },
        modelOrder
      );

      const parsedData = extractJsonFromModelResponse(response.text || "{}");
      let exactMatchFound = typeof parsedData?.exactMatchFound === "boolean" ? parsedData.exactMatchFound : true;
      let summaryMessage: string | null = typeof parsedData?.summaryMessage === "string" && parsedData.summaryMessage.trim()
        ? parsedData.summaryMessage.trim()
        : null;
      let followUpQuestion: string = typeof parsedData?.followUpQuestion === "string"
        ? parsedData.followUpQuestion.trim().slice(0, 140)
        : "";
      let suggestedReplies: string[] = Array.isArray(parsedData?.suggestedReplies)
        ? Array.from(
            new Set(
              parsedData.suggestedReplies
                .filter((s: any) => typeof s === "string" && s.trim().length > 1)
                .map((s: string) => s.trim().slice(0, 42))
            )
          ).slice(0, 4) as string[]
        : [];

      const matchedCategories: { category: string; score: number; reason: string }[] = Array.isArray(parsedData?.matchedCategories)
        ? parsedData.matchedCategories.filter((c: any) => c && typeof c.category === "string" && (Number(c.score) || 0) > 0)
        : [];
      const matchedProIds: { id: string; score: number; reason: string }[] = Array.isArray(parsedData?.matchedProIds)
        ? parsedData.matchedProIds.filter((r: any) => r && r.id != null && (Number(r.score) || 0) > 0)
        : [];
      const requestedNeighborhoods: string[] = Array.isArray(parsedData?.requestedNeighborhoods)
        ? parsedData.requestedNeighborhoods
            .map((n: any) => normalizeCatKey(String(n || "")))
            .filter((n: string) => n && !["valencia", "valence", "spain", "espana", "espagne"].includes(n))
        : [];

      // Build normalized lookup of matched categories
      const catScoreMap = new Map<string, { score: number; reason: string }>();
      matchedCategories.forEach((mc) => {
        const key = normalizeCatKey(mc.category);
        if (!key) return;
        const sc = Math.min(100, Math.max(1, Number(mc.score) || 0));
        const existing = catScoreMap.get(key);
        if (!existing || sc > existing.score) {
          catScoreMap.set(key, { score: sc, reason: String(mc.reason || "").trim() });
        }
      });

      // Deterministic boost for admin-learned preferred categories when trigger matched
      rulePreferredCatKeys.forEach((catKey) => {
        const existing = catScoreMap.get(catKey);
        if (!existing) {
          catScoreMap.set(catKey, { score: 86, reason: "Prioritized category for this request." });
        } else {
          catScoreMap.set(catKey, { score: Math.min(98, existing.score + 8), reason: existing.reason });
        }
      });

      const directIdMap = new Map<string, { score: number; reason: string }>();
      matchedProIds.forEach((mp) => {
        const idKey = String(mp.id);
        const sc = Math.min(100, Math.max(1, Number(mp.score) || 0));
        const existing = directIdMap.get(idKey);
        if (!existing || sc > existing.score) {
          directIdMap.set(idKey, { score: sc, reason: String(mp.reason || "").trim() });
        }
      });

      // Deterministic boost for admin-learned preferred pro IDs when trigger matched
      rulePreferredProIds.forEach((proId) => {
        const existing = directIdMap.get(proId);
        if (!existing) {
          directIdMap.set(proId, { score: 92, reason: "Recommended specialist for this specific need." });
        } else {
          directIdMap.set(proId, { score: Math.min(100, existing.score + 8), reason: existing.reason });
        }
      });

      // Expand matches across ALL professionals in the directory in <1ms
      const proLookup: Record<string, any> = {};
      let results: { id: string; score: number; reasonUrlExcerpt: string }[] = [];

      professionals.forEach((p: any) => {
        if (!p || p.id == null) return;
        const idStr = String(p.id);
        proLookup[idStr] = p;

        let bestScore = 0;
        let bestReason = "";

        const proCats = extractProCategories(p);
        const isExcludedByRule =
          ruleExcludedCatKeys.size > 0 &&
          !rulePreferredProIds.has(idStr) &&
          proCats.length > 0 &&
          proCats.every((c) => ruleExcludedCatKeys.has(normalizeCatKey(c)));

        if (isExcludedByRule) return;

        // Check category match
        for (const c of proCats) {
          const cKey = normalizeCatKey(c);
          if (ruleExcludedCatKeys.has(cKey)) continue;
          let match = catScoreMap.get(cKey);
          if (!match) {
            for (const [mKey, mVal] of catScoreMap.entries()) {
              if (mKey.length >= 4 && (cKey === mKey || cKey.includes(mKey) || mKey.includes(cKey))) {
                if (!match || mVal.score > match.score) match = mVal;
              }
            }
          }
          if (match && match.score > bestScore) {
            bestScore = match.score;
            bestReason = match.reason;
          }
        }

        // Check direct individual pro match
        const directMatch = directIdMap.get(idStr);
        if (directMatch && directMatch.score >= bestScore) {
          bestScore = directMatch.score;
          bestReason = directMatch.reason || bestReason;
        }

        if (bestScore <= 0) return;

        // Preserve community-recommended priority without hiding strong Google-sourced directory pros
        const isRec = p.is_recommended !== false;
        let finalScore = isRec ? bestScore : Math.max(bestScore >= 40 ? 45 : bestScore, Math.min(82, bestScore - 8));

        // Neighborhood relevance boost if user requested a specific area across the conversation
        if (requestedNeighborhoods.length > 0 && p.location) {
          const locNorm = normalizeCatKey(String(p.location));
          if (requestedNeighborhoods.some((nb) => locNorm.includes(nb))) {
            finalScore = Math.min(100, finalScore + 8);
          }
        }

        const defaultReason = userLangHint === "fr"
          ? `Professionnel ${proCats[0] || "recommandé"} à Valence.`
          : userLangHint === "es"
            ? `Profesional de ${proCats[0] || "confianza"} en Valencia.`
            : `Matched ${proCats[0] || "professional"} in Valencia.`;

        results.push({
          id: idStr,
          score: Math.round(finalScore),
          reasonUrlExcerpt: bestReason || defaultReason
        });
      });

      // Check if user requested a specific spoken language anywhere in the conversation
      const requestedLangs = detectRequestedLanguages(fullUserConversation);
      if (requestedLangs.length > 0) {
        const matchingSpeakers = results.filter((r) => {
          if ((r.score || 0) <= 0) return false;
          const pro = proLookup[String(r.id)];
          return pro && proSpeaksAnyLanguage(pro, requestedLangs);
        });

        if (matchingSpeakers.length > 0) {
          results = results
            .filter((r) => {
              const pro = proLookup[String(r.id)];
              return pro && proSpeaksAnyLanguage(pro, requestedLangs);
            })
            .map((r) => ({
              ...r,
              score: Math.max(r.score || 0, 75)
            }));

          exactMatchFound = true;
          if (!summaryMessage) {
            summaryMessage = userLangHint === "fr"
              ? `Voici les professionnels recommandés qui parlent ${requestedLangs.join(", ")}.`
              : userLangHint === "es"
                ? `Aquí tienes los profesionales recomendados que hablan ${requestedLangs.join(", ")}.`
                : `Here are the recommended professionals who speak ${requestedLangs.join(", ")}.`;
          }
        }
      }

      // Sort cleanly: high relevance first, then community-recommended priority
      results.sort((a, b) => {
        if (Math.abs(a.score - b.score) >= 12) return b.score - a.score;
        const recA = proLookup[a.id]?.is_recommended !== false;
        const recB = proLookup[b.id]?.is_recommended !== false;
        if (recA !== recB) return recA ? -1 : 1;
        return b.score - a.score;
      });

      // Verify if any pro has a high confidence match score (>= 40)
      const hasStrongMatch = results.some((r) => (r.score || 0) >= 40);
      if (!hasStrongMatch) {
        exactMatchFound = false;
      }

      // Don't bother asking a follow-up if the list is already narrowed to <= 2 results or after 3 user refinement turns
      if (results.length <= 2 || userTurnCount >= 4) {
        followUpQuestion = "";
        suggestedReplies = [];
      } else if (followUpQuestion && suggestedReplies.length === 0) {
        // Generate grounded quick-reply options in the user's language from actual matched pros
        const fallbackOptions: string[] = [];
        if (requestedLangs.length === 0) {
          const hasFrench = results.some((r) => proSpeaksAnyLanguage(proLookup[r.id], ["French"]));
          const hasEnglish = results.some((r) => proSpeaksAnyLanguage(proLookup[r.id], ["English"]));
          const hasSpanish = results.some((r) => proSpeaksAnyLanguage(proLookup[r.id], ["Spanish"]));
          if (userLangHint === "fr") {
            if (hasFrench) fallbackOptions.push("Parle français");
            if (hasEnglish) fallbackOptions.push("Parle anglais");
            if (hasSpanish && fallbackOptions.length < 3) fallbackOptions.push("Parle espagnol");
          } else if (userLangHint === "es") {
            if (hasSpanish) fallbackOptions.push("Habla español");
            if (hasEnglish) fallbackOptions.push("Habla inglés");
            if (hasFrench && fallbackOptions.length < 3) fallbackOptions.push("Habla francés");
          } else {
            if (hasFrench) fallbackOptions.push("French speaking");
            if (hasEnglish) fallbackOptions.push("English speaking");
            if (hasSpanish && fallbackOptions.length < 3) fallbackOptions.push("Spanish speaking");
          }
        }
        suggestedReplies = fallbackOptions.slice(0, 3);
      }

      const responsePayload = {
        exactMatchFound,
        summaryMessage,
        followUpQuestion,
        suggestedReplies,
        results,
      };
      setCachedSearch(cacheKey, responsePayload);
      return responsePayload;
      })();

      inFlightAiSearches.set(cacheKey, searchPromise);
      try {
        const finalPayload = await searchPromise;
        return res.json(finalPayload);
      } finally {
        if (inFlightAiSearches.get(cacheKey) === searchPromise) {
          inFlightAiSearches.delete(cacheKey);
        }
      }
    } catch (error: any) {
      console.error("[api/search] Jane Gemini AI matching error:", error?.message || error, error?.modelAttempts || "");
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
  });

  // Server-side city-normalization endpoint (migrated from client-side for safety)
  app.post("/api/city-normalization", async (req, res) => {
    const { city, region, country } = req.body;
    if (!city) {
      return res.json({ result: 'Valencia' });
    }

    try {
      const locationContext = `${city}, ${region || ''}, ${country || ''}`;
      const response = await generateContentWithFallback({
        contents: `Target: Identify the nearest major metropolitan city for "${locationContext}". 
        Rules: 
        1. Return ONLY the name of the major city.
        2. No punctuation, no sentences.
        3. If the location is already a major city, return its name.
        4. Example: "La Eliana, Valencian Community, Spain" -> "Valencia".`,
      });

      const result = response.text?.trim() || city;
      return res.json({ result });
    } catch (error: any) {
      console.error("[api] City normalization error:", error);
      return res.json({ result: city || 'Valencia' });
    }
  });

  // AI-powered event matching with Assistant Jane
  app.post("/api/ai-event-matching", async (req, res) => {
    const { query, events } = req.body;

    if (!query || !query.trim() || !events || !Array.isArray(events) || events.length === 0) {
      return res.json({ exactMatchFound: false, summaryMessage: null, results: [] });
    }

    try {
      const today = new Date();
      const todayISO = today.toISOString().split('T')[0]; // e.g. "2026-09-20"
      const daysOfWeek = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
      const dayName = daysOfWeek[today.getDay()];
      const currentDateContext = `Reference Today Date: ${todayISO} (${dayName}). Current Year: ${today.getFullYear()}.`;

      const eventListBrief = events.slice(0, 60).map((ev: any) => {
        const startDate = ev.start_date || ev.date || "";
        const endDate = ev.end_date || "";
        const timeStr = ev.start_time || ev.time || "";

        let dayOfWeekStr = "";
        let isToday = false;
        if (startDate) {
          try {
            const d = new Date(startDate);
            if (!isNaN(d.getTime())) {
              dayOfWeekStr = daysOfWeek[d.getDay()];
              if (startDate === todayISO) isToday = true;
            }
          } catch (e) {}
        }

        return {
          id: String(ev.id),
          title: ev.title || "",
          category: ev.category || "",
          start_date: startDate,
          end_date: endDate,
          day_of_week: dayOfWeekStr,
          is_today: isToday,
          schedule_time: timeStr,
          location: ev.location || "",
          description: ev.description || "",
          price: ev.price || "",
          is_free: !!ev.is_free,
          organizer: ev.organizer || "",
          requirements: ev.requirements || "",
          tags: ev.tags || ""
        };
      });

      const sysInstruction = `You are Jane, the elite AI event concierge for "Unlocked" in Valencia.
${currentDateContext}

Your mission is to perform deep semantic, contextual, and temporal reasoning to match the user's natural language query (in French, English, Spanish, or any language) against the events catalog.

CRITICAL REASONING & EVALUATION CRITERIA:
1. DATES, DAYS & SCHEDULES MATCHING:
   - Carefully evaluate relative and explicit temporal queries: "ce soir" / "tonight" (evening events starting at or after 18:00 / 6pm), "ce matin" / "this morning", "ce week-end" / "this weekend" (Friday evening through Sunday), "aujourd'hui" / "today" (${todayISO}, ${dayName}), "demain" / "tomorrow", "vendredi", "samedi", "dimanche", "en journée", "nuit", "semaine prochaine", "gratuit".
   - Compare requested dates/times against each event's start_date, end_date, day_of_week, and schedule_time.
   - If a user asks for "ce soir" or "ce week-end" or a specific day, prioritize events that take place during those exact times/days.

2. DEEP DESCRIPTIVE & CONTEXTUAL REASONING:
   - Thoroughly read the ENTIRE description, title, category, location, organizer, requirements, and tags of every single event.
   - Analyze implied vibes, activities, and specific details: e.g. if the user asks for "soirée romantique", "dégustation de vin", "concert intimiste", "sortie en famille", "networking", "yoga outdoor", "cours de cuisine", "musées", "peinture", "paella", "plage", match events whose descriptions or context fit those activities even if the title doesn't contain the exact keyword.

3. SCORING GUIDELINES:
   - DIRECT MATCH (75 - 100): Event directly matches the requested topic, vibe, activity AND aligns with requested date/schedule constraints or intent.
   - RELATED / PARTIAL MATCH (45 - 74): Event matches the topic/vibe well, but occurs on a different date or serves as a strong alternative.
   - UNRELATED (0 - 30): Event does not fit what the user is asking for.

4. MULTILINGUAL OUTPUT REQUIREMENTS:
   - Detect the language of the user's query (French, Spanish, English, German, Italian, Portuguese, Dutch, etc.).
   - Both "summaryMessage" and every "reason" MUST ALWAYS be written in the EXACT SAME LANGUAGE as the user's query (e.g., French query -> French; Spanish query -> Spanish; English query -> English; German query -> German). Default to English ONLY if the query is completely language-neutral.
   - summaryMessage: A warm, intelligent, 1-2 sentence response from Jane in the user's language explaining what she selected (or if no exact match, offering close alternatives).
   - results: Array of objects with "id", "score" (0-100), and "reason" (a 1-sentence personalized explanation in the user's language highlighting WHY Jane selected this event, explicitly referencing date, schedule, or key description details).`;

      const response = await generateContentWithFallback(
        {
          contents: `User Query: "${query.trim()}"

Available Events:
${JSON.stringify(eventListBrief, null, 2)}`,
          config: {
            systemInstruction: sysInstruction,
            responseMimeType: "application/json",
            thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                exactMatchFound: { type: Type.BOOLEAN },
                summaryMessage: { type: Type.STRING },
                results: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      id: { type: Type.STRING },
                      score: { type: Type.INTEGER },
                      reason: { type: Type.STRING }
                    },
                    required: ["id", "score", "reason"]
                  }
                }
              },
              required: ["exactMatchFound", "results"]
            },
            temperature: 0.1
          }
        },
        ["gemini-3.1-flash-lite", "gemini-4-hydrogen"]
      );

      const parsed = JSON.parse(response.text || "{}");
      const rawResults = Array.isArray(parsed.results) ? parsed.results : [];
      const exactMatchFound = parsed.exactMatchFound ?? rawResults.some((r: any) => (r.score || 0) >= 60);
      const summaryMessage = parsed.summaryMessage || null;

      // Filter results to only positive scores and sort by score descending
      const validResults = rawResults
        .filter((r: any) => typeof r.score === 'number' && r.score > 0)
        .sort((a: any, b: any) => (b.score || 0) - (a.score || 0));

      return res.json({
        exactMatchFound,
        summaryMessage,
        results: validResults
      });
    } catch (error: any) {
      console.error("[api] Jane AI Event matching error:", error?.message || error, error?.modelAttempts || "");
      const status = Number(error?.status || error?.statusCode) || 500;
      const errorMsg = error?.message || "";
      const errorLower = errorMsg.toLowerCase();
      if (
        status === 503 ||
        errorLower.includes("503") ||
        errorLower.includes("unavailable") ||
        errorLower.includes("high demand")
      ) {
        return res.status(503).json({ error: "Jane is experiencing high demand right now! Please wait a few seconds and try again." });
      }
      if (isQuotaOrRateLimitError(error)) {
        return res.status(429).json({ error: "Jane is currently very busy! Please wait a few seconds and try again." });
      }
      if (status === 504) {
        return res.status(504).json({ error: "Jane is taking longer than expected right now. Please try again in a few seconds." });
      }
      return res.status(500).json({ error: "Failed to match events with Jane. Please try again shortly." });
    }
  });

  // On-demand content translation endpoint (Pro bios, reviews, events, guides/articles, marketplace listings)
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
  const TRANSLATE_CACHE_TTL_MS = 1000 * 60 * 60 * 24; // 24 hours
  const TRANSLATE_CACHE_MAX = 400;

  app.post("/api/translate", async (req, res) => {
    const rawTargetLang = typeof req.body?.targetLang === "string" ? req.body.targetLang.trim().toLowerCase() : "";
    const preserveMarkdown = req.body?.preserveMarkdown !== false;
    const rawTexts = req.body?.texts;

    if (!TRANSLATE_LANG_NAMES[rawTargetLang]) {
      return res.status(400).json({ error: "Unsupported target language." });
    }
    if (!Array.isArray(rawTexts) || rawTexts.length === 0 || rawTexts.length > 10) {
      return res.status(400).json({ error: "texts must be a non-empty array of up to 10 strings." });
    }

    const sanitizedTexts = rawTexts.map((t: any) => (typeof t === "string" ? t : "")).map((t) => t.slice(0, 10000));
    const totalChars = sanitizedTexts.reduce((acc, s) => acc + s.length, 0);
    if (totalChars === 0) {
      return res.json({ translations: sanitizedTexts, targetLang: rawTargetLang });
    }
    if (totalChars > 14000) {
      return res.status(400).json({ error: "Text content exceeds maximum translation length." });
    }

    const cacheKey = `v1_tr_${rawTargetLang}_${preserveMarkdown ? "md" : "txt"}_${sanitizedTexts.join("\u001f")}`;
    const cached = translateCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < TRANSLATE_CACHE_TTL_MS) {
      return res.json({ translations: cached.translations, targetLang: rawTargetLang, cached: true });
    }

    try {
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
5. Keep proper nouns (business names, street addresses, Valencia neighborhood names like Ruzafa, El Carmen, Paterna, Ciudad de las Artes), prices, phone numbers, email addresses, and emojis intact.
6. Never add preambles, notes, or explanations — return ONLY the JSON object.`;

      const response = await generateContentWithFallback(
        {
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
                  description: "Translated strings in exact 1-to-1 order matching the input array."
                }
              },
              required: ["translations"]
            }
          }
        },
        ["gemini-3.1-flash-lite", "gemini-4-hydrogen"]
      );

      const parsed = extractJsonFromModelResponse(response.text || "{}");
      const rawTranslations = Array.isArray(parsed?.translations) ? parsed.translations : null;

      if (!rawTranslations || rawTranslations.length !== sanitizedTexts.length) {
        return res.status(502).json({ error: "Translation service returned an unexpected format. Please try again." });
      }

      const finalTranslations = rawTranslations.map((t: any, idx: number) =>
        typeof t === "string" && sanitizedTexts[idx].trim() ? t : sanitizedTexts[idx]
      );

      if (translateCache.size >= TRANSLATE_CACHE_MAX) {
        const oldestKey = translateCache.keys().next().value;
        if (oldestKey) translateCache.delete(oldestKey);
      }
      translateCache.set(cacheKey, { translations: finalTranslations, ts: Date.now() });

      return res.json({ translations: finalTranslations, targetLang: rawTargetLang });
    } catch (error: any) {
      console.error("[api/translate] Translation error:", error?.message || error);
      const status = Number(error?.status || error?.statusCode) || 500;
      if (isQuotaOrRateLimitError(error)) {
        return res.status(429).json({ error: "Translation is momentarily busy. Please retry in a few seconds." });
      }
      if (status === 503 || status === 504) {
        return res.status(status).json({ error: "Translation service is temporarily busy. Please try again." });
      }
      return res.status(500).json({ error: "Could not translate this content right now." });
    }
  });

  // Zero-Hallucination Autonomous Events Discovery Agent (Live Google Search Grounding + 4-Layer Verification)
  app.post(["/api/search-events", "/api/events-agent/weekly-hunt"], async (req, res) => {
    const isWeeklyHuntRoute = req.path.includes("weekly-hunt");
    const {
      mode,
      query,
      timeframe,
      month,
      category,
      expatFocus,
      existingTitles,
      existingEvents,
      preferredModel,
    } = req.body || {};

    const resolvedMode: "weekly_hunt" | "custom_search" =
      isWeeklyHuntRoute || mode === "weekly_hunt" ? "weekly_hunt" : "custom_search";

    if (resolvedMode === "custom_search" && (!query || typeof query !== "string" || !query.trim())) {
      return res.status(400).json({ error: "Please enter a search query or run the Weekly Autonomous Hunt." });
    }

    if (typeof query === "string" && query.length > 500) {
      return res.status(400).json({ error: "Search query is too long (max 500 characters)." });
    }

    try {
      const ai = getAiClient();
      const { runEventsDiscoveryAgent } = await import("./server/eventsAgent");
      const result = await runEventsDiscoveryAgent(ai, {
        mode: resolvedMode,
        query: typeof query === "string" ? query.trim() : undefined,
        timeframe: typeof timeframe === "string" ? timeframe : undefined,
        month: typeof month === "string" ? month : undefined,
        category: typeof category === "string" ? category : undefined,
        expatFocus: Boolean(expatFocus),
        existingTitles: Array.isArray(existingTitles) ? existingTitles.slice(0, 200) : [],
        existingEvents: Array.isArray(existingEvents) ? existingEvents.slice(0, 200) : [],
        preferredModel: typeof preferredModel === "string" ? preferredModel : "auto",
      });

      return res.json(result);
    } catch (error: any) {
      console.error("[api/events-agent] Error:", error);
      const errLower = String(error?.message || "").toLowerCase();
      const is503 = error?.status === 503 || errLower.includes("503") || errLower.includes("high demand") || errLower.includes("unavailable");
      if (is503) {
        return res.status(503).json({
          error: "Gemini is experiencing a brief demand spike. No unverified events were invented — please retry in a few seconds.",
        });
      }
      const status = isQuotaOrRateLimitError(error) ? 429 : 500;
      return res.status(status).json({
        error:
          status === 429
            ? "AI quota temporarily reached. No unverified events were invented — please retry in a minute."
            : error?.message || "Failed to run the Events Agent right now.",
      });
    }
  });

  // Live Fact-Checker for a single event (checks official live web listings, cancellations, and link health)
  app.post("/api/events-agent/verify-event", async (req, res) => {
    const { title, start_date, end_date, start_time, location, price, ticket_url } = req.body || {};

    if (!title || typeof title !== "string" || !title.trim()) {
      return res.status(400).json({ error: "Event title is required for live verification." });
    }

    try {
      const ai = getAiClient();
      const { verifySingleEventLive } = await import("./server/eventsAgent");
      const verdict = await verifySingleEventLive(ai, {
        title: title.trim().slice(0, 240),
        start_date: typeof start_date === "string" ? start_date : null,
        end_date: typeof end_date === "string" ? end_date : null,
        start_time: typeof start_time === "string" ? start_time : null,
        location: typeof location === "string" ? location.slice(0, 240) : null,
        price: typeof price === "string" ? price.slice(0, 120) : null,
        ticket_url: typeof ticket_url === "string" ? ticket_url : null,
      });
      return res.json(verdict);
    } catch (error: any) {
      console.error("[api/events-agent/verify-event] Error:", error);
      const errLower = String(error?.message || "").toLowerCase();
      const is503 = error?.status === 503 || errLower.includes("503") || errLower.includes("high demand") || errLower.includes("unavailable");
      if (is503) {
        return res.status(503).json({ error: "Gemini is experiencing a brief demand spike. Please retry in a few seconds." });
      }
      const status = isQuotaOrRateLimitError(error) ? 429 : 500;
      return res.status(status).json({
        error:
          status === 429
            ? "AI quota temporarily reached. Please retry verification in a minute."
            : error?.message || "Unable to verify this event live right now.",
      });
    }
  });

  // Weekend Push Notification Composer (grounded strictly in real published weekend events)
  app.post("/api/events-agent/weekend-push", async (req, res) => {
    const { events } = req.body || {};
    if (!Array.isArray(events) || events.length === 0) {
      return res.status(400).json({ error: "Provide at least one published upcoming weekend event." });
    }

    const sanitizedEvents = events
      .filter((e: any) => e && typeof e.title === "string" && e.title.trim())
      .slice(0, 10)
      .map((e: any) => ({
        title: String(e.title).trim().slice(0, 180),
        start_date: typeof e.start_date === "string" ? e.start_date.slice(0, 40) : undefined,
        category: typeof e.category === "string" ? e.category.slice(0, 60) : undefined,
        location: typeof e.location === "string" ? e.location.slice(0, 140) : undefined,
        is_free: Boolean(e.is_free),
      }));

    if (sanitizedEvents.length === 0) {
      return res.status(400).json({ error: "No valid events provided." });
    }

    try {
      const ai = getAiClient();
      const { generateWeekendPushDraft } = await import("./server/eventsAgent");
      const draft = await generateWeekendPushDraft(ai, sanitizedEvents);
      return res.json(draft);
    } catch (error: any) {
      console.error("[api/events-agent/weekend-push] Error:", error);
      const errLower = String(error?.message || "").toLowerCase();
      const is503 = error?.status === 503 || errLower.includes("503") || errLower.includes("high demand") || errLower.includes("unavailable");
      if (is503) {
        return res.status(503).json({ error: "Gemini is experiencing a brief demand spike. Please retry in a few seconds." });
      }
      const status = isQuotaOrRateLimitError(error) ? 429 : 500;
      return res.status(status).json({
        error:
          status === 429
            ? "AI quota temporarily reached. Please retry in a minute."
            : error?.message || "Unable to generate weekend push draft right now.",
      });
    }
  });

  // OneSignal persistent configuration file
  const ONESIGNAL_CONFIG_FILE = path.join(process.cwd(), ".onesignal_server_config.json");

  function getActiveOneSignalConfig() {
    let customAppId = "";
    let customRestApiKey = "";

    try {
      if (fs.existsSync(ONESIGNAL_CONFIG_FILE)) {
        const fileData = JSON.parse(fs.readFileSync(ONESIGNAL_CONFIG_FILE, "utf-8"));
        if (fileData.appId) customAppId = fileData.appId.trim();
        if (fileData.restApiKey) customRestApiKey = fileData.restApiKey.trim();
      }
    } catch (_) {}

    const envAppId =
      process.env.NEXT_PUBLIC_ONESIGNAL_APP_ID ||
      process.env.ONESIGNAL_APP_ID ||
      "10a14311-a42a-4681-9682-ce965d80ae75";

    const appId = customAppId || envAppId;
    const rawEnvKey = (process.env.ONESIGNAL_REST_API_KEY || "").trim();
    const restApiKey = customRestApiKey || rawEnvKey;

    const isUUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(restApiKey);
    const isValidKey = Boolean(restApiKey && restApiKey.length >= 20 && !isUUID);

    let keyStatus: "valid" | "is_app_id" | "missing" = "missing";
    let keyMessage = "";

    if (!restApiKey) {
      keyStatus = "missing";
      keyMessage = "Clé API REST OneSignal manquante. Configurez-la dans les options d'administration pour activer les notifications push.";
    } else if (isUUID) {
      keyStatus = "is_app_id";
      keyMessage = "La clé configurée sur le serveur est un App ID (format UUID) et non la clé API REST secrète. Rendez-vous dans OneSignal Dashboard > Settings > Keys & IDs pour copier votre 'REST API Key'.";
    } else if (isValidKey) {
      keyStatus = "valid";
      keyMessage = "Clé API REST OneSignal configurée et active.";
    }

    return {
      appId,
      restApiKey,
      hasServerApiKey: isValidKey,
      keyStatus,
      keyMessage,
      keyPreview: restApiKey ? `${restApiKey.slice(0, 4)}...${restApiKey.slice(-4)}` : null
    };
  }

  // Server-verified WebAuthn Passkey authentication endpoint
  app.post("/api/passkey", async (req, res, next) => {
    try {
      const { default: passkeyHandler } = await import("./api/passkey");
      return await passkeyHandler(req, res);
    } catch (err) {
      next(err);
    }
  });
  app.options("/api/passkey", async (req, res, next) => {
    try {
      const { default: passkeyHandler } = await import("./api/passkey");
      return await passkeyHandler(req, res);
    } catch (err) {
      next(err);
    }
  });

  // Secure OneSignal configuration endpoint (Server-side secrets protection)
  app.get("/api/onesignal-config", (req, res) => {
    const config = getActiveOneSignalConfig();
    res.setHeader("Cache-Control", "no-store");
    res.json(config);
  });

  // Dynamic configuration update endpoint (Allows Admin to save App ID and REST API Key securely)
  app.post("/api/onesignal-config", async (req, res) => {
    try {
      const { appId, restApiKey } = req.body || {};
      const current = getActiveOneSignalConfig();

      const newAppId = (appId && typeof appId === "string" && appId.trim()) ? appId.trim() : current.appId;
      const newRestKey = (restApiKey && typeof restApiKey === "string") ? restApiKey.trim() : current.restApiKey;

      if (newRestKey) {
        const isUUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(newRestKey);
        if (isUUID) {
          return res.status(400).json({
            error: "La valeur fournie est un App ID (UUID) et non la clé API REST secrète. Veuillez vous rendre dans OneSignal Dashboard > Settings > Keys & IDs pour copier votre 'REST API Key' (commence par os_v2_app_ ou 48 caractères)."
          });
        }
      }

      const toSave = {
        appId: newAppId,
        restApiKey: newRestKey
      };

      try {
        fs.writeFileSync(ONESIGNAL_CONFIG_FILE, JSON.stringify(toSave, null, 2), "utf-8");
      } catch (err: any) {
        console.warn("[OneSignal] Could not save config file:", err.message);
      }

      if (newAppId) {
        process.env.ONESIGNAL_APP_ID = newAppId;
        process.env.NEXT_PUBLIC_ONESIGNAL_APP_ID = newAppId;
      }
      if (newRestKey) {
        process.env.ONESIGNAL_REST_API_KEY = newRestKey;
      }

      return res.json({
        success: true,
        message: "Configuration OneSignal enregistrée avec succès !",
        config: getActiveOneSignalConfig()
      });
    } catch (err: any) {
      return res.status(500).json({ error: err.message || "Erreur lors de la sauvegarde de la configuration OneSignal." });
    }
  });

  // Endpoint to retrieve all OneSignal devices (paginated) for member device pairing
  app.get("/api/onesignal-active-devices", async (req, res) => {
    try {
      const config = getActiveOneSignalConfig();
      if (!config.restApiKey || !config.appId) {
        return res.status(400).json({ error: "OneSignal is not configured yet." });
      }

      const auth = config.restApiKey.startsWith("os_v2_") ? `Bearer ${config.restApiKey}` : `Basic ${config.restApiKey}`;
      const PAGE_SIZE = 300;
      const MAX_PAGES = 10; // Up to 3,000 subscribers
      const allPlayers: any[] = [];
      const seenIds = new Set<string>();
      let totalCount = 0;

      for (let page = 0; page < MAX_PAGES; page++) {
        const offset = page * PAGE_SIZE;
        const response = await fetch(
          `https://onesignal.com/api/v1/players?app_id=${encodeURIComponent(config.appId)}&limit=${PAGE_SIZE}&offset=${offset}`,
          { headers: { "Authorization": auth } }
        );

        if (!response.ok) {
          if (page === 0) {
            return res.status(response.status).json({ error: "Could not fetch devices from OneSignal." });
          }
          break;
        }

        const data = await response.json();
        if (typeof data?.total_count === "number") {
          totalCount = data.total_count;
        }
        const batch = Array.isArray(data?.players) ? data.players : [];
        for (const p of batch) {
          if (p?.id && !seenIds.has(p.id)) {
            seenIds.add(p.id);
            allPlayers.push(p);
          }
        }

        if (batch.length < PAGE_SIZE) {
          break;
        }
        if (totalCount > 0 && offset + batch.length >= totalCount) {
          break;
        }
      }

      const devices = allPlayers
        .filter((p: any) => Boolean(p?.id) && !p.invalid_identifier)
        .map((p: any) => {
          const modelLower = String(p?.device_model || "").toLowerCase();
          const tagPlatform = String(p?.tags?.platform || "").toLowerCase();
          let platform: 'ios' | 'android' | 'web' = 'web';
          if (
            p.device_type === 0 ||
            tagPlatform === 'ios' ||
            modelLower.includes('iphone') ||
            modelLower.includes('ipad') ||
            modelLower.includes('ipod')
          ) {
            platform = 'ios';
          } else if (
            p.device_type === 1 ||
            tagPlatform === 'android' ||
            modelLower.includes('android') ||
            modelLower.includes('linux') ||
            modelLower.includes('pixel') ||
            modelLower.includes('samsung') ||
            modelLower.startsWith('sm-')
          ) {
            platform = 'android';
          }
          const notificationTypes = typeof p.notification_types === "number" ? p.notification_types : 1;
          const isMessageable = Boolean(p.identifier) && notificationTypes > 0;
          return {
            id: p.id,
            model: p.device_model || (platform === 'ios' ? 'iPhone / iOS' : platform === 'android' ? 'Android' : 'Web Browser'),
            platform,
            os: p.device_os || '',
            sessionCount: p.session_count || 0,
            lastActive: p.last_active || 0,
            createdAt: p.created_at || 0,
            externalUserId: p.external_user_id || null,
            isMessageable,
          };
        })
        .sort((a: any, b: any) => {
          if ((b.lastActive || 0) !== (a.lastActive || 0)) {
            return (b.lastActive || 0) - (a.lastActive || 0);
          }
          return (b.createdAt || 0) - (a.createdAt || 0);
        });

      return res.json({
        devices,
        totalCount: totalCount || allPlayers.length,
        fetchedCount: allPlayers.length,
      });
    } catch (err: any) {
      return res.status(500).json({ error: err.message || "Error fetching devices." });
    }
  });

  // Endpoint to link a member to a OneSignal subscription (v2 User Model + v1 fallback)
  app.post("/api/onesignal-link-device", async (req, res) => {
    try {
      const { userId, playerId } = req.body || {};
      if (!userId || !playerId) {
        return res.status(400).json({ error: "userId and playerId are required." });
      }

      const config = getActiveOneSignalConfig();
      if (!config.restApiKey || !config.appId) {
        return res.status(400).json({ error: "OneSignal is not configured yet." });
      }

      const v2Auth = config.restApiKey.startsWith("os_v2_") ? `Key ${config.restApiKey}` : `Basic ${config.restApiKey}`;
      const v1Auth = config.restApiKey.startsWith("os_v2_") ? `Bearer ${config.restApiKey}` : `Basic ${config.restApiKey}`;

      let v2Success = false;
      let v2Error: any = null;
      try {
        const v2Res = await fetch(
          `https://api.onesignal.com/apps/${encodeURIComponent(config.appId)}/subscriptions/${encodeURIComponent(playerId)}/owner`,
          {
            method: "PATCH",
            headers: {
              "Content-Type": "application/json",
              "Authorization": v2Auth
            },
            body: JSON.stringify({
              identity: {
                external_id: userId
              }
            })
          }
        );
        if (v2Res.ok) {
          v2Success = true;
        } else {
          v2Error = await v2Res.json().catch(() => ({ status: v2Res.status }));
        }
      } catch (e: any) {
        v2Error = e?.message || 'v2 transfer error';
      }

      if (v2Success) {
        return res.json({ success: true, playerId, userId, apiVersion: 'v2' });
      }

      const response = await fetch(`https://onesignal.com/api/v1/players/${encodeURIComponent(playerId)}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "Authorization": v1Auth
        },
        body: JSON.stringify({
          app_id: config.appId,
          external_user_id: userId
        })
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        return res.status(response.status).json({
          error: data?.errors || v2Error?.errors || "Could not link device in OneSignal.",
          v2Error
        });
      }

      return res.json({ success: true, playerId, userId, apiVersion: 'v1' });
    } catch (err: any) {
      return res.status(500).json({ error: err.message || "Error linking device." });
    }
  });

  // Diagnostic endpoint: verify OneSignal external_id, Push subscribed state, token, and recent anonymous iOS devices
  app.get("/api/onesignal-user-status", async (req, res) => {
    try {
      const userId = typeof req.query?.userId === 'string' ? req.query.userId.trim() : '';
      if (!userId) {
        return res.status(400).json({ error: 'userId query parameter is required.' });
      }

      const config = getActiveOneSignalConfig();
      if (!config.restApiKey || !config.appId) {
        return res.status(400).json({ error: 'OneSignal is not configured on the server.' });
      }

      const v2Auth = config.restApiKey.startsWith("os_v2_") ? `Key ${config.restApiKey}` : `Basic ${config.restApiKey}`;
      const v1Auth = config.restApiKey.startsWith("os_v2_") ? `Bearer ${config.restApiKey}` : `Basic ${config.restApiKey}`;

      let userFound = false;
      let onesignalId: string | null = null;
      let subscriptions: any[] = [];
      let lookupStatus = 0;
      let lookupError: string | null = null;

      try {
        const userRes = await fetch(
          `https://api.onesignal.com/apps/${encodeURIComponent(config.appId)}/users/by/external_id/${encodeURIComponent(userId)}`,
          {
            headers: {
              "Authorization": v2Auth,
              "Accept": "application/json"
            }
          }
        );
        lookupStatus = userRes.status;
        if (userRes.ok) {
          const userData = await userRes.json();
          userFound = true;
          onesignalId = userData?.identity?.onesignal_id || null;
          subscriptions = Array.isArray(userData?.subscriptions)
            ? userData.subscriptions.map((sub: any) => ({
                id: sub.id,
                type: sub.type || 'Unknown',
                enabled: Boolean(sub.enabled),
                notificationTypes: sub.notification_types,
                tokenPresent: Boolean(sub.token),
                tokenPreview: sub.token ? `${String(sub.token).slice(0, 10)}…${String(sub.token).slice(-6)}` : null,
                isPushSubscribed: Boolean(sub.enabled) && Boolean(sub.token) && (sub.notification_types === undefined || Number(sub.notification_types) > 0),
                sdk: sub.sdk || null,
                deviceModel: sub.device_model || null,
                deviceOs: sub.device_os || null,
                appVersion: sub.app_version || null,
                lastActive: sub.last_active || null
              }))
            : [];
        } else if (userRes.status !== 404) {
          const errJson = await userRes.json().catch(() => ({}));
          lookupError = JSON.stringify(errJson?.errors || errJson || `HTTP ${userRes.status}`);
        }
      } catch (e: any) {
        lookupError = e?.message || 'Failed to query OneSignal v2 user endpoint';
      }

      let recentAnonymousIOS: any[] = [];
      let recentLinkedIOSFromPlayers: any[] = [];
      let totalIOSDevices = 0;

      try {
        const playersRes = await fetch(
          `https://onesignal.com/api/v1/players?app_id=${encodeURIComponent(config.appId)}&limit=300&offset=0`,
          { headers: { "Authorization": v1Auth } }
        );
        if (playersRes.ok) {
          const playersData = await playersRes.json();
          const players = Array.isArray(playersData?.players) ? playersData.players : [];
          const iosPlayers = players
            .filter((p: any) => p.device_type === 0 && !p.invalid_identifier)
            .sort((a: any, b: any) => (b.last_active || 0) - (a.last_active || 0));

          totalIOSDevices = iosPlayers.length;

          const mapPlayer = (p: any) => ({
            id: p.id,
            externalUserId: p.external_user_id || null,
            tokenPresent: Boolean(p.identifier),
            tokenPreview: p.identifier ? `${String(p.identifier).slice(0, 10)}…${String(p.identifier).slice(-6)}` : null,
            notificationTypes: p.notification_types,
            isPushSubscribed: Boolean(p.identifier) && Number(p.notification_types ?? 1) > 0,
            deviceModel: p.device_model || 'iPhone',
            deviceOs: p.device_os || '',
            sdk: p.sdk || '',
            appVersion: p.game_version || '',
            lastActive: p.last_active || null,
            createdAt: p.created_at || null
          });

          recentAnonymousIOS = iosPlayers
            .filter((p: any) => !p.external_user_id)
            .slice(0, 8)
            .map(mapPlayer);

          recentLinkedIOSFromPlayers = iosPlayers
            .filter((p: any) => p.external_user_id === userId)
            .map(mapPlayer);
        }
      } catch (_) {}

      const hasPushSubscribedIOS =
        subscriptions.some((s) => /ios/i.test(String(s.type)) && s.isPushSubscribed) ||
        recentLinkedIOSFromPlayers.some((p) => p.isPushSubscribed);

      return res.json({
        appId: config.appId,
        externalId: userId,
        userFound,
        lookupStatus,
        lookupError,
        onesignalId,
        subscriptions,
        hasPushSubscribedIOS,
        totalIOSDevices,
        recentAnonymousIOS,
        recentLinkedIOSFromPlayers
      });
    } catch (err: any) {
      return res.status(500).json({ error: err.message || 'Error checking OneSignal user status.' });
    }
  });

  // Secure server-side push notification endpoint (OneSignal REST API key remains 100% secret on the server)
  app.post("/api/send-push-notification", async (req, res) => {
    try {
      const { 
        title, 
        message, 
        targetUserIds, 
        targetSubscriptionIds, 
        targetPlayerIds, 
        url, 
        appId: requestedAppId, 
        imageUrl, 
        channels, 
        targetChannels 
      } = req.body || {};
      const config = getActiveOneSignalConfig();
      const appId = requestedAppId || config.appId;
      const restApiKey = config.restApiKey;

      if (!restApiKey) {
        return res.status(400).json({ 
          error: "ONESIGNAL_REST_API_KEY n'est pas encore configurée sur le serveur. Veuillez l'ajouter dans vos paramètres d'administration pour envoyer des notifications push." 
        });
      }

      if (config.keyStatus === "is_app_id") {
        return res.status(400).json({
          error: "La clé ONESIGNAL_REST_API_KEY renseignée est un App ID (format UUID), et non la clé API REST secrète de OneSignal. Copiez la 'REST API Key' depuis OneSignal Dashboard > Settings > Keys & IDs."
        });
      }

      const titleStr = title || "MyCityUnlocked";
      const messageStr = message || "New notification from MyCityUnlocked";

      const customData = req.body?.data;
      const baseUrl = "https://mycityunlocked.app";
      const rawUrl = url || customData?.url || "/";
      const brandLogoUrl = `${baseUrl}/logo2.png`;

      // Build canonical HTTPS Launch URL so iOS, Android, and Web Push all open the exact event/article/pro/section
      const buildCanonicalTargetUrl = (inputUrl: string, extraData: any): string => {
        const safeRaw = String(inputUrl || '/').trim();
        const d = extraData && typeof extraData === 'object' ? extraData : {};
        const notifType = String(d.type || '').toLowerCase();
        const notifTheme = String(d.theme || '').toLowerCase();
        const notifFocus = String(d.focus || '').toLowerCase();
        const annId = d.announcementId || d.annId || '';
        const convId = d.conversationId || d.convId || '';

        const appendTrackingParams = (builtUrl: string): string => {
          if (!annId && !convId) return builtUrl;
          const hashIdx = builtUrl.indexOf('#');
          const beforeHash = hashIdx >= 0 ? builtUrl.slice(0, hashIdx) : builtUrl;
          const hashPart = hashIdx >= 0 ? builtUrl.slice(hashIdx) : '';
          const additions: string[] = [];
          if (annId && !/[?&]annId=/i.test(beforeHash)) {
            additions.push(`annId=${encodeURIComponent(String(annId))}`);
          }
          if (convId && !/[?&]convId=/i.test(beforeHash)) {
            additions.push(`convId=${encodeURIComponent(String(convId))}`);
          }
          if (additions.length === 0) return builtUrl;
          const sep = beforeHash.includes('?') ? '&' : '?';
          return `${beforeHash}${sep}${additions.join('&')}${hashPart}`;
        };

        const urlEventMatch = safeRaw.match(/[?&]eventId=([^&#]+)/i) || safeRaw.match(/\/events?\/([^/?#]+)/i);
        const urlGuideMatch = safeRaw.match(/[?&](?:guideId|articleId)=([^&#]+)/i) || safeRaw.match(/\/(?:guides?|articles?)\/([^/?#]+)/i);
        const urlProMatch = safeRaw.match(/[?&]proId=([^&#]+)/i) || safeRaw.match(/\/(?:pros?|explore)\/([^/?#]+)/i);

        const eventId =
          d.eventId ||
          (urlEventMatch?.[1] ? decodeURIComponent(urlEventMatch[1]) : '') ||
          (d.target_id && (notifType === 'event' || notifTheme.startsWith('event')) ? String(d.target_id) : '');
        const guideId =
          d.guideId ||
          d.articleId ||
          (urlGuideMatch?.[1] ? decodeURIComponent(urlGuideMatch[1]) : '') ||
          (d.target_id && (notifType === 'guide' || notifType === 'article' || notifTheme.startsWith('guide') || notifTheme.startsWith('article')) ? String(d.target_id) : '');
        const proId =
          d.proId ||
          (urlProMatch?.[1] ? decodeURIComponent(urlProMatch[1]) : '') ||
          (d.target_id && (notifType === 'pro' || notifTheme.startsWith('pro')) ? String(d.target_id) : '');

        if (eventId) return appendTrackingParams(`${baseUrl}/?eventId=${encodeURIComponent(String(eventId))}#events`);
        if (guideId) return appendTrackingParams(`${baseUrl}/?guideId=${encodeURIComponent(String(guideId))}#guides`);
        if (proId) return appendTrackingParams(`${baseUrl}/?proId=${encodeURIComponent(String(proId))}#explore`);

        if (
          notifFocus === 'weekend-events' ||
          notifType === 'weekend' ||
          notifTheme === 'weekend' ||
          notifTheme === 'weekend_digest' ||
          /focus=weekend/i.test(safeRaw) ||
          /weekend-events/i.test(safeRaw)
        ) {
          return appendTrackingParams(`${baseUrl}/?focus=weekend-events`);
        }

        if (notifType === 'event' || /#events\b/i.test(safeRaw) || /^\/?events\b/i.test(safeRaw)) {
          return appendTrackingParams(`${baseUrl}/?view=events#events`);
        }
        if (notifType === 'guide' || notifType === 'article' || /#guides\b/i.test(safeRaw) || /^\/?(?:guides|articles)\b/i.test(safeRaw)) {
          return appendTrackingParams(`${baseUrl}/?view=guides#guides`);
        }
        if (notifType === 'pro' || /#(?:explore|directory)\b/i.test(safeRaw) || /^\/?(?:explore|directory)\b/i.test(safeRaw)) {
          return appendTrackingParams(`${baseUrl}/?view=explore#explore`);
        }
        if (notifType === 'chat' || notifType === 'message' || /#messages\b/i.test(safeRaw)) {
          return appendTrackingParams(`${baseUrl}/?view=messages#messages`);
        }
        if (notifType === 'marketplace' || /#marketplace\b/i.test(safeRaw)) {
          return appendTrackingParams(`${baseUrl}/?view=marketplace#marketplace`);
        }

        if (safeRaw.startsWith('http://') || safeRaw.startsWith('https://')) {
          return appendTrackingParams(safeRaw);
        }
        return appendTrackingParams(`${baseUrl}${safeRaw.startsWith('/') ? '' : '/'}${safeRaw}`);
      };

      const targetUrl = buildCanonicalTargetUrl(rawUrl, customData);

      const selectedChannels: string[] = Array.isArray(targetChannels) && targetChannels.length > 0 
        ? targetChannels 
        : (Array.isArray(channels) && channels.length > 0 ? channels : ['ios', 'android', 'web']);

      const enableIos = selectedChannels.includes('ios') || selectedChannels.includes('mobile');
      const enableAndroid = selectedChannels.includes('android') || selectedChannels.includes('mobile');
      // Crucial: Android PWA/TWA/Chrome and iPhone Safari PWA rely on Web Push in OneSignal
      const enableWeb = selectedChannels.includes('web') || enableIos || enableAndroid;

      const cleanImg = (imageUrl && typeof imageUrl === 'string' && imageUrl.trim()) ? imageUrl.trim() : '';

      const oneSignalPayload: any = {
        app_id: appId,
        headings: {
          en: titleStr,
          fr: titleStr,
          es: titleStr
        },
        contents: {
          en: messageStr,
          fr: messageStr,
          es: messageStr
        },
        // Web/PWA & Android TWA Launch URL only (prevents OneSignal iOS SDK from opening Safari; iOS reads data.url internally)
        web_url: targetUrl,
        priority: 10,
        isIos: enableIos,
        isAndroid: enableAndroid,
        isChromeWeb: enableWeb,
        isSafariWeb: enableWeb,
        isFirefox: enableWeb,
        isEdge: enableWeb,
        isAnyWeb: enableWeb,
        ...(enableIos ? {
          ios_sound: "default",
          content_available: true,
          mutable_content: true,
          ios_badgeType: "Increase",
          ios_badgeCount: 1,
          ...(cleanImg ? { ios_attachments: { id1: cleanImg } } : {})
        } : {}),
        ...(enableAndroid || enableWeb ? {
          chrome_web_icon: brandLogoUrl,
          chrome_web_badge: brandLogoUrl,
          large_icon: brandLogoUrl,
          android_visibility: 1,
          android_accent_color: "2563EB",
          android_sound: "default",
          ...(cleanImg ? { big_picture: cleanImg, chrome_web_image: cleanImg } : {})
        } : {}),
        data: {
          ...(customData || {}),
          url: targetUrl,
          launchUrl: targetUrl,
          appUrl: targetUrl
        }
      };

      // Support comma-separated list of multiple device subscription IDs per user
      const rawSubs = (targetSubscriptionIds && Array.isArray(targetSubscriptionIds) ? targetSubscriptionIds : [])
        .concat(targetPlayerIds && Array.isArray(targetPlayerIds) ? targetPlayerIds : []);
      const subs = Array.from(
        new Set(
          rawSubs
            .flatMap((item: any) => String(item || '').split(','))
            .map((s: string) => s.trim())
            .filter((s: string) => s.length > 0 && !s.startsWith('local-'))
        )
      );

      const hasUserIds = Boolean(targetUserIds && Array.isArray(targetUserIds) && targetUserIds.length > 0);
      const isSpecificMember = subs.length > 0 || hasUserIds;

      const sendToOneSignal = async (bodyPayload: any, auth: string) => {
        return fetch("https://onesignal.com/api/v1/notifications", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": auth
          },
          body: JSON.stringify(bodyPayload)
        });
      };

      let activeAuth = restApiKey.startsWith("os_v2_") ? `Bearer ${restApiKey}` : `Basic ${restApiKey}`;

      const dispatchPass = async (platformBase: any) => {
        const passPayload: any = { ...platformBase };
        if (subs.length > 0) {
          passPayload.include_player_ids = subs;
          passPayload.include_subscription_ids = subs;
        } else if (hasUserIds) {
          passPayload.include_aliases = { external_id: targetUserIds };
          passPayload.include_external_user_ids = targetUserIds;
          passPayload.target_channel = "push";
        } else {
          passPayload.included_segments = ["Total Subscriptions", "Active Subscriptions"];
        }

        let res = await sendToOneSignal(passPayload, activeAuth);
        let resData = await res.json();

        if (res.status === 401) {
          activeAuth = activeAuth.startsWith("Bearer ") ? `Basic ${restApiKey}` : `Bearer ${restApiKey}`;
          res = await sendToOneSignal(passPayload, activeAuth);
          resData = await res.json();
        }

        if (!isSpecificMember && !res.ok && passPayload.included_segments && JSON.stringify(resData).includes("Total Subscriptions")) {
          passPayload.included_segments = ["Subscribed Users"];
          res = await sendToOneSignal(passPayload, activeAuth);
          resData = await res.json();
        }

        if (isSpecificMember && subs.length > 0 && (!res.ok || !resData?.id || (resData?.recipients || 0) === 0)) {
          if (hasUserIds) {
            const aliasPayload: any = {
              ...platformBase,
              include_aliases: { external_id: targetUserIds },
              include_external_user_ids: targetUserIds,
              target_channel: "push"
            };
            const aliasRes = await sendToOneSignal(aliasPayload, activeAuth);
            const aliasData = await aliasRes.json();
            if (aliasRes.ok && aliasData?.id && (aliasData?.recipients || 0) > 0) {
              res = aliasRes;
              resData = aliasData;
            }
          }
        }

        return { ok: res.ok, status: res.status, data: resData };
      };

      const passResults = [await dispatchPass(oneSignalPayload)];
      const okResults = passResults.filter((r) => r.ok);

      if (okResults.length === 0) {
        const firstFail = passResults[0];
        const errDetail = Array.isArray(firstFail?.data?.errors)
          ? firstFail.data.errors.join(', ')
          : JSON.stringify(firstFail?.data?.errors || firstFail?.data);
        return res.status(firstFail?.status || 400).json({ 
          error: errDetail || "Échec de l'envoi de la notification push OneSignal.",
          details: firstFail?.data 
        });
      }

      const primaryData = okResults.find((r) => r.data?.id && (r.data?.recipients || 0) > 0)?.data || okResults[0].data;
      const recipientCount = okResults.reduce((sum, r) => sum + (typeof r.data?.recipients === 'number' ? r.data.recipients : (r.data?.id ? 1 : 0)), 0);

      return res.json({
        success: true,
        id: primaryData?.id,
        recipients: recipientCount || (isSpecificMember ? (subs.length || 1) : 0),
        details: primaryData
      });
    } catch (err: any) {
      console.error("[api] OneSignal push send error:", err);
      return res.status(500).json({ error: err.message || "Erreur serveur lors de l'envoi OneSignal." });
    }
  });

  // Lightweight per-IP rate limiter for live Google Places proxy (protects quota, zero Places caching)
  const googlePlacesRateMap = new Map<string, number[]>();
  const GOOGLE_PLACES_WINDOW_MS = 60_000;
  const GOOGLE_PLACES_MAX_PER_MIN = 25;

  // Google Places API (New) Text Search proxy (Live, zero-cache per Google Maps Platform ToS)
  // Docs: https://developers.google.com/maps/documentation/places/web-service/text-search?utm_campaign=gmp_mcp_codeassist_v1_aistudio
  app.post("/api/google-places/search", async (req, res) => {
    // Strictly prevent HTTP/proxy caching of Google Places data (ToS Section 3.2.3)
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Expires", "0");

    try {
      const clientIp = String(req.headers["x-forwarded-for"] || req.socket.remoteAddress || "unknown").split(",")[0].trim();
      const now = Date.now();
      const recentTimestamps = (googlePlacesRateMap.get(clientIp) || []).filter(ts => now - ts < GOOGLE_PLACES_WINDOW_MS);
      if (recentTimestamps.length >= GOOGLE_PLACES_MAX_PER_MIN) {
        return res.status(429).json({
          error: "Too many live searches in a short period. Please wait a few seconds.",
          rateLimited: true,
        });
      }
      recentTimestamps.push(now);
      googlePlacesRateMap.set(clientIp, recentTimestamps);

      const apiKey = (
        process.env.GOOGLE_MAPS_PLATFORM_KEY ||
        process.env.VITE_GOOGLE_MAPS_API_KEY ||
        process.env.GOOGLE_MAPS_API_KEY ||
        ""
      ).trim();

      if (!apiKey) {
        return res.status(503).json({
          error: "Google Maps Platform API key is not configured on the server.",
          missingKey: true,
        });
      }

      const rawQuery = typeof req.body?.query === "string" ? req.body.query.trim() : "";
      if (!rawQuery || rawQuery.length < 2) {
        return res.status(400).json({ error: "Please enter a profession or keyword to search." });
      }
      if (rawQuery.length > 160) {
        return res.status(400).json({ error: "Search query is too long (max 160 characters)." });
      }

      const centerLat = Number(req.body?.center?.lat);
      const centerLng = Number(req.body?.center?.lng);
      const lat = Number.isFinite(centerLat) && centerLat >= -90 && centerLat <= 90 ? centerLat : 39.4699;
      const lng = Number.isFinite(centerLng) && centerLng >= -180 && centerLng <= 180 ? centerLng : -0.3763;

      const rawRadius = Number(req.body?.radiusMeters);
      const radius = Number.isFinite(rawRadius)
        ? Math.min(50000, Math.max(1000, rawRadius))
        : 15000;

      const allowedLangs = new Set(["en", "es", "fr"]);
      const languageCode = allowedLangs.has(req.body?.languageCode) ? req.body.languageCode : "en";

      const rankByQuality = Boolean(req.body?.rankByQuality);
      const rawLimit = Number(req.body?.limit);
      const resultLimit = Number.isFinite(rawLimit) ? Math.min(20, Math.max(1, Math.floor(rawLimit))) : null;

      // When ranking by quality, fetch up to 20 candidates from Google so the Top 10 are genuinely top-rated
      const rawPageSize = Number(req.body?.pageSize);
      const pageSize = rankByQuality
        ? 20
        : (Number.isFinite(rawPageSize) ? Math.min(20, Math.max(1, Math.floor(rawPageSize))) : 20);

      const zoneQueryHint = typeof req.body?.zoneQueryHint === "string" ? req.body.zoneQueryHint.trim().slice(0, 80) : "";
      const textQuery = zoneQueryHint && !rawQuery.toLowerCase().includes(zoneQueryHint.toLowerCase())
        ? `${rawQuery} ${zoneQueryHint}`
        : rawQuery;

      const requestBody: Record<string, any> = {
        textQuery,
        languageCode,
        regionCode: "ES",
        pageSize,
        includePureServiceAreaBusinesses: true,
        locationBias: {
          circle: {
            center: { latitude: lat, longitude: lng },
            radius,
          },
        },
      };

      const minRating = Number(req.body?.minRating);
      if (Number.isFinite(minRating) && minRating >= 0.5 && minRating <= 5.0) {
        requestBody.minRating = Math.round(minRating * 2) / 2;
      }

      if (typeof req.body?.pageToken === "string" && req.body.pageToken.trim()) {
        requestBody.pageToken = req.body.pageToken.trim();
      }

      // Cost-optimized FieldMask capped at Enterprise SKU (excludes Enterprise + Atmosphere fields)
      const fieldMask = [
        "places.id",
        "places.displayName",
        "places.formattedAddress",
        "places.shortFormattedAddress",
        "places.location",
        "places.nationalPhoneNumber",
        "places.internationalPhoneNumber",
        "places.websiteUri",
        "places.googleMapsUri",
        "places.primaryType",
        "places.primaryTypeDisplayName",
        "places.types",
        "places.businessStatus",
        "places.rating",
        "places.userRatingCount",
        "nextPageToken",
      ].join(",");

      const gmpResponse = await fetch("https://places.googleapis.com/v1/places:searchText", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Goog-Api-Key": apiKey,
          "X-Goog-FieldMask": fieldMask,
          "X-Goog-Maps-Solution-ID": "gmp_mcp_codeassist_v1_aistudio",
        },
        body: JSON.stringify(requestBody),
      });

      const payload: any = await gmpResponse.json().catch(() => ({}));

      if (!gmpResponse.ok) {
        const gmpStatus = payload?.error?.status || "";
        const gmpMessage = payload?.error?.message || `Google Places API error (HTTP ${gmpResponse.status})`;
        const isQuota =
          gmpResponse.status === 429 ||
          gmpStatus === "RESOURCE_EXHAUSTED" ||
          gmpStatus === "OVER_QUERY_LIMIT" ||
          /quota|rate.?limit|resource_exhausted/i.test(gmpMessage);

        if (isQuota) {
          return res.status(429).json({
            error: "Google Maps Platform quota reached.",
            quotaExceeded: true,
          });
        }

        console.error("[api/google-places/search] Upstream error:", gmpResponse.status, gmpStatus, gmpMessage);
        return res.status(gmpResponse.status >= 400 && gmpResponse.status < 600 ? gmpResponse.status : 502).json({
          error: gmpMessage,
        });
      }

      const rawPlaces = Array.isArray(payload?.places) ? payload.places : [];
      let places = rawPlaces
        .filter((p: any) => {
          if (!p || !p.displayName?.text) return false;
          if (p.businessStatus === "CLOSED_PERMANENTLY") return false;
          if (rankByQuality && p.businessStatus === "CLOSED_TEMPORARILY") return false;
          return true;
        })
        .map((p: any) => ({
          placeId: String(p.id || ""),
          name: String(p.displayName?.text || "").trim(),
          formattedAddress: String(p.formattedAddress || "").trim(),
          shortAddress: String(p.shortFormattedAddress || p.formattedAddress || "").trim(),
          lat: typeof p.location?.latitude === "number" ? p.location.latitude : null,
          lng: typeof p.location?.longitude === "number" ? p.location.longitude : null,
          phone: String(p.internationalPhoneNumber || p.nationalPhoneNumber || "").trim(),
          website: String(p.websiteUri || "").trim(),
          googleMapsUri: String(p.googleMapsUri || "").trim(),
          primaryType: String(p.primaryType || "").trim(),
          primaryTypeLabel: String(p.primaryTypeDisplayName?.text || "").trim(),
          types: Array.isArray(p.types) ? p.types : [],
          businessStatus: String(p.businessStatus || "OPERATIONAL"),
          liveRating: typeof p.rating === "number" ? p.rating : null,
          liveRatingCount: typeof p.userRatingCount === "number" ? p.userRatingCount : 0,
        }));

      if (rankByQuality) {
        // Bayesian weighted rating score so 4.9★ (200 reviews) outranks 5.0★ (1 review)
        const PRIOR_WEIGHT = 15;
        const PRIOR_MEAN = 4.2;
        const weightedScore = (p: { liveRating: number | null; liveRatingCount: number }) => {
          if (typeof p.liveRating !== "number" || p.liveRating <= 0) return 3.2;
          const v = Math.max(0, p.liveRatingCount || 0);
          return (v / (v + PRIOR_WEIGHT)) * p.liveRating + (PRIOR_WEIGHT / (v + PRIOR_WEIGHT)) * PRIOR_MEAN;
        };

        places.sort((a: any, b: any) => {
          const diff = weightedScore(b) - weightedScore(a);
          if (Math.abs(diff) > 0.001) return diff;
          if ((b.liveRatingCount || 0) !== (a.liveRatingCount || 0)) {
            return (b.liveRatingCount || 0) - (a.liveRatingCount || 0);
          }
          return (b.liveRating || 0) - (a.liveRating || 0);
        });
      }

      if (resultLimit !== null) {
        places = places.slice(0, resultLimit);
      }

      return res.json({
        places,
        nextPageToken: !rankByQuality && typeof payload?.nextPageToken === "string" ? payload.nextPageToken : null,
      });
    } catch (err: any) {
      console.error("[api/google-places/search] Unexpected error:", err);
      return res.status(500).json({ error: err?.message || "Failed to search Google Places." });
    }
  });

  // Digital Asset Links for Android TWA (removes Chrome Custom Tab URL bar)
  app.get("/.well-known/assetlinks.json", (req, res) => {
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    const distAssetlinks = path.join(process.cwd(), "dist", ".well-known", "assetlinks.json");
    const publicAssetlinks = path.join(process.cwd(), "public", ".well-known", "assetlinks.json");
    if (fs.existsSync(distAssetlinks)) {
      return res.sendFile(distAssetlinks);
    }
    if (fs.existsSync(publicAssetlinks)) {
      return res.sendFile(publicAssetlinks);
    }
    return res.json([
      {
        relation: ["delegate_permission/common.handle_all_urls"],
        target: {
          namespace: "android_app",
          package_name: "app.mycityunlocked.twa",
          sha256_cert_fingerprints: [
            "EB:62:11:77:C8:46:1F:CF:7C:43:83:AB:75:CE:B9:96:68:2E:0E:A4:43:A3:21:8E:57:08:1D:19:16:AD:6E:D6",
            "D3:26:7B:27:E8:95:1E:5C:7A:0D:B7:A4:94:8D:4C:CF:91:76:B1:FA:95:44:44:06:DD:A8:84:3E:B8:56:49:D7"
          ]
        }
      }
    ]);
  });

  // Apple App Site Association for iOS Universal Links (opens iOS app if installed, web fallback otherwise)
  app.get(["/.well-known/apple-app-site-association", "/apple-app-site-association"], (req, res) => {
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Cache-Control", "public, max-age=3600");

    const envAppId = process.env.APPLE_APP_ID ||
      (process.env.APPLE_TEAM_ID && process.env.IOS_BUNDLE_ID
        ? `${process.env.APPLE_TEAM_ID}.${process.env.IOS_BUNDLE_ID}`
        : "");

    if (envAppId) {
      const appIDs = envAppId.split(",").map((s: string) => s.trim()).filter(Boolean);
      return res.json({
        applinks: {
          details: [
            {
              appIDs,
              components: [{ "/": "/*", comment: "Match all MyCityUnlocked deep links" }]
            }
          ]
        },
        webcredentials: {
          apps: appIDs
        }
      });
    }

    const distAasa = path.join(process.cwd(), "dist", ".well-known", "apple-app-site-association");
    const publicAasa = path.join(process.cwd(), "public", ".well-known", "apple-app-site-association");
    if (fs.existsSync(distAasa)) {
      return res.sendFile(distAasa);
    }
    if (fs.existsSync(publicAasa)) {
      return res.sendFile(publicAasa);
    }

    return res.json({
      applinks: {
        details: [
          {
            appIDs: ["TEAM_ID.app.mycityunlocked.ios"],
            components: [{ "/": "/*" }]
          }
        ]
      }
    });
  });

  // OneSignal & PWA Service Worker headers
  app.get(["/OneSignalSDKWorker.js", "/sw.js"], (req, res, next) => {
    res.setHeader("Service-Worker-Allowed", "/");
    res.setHeader("Content-Type", "application/javascript");
    next();
  });

  const httpServer = http.createServer(app);
  let viteServer: ViteDevServer | null = null;
  let viteReadyPromise: Promise<ViteDevServer> | null = null;

  const ensureViteServer = (): Promise<ViteDevServer> => {
    if (viteServer) return Promise.resolve(viteServer);
    if (!viteReadyPromise) {
      viteReadyPromise = import("vite")
        .then(({ createServer }) =>
          createServer({
            server: {
              middlewareMode: true,
              hmr: false,
            },
            appType: "spa",
          })
        )
        .then((server) => {
          viteServer = server;
          return server;
        })
        .catch((err) => {
          console.error("[server] Failed to initialize Vite dev middleware:", err);
          viteReadyPromise = null;
          throw err;
        });
    }
    return viteReadyPromise;
  };

  // Vite middleware for development (initialized asynchronously after port 3000 binds)
  if (process.env.NODE_ENV !== "production") {
    app.use(async (req, res, next) => {
      try {
        const vite = await ensureViteServer();
        vite.middlewares(req, res, next);
      } catch (err) {
        next(err);
      }
    });
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath, { dotfiles: 'allow' }));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.on("error", (err) => {
    console.error(`[server] HTTP server error on port ${PORT}:`, err);
    process.exit(1);
  });

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
    if (process.env.NODE_ENV !== "production") {
      void ensureViteServer().catch(() => {});
    }
  });

  const shutdown = async () => {
    try {
      if (viteServer) await viteServer.close();
    } catch (_) {}
    httpServer.close(() => process.exit(0));
  };
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}

startServer().catch((err) => {
  console.error("[server] Fatal startup error:", err);
  process.exit(1);
});

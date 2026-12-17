import { supabase, isSupabaseConfigured } from '../lib/supabase';

export interface JaneChatTurn {
  role: 'user' | 'jane';
  text: string;
  timestamp?: string;
}

export interface JaneLearningRule {
  id: string;
  trigger: string;
  instruction: string;
  preferredCategories?: string[];
  preferredProIds?: string[];
  excludedCategories?: string[];
  active: boolean;
  source?: 'manual' | 'from_discussion';
  created_at: string;
  updated_at?: string;
}

export interface JaneDiscussionRecord {
  id: string;
  session_id: string;
  user_id?: string | null;
  initial_query: string;
  turns: JaneChatTurn[];
  results_count: number;
  clicked_pro_ids: string[];
  clicked_pro_names: string[];
  feedback?: 'helpful' | 'not_helpful' | null;
  promoted_to_rule?: boolean;
  created_at: string;
  updated_at: string;
}

const RULES_DOC_KEY = 'jane_learning_rules';
const RULES_LOCAL_KEY = 'unlocked_jane_learning_rules_v1';
const DISCUSSIONS_LOCAL_KEY = 'unlocked_jane_discussions_v1';

// In-memory cache to avoid repeated network fetches on consecutive turns
let cachedRules: JaneLearningRule[] | null = null;
let cachedRulesAt = 0;
const RULES_CACHE_TTL_MS = 60_000;

export const JANE_DISCUSSIONS_SQL = `create table if not exists public.jane_discussions (
  id uuid default gen_random_uuid() primary key,
  session_id text unique not null,
  user_id uuid references auth.users(id) on delete set null,
  initial_query text not null,
  turns jsonb not null default '[]'::jsonb,
  results_count integer not null default 0,
  clicked_pro_ids text[] not null default '{}',
  clicked_pro_names text[] not null default '{}',
  feedback text,
  promoted_to_rule boolean not null default false,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  updated_at timestamp with time zone default timezone('utc'::text, now()) not null
);

alter table public.jane_discussions enable row level security;

create policy "Anyone can insert Jane discussions"
  on public.jane_discussions for insert
  with check (true);

create policy "Anyone can update Jane discussions by session"
  on public.jane_discussions for update
  using (true);

create policy "Admins can read all Jane discussions"
  on public.jane_discussions for select
  using (
    (select is_admin from public.profiles where id = auth.uid()) = true
    or auth.uid() = user_id
  );

create policy "Admins can delete Jane discussions"
  on public.jane_discussions for delete
  using (
    (select is_admin from public.profiles where id = auth.uid()) = true
  );`;

function safeParseJSON<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function readLocalRules(): JaneLearningRule[] {
  if (typeof window === 'undefined') return [];
  const parsed = safeParseJSON<JaneLearningRule[]>(
    window.localStorage.getItem(RULES_LOCAL_KEY),
    []
  );
  return Array.isArray(parsed) ? parsed : [];
}

function writeLocalRules(rules: JaneLearningRule[]) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(RULES_LOCAL_KEY, JSON.stringify(rules));
  } catch (err) {
    console.warn('[janeLearningService] Failed to cache rules locally:', err);
  }
}

function readLocalDiscussions(): JaneDiscussionRecord[] {
  if (typeof window === 'undefined') return [];
  const parsed = safeParseJSON<JaneDiscussionRecord[]>(
    window.localStorage.getItem(DISCUSSIONS_LOCAL_KEY),
    []
  );
  return Array.isArray(parsed) ? parsed : [];
}

function writeLocalDiscussions(discussions: JaneDiscussionRecord[]) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      DISCUSSIONS_LOCAL_KEY,
      JSON.stringify(discussions.slice(0, 150))
    );
  } catch (err) {
    console.warn('[janeLearningService] Failed to cache discussions locally:', err);
  }
}

export function createJaneSessionId(): string {
  return `jane_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

export const janeLearningService = {
  /**
   * Fetch all admin-configured Jane learning rules.
   * Persists in Supabase `app_documents` (public read, admin write RLS) with localStorage fallback.
   */
  async getRules(forceRefresh = false): Promise<JaneLearningRule[]> {
    if (!forceRefresh && cachedRules && Date.now() - cachedRulesAt < RULES_CACHE_TTL_MS) {
      return cachedRules;
    }

    const localRules = readLocalRules();

    if (!isSupabaseConfigured) {
      cachedRules = localRules;
      cachedRulesAt = Date.now();
      return localRules;
    }

    try {
      const { data, error } = await supabase
        .from('app_documents')
        .select('content')
        .eq('key', RULES_DOC_KEY)
        .maybeSingle();

      if (!error && data?.content) {
        const parsed = safeParseJSON<JaneLearningRule[]>(data.content, []);
        if (Array.isArray(parsed)) {
          cachedRules = parsed;
          cachedRulesAt = Date.now();
          writeLocalRules(parsed);
          return parsed;
        }
      }
    } catch (err) {
      console.warn('[janeLearningService] Failed to load rules from Supabase, using local cache:', err);
    }

    cachedRules = localRules;
    cachedRulesAt = Date.now();
    return localRules;
  },

  /**
   * Save the full list of Jane learning rules (Admin only in Supabase via RLS).
   */
  async saveRules(rules: JaneLearningRule[]): Promise<{ syncedToDb: boolean; rules: JaneLearningRule[] }> {
    const cleanRules = rules.map((r) => ({
      id: r.id || `rule_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      trigger: String(r.trigger || '').trim().slice(0, 160),
      instruction: String(r.instruction || '').trim().slice(0, 320),
      preferredCategories: Array.isArray(r.preferredCategories)
        ? r.preferredCategories.map((c) => String(c).trim()).filter(Boolean).slice(0, 6)
        : [],
      preferredProIds: Array.isArray(r.preferredProIds)
        ? r.preferredProIds.map((id) => String(id).trim()).filter(Boolean).slice(0, 6)
        : [],
      excludedCategories: Array.isArray(r.excludedCategories)
        ? r.excludedCategories.map((c) => String(c).trim()).filter(Boolean).slice(0, 6)
        : [],
      active: Boolean(r.active),
      source: r.source || 'manual',
      created_at: r.created_at || new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }));

    cachedRules = cleanRules;
    cachedRulesAt = Date.now();
    writeLocalRules(cleanRules);

    if (!isSupabaseConfigured) {
      return { syncedToDb: false, rules: cleanRules };
    }

    try {
      const { error } = await supabase
        .from('app_documents')
        .upsert(
          {
            key: RULES_DOC_KEY,
            title: 'Jane AI Learning Rules',
            content: JSON.stringify(cleanRules),
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'key' }
        );

      if (error) {
        console.warn('[janeLearningService] Could not sync rules to Supabase app_documents:', error.message);
        return { syncedToDb: false, rules: cleanRules };
      }

      return { syncedToDb: true, rules: cleanRules };
    } catch (err) {
      console.warn('[janeLearningService] Error saving rules to Supabase:', err);
      return { syncedToDb: false, rules: cleanRules };
    }
  },

  /**
   * Upsert a live Jane search / refinement discussion session.
   */
  async saveDiscussion(payload: {
    session_id: string;
    user_id?: string | null;
    initial_query: string;
    turns: JaneChatTurn[];
    results_count: number;
    clicked_pro_ids?: string[];
    clicked_pro_names?: string[];
    feedback?: 'helpful' | 'not_helpful' | null;
  }): Promise<JaneDiscussionRecord> {
    const now = new Date().toISOString();
    const localList = readLocalDiscussions();
    const existingIdx = localList.findIndex((d) => d.session_id === payload.session_id);
    const existing = existingIdx >= 0 ? localList[existingIdx] : null;

    const mergedClickedIds = Array.from(
      new Set([...(existing?.clicked_pro_ids || []), ...(payload.clicked_pro_ids || [])])
    ).slice(0, 12);

    const mergedClickedNames = Array.from(
      new Set([...(existing?.clicked_pro_names || []), ...(payload.clicked_pro_names || [])])
    ).slice(0, 12);

    const record: JaneDiscussionRecord = {
      id: existing?.id || payload.session_id,
      session_id: payload.session_id,
      user_id: payload.user_id ?? existing?.user_id ?? null,
      initial_query: payload.initial_query.trim().slice(0, 240),
      turns: payload.turns.slice(0, 12).map((t) => ({
        role: t.role,
        text: String(t.text || '').trim().slice(0, 320),
        timestamp: t.timestamp || now,
      })),
      results_count: Math.max(0, Math.round(payload.results_count || 0)),
      clicked_pro_ids: mergedClickedIds,
      clicked_pro_names: mergedClickedNames,
      feedback: payload.feedback !== undefined ? payload.feedback : (existing?.feedback ?? null),
      promoted_to_rule: existing?.promoted_to_rule ?? false,
      created_at: existing?.created_at || now,
      updated_at: now,
    };

    if (existingIdx >= 0) {
      localList[existingIdx] = record;
    } else {
      localList.unshift(record);
    }
    writeLocalDiscussions(localList);

    if (!isSupabaseConfigured) return record;

    try {
      const { error } = await supabase
        .from('jane_discussions')
        .upsert(
          {
            session_id: record.session_id,
            user_id: record.user_id,
            initial_query: record.initial_query,
            turns: record.turns,
            results_count: record.results_count,
            clicked_pro_ids: record.clicked_pro_ids,
            clicked_pro_names: record.clicked_pro_names,
            feedback: record.feedback,
            promoted_to_rule: record.promoted_to_rule,
            updated_at: record.updated_at,
          },
          { onConflict: 'session_id' }
        );

      if (error) {
        // Table may not be created yet — local storage already has the full discussion
        console.debug('[janeLearningService] jane_discussions table unavailable, stored locally:', error.message);
      }
    } catch {
      // Non-blocking
    }

    return record;
  },

  /**
   * Record that the user clicked/opened a specific pro from a Jane search session.
   */
  async recordClickedPro(sessionId: string, proId: string | number, proName: string) {
    if (!sessionId) return;
    const localList = readLocalDiscussions();
    const existing = localList.find((d) => d.session_id === sessionId);
    if (!existing) return;

    const pid = String(proId);
    const name = String(proName || '').trim();
    if (existing.clicked_pro_ids.includes(pid)) return;

    await this.saveDiscussion({
      session_id: existing.session_id,
      user_id: existing.user_id,
      initial_query: existing.initial_query,
      turns: existing.turns,
      results_count: existing.results_count,
      clicked_pro_ids: [...existing.clicked_pro_ids, pid],
      clicked_pro_names: name ? [...existing.clicked_pro_names, name] : existing.clicked_pro_names,
      feedback: existing.feedback,
    });
  },

  /**
   * Record thumbs-up / thumbs-down feedback for a Jane session.
   */
  async recordFeedback(sessionId: string, feedback: 'helpful' | 'not_helpful') {
    if (!sessionId) return;
    const localList = readLocalDiscussions();
    const existing = localList.find((d) => d.session_id === sessionId);
    if (!existing) return;

    await this.saveDiscussion({
      session_id: existing.session_id,
      user_id: existing.user_id,
      initial_query: existing.initial_query,
      turns: existing.turns,
      results_count: existing.results_count,
      clicked_pro_ids: existing.clicked_pro_ids,
      clicked_pro_names: existing.clicked_pro_names,
      feedback,
    });
  },

  /**
   * Fetch recent Jane discussions for Admin review (merges Supabase `jane_discussions` + local cache).
   */
  async getRecentDiscussions(): Promise<{ discussions: JaneDiscussionRecord[]; dbTableAvailable: boolean }> {
    const localDiscussions = readLocalDiscussions();
    let dbDiscussions: JaneDiscussionRecord[] = [];
    let dbTableAvailable = false;

    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase
          .from('jane_discussions')
          .select('*')
          .order('updated_at', { ascending: false })
          .limit(100);

        if (!error && Array.isArray(data)) {
          dbTableAvailable = true;
          dbDiscussions = data as JaneDiscussionRecord[];
        }
      } catch {
        dbTableAvailable = false;
      }
    }

    const merged = new Map<string, JaneDiscussionRecord>();
    localDiscussions.forEach((d) => merged.set(d.session_id, d));
    dbDiscussions.forEach((d) => merged.set(d.session_id, d));

    const sorted = Array.from(merged.values()).sort(
      (a, b) => new Date(b.updated_at || b.created_at).getTime() - new Date(a.updated_at || a.created_at).getTime()
    );

    return { discussions: sorted, dbTableAvailable };
  },

  async markDiscussionPromoted(sessionId: string) {
    const localList = readLocalDiscussions();
    const idx = localList.findIndex((d) => d.session_id === sessionId);
    if (idx >= 0) {
      localList[idx] = { ...localList[idx], promoted_to_rule: true };
      writeLocalDiscussions(localList);
    }

    if (isSupabaseConfigured) {
      try {
        await supabase
          .from('jane_discussions')
          .update({ promoted_to_rule: true })
          .eq('session_id', sessionId);
      } catch {
        // Non-blocking
      }
    }
  },

  async deleteDiscussion(sessionId: string) {
    const localList = readLocalDiscussions().filter((d) => d.session_id !== sessionId);
    writeLocalDiscussions(localList);

    if (isSupabaseConfigured) {
      try {
        await supabase
          .from('jane_discussions')
          .delete()
          .eq('session_id', sessionId);
      } catch {
        // Non-blocking
      }
    }
  },
};

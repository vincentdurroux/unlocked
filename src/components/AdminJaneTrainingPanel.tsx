import React, { useEffect, useMemo, useState } from 'react';
import {
  Sparkles,
  Plus,
  Trash2,
  Edit3,
  Check,
  X,
  MessageSquare,
  Send,
  Loader2,
  ThumbsUp,
  ThumbsDown,
  Copy,
  Database,
  RefreshCw,
  Search,
  RotateCcw,
} from 'lucide-react';
import {
  janeLearningService,
  JANE_DISCUSSIONS_SQL,
  type JaneLearningRule,
  type JaneDiscussionRecord,
  type JaneChatTurn,
} from '../services/janeLearningService';

interface AdminProLite {
  id: string | number;
  name: string;
  company_name?: string;
  category?: string;
  categories?: string[];
  profession?: string;
  bio?: string;
  description?: string;
  top_qualities?: string[];
  languages?: string[];
  location?: string;
  is_recommended?: boolean;
}

interface AdminJaneTrainingPanelProps {
  professionals: AdminProLite[];
  onRulesChanged?: (rules: JaneLearningRule[]) => void;
}

type SubView = 'rules' | 'discussions' | 'simulator';
type DiscussionFilter = 'all' | 'refined' | 'zero_match' | 'negative';

export const AdminJaneTrainingPanel: React.FC<AdminJaneTrainingPanelProps> = ({
  professionals,
  onRulesChanged,
}) => {
  const [subView, setSubView] = useState<SubView>('rules');
  const [rules, setRules] = useState<JaneLearningRule[]>([]);
  const [discussions, setDiscussions] = useState<JaneDiscussionRecord[]>([]);
  const [dbTableAvailable, setDbTableAvailable] = useState<boolean>(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [statusNotice, setStatusNotice] = useState<{ type: 'success' | 'info'; text: string } | null>(null);

  // Rule Editor State
  const [showRuleForm, setShowRuleForm] = useState(false);
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
  const [promotingSessionId, setPromotingSessionId] = useState<string | null>(null);
  const [triggerInput, setTriggerInput] = useState('');
  const [instructionInput, setInstructionInput] = useState('');
  const [preferredCategories, setPreferredCategories] = useState<string[]>([]);
  const [excludedCategories, setExcludedCategories] = useState<string[]>([]);
  const [preferredProIds, setPreferredProIds] = useState<string[]>([]);
  const [proPickerQuery, setProPickerQuery] = useState('');

  // Discussions View State
  const [discussionFilter, setDiscussionFilter] = useState<DiscussionFilter>('all');
  const [discussionSearch, setDiscussionSearch] = useState('');
  const [showSqlHelper, setShowSqlHelper] = useState(false);
  const [copiedSql, setCopiedSql] = useState(false);

  // Live Simulator State
  const [simQuery, setSimQuery] = useState('');
  const [simTurns, setSimTurns] = useState<JaneChatTurn[]>([]);
  const [simLoading, setSimLoading] = useState(false);
  const [simSummary, setSimSummary] = useState<string | null>(null);
  const [simFollowUp, setSimFollowUp] = useState('');
  const [simSuggestions, setSimSuggestions] = useState<string[]>([]);
  const [simResults, setSimResults] = useState<{ id: string; score: number; reason: string }[]>([]);
  const [simError, setSimError] = useState<string | null>(null);

  const allCategories = useMemo(() => {
    const set = new Set<string>();
    professionals.forEach((p) => {
      if (Array.isArray(p.categories)) {
        p.categories.forEach((c) => {
          const s = String(c || '').trim();
          if (s) set.add(s);
        });
      }
      if (typeof p.category === 'string' && p.category.trim()) {
        p.category.split(',').forEach((c) => {
          const s = c.trim();
          if (s) set.add(s);
        });
      }
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [professionals]);

  const proById = useMemo(() => {
    const map = new Map<string, AdminProLite>();
    professionals.forEach((p) => map.set(String(p.id), p));
    return map;
  }, [professionals]);

  const loadData = async () => {
    setLoading(true);
    try {
      const [loadedRules, discResult] = await Promise.all([
        janeLearningService.getRules(true),
        janeLearningService.getRecentDiscussions(),
      ]);
      setRules(loadedRules);
      setDiscussions(discResult.discussions);
      setDbTableAvailable(discResult.dbTableAvailable);
      onRulesChanged?.(loadedRules);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const flashNotice = (type: 'success' | 'info', text: string) => {
    setStatusNotice({ type, text });
    setTimeout(() => {
      setStatusNotice((curr) => (curr?.text === text ? null : curr));
    }, 4000);
  };

  const resetRuleForm = () => {
    setEditingRuleId(null);
    setPromotingSessionId(null);
    setTriggerInput('');
    setInstructionInput('');
    setPreferredCategories([]);
    setExcludedCategories([]);
    setPreferredProIds([]);
    setProPickerQuery('');
    setShowRuleForm(false);
  };

  const openEditRule = (rule: JaneLearningRule) => {
    setEditingRuleId(rule.id);
    setPromotingSessionId(null);
    setTriggerInput(rule.trigger);
    setInstructionInput(rule.instruction);
    setPreferredCategories(rule.preferredCategories || []);
    setExcludedCategories(rule.excludedCategories || []);
    setPreferredProIds(rule.preferredProIds || []);
    setProPickerQuery('');
    setShowRuleForm(true);
    setSubView('rules');
  };

  const openRuleFromDiscussion = (disc: JaneDiscussionRecord) => {
    const userMessages = disc.turns.filter((t) => t.role === 'user').map((t) => t.text);
    const triggerText = Array.from(new Set([disc.initial_query, ...userMessages])).slice(0, 3).join(', ');
    const clickedNames = disc.clicked_pro_names || [];
    const defaultInstruction =
      clickedNames.length > 0
        ? `When users ask for this need, prioritize ${clickedNames.join(' / ')} and closely matching specialists.`
        : `Guide Jane to match the right specialty in Valencia for this member request.`;

    setEditingRuleId(null);
    setPromotingSessionId(disc.session_id);
    setTriggerInput(triggerText);
    setInstructionInput(defaultInstruction);
    setPreferredCategories([]);
    setExcludedCategories([]);
    setPreferredProIds(disc.clicked_pro_ids || []);
    setProPickerQuery('');
    setShowRuleForm(true);
    setSubView('rules');
  };

  const handleSaveRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!triggerInput.trim() || !instructionInput.trim()) return;

    setSaving(true);
    try {
      const now = new Date().toISOString();
      let updated: JaneLearningRule[];

      if (editingRuleId) {
        updated = rules.map((r) =>
          r.id === editingRuleId
            ? {
                ...r,
                trigger: triggerInput.trim(),
                instruction: instructionInput.trim(),
                preferredCategories,
                preferredProIds,
                excludedCategories,
                updated_at: now,
              }
            : r
        );
      } else {
        const newRule: JaneLearningRule = {
          id: `rule_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          trigger: triggerInput.trim(),
          instruction: instructionInput.trim(),
          preferredCategories,
          preferredProIds,
          excludedCategories,
          active: true,
          source: promotingSessionId ? 'from_discussion' : 'manual',
          created_at: now,
          updated_at: now,
        };
        updated = [newRule, ...rules];
      }

      const res = await janeLearningService.saveRules(updated);
      setRules(res.rules);
      onRulesChanged?.(res.rules);

      if (promotingSessionId) {
        await janeLearningService.markDiscussionPromoted(promotingSessionId);
        setDiscussions((prev) =>
          prev.map((d) => (d.session_id === promotingSessionId ? { ...d, promoted_to_rule: true } : d))
        );
      }

      flashNotice(
        'success',
        res.syncedToDb
          ? 'Rule saved and active for all Jane searches.'
          : 'Rule saved locally (active on this browser).'
      );
      resetRuleForm();
    } finally {
      setSaving(false);
    }
  };

  const handleToggleRule = async (ruleId: string) => {
    const updated = rules.map((r) => (r.id === ruleId ? { ...r, active: !r.active } : r));
    const res = await janeLearningService.saveRules(updated);
    setRules(res.rules);
    onRulesChanged?.(res.rules);
  };

  const handleDeleteRule = async (ruleId: string) => {
    const updated = rules.filter((r) => r.id !== ruleId);
    const res = await janeLearningService.saveRules(updated);
    setRules(res.rules);
    onRulesChanged?.(res.rules);
    flashNotice('info', 'Rule removed.');
  };

  const handleDeleteDiscussion = async (sessionId: string) => {
    await janeLearningService.deleteDiscussion(sessionId);
    setDiscussions((prev) => prev.filter((d) => d.session_id !== sessionId));
  };

  const filteredProPicker = useMemo(() => {
    const q = proPickerQuery.trim().toLowerCase();
    if (!q) return [];
    return professionals
      .filter((p) => {
        const hay = `${p.name || ''} ${p.company_name || ''} ${p.category || ''}`.toLowerCase();
        return hay.includes(q) && !preferredProIds.includes(String(p.id));
      })
      .slice(0, 6);
  }, [proPickerQuery, professionals, preferredProIds]);

  const filteredDiscussions = useMemo(() => {
    return discussions.filter((d) => {
      const userTurnCount = d.turns.filter((t) => t.role === 'user').length;
      if (discussionFilter === 'refined' && userTurnCount < 2) return false;
      if (discussionFilter === 'zero_match' && d.results_count > 1) return false;
      if (discussionFilter === 'negative' && d.feedback !== 'not_helpful') return false;
      if (discussionSearch.trim()) {
        const q = discussionSearch.trim().toLowerCase();
        const hay = `${d.initial_query} ${d.turns.map((t) => t.text).join(' ')} ${(d.clicked_pro_names || []).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [discussions, discussionFilter, discussionSearch]);

  const activeRulesCount = rules.filter((r) => r.active).length;
  const refinedChatsCount = discussions.filter((d) => d.turns.filter((t) => t.role === 'user').length >= 2).length;
  const zeroMatchCount = discussions.filter((d) => d.results_count === 0).length;

  const runSimulatorTurn = async (textToSend: string, resetHistory = false) => {
    const trimmed = textToSend.trim();
    if (!trimmed || simLoading) return;

    setSimLoading(true);
    setSimError(null);
    const historyToSend = resetHistory ? [] : simTurns;

    try {
      const compactPros = professionals.map((p) => ({
        id: p.id,
        name: p.name,
        company_name: p.company_name || '',
        category: p.category || p.profession || '',
        categories: p.categories || [],
        bio: (p.bio || p.description || '').slice(0, 260),
        top_qualities: (p.top_qualities || []).slice(0, 4),
        languages: p.languages || [],
        location: p.location || '',
        is_recommended: p.is_recommended ?? true,
      }));

      const res = await fetch('/api/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: trimmed,
          professionals: compactPros,
          conversationHistory: historyToSend,
          learningRules: rules.filter((r) => r.active),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Jane could not process this test query.');
      }

      const nextTurns: JaneChatTurn[] = [
        ...historyToSend,
        { role: 'user', text: trimmed },
        ...(data.summaryMessage ? [{ role: 'jane' as const, text: data.summaryMessage }] : []),
      ];

      setSimTurns(nextTurns);
      setSimSummary(data.summaryMessage || null);
      setSimFollowUp(data.followUpQuestion || '');
      setSimSuggestions(Array.isArray(data.suggestedReplies) ? data.suggestedReplies : []);
      setSimResults(
        Array.isArray(data.results)
          ? data.results.slice(0, 8).map((r: any) => ({
              id: String(r.id),
              score: Number(r.score) || 0,
              reason: String(r.reasonUrlExcerpt || r.reason || ''),
            }))
          : []
      );
      setSimQuery('');
    } catch (err: any) {
      setSimError(err?.message || 'Error testing Jane.');
    } finally {
      setSimLoading(false);
    }
  };

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(JANE_DISCUSSIONS_SQL);
      setCopiedSql(true);
      setTimeout(() => setCopiedSql(false), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  return (
    <div className="space-y-6">
      {/* 4-column Hairline-Divided Overview Strip */}
      <div className="bg-white rounded-2xl border border-slate-200/90 grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x divide-slate-100 overflow-hidden">
        <button
          type="button"
          onClick={() => setSubView('rules')}
          className="p-4 sm:p-5 text-left hover:bg-slate-50/80 transition-colors cursor-pointer"
        >
          <p className="text-xs font-medium text-slate-500">Active Rules</p>
          <p className="mt-1.5 text-2xl font-bold text-slate-900 tabular-nums">{activeRulesCount}</p>
          <p className="mt-0.5 text-[11px] text-slate-400 tabular-nums">{rules.length} total configured</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setSubView('discussions');
            setDiscussionFilter('all');
          }}
          className="p-4 sm:p-5 text-left hover:bg-slate-50/80 transition-colors cursor-pointer"
        >
          <p className="text-xs font-medium text-slate-500">Tracked Discussions</p>
          <p className="mt-1.5 text-2xl font-bold text-slate-900 tabular-nums">{discussions.length}</p>
          <p className="mt-0.5 text-[11px] text-slate-400">Member chats with Jane</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setSubView('discussions');
            setDiscussionFilter('refined');
          }}
          className="p-4 sm:p-5 text-left hover:bg-slate-50/80 transition-colors cursor-pointer"
        >
          <p className="text-xs font-medium text-slate-500">Multi-Turn Refinements</p>
          <p className="mt-1.5 text-2xl font-bold text-brand-blue tabular-nums">{refinedChatsCount}</p>
          <p className="mt-0.5 text-[11px] text-slate-400">Users who clarified needs</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setSubView('discussions');
            setDiscussionFilter('zero_match');
          }}
          className="p-4 sm:p-5 text-left hover:bg-slate-50/80 transition-colors cursor-pointer"
        >
          <p className="text-xs font-medium text-slate-500">Zero-Match Queries</p>
          <p className={`mt-1.5 text-2xl font-bold tabular-nums ${zeroMatchCount > 0 ? 'text-amber-600' : 'text-slate-900'}`}>
            {zeroMatchCount}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">Training opportunities</p>
        </button>
      </div>

      {/* Status Notice */}
      {statusNotice && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs font-semibold flex items-center justify-between gap-3 ${
            statusNotice.type === 'success'
              ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
              : 'bg-slate-50 border-slate-200 text-slate-700'
          }`}
        >
          <span>{statusNotice.text}</span>
          <button type="button" onClick={() => setStatusNotice(null)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main Single-Elevation Container */}
      <div className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden">
        {/* Integrated Workspace Toolbar */}
        <div className="p-4 sm:px-6 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100/90 rounded-xl w-full sm:w-auto overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setSubView('rules')}
              className={`flex-1 sm:flex-none px-3.5 py-2 rounded-lg text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                subView === 'rules' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Learning Rules ({rules.length})
            </button>
            <button
              type="button"
              onClick={() => setSubView('discussions')}
              className={`flex-1 sm:flex-none px-3.5 py-2 rounded-lg text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                subView === 'discussions' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Discussions ({discussions.length})
            </button>
            <button
              type="button"
              onClick={() => setSubView('simulator')}
              className={`flex-1 sm:flex-none px-3.5 py-2 rounded-lg text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                subView === 'simulator' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Test Jane
            </button>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={loadData}
              disabled={loading}
              className="px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-600 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>

            {subView === 'rules' && !showRuleForm && (
              <button
                type="button"
                onClick={() => {
                  resetRuleForm();
                  setShowRuleForm(true);
                }}
                className="px-4 py-2 rounded-xl bg-brand-navy hover:bg-brand-blue text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Rule</span>
              </button>
            )}
          </div>
        </div>

        {/* VIEW 1: LEARNING RULES */}
        {subView === 'rules' && (
          <div className="divide-y divide-slate-100">
            {showRuleForm && (
              <form onSubmit={handleSaveRule} className="p-5 sm:p-6 bg-slate-50/50 space-y-5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      {editingRuleId
                        ? 'Edit Learning Rule'
                        : promotingSessionId
                          ? 'Teach Jane from Discussion'
                          : 'New Learning Rule for Jane'}
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Active rules are injected directly into Jane’s matching logic on every search.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={resetRuleForm}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-700">
                      Trigger keywords / user need *
                    </label>
                    <input
                      type="text"
                      required
                      value={triggerInput}
                      onChange={(e) => setTriggerInput(e.target.value)}
                      placeholder="e.g. mal de dos bébé, NIE, curly hair, autonomo taxes"
                      className="w-full h-10 px-3.5 rounded-xl bg-white border border-slate-200 text-xs sm:text-sm text-slate-900 focus:outline-none focus:border-brand-blue"
                    />
                    <p className="text-[11px] text-slate-400">
                      Separate multiple synonyms with commas.
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-700">
                      Guidance for Jane *
                    </label>
                    <input
                      type="text"
                      required
                      value={instructionInput}
                      onChange={(e) => setInstructionInput(e.target.value)}
                      placeholder="e.g. Prioritize pediatric osteopaths; ask if they prefer French speaking."
                      className="w-full h-10 px-3.5 rounded-xl bg-white border border-slate-200 text-xs sm:text-sm text-slate-900 focus:outline-none focus:border-brand-blue"
                    />
                    <p className="text-[11px] text-slate-400">
                      Short, clear direction Jane will obey when this need comes up.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                  {/* Preferred Categories */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-700">
                      Prioritize categories (optional)
                    </label>
                    <select
                      value=""
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val && !preferredCategories.includes(val)) {
                          setPreferredCategories([...preferredCategories, val]);
                        }
                      }}
                      className="w-full h-10 px-3 rounded-xl bg-white border border-slate-200 text-xs text-slate-700 focus:outline-none focus:border-brand-blue"
                    >
                      <option value="">Add category to prioritize…</option>
                      {allCategories
                        .filter((c) => !preferredCategories.includes(c))
                        .map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                    </select>
                    {preferredCategories.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {preferredCategories.map((cat) => (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => setPreferredCategories(preferredCategories.filter((c) => c !== cat))}
                            className="px-2.5 py-1 rounded-lg bg-brand-blue/10 text-brand-blue text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <span>{cat}</span>
                            <X className="w-3 h-3" />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Preferred Specific Pros */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-700">
                      Prioritize specific pros (optional)
                    </label>
                    <div className="relative">
                      <input
                        type="text"
                        value={proPickerQuery}
                        onChange={(e) => setProPickerQuery(e.target.value)}
                        placeholder="Search pro by name…"
                        className="w-full h-10 px-3 rounded-xl bg-white border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-brand-blue"
                      />
                      {filteredProPicker.length > 0 && (
                        <div className="absolute left-0 right-0 top-11 z-20 bg-white border border-slate-200 rounded-xl shadow-md divide-y divide-slate-100 overflow-hidden">
                          {filteredProPicker.map((p) => (
                            <button
                              key={String(p.id)}
                              type="button"
                              onClick={() => {
                                setPreferredProIds([...preferredProIds, String(p.id)]);
                                setProPickerQuery('');
                              }}
                              className="w-full px-3 py-2 text-left text-xs hover:bg-slate-50 flex items-center justify-between gap-2 cursor-pointer"
                            >
                              <span className="font-semibold text-slate-800 truncate">{p.name}</span>
                              <span className="text-[11px] text-slate-400 truncate">{p.category}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    {preferredProIds.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {preferredProIds.map((pid) => {
                          const pro = proById.get(pid);
                          return (
                            <button
                              key={pid}
                              type="button"
                              onClick={() => setPreferredProIds(preferredProIds.filter((id) => id !== pid))}
                              className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200/80 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <span>{pro?.name || `Pro #${pid}`}</span>
                              <X className="w-3 h-3" />
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Excluded Categories */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-700">
                      Avoid categories (optional)
                    </label>
                    <select
                      value=""
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val && !excludedCategories.includes(val)) {
                          setExcludedCategories([...excludedCategories, val]);
                        }
                      }}
                      className="w-full h-10 px-3 rounded-xl bg-white border border-slate-200 text-xs text-slate-700 focus:outline-none focus:border-brand-blue"
                    >
                      <option value="">Add category to exclude…</option>
                      {allCategories
                        .filter((c) => !excludedCategories.includes(c))
                        .map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                    </select>
                    {excludedCategories.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {excludedCategories.map((cat) => (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => setExcludedCategories(excludedCategories.filter((c) => c !== cat))}
                            className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 border border-rose-200/80 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <span>{cat}</span>
                            <X className="w-3 h-3" />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={resetRuleForm}
                    className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-600 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving || !triggerInput.trim() || !instructionInput.trim()}
                    className="px-4 py-2 rounded-xl bg-brand-navy hover:bg-brand-blue text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                    <span>{editingRuleId ? 'Save Changes' : 'Save Rule'}</span>
                  </button>
                </div>
              </form>
            )}

            {loading ? (
              <div className="p-8 text-center text-xs text-slate-400">Loading Jane’s learning rules…</div>
            ) : rules.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <div className="w-11 h-11 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div className="space-y-1 max-w-md mx-auto">
                  <p className="text-sm font-bold text-slate-900">No custom rules yet</p>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Add rules for local synonyms, niche specialties, or promote insights directly from member discussions to continuously sharpen Jane.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowRuleForm(true)}
                  className="px-4 py-2 rounded-xl bg-brand-navy hover:bg-brand-blue text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Create First Rule</span>
                </button>
              </div>
            ) : (
              rules.map((rule) => (
                <div
                  key={rule.id}
                  className={`p-4 sm:px-6 flex flex-col md:flex-row md:items-center justify-between gap-4 transition-colors ${
                    rule.active ? 'bg-white' : 'bg-slate-50/60 opacity-70'
                  }`}
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                      <span className="font-bold text-slate-900">“{rule.trigger}”</span>
                      <span aria-hidden="true" className="text-slate-300">·</span>
                      <span className={rule.active ? 'text-emerald-700 font-semibold' : 'text-slate-400 font-medium'}>
                        {rule.active ? 'Active' : 'Paused'}
                      </span>
                      {rule.source === 'from_discussion' && (
                        <>
                          <span aria-hidden="true" className="text-slate-300">·</span>
                          <span className="text-brand-blue font-medium">Learned from discussion</span>
                        </>
                      )}
                    </div>

                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{rule.instruction}</p>

                    {((rule.preferredCategories && rule.preferredCategories.length > 0) ||
                      (rule.preferredProIds && rule.preferredProIds.length > 0) ||
                      (rule.excludedCategories && rule.excludedCategories.length > 0)) && (
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 pt-0.5">
                        {rule.preferredCategories && rule.preferredCategories.length > 0 && (
                          <span>
                            <strong className="text-slate-700">Prefer categories:</strong> {rule.preferredCategories.join(', ')}
                          </span>
                        )}
                        {rule.preferredProIds && rule.preferredProIds.length > 0 && (
                          <span>
                            <strong className="text-emerald-700">Prefer pros:</strong>{' '}
                            {rule.preferredProIds.map((pid) => proById.get(pid)?.name || `#${pid}`).join(', ')}
                          </span>
                        )}
                        {rule.excludedCategories && rule.excludedCategories.length > 0 && (
                          <span>
                            <strong className="text-rose-700">Avoid:</strong> {rule.excludedCategories.join(', ')}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleToggleRule(rule.id)}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      {rule.active ? 'Pause' : 'Enable'}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditRule(rule)}
                      aria-label="Edit rule"
                      className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteRule(rule.id)}
                      aria-label="Delete rule"
                      className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* VIEW 2: MEMBER DISCUSSIONS */}
        {subView === 'discussions' && (
          <div className="divide-y divide-slate-100">
            {/* Filter bar */}
            <div className="p-4 sm:px-6 bg-slate-50/50 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'refined', label: 'Multi-turn' },
                    { id: 'zero_match', label: 'Zero / Low Match' },
                    { id: 'negative', label: 'Negative Feedback' },
                  ] as { id: DiscussionFilter; label: string }[]
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setDiscussionFilter(f.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      discussionFilter === f.id
                        ? 'bg-slate-900 text-white'
                        : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <div className="relative flex-1 md:w-56">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={discussionSearch}
                    onChange={(e) => setDiscussionSearch(e.target.value)}
                    placeholder="Filter discussions…"
                    className="w-full h-9 pl-8 pr-3 rounded-xl bg-white border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-brand-blue"
                  />
                </div>
                {!dbTableAvailable && (
                  <button
                    type="button"
                    onClick={() => setShowSqlHelper((v) => !v)}
                    className="h-9 px-3 rounded-xl border border-amber-200 bg-amber-50 text-amber-900 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Database className="w-3.5 h-3.5" />
                    <span>Enable DB Sync</span>
                  </button>
                )}
              </div>
            </div>

            {showSqlHelper && (
              <div className="p-4 sm:px-6 bg-amber-50/40 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <p className="text-xs font-bold text-slate-900">
                      Optional: Create `jane_discussions` table in Supabase for cross-device history
                    </p>
                    <p className="text-xs text-slate-600">
                      Learning rules already sync automatically across all users. Run this SQL once in Supabase SQL Editor to also sync every member’s refinement chat across devices.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopySql}
                    className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {copiedSql ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedSql ? 'Copied' : 'Copy SQL'}</span>
                  </button>
                </div>
                <pre className="p-3 rounded-xl bg-slate-900 text-slate-100 text-[11px] font-mono overflow-x-auto max-h-48">
                  {JANE_DISCUSSIONS_SQL}
                </pre>
              </div>
            )}

            {filteredDiscussions.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <div className="w-11 h-11 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                  <MessageSquare className="w-5 h-5" />
                </div>
                <p className="text-sm font-bold text-slate-900">No discussions recorded yet</p>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  As members search and refine results with Jane on Find a Pro, their conversations and clicked pros will appear here so you can turn insights into rules.
                </p>
              </div>
            ) : (
              filteredDiscussions.map((disc) => {
                const userTurns = disc.turns.filter((t) => t.role === 'user');
                const dateLabel = new Date(disc.updated_at || disc.created_at).toLocaleDateString('en-GB', {
                  day: '2-digit',
                  month: 'short',
                  hour: '2-digit',
                  minute: '2-digit',
                });

                return (
                  <div key={disc.session_id} className="p-4 sm:px-6 flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                    <div className="min-w-0 space-y-2 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                        <span className="font-bold text-slate-900">“{disc.initial_query}”</span>
                        <span aria-hidden="true">·</span>
                        <span className={`tabular-nums font-semibold ${disc.results_count === 0 ? 'text-amber-600' : 'text-slate-700'}`}>
                          {disc.results_count} {disc.results_count === 1 ? 'match' : 'matches'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          {userTurns.length} {userTurns.length === 1 ? 'turn' : 'turns'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{dateLabel}</span>
                        {disc.feedback === 'helpful' && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-emerald-700 font-semibold inline-flex items-center gap-1">
                              <ThumbsUp className="w-3 h-3" /> Helpful
                            </span>
                          </>
                        )}
                        {disc.feedback === 'not_helpful' && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-rose-600 font-semibold inline-flex items-center gap-1">
                              <ThumbsDown className="w-3 h-3" /> Needs improvement
                            </span>
                          </>
                        )}
                      </div>

                      {/* Refinement steps if multi-turn */}
                      {userTurns.length > 1 && (
                        <div className="space-y-1 pl-3 border-l border-slate-200 text-xs text-slate-600">
                          {userTurns.slice(1).map((t, i) => (
                            <p key={i}>
                              <span className="font-semibold text-slate-500">Refined:</span> “{t.text}”
                            </p>
                          ))}
                        </div>
                      )}

                      {/* Clicked Pros */}
                      {disc.clicked_pro_names && disc.clicked_pro_names.length > 0 && (
                        <p className="text-xs text-slate-600">
                          <span className="font-semibold text-emerald-700">Opened pros:</span>{' '}
                          {disc.clicked_pro_names.join(', ')}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => openRuleFromDiscussion(disc)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                          disc.promoted_to_rule
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/80 hover:bg-emerald-100/70'
                            : 'bg-brand-navy hover:bg-brand-blue text-white'
                        }`}
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>{disc.promoted_to_rule ? 'Rule Added' : 'Teach Jane'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteDiscussion(disc.session_id)}
                        aria-label="Delete discussion"
                        className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* VIEW 3: LIVE SIMULATOR */}
        {subView === 'simulator' && (
          <div className="p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Live Jane Search & Refinement Simulator</h3>
                <p className="text-xs text-slate-500">
                  Test how Jane responds right now using your {activeRulesCount} active learning {activeRulesCount === 1 ? 'rule' : 'rules'}.
                </p>
              </div>
              {simTurns.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setSimTurns([]);
                    setSimSummary(null);
                    setSimFollowUp('');
                    setSimSuggestions([]);
                    setSimResults([]);
                    setSimError(null);
                  }}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset test</span>
                </button>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                runSimulatorTurn(simQuery, simTurns.length === 0);
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={simQuery}
                onChange={(e) => setSimQuery(e.target.value)}
                disabled={simLoading}
                placeholder={
                  simTurns.length === 0
                    ? 'Test an initial query (e.g. "mal de dos", "avocat immobilier", "coiffeur")…'
                    : 'Send a follow-up refinement (e.g. "French speaking in Ruzafa")…'
                }
                className="flex-1 h-11 px-3.5 rounded-xl bg-white border border-slate-200 text-xs sm:text-sm text-slate-900 focus:outline-none focus:border-brand-blue"
              />
              <button
                type="submit"
                disabled={simLoading || !simQuery.trim()}
                className="h-11 px-4 rounded-xl bg-brand-navy hover:bg-brand-blue text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                {simLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                <span>{simTurns.length === 0 ? 'Test' : 'Refine'}</span>
              </button>
            </form>

            {simError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
                {simError}
              </div>
            )}

            {simTurns.length > 0 && (
              <div className="rounded-2xl border border-slate-200/90 divide-y divide-slate-100 overflow-hidden">
                {/* Conversation Transcript */}
                <div className="p-4 bg-slate-50/60 space-y-2">
                  {simTurns.map((t, i) => (
                    <div key={i} className="text-xs flex items-start gap-2">
                      <span className={`font-bold shrink-0 ${t.role === 'user' ? 'text-slate-900' : 'text-brand-blue'}`}>
                        {t.role === 'user' ? 'User:' : 'Jane:'}
                      </span>
                      <span className="text-slate-700">{t.text}</span>
                    </div>
                  ))}
                  {simFollowUp && (
                    <div className="pt-2 space-y-2">
                      <p className="text-xs font-semibold text-slate-800">Follow-up: {simFollowUp}</p>
                      {simSuggestions.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {simSuggestions.map((s) => (
                            <button
                              key={s}
                              type="button"
                              disabled={simLoading}
                              onClick={() => runSimulatorTurn(s, false)}
                              className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-brand-navy text-xs font-semibold text-slate-700 cursor-pointer"
                            >
                              {s}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Top Matches */}
                <div className="divide-y divide-slate-100">
                  {simResults.length === 0 ? (
                    <div className="p-4 text-xs text-slate-500">No matches returned for this query.</div>
                  ) : (
                    simResults.map((res) => {
                      const pro = proById.get(res.id);
                      return (
                        <div key={res.id} className="px-4 py-3 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-900 truncate">
                              {pro?.name || `Pro #${res.id}`}
                              {pro?.category ? <span className="font-normal text-slate-500"> · {pro.category}</span> : null}
                            </p>
                            <p className="text-[11px] text-slate-500 truncate">{res.reason}</p>
                          </div>
                          <span className="text-xs font-bold tabular-nums text-brand-blue shrink-0">
                            {res.score}%
                          </span>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

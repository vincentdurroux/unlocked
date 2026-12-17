import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  Sparkles,
  Send,
  X,
  RotateCcw,
  ThumbsUp,
  ThumbsDown,
  Loader2,
  MessageSquare,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import type { JaneChatTurn } from '../services/janeLearningService';

interface JaneRefinementChatProps {
  initialQuery: string;
  summaryMessage: string | null;
  followUpQuestion: string;
  suggestedReplies: string[];
  turns: JaneChatTurn[];
  resultsCount: number;
  exactMatch: boolean;
  hasStrongMatches: boolean;
  isRefining: boolean;
  feedback: 'helpful' | 'not_helpful' | null;
  onRefine: (refinementText: string) => void;
  onResetToInitial?: () => void;
  onClear: () => void;
  onFeedback: (value: 'helpful' | 'not_helpful') => void;
}

export const JaneRefinementChat: React.FC<JaneRefinementChatProps> = ({
  initialQuery,
  summaryMessage,
  followUpQuestion,
  suggestedReplies,
  turns,
  resultsCount,
  exactMatch,
  hasStrongMatches,
  isRefining,
  feedback,
  onRefine,
  onResetToInitial,
  onClear,
  onFeedback,
}) => {
  const [draft, setDraft] = useState('');
  const [showCustomInput, setShowCustomInput] = useState(false);

  const userTurns = turns.filter((t) => t.role === 'user');
  const refinementSteps = userTurns.slice(1); // Every user message after the initial search
  const isNoExactMatch = resultsCount === 0 || !hasStrongMatches || !exactMatch;
  const hasPromptOrSuggestions = Boolean(followUpQuestion) || suggestedReplies.length > 0;
  const canStillRefine = userTurns.length < 4;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draft.trim();
    if (!cleaned || isRefining) return;
    setDraft('');
    onRefine(cleaned);
  };

  const handleQuickReply = (reply: string) => {
    if (isRefining) return;
    onRefine(reply);
  };

  const displaySummary = (() => {
    if (isNoExactMatch) {
      if (summaryMessage) {
        return resultsCount === 0
          ? summaryMessage.replace(/Jane found some alternative options, but they may not meet all your criteria\./gi, '').trim()
          : summaryMessage;
      }
      return resultsCount > 0
        ? `No exact match for "${initialQuery}", so Jane selected the closest professionals in Valencia.`
        : `No exact match found for "${initialQuery}". Tell Jane a bit more so she can broaden the search.`;
    }
    return summaryMessage || `Jane found ${resultsCount} ${resultsCount === 1 ? 'professional' : 'professionals'} matching "${initialQuery}".`;
  })();

  return (
    <motion.div
      id="ai-search-banner"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: 'easeOut' }}
      className={`scroll-mt-28 rounded-2xl border bg-white overflow-hidden transition-colors ${
        isNoExactMatch ? 'border-amber-200/90' : 'border-slate-200/90'
      }`}
    >
      {/* Top section: Jane summary & metadata */}
      <div className="p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                isNoExactMatch
                  ? 'bg-amber-50 border-amber-200/80 text-amber-700'
                  : 'bg-brand-blue/8 border-brand-blue/15 text-brand-blue'
              }`}
            >
              {isRefining ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
            </div>

            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                <span className="font-semibold text-slate-900">Jane</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums font-medium text-slate-700">
                  {resultsCount} {resultsCount === 1 ? 'match' : 'matches'}
                </span>
                {refinementSteps.length > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-brand-blue font-medium tabular-nums">
                      Refined {refinementSteps.length}×
                    </span>
                  </>
                )}
              </div>

              <p className="text-sm font-medium leading-relaxed text-slate-800">
                {isRefining ? 'Refining your matches with Jane...' : displaySummary}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClear}
            className="min-h-[36px] px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-600 hover:text-slate-900 border border-slate-200/80 transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <X className="w-3.5 h-3.5 text-slate-400" />
            <span>Clear</span>
          </button>
        </div>

        {/* Applied conversation trail (only when user has refined at least once) */}
        {refinementSteps.length > 0 && (
          <div className="mt-3.5 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 min-w-0">
              <span className="text-slate-400 font-medium">Search path:</span>
              <span className="font-medium text-slate-700 truncate max-w-[180px] sm:max-w-[260px]">
                “{initialQuery}”
              </span>
              {refinementSteps.map((step, idx) => (
                <React.Fragment key={`${step.text}-${idx}`}>
                  <span aria-hidden="true" className="text-slate-300">/</span>
                  <span className="font-medium text-brand-navy truncate max-w-[180px] sm:max-w-[240px]">
                    “{step.text}”
                  </span>
                </React.Fragment>
              ))}
            </div>

            {onResetToInitial && (
              <button
                type="button"
                disabled={isRefining}
                onClick={onResetToInitial}
                className="text-xs font-semibold text-slate-500 hover:text-brand-blue transition-colors inline-flex items-center gap-1 cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset filters</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Interactive Refinement Strip */}
      {canStillRefine && (hasPromptOrSuggestions || showCustomInput || resultsCount > 2 || resultsCount === 0) && (
        <div className="px-4 sm:px-5 py-3.5 bg-slate-50/70 border-t border-slate-100 space-y-3">
          {followUpQuestion && (
            <div className="flex items-start justify-between gap-3">
              <p className="text-xs sm:text-[13px] font-semibold text-slate-800 leading-snug">
                {followUpQuestion}
              </p>
              {!hasPromptOrSuggestions && (
                <button
                  type="button"
                  onClick={() => setShowCustomInput((v) => !v)}
                  className="text-xs text-slate-500 hover:text-slate-800 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                >
                  {showCustomInput ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </button>
              )}
            </div>
          )}

          {/* Quick-reply interactive action buttons */}
          {suggestedReplies.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {suggestedReplies.map((reply) => (
                <button
                  key={reply}
                  type="button"
                  disabled={isRefining}
                  onClick={() => handleQuickReply(reply)}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white hover:bg-brand-navy hover:text-white hover:border-brand-navy text-xs font-semibold text-slate-700 border border-slate-200/90 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  {reply}
                </button>
              ))}
              {!showCustomInput && (
                <button
                  type="button"
                  disabled={isRefining}
                  onClick={() => setShowCustomInput(true)}
                  className="min-h-[40px] px-3 py-2 rounded-xl text-xs font-semibold text-slate-500 hover:text-slate-900 hover:bg-slate-200/50 transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Type a detail</span>
                </button>
              )}
            </div>
          )}

          {/* Free-text refinement input (always visible if no quick replies, or once user clicks "Type a detail") */}
          {(showCustomInput || suggestedReplies.length === 0) && (
            <form onSubmit={handleSubmit} className="flex items-center gap-2">
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                disabled={isRefining}
                maxLength={240}
                placeholder="Refine with Jane (e.g. French speaking, near Ruzafa, for kids)..."
                className="flex-1 min-w-0 h-11 px-3.5 rounded-xl bg-white border border-slate-200/90 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/15 transition-all disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={isRefining || !draft.trim()}
                aria-label="Send refinement to Jane"
                className="h-11 px-4 rounded-xl bg-brand-navy hover:bg-brand-blue text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
              >
                {isRefining ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <>
                    <Send className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Refine</span>
                  </>
                )}
              </button>
            </form>
          )}
        </div>
      )}

      {/* Quiet footer: 1-tap helpfulness feedback to help Jane learn */}
      <div className="px-4 sm:px-5 py-2.5 border-t border-slate-100 flex items-center justify-between gap-3 text-xs text-slate-500">
        <span>
          {feedback === 'helpful'
            ? 'Thanks — Jane will remember this match.'
            : feedback === 'not_helpful'
              ? 'Noted — our team will use this to improve Jane.'
              : 'Did Jane find what you were looking for?'}
        </span>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onFeedback('helpful')}
            aria-label="Mark Jane results as helpful"
            className={`min-h-[34px] min-w-[34px] px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1 ${
              feedback === 'helpful'
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/80'
                : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <ThumbsUp className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Yes</span>
          </button>
          <button
            type="button"
            onClick={() => onFeedback('not_helpful')}
            aria-label="Mark Jane results as not helpful"
            className={`min-h-[34px] min-w-[34px] px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1 ${
              feedback === 'not_helpful'
                ? 'bg-rose-50 text-rose-700 border border-rose-200/80'
                : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <ThumbsDown className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">No</span>
          </button>
        </div>
      </div>
    </motion.div>
  );
};

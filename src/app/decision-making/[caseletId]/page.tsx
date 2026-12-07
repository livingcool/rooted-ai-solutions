"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Eye,
  Loader2,
  Send,
  Trophy,
  X,
} from "lucide-react";
import ErrorBoundary from "@/components/ErrorBoundary";
import { CaseletReader } from "@/components/decision-making/CaseletReader";
import { QuestionRenderer } from "@/components/decision-making/QuestionRenderer";
import { CaseletDebrief } from "@/components/decision-making/CaseletDebrief";
import {
  clearCaseletDraft,
  getCaseletDraft,
  getDmAuthHeaders,
  getOrCreateGuestId,
  getXpStats,
  recordCaseletXp,
  saveCaseletDraft,
  type DmXpStats,
} from "@/lib/dm/client-storage";
import { formatDisplayCaseletCode } from "@/lib/dm/option-helpers";
import type {
  DmCaseletDetail,
  DmQuestionPublic,
  DmSubmissionResult,
  OptionKey,
} from "@/types/decision-making";

function formatTimer(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function CaseletWorkspaceInner() {
  const params = useParams<{ caseletId: string }>();
  const searchParams = useSearchParams();
  const caseletId = params?.caseletId ?? "";
  const mockYearParam = searchParams.get("mockYear");
  const mockYear = mockYearParam ? Number(mockYearParam) : null;

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [caselet, setCaselet] = useState<DmCaseletDetail | null>(null);

  // Interactive Solver State
  const [activeQuestionIds, setActiveQuestionIds] = useState<string[] | null>(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, OptionKey>>({});
  const [eliminated, setEliminated] = useState<Record<string, OptionKey[]>>({});
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [perQuestionSeconds, setPerQuestionSeconds] = useState<Record<string, number>>({});
  const [mobileReaderOpen, setMobileReaderOpen] = useState(false);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);

  // Debrief State
  const [debrief, setDebrief] = useState<DmSubmissionResult | null>(null);
  const [earnedXp, setEarnedXp] = useState<number | null>(null);
  const [xpStats, setXpStats] = useState<DmXpStats | null>(null);

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const loadCaselet = useCallback(async () => {
    if (!caseletId) return;
    setLoading(true);
    setErrorMsg(null);
    setDebrief(null);
    setEarnedXp(null);
    setActiveQuestionIds(null);
    setCurrentIdx(0);

    try {
      const guestId = getOrCreateGuestId();
      const headers = await getDmAuthHeaders();
      const qs = new URLSearchParams({ guestId });
      if (mockYear) qs.set("mockYear", String(mockYear));

      const res = await fetch(
        `/api/dm/caselets/${encodeURIComponent(caseletId)}?${qs.toString()}`,
        { headers, cache: "no-store" }
      );

      if (!res.ok) {
        const errBody = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errBody.error || `Failed to load caselet (${res.status})`);
      }

      const data = (await res.json()) as DmCaseletDetail;
      setCaselet(data);
      setXpStats(getXpStats());

      // Restore in-progress draft if present
      const draft = getCaseletDraft(data.caseletId);
      if (draft) {
        setAnswers(draft.answers ?? {});
        setEliminated(draft.eliminated ?? {});
        setElapsedSeconds(draft.elapsedSeconds ?? 0);
      } else {
        setAnswers({});
        setEliminated({});
        setElapsedSeconds(0);
      }
      setPerQuestionSeconds({});
    } catch (err) {
      console.error("Failed to fetch caselet:", err);
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to load caselet."
      );
    } finally {
      setLoading(false);
    }
  }, [caseletId, mockYear]);

  useEffect(() => {
    void loadCaselet();
  }, [loadCaselet]);

  const visibleQuestions: DmQuestionPublic[] = useMemo(() => {
    if (!caselet) return [];
    if (!activeQuestionIds) return caselet.questions;
    return caselet.questions.filter((q) => activeQuestionIds.includes(q.id));
  }, [caselet, activeQuestionIds]);

  const currentQuestion = visibleQuestions[currentIdx] ?? null;

  // Elapsed timer + per-question seconds tracker while not in debrief view
  useEffect(() => {
    if (loading || debrief || !currentQuestion) {
      if (timerRef.current) clearInterval(timerRef.current);
      return;
    }

    timerRef.current = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
      setPerQuestionSeconds((prev) => ({
        ...prev,
        [currentQuestion.id]: (prev[currentQuestion.id] ?? 0) + 1,
      }));
    }, 1000);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [loading, debrief, currentQuestion]);

  // Persist draft in localStorage
  useEffect(() => {
    if (!caselet || debrief) return;
    saveCaseletDraft(caselet.caseletId, {
      answers,
      eliminated,
      elapsedSeconds,
    });
  }, [caselet, answers, eliminated, elapsedSeconds, debrief]);

  const handleSelectOption = (option: OptionKey) => {
    if (!currentQuestion) return;
    setAnswers((prev) => ({ ...prev, [currentQuestion.id]: option }));
    // Restore option if user explicitly selects an eliminated one
    setEliminated((prev) => {
      const curr = prev[currentQuestion.id] ?? [];
      if (!curr.includes(option)) return prev;
      return {
        ...prev,
        [currentQuestion.id]: curr.filter((k) => k !== option),
      };
    });
  };

  const handleToggleEliminate = (option: OptionKey) => {
    if (!currentQuestion) return;
    setEliminated((prev) => {
      const curr = prev[currentQuestion.id] ?? [];
      const exists = curr.includes(option);
      const next = exists ? curr.filter((k) => k !== option) : [...curr, option];
      return { ...prev, [currentQuestion.id]: next };
    });
  };

  const allVisibleAnswered =
    visibleQuestions.length > 0 &&
    visibleQuestions.every((q) => Boolean(answers[q.id]));

  const answeredCount = visibleQuestions.filter((q) => Boolean(answers[q.id])).length;

  const handleSubmitCaselet = async () => {
    if (!caselet || !allVisibleAnswered || submitting) return;
    setSubmitting(true);
    setErrorMsg(null);

    try {
      const guestId = getOrCreateGuestId();
      const headers = await getDmAuthHeaders();

      const payload = {
        caseletId: caselet.caseletId,
        guestId,
        answers: visibleQuestions.map((q) => ({
          questionId: q.id,
          selectedOption: answers[q.id],
          timeSpentSeconds: perQuestionSeconds[q.id] ?? Math.max(1, Math.round(elapsedSeconds / visibleQuestions.length)),
        })),
      };

      const res = await fetch("/api/dm/attempts", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...headers,
        },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const errBody = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errBody.error || `Submission failed (${res.status})`);
      }

      const result = (await res.json()) as DmSubmissionResult;
      const xpOutcome = recordCaseletXp(result.score, result.total);
      clearCaseletDraft(caselet.caseletId);

      setEarnedXp(xpOutcome.earnedXp);
      setXpStats(xpOutcome.stats);
      setDebrief(result);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      console.error("Failed to submit caselet:", err);
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to submit caselet."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleRetryWrong = () => {
    if (!debrief) return;
    const wrongIds = debrief.breakdown
      .filter((item) => !item.isCorrect)
      .map((item) => item.id);
    if (wrongIds.length === 0) return;

    setActiveQuestionIds(wrongIds);
    setAnswers((prev) => {
      const next = { ...prev };
      for (const id of wrongIds) {
        delete next[id];
      }
      return next;
    });
    setCurrentIdx(0);
    setDebrief(null);
    setEarnedXp(null);
  };

  const handleRetryAll = () => {
    setActiveQuestionIds(null);
    setAnswers({});
    setEliminated({});
    setElapsedSeconds(0);
    setPerQuestionSeconds({});
    setCurrentIdx(0);
    setDebrief(null);
    setEarnedXp(null);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F9EFE9] px-4 py-16">
        <div className="mx-auto max-w-[1320px] flex flex-col items-center justify-center gap-4 py-20">
          <Loader2 className="h-10 w-10 animate-spin text-[#F6851B]" />
          <p className="font-mono text-sm font-bold uppercase tracking-wider text-[#240747]">
            Loading Caselet {formatDisplayCaseletCode(caseletId)}...
          </p>
        </div>
      </div>
    );
  }

  if (errorMsg || !caselet) {
    return (
      <div className="min-h-screen bg-[#F9EFE9] px-4 py-16">
        <div className="mx-auto max-w-xl rounded-2xl border-[3px] border-rose-700 bg-rose-50 p-6 shadow-[5px_5px_0_#be123c] space-y-4">
          <div className="flex items-start gap-3">
            <AlertCircle className="text-rose-700 shrink-0 mt-0.5" size={22} />
            <div>
              <h1 className="font-display text-xl font-black text-rose-900">
                Could not open caselet
              </h1>
              <p className="font-mono text-xs text-rose-800 mt-1">
                {errorMsg ?? "Caselet not found."}
              </p>
            </div>
          </div>
          <div className="flex gap-3">
            <Link
              href="/decision-making"
              className="nb-btn nb-btn-primary px-4 py-2 text-xs"
            >
              <ArrowLeft size={14} /> Back to Hub
            </Link>
            <button
              type="button"
              onClick={() => void loadCaselet()}
              className="nb-btn nb-btn-ghost px-4 py-2 text-xs"
            >
              Retry
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F9EFE9] pb-16">
      {/* Top Workspace Bar */}
      <div className="border-b-[3px] border-[#240747] bg-[#F0DCC8] px-4 py-3">
        <div className="mx-auto max-w-[1320px] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/decision-making"
              className="inline-flex items-center gap-1.5 rounded-lg border-2 border-[#240747] bg-[#F9EFE9] px-3 py-1.5 font-mono text-xs font-bold text-[#240747] hover:bg-[#F6851B] transition-colors no-underline"
            >
              <ArrowLeft size={14} /> Hub
            </Link>
            <span className="font-display text-base sm:text-lg font-black text-[#240747]">
              {formatDisplayCaseletCode(caselet.caseletId)}
            </span>
            {caselet.contentLabel === "content" && (
              <span className="rounded-md border-2 border-[#240747] bg-amber-300 px-2.5 py-0.5 font-mono text-[11px] font-black uppercase tracking-wider text-[#240747]">
                CONTENT
              </span>
            )}
            {mockYear && (
              <span className="inline-flex items-center gap-1 rounded-md border-2 border-[#240747] bg-[#240747] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#F6851B]">
                <Trophy size={12} /> Set {mockYear} Mock Mode
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!debrief && caselet.existingDebrief && (
              <button
                type="button"
                onClick={() => setDebrief(caselet.existingDebrief)}
                className="inline-flex items-center gap-1.5 rounded-lg border-2 border-[#240747] bg-emerald-200 px-3 py-1.5 font-mono text-xs font-bold text-[#240747] hover:bg-emerald-300"
              >
                <Eye size={13} /> View Last Debrief ({caselet.existingDebrief.score}/
                {caselet.existingDebrief.total})
              </button>
            )}

            {!debrief && (
              <div className="inline-flex items-center gap-1.5 rounded-lg border-2 border-[#240747] bg-[#F9EFE9] px-3 py-1.5 font-mono text-xs font-black text-[#240747]">
                <Clock size={13} className="text-[#F6851B]" />
                {formatTimer(elapsedSeconds)}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="mx-auto max-w-[1320px] px-3 sm:px-4 pt-3 sm:pt-6">
        {debrief ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-5 lg:sticky lg:top-[84px] lg:max-h-[calc(100vh-100px)] lg:overflow-y-auto" data-lenis-prevent>
              <CaseletReader
                caseletId={caselet.caseletId}
                year={caselet.year}
                contentLabel={caselet.contentLabel}
                contextText={caselet.contextOfTheSituation}
                structuredData={caselet.structuredData}
              />
            </div>
            <div className="lg:col-span-7">
              <CaseletDebrief
                result={debrief}
                nextCaseletId={caselet.nextCaseletId}
                mockYear={mockYear}
                earnedXp={earnedXp}
                xpStats={xpStats}
                onRetryWrong={handleRetryWrong}
                onRetryAll={handleRetryAll}
              />
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-6 items-start">
            {/* Mobile Collapsible Caselet Reader Drawer */}
            <div className="lg:hidden">
              <button
                type="button"
                onClick={() => setMobileReaderOpen((prev) => !prev)}
                className="flex w-full items-center justify-between rounded-xl border-[2.5px] border-[#240747] bg-[#F5E6C8] px-3.5 py-2.5 shadow-[3px_3px_0_#240747]"
              >
                <span className="flex items-center gap-2 font-display text-xs sm:text-sm font-black uppercase text-[#240747]">
                  <BookOpen size={15} className="text-[#F6851B]" />
                  {mobileReaderOpen
                    ? "Hide Caselet Passage & Data"
                    : "Read Caselet & Structured Data"}
                </span>
                {mobileReaderOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
              </button>

              {mobileReaderOpen && (
                <div className="mt-3">
                  <CaseletReader
                    caseletId={caselet.caseletId}
                    year={caselet.year}
                    contentLabel={caselet.contentLabel}
                    contextText={caselet.contextOfTheSituation}
                    structuredData={caselet.structuredData}
                    forceExpandStructured={
                      currentQuestion?.questionType === "Quantitative / Analytical DM"
                    }
                  />
                </div>
              )}
            </div>

            {/* Desktop Left Pane: Sticky Caselet Reader (5 cols) */}
            <div
              className="hidden lg:block lg:col-span-5 lg:sticky lg:top-[84px] lg:max-h-[calc(100vh-100px)] lg:overflow-y-auto pr-1"
              data-lenis-prevent
            >
              <CaseletReader
                caseletId={caselet.caseletId}
                year={caselet.year}
                contentLabel={caselet.contentLabel}
                contextText={caselet.contextOfTheSituation}
                structuredData={caselet.structuredData}
                forceExpandStructured={
                  currentQuestion?.questionType === "Quantitative / Analytical DM"
                }
              />
            </div>

            {/* Right Pane: Interactive Question Engine (7 cols) */}
            <div className="lg:col-span-7 space-y-4">
              {currentQuestion && (
                <div className="rounded-2xl border-[3px] border-[#240747] bg-[#F9EFE9] p-3.5 sm:p-6 shadow-[4px_4px_0_#240747] sm:shadow-[6px_6px_0_#240747] space-y-3.5 sm:space-y-5">
                  {/* Question Stepper & Type Badge */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 sm:pb-4 border-b-2 border-[#240747]/15">
                    <div className="flex flex-wrap items-center gap-2">
                      {visibleQuestions.map((q, idx) => {
                        const isCurrent = idx === currentIdx;
                        const isAnswered = Boolean(answers[q.id]);
                        return (
                          <button
                            key={q.id}
                            type="button"
                            onClick={() => setCurrentIdx(idx)}
                            className={`inline-flex items-center gap-1 rounded-lg border-2 border-[#240747] px-3 py-1.5 font-mono text-xs font-black transition-all ${
                              isCurrent
                                ? "bg-[#240747] text-[#F6851B] shadow-[2px_2px_0_#F6851B]"
                                : isAnswered
                                ? "bg-emerald-200 text-[#240747]"
                                : "bg-[#F0DCC8] text-[#240747] hover:bg-[#F5E6C8]"
                            }`}
                          >
                            Q{idx + 1}
                            {isAnswered && !isCurrent && (
                              <CheckCircle2 size={12} className="text-emerald-800" />
                            )}
                          </button>
                        );
                      })}
                      <span className="font-mono text-xs font-bold text-[#240747]/65 ml-1">
                        (Q{currentIdx + 1} of {visibleQuestions.length} • Official #{currentQuestion.questionNumber})
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {currentQuestion.contentLabel === "content" && (
                        <span className="rounded-md border-2 border-[#240747] bg-amber-300 px-2.5 py-1 font-mono text-[11px] font-black uppercase tracking-wider text-[#240747]">
                          CONTENT
                        </span>
                      )}
                      <span className="nb-tag nb-tag-orange">
                        {currentQuestion.questionType}
                      </span>
                    </div>
                  </div>

                  {/* Active Question-Type Specific Renderer */}
                  <QuestionRenderer
                    key={currentQuestion.id}
                    question={currentQuestion}
                    selectedOption={answers[currentQuestion.id] ?? null}
                    eliminatedOptions={eliminated[currentQuestion.id] ?? []}
                    onSelectOption={handleSelectOption}
                    onToggleEliminate={handleToggleEliminate}
                    onOpenStructuredDataMobile={() => setMobileSheetOpen(true)}
                  />

                  {/* Deferred Feedback Notice & Prev/Next/Submit Bar (Compact Sticky on Mobile) */}
                  <div className="sticky bottom-0 z-20 -mx-3.5 px-3 py-2.5 bg-[#F9EFE9]/95 backdrop-blur-sm border-t-[2.5px] border-[#240747] sm:static sm:mx-0 sm:px-0 sm:py-0 sm:bg-transparent sm:backdrop-blur-none sm:border-t-2 sm:border-[#240747]/15 sm:pt-4 space-y-2 sm:space-y-3">
                    <div className="hidden sm:flex items-center justify-between font-mono text-[11px] text-[#240747]/70">
                      <span>
                        {answeredCount}/{visibleQuestions.length} answered • Reveals on Submit
                      </span>
                      <span>
                        Tip: Right-click any option to cross out
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 sm:gap-3">
                      <div className="flex items-center gap-1.5 sm:gap-2">
                        <button
                          type="button"
                          onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                          disabled={currentIdx === 0}
                          aria-label="Previous question"
                          className="inline-flex items-center justify-center gap-1 rounded-xl border-2 border-[#240747] bg-[#F9EFE9] px-3 sm:px-4 py-2 font-display text-xs font-extrabold uppercase text-[#240747] shadow-[2px_2px_0_#240747] disabled:opacity-40"
                        >
                          <ArrowLeft size={14} /> <span className="hidden sm:inline">Prev</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setMobileSheetOpen(true)}
                          className="lg:hidden inline-flex items-center justify-center gap-1 rounded-xl border-2 border-[#240747] bg-[#F5E6C8] px-3 py-2 font-display text-xs font-extrabold uppercase text-[#240747] shadow-[2px_2px_0_#240747]"
                        >
                          <BookOpen size={14} /> Passage
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setCurrentIdx((i) =>
                              Math.min(visibleQuestions.length - 1, i + 1)
                            )
                          }
                          disabled={currentIdx >= visibleQuestions.length - 1}
                          aria-label="Next question"
                          className="inline-flex items-center justify-center gap-1 rounded-xl border-2 border-[#240747] bg-[#F9EFE9] px-3 sm:px-4 py-2 font-display text-xs font-extrabold uppercase text-[#240747] shadow-[2px_2px_0_#240747] disabled:opacity-40"
                        >
                          <span className="hidden sm:inline">Next</span> <ArrowRight size={14} />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => void handleSubmitCaselet()}
                        disabled={!allVisibleAnswered || submitting}
                        data-testid="submit-caselet-btn"
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border-[2.5px] border-[#240747] bg-[#F6851B] px-3.5 sm:px-6 py-2 sm:py-2.5 font-display text-xs font-black uppercase tracking-wide text-[#240747] shadow-[3px_3px_0_#240747] hover:bg-[#240747] hover:text-[#F6851B] transition-colors disabled:opacity-45 whitespace-nowrap"
                      >
                        {submitting ? (
                          <>
                            <Loader2 size={14} className="animate-spin" /> Wait...
                          </>
                        ) : (
                          <>
                            <Send size={13} /> Submit ({answeredCount}/
                            {visibleQuestions.length})
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Mobile Slide-Up Passage & Data Sheet */}
      {mobileSheetOpen && caselet && !debrief && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-[#240747]/70 backdrop-blur-[2px] lg:hidden"
          onClick={() => setMobileSheetOpen(false)}
        >
          <div
            className="w-full max-h-[86vh] overflow-y-auto rounded-t-2xl border-t-[3px] border-[#240747] bg-[#F9EFE9] p-4 pb-8 shadow-[0_-6px_0_#F6851B]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 z-10 -mx-4 -mt-4 mb-4 flex items-center justify-between border-b-2 border-[#240747] bg-[#F0DCC8] px-4 py-3">
              <span className="font-mono text-xs font-black uppercase tracking-wider text-[#240747]">
                {formatDisplayCaseletCode(caselet.caseletId)} • Passage & Data
              </span>
              <button
                type="button"
                onClick={() => setMobileSheetOpen(false)}
                className="inline-flex items-center gap-1 rounded-lg border-2 border-[#240747] bg-[#240747] px-3 py-1.5 font-mono text-xs font-bold text-[#F6851B]"
              >
                <X size={14} /> Back to Q{currentIdx + 1}
              </button>
            </div>
            <CaseletReader
              caseletId={caselet.caseletId}
              year={caselet.year}
              contentLabel={caselet.contentLabel}
              contextText={caselet.contextOfTheSituation}
              structuredData={caselet.structuredData}
              forceExpandStructured={true}
            />
          </div>
        </div>
      )}
    </div>
  );
}

export default function CaseletWorkspacePage() {
  return (
    <ErrorBoundary>
      <CaseletWorkspaceInner />
    </ErrorBoundary>
  );
}

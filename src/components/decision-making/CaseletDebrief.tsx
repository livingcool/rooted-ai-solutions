"use client";

import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  Clock,
  Flame,
  Info,
  RotateCcw,
  Sparkles,
  XCircle,
} from "lucide-react";
import type { DmSubmissionResult } from "@/types/decision-making";
import {
  formatDisplayCaseletCode,
  getNonNullOptions,
  sanitizeSourceText,
} from "@/lib/dm/option-helpers";
import type { DmXpStats } from "@/lib/dm/client-storage";

interface CaseletDebriefProps {
  result: DmSubmissionResult;
  nextCaseletId: string | null;
  mockYear?: number | null;
  earnedXp: number | null;
  xpStats: DmXpStats | null;
  onRetryWrong: () => void;
  onRetryAll: () => void;
}

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}m ${String(secs).padStart(2, "0")}s`;
}

export function CaseletDebrief({
  result,
  nextCaseletId,
  mockYear,
  earnedXp,
  xpStats,
  onRetryWrong,
  onRetryAll,
}: CaseletDebriefProps) {
  const wrongCount = result.breakdown.filter((q) => !q.isCorrect).length;
  const nextHref = nextCaseletId
    ? `/decision-making/${nextCaseletId}${mockYear ? `?mockYear=${mockYear}` : ""}`
    : null;

  return (
    <div className="space-y-6" data-testid="caselet-debrief">
      {/* Score Banner */}
      <div className="rounded-2xl border-[3px] border-[#240747] bg-[#240747] p-6 text-[#F9EFE9] shadow-[6px_6px_0_#F6851B]">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="font-mono text-xs font-bold uppercase tracking-widest text-[#F6851B]">
              End-of-Caselet Evaluation • {formatDisplayCaseletCode(result.caseletId)}
            </div>
            <h2 className="font-display text-3xl sm:text-4xl font-black text-[#F9EFE9]">
              {result.score} / {result.total} Correct ({result.accuracyPercent}%)
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1.5 rounded-xl border-2 border-[#F9EFE9]/30 bg-white/10 px-3 py-2 font-mono text-xs font-bold text-[#F9EFE9]">
              <Clock size={14} className="text-[#F6851B]" />
              {formatDuration(result.totalTimeSeconds)}
            </div>
            {earnedXp !== null && earnedXp > 0 && (
              <div className="flex items-center gap-1.5 rounded-xl border-2 border-[#F6851B] bg-[#F6851B] px-3 py-2 font-mono text-xs font-black text-[#240747]">
                <Award size={14} />+{earnedXp} XP
              </div>
            )}
            {xpStats && xpStats.streakDays > 0 && (
              <div className="flex items-center gap-1.5 rounded-xl border-2 border-[#F9EFE9]/30 bg-white/10 px-3 py-2 font-mono text-xs font-bold text-[#F5E6C8]">
                <Flame size={14} className="text-[#F6851B]" />
                {xpStats.streakDays}d Streak • {xpStats.totalXp} XP
              </div>
            )}
          </div>
        </div>

        {/* Action Buttons */}
        <div className="mt-5 flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3">
          {wrongCount > 0 && (
            <button
              type="button"
              onClick={onRetryWrong}
              className="nb-btn bg-[#F6851B] text-[#240747] px-4 py-3 sm:py-2.5 text-xs w-full sm:w-auto"
            >
              <RotateCcw size={14} /> Retry Wrong Questions ({wrongCount})
            </button>
          )}
          <button
            type="button"
            onClick={onRetryAll}
            className="nb-btn bg-[#F9EFE9] text-[#240747] px-4 py-3 sm:py-2.5 text-xs w-full sm:w-auto"
          >
            <RotateCcw size={14} /> Retry Full Caselet
          </button>
          {nextHref && (
            <Link
              href={nextHref}
              className="nb-btn bg-emerald-400 text-[#240747] px-4 py-3 sm:py-2.5 text-xs w-full sm:w-auto"
            >
              {mockYear ? `Next ${mockYear} Caselet` : "Next Caselet"}{" "}
              <ArrowRight size={14} />
            </Link>
          )}
          <Link
            href="/decision-making"
            className="inline-flex items-center justify-center sm:justify-start gap-1.5 font-mono text-xs font-bold uppercase text-[#F5E6C8] hover:text-[#F6851B] py-2 sm:py-0 sm:ml-auto"
          >
            <ArrowLeft size={14} /> Back to Hub
          </Link>
        </div>
      </div>

      {/* Question-by-Question Breakdown */}
      <div className="space-y-5">
        {result.breakdown.map((item, idx) => {
          const nonNullOpts = getNonNullOptions(item.options);
          return (
            <div
              key={item.id}
              className={`rounded-2xl border-[3px] border-[#240747] bg-[#F9EFE9] p-5 shadow-[5px_5px_0_#240747]`}
            >
              {/* Question Header */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b-2 border-[#240747]/15">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="nb-tag nb-tag-inverted">
                    Q{idx + 1} (#{item.questionNumber})
                  </span>
                  <span className="nb-tag">{item.questionType}</span>
                  {item.contentLabel === "content" && (
                    <span className="rounded-md border-2 border-[#240747] bg-amber-300 px-2 py-0.5 font-mono text-[10px] font-black uppercase tracking-wider text-[#240747]">
                      CONTENT
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {item.isCorrect ? (
                    <span className="inline-flex items-center gap-1 rounded-lg border-2 border-[#240747] bg-emerald-300 px-2.5 py-1 font-mono text-xs font-black text-[#240747]">
                      <CheckCircle2 size={14} /> Correct
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-lg border-2 border-[#240747] bg-rose-300 px-2.5 py-1 font-mono text-xs font-black text-[#240747]">
                      <XCircle size={14} /> Incorrect
                    </span>
                  )}
                </div>
              </div>

              {/* Question Stem */}
              <p className="mt-3 font-sans text-[15px] font-semibold leading-relaxed text-[#240747] whitespace-pre-line">
                {item.question}
              </p>

              {/* Statements if any */}
              {item.statements.length > 0 && (
                <div className="mt-3 rounded-xl border-2 border-[#240747]/40 bg-[#F5E6C8]/70 p-3 space-y-1">
                  {item.statements.map((stmt, sIdx) => (
                    <div key={sIdx} className="font-sans text-xs sm:text-sm text-[#240747]">
                      {stmt}
                    </div>
                  ))}
                </div>
              )}

              {/* Options Comparison */}
              <div className="mt-4 space-y-2">
                {nonNullOpts.map(({ key, text }) => {
                  const isAnswer = key === item.givenAnswer;
                  const isSelected = key === item.selectedOption;
                  const isWrongSelected = isSelected && !isAnswer;

                  let cardClasses =
                    "border-[#240747]/40 bg-white/70 text-[#240747]";
                  if (isAnswer) {
                    cardClasses =
                      "border-emerald-700 bg-emerald-100 text-[#240747] shadow-[3px_3px_0_#047857]";
                  } else if (isWrongSelected) {
                    cardClasses =
                      "border-rose-700 bg-rose-100 text-[#240747] shadow-[3px_3px_0_#be123c]";
                  }

                  return (
                    <div
                      key={key}
                      className={`flex items-start justify-between gap-3 rounded-xl border-2 p-3 ${cardClasses}`}
                    >
                      <div className="flex items-start gap-2.5">
                        <span
                          className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border-2 font-mono text-xs font-black ${
                            isAnswer
                              ? "border-emerald-800 bg-emerald-600 text-white"
                              : isWrongSelected
                              ? "border-rose-800 bg-rose-600 text-white"
                              : "border-[#240747]/40 bg-[#F0DCC8] text-[#240747]"
                          }`}
                        >
                          {key}
                        </span>
                        <span className="font-sans text-sm leading-relaxed">{text}</span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1 shrink-0">
                        {isAnswer && (
                          <span className="rounded border border-emerald-800 bg-emerald-600 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-white">
                            {isSelected ? "Your Choice • Correct" : "Correct Key"}
                          </span>
                        )}
                        {isWrongSelected && (
                          <span className="rounded border border-rose-800 bg-rose-600 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-white">
                            Your Choice
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Strategic Decision Debrief Callout */}
              <div className="mt-4 rounded-xl border-2 border-[#240747] bg-[#F5E6C8] p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-mono text-xs font-black uppercase tracking-wider text-[#240747]">
                    <Sparkles size={14} className="text-[#F6851B]" />
                    Strategic Decision Debrief
                  </span>
                  <span className="rounded border border-[#240747] bg-[#F9EFE9] px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-[#240747]">
                    {item.answerSource === "official_key"
                      ? "Official Key"
                      : "Model Derived"}
                  </span>
                </div>
                <p className="font-sans text-sm leading-relaxed text-[#240747]">
                  {item.validReason}
                </p>

                {item.dataQualityNotes && (
                  <div className="mt-2 flex items-start gap-1.5 rounded-lg border border-[#240747]/30 bg-[#F9EFE9]/80 px-3 py-2 font-mono text-[11px] text-[#240747]/80">
                    <Info size={13} className="mt-0.5 shrink-0 text-[#F6851B]" />
                    <span>
                      <strong>Dataset Note:</strong> {sanitizeSourceText(item.dataQualityNotes)}
                    </span>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

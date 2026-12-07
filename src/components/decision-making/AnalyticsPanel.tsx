"use client";

import { Target, TrendingDown, BarChart3, Clock } from "lucide-react";
import type { DmAnalyticsSummary, DmQuestionType } from "@/types/decision-making";

interface AnalyticsPanelProps {
  analytics: DmAnalyticsSummary;
  onFilterByType?: (qType: DmQuestionType) => void;
}

export function AnalyticsPanel({ analytics, onFilterByType }: AnalyticsPanelProps) {
  const attemptedTypes = analytics.byQuestionType.filter((t) => t.attemptedCount > 0);
  const weakestType =
    attemptedTypes.length > 0
      ? [...attemptedTypes].sort((a, b) => a.accuracyPercent - b.accuracyPercent)[0]
      : null;

  const progressPercent =
    analytics.totalQuestions > 0
      ? Math.round((analytics.attemptedQuestions / analytics.totalQuestions) * 100)
      : 0;

  return (
    <div className="rounded-2xl border-[3px] border-[#240747] bg-[#F0DCC8] p-5 sm:p-6 shadow-[6px_6px_0_#240747] space-y-5">
      {/* Top Overall Progress Row */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-wider text-[#240747]/75">
            <Target size={14} className="text-[#F6851B]" />
            Overall Mastery Progress
          </div>
          <div className="flex flex-wrap items-baseline gap-3">
            <span className="font-display text-3xl font-black text-[#240747]">
              {analytics.attemptedQuestions} / {analytics.totalQuestions}
            </span>
            <span className="font-mono text-xs font-bold text-[#240747]/70">
              Questions Solved ({progressPercent}%)
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="rounded-xl border-2 border-[#240747] bg-[#F9EFE9] px-4 py-2 text-center shadow-[3px_3px_0_#240747]">
            <div className="font-mono text-[10px] font-bold uppercase text-[#240747]/65">
              Accuracy
            </div>
            <div className="font-display text-xl font-black text-[#240747]">
              {analytics.accuracyPercent}%
            </div>
          </div>
          <div className="rounded-xl border-2 border-[#240747] bg-[#F9EFE9] px-4 py-2 text-center shadow-[3px_3px_0_#240747]">
            <div className="font-mono text-[10px] font-bold uppercase text-[#240747]/65">
              Caselets Done
            </div>
            <div className="font-display text-xl font-black text-[#240747]">
              {analytics.completedCaselets}/{analytics.totalCaselets}
            </div>
          </div>
          {weakestType && (
            <button
              type="button"
              onClick={() => onFilterByType?.(weakestType.questionType)}
              className="rounded-xl border-2 border-[#240747] bg-amber-200 px-3.5 py-2 text-left shadow-[3px_3px_0_#240747] hover:bg-[#F6851B]/40 transition-colors"
              title="Click to filter caselets by your weakest skill"
            >
              <div className="flex items-center gap-1 font-mono text-[10px] font-black uppercase text-rose-800">
                <TrendingDown size={11} /> Focus Area
              </div>
              <div className="font-display text-xs font-extrabold text-[#240747]">
                {weakestType.questionType} ({weakestType.accuracyPercent}%)
              </div>
            </button>
          )}
        </div>
      </div>

      {/* Main Progress Bar */}
      <div className="h-4 w-full overflow-hidden rounded-full border-2 border-[#240747] bg-[#F9EFE9]">
        <div
          className="h-full bg-[#F6851B] transition-all duration-500"
          style={{ width: `${progressPercent}%` }}
        />
      </div>

      {/* Breakdown by Question Type */}
      <div>
        <div className="mb-3 flex items-center justify-between">
          <h3 className="flex items-center gap-1.5 font-mono text-xs font-extrabold uppercase tracking-wider text-[#240747]">
            <BarChart3 size={14} className="text-[#F6851B]" />
            Accuracy by Decision-Making Skill ({analytics.byQuestionType.length} Types)
          </h3>
          {onFilterByType && (
            <span className="font-mono text-[11px] text-[#240747]/65 hidden sm:inline">
              Click any skill card to filter caselets
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {analytics.byQuestionType.map((item) => {
            const isWeak =
              item.attemptedCount > 0 && item.accuracyPercent < 60;
            return (
              <button
                key={item.questionType}
                type="button"
                onClick={() => onFilterByType?.(item.questionType)}
                className={`rounded-xl border-2 border-[#240747] p-3 text-left transition-all hover:-translate-y-0.5 hover:shadow-[3px_3px_0_#240747] ${
                  isWeak ? "bg-rose-50" : "bg-[#F9EFE9]"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="font-display text-xs font-extrabold leading-tight text-[#240747]">
                    {item.questionType}
                  </span>
                  <span
                    className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[11px] font-black ${
                      item.attemptedCount === 0
                        ? "bg-[#EDD5C0] text-[#240747]/70"
                        : item.accuracyPercent >= 75
                        ? "bg-emerald-300 text-[#240747]"
                        : item.accuracyPercent >= 50
                        ? "bg-amber-300 text-[#240747]"
                        : "bg-rose-300 text-[#240747]"
                    }`}
                  >
                    {item.attemptedCount > 0 ? `${item.accuracyPercent}%` : "—"}
                  </span>
                </div>
                <div className="mt-2 flex items-center justify-between font-mono text-[10px] text-[#240747]/70">
                  <span>
                    {item.attemptedCount}/{item.totalQuestions} solved
                  </span>
                  {item.avgTimeSeconds > 0 && (
                    <span className="inline-flex items-center gap-0.5">
                      <Clock size={10} /> {item.avgTimeSeconds}s
                    </span>
                  )}
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#EDD5C0]">
                  <div
                    className="h-full bg-[#240747]"
                    style={{
                      width: `${
                        item.totalQuestions > 0
                          ? Math.round(
                              (item.attemptedCount / item.totalQuestions) * 100
                            )
                          : 0
                      }%`,
                    }}
                  />
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Year-by-Year Mini Strip */}
      <div className="pt-2 border-t-2 border-[#240747]/15">
        <div className="mb-2 font-mono text-[11px] font-bold uppercase tracking-wider text-[#240747]/70">
          Year-by-Year Coverage (2018–2026)
        </div>
        <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
          {analytics.byYear.map((yr) => (
            <div
              key={yr.year}
              className="rounded-lg border-2 border-[#240747] bg-[#F9EFE9] px-2.5 py-2 text-center"
            >
              <div className="font-mono text-xs font-black text-[#240747]">
                {yr.year}
              </div>
              <div className="font-mono text-[10px] text-[#240747]/70">
                {yr.attemptedCount}/{yr.totalQuestions}
              </div>
              <div className="font-mono text-[10px] font-bold text-[#F6851B]">
                {yr.attemptedCount > 0 ? `${yr.accuracyPercent}%` : "New"}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

"use client";

import { useMemo, useState } from "react";
import { Check, X, Layers, Sparkles } from "lucide-react";
import {
  parseCombinationTokens,
  parseStatementItem,
} from "@/lib/dm/statement-parser";
import {
  getNonNullOptions,
  type RendererCommonProps,
} from "@/lib/dm/option-helpers";
import {
  OptionCardShell,
} from "./SharedOptionParts";

type StatementMark = "include" | "exclude" | "neutral";

export function MultiStatementCombinationQuestion({
  stem,
  statements,
  options,
  selectedOption,
  eliminatedOptions,
  onSelectOption,
  onToggleEliminate,
}: RendererCommonProps) {
  const parsedStatements = useMemo(
    () => statements.map((raw, idx) => parseStatementItem(raw, idx)),
    [statements]
  );
  const allTokens = useMemo(
    () => parsedStatements.map((s) => s.token),
    [parsedStatements]
  );

  const [marks, setMarks] = useState<Record<string, StatementMark>>({});

  const cycleMark = (token: string, target?: StatementMark) => {
    setMarks((prev) => {
      const current = prev[token] ?? "neutral";
      if (target) {
        return { ...prev, [token]: current === target ? "neutral" : target };
      }
      const next: StatementMark =
        current === "neutral"
          ? "include"
          : current === "include"
          ? "exclude"
          : "neutral";
      return { ...prev, [token]: next };
    });
  };

  const includedTokens = allTokens.filter((t) => marks[t] === "include");
  const excludedTokens = allTokens.filter((t) => marks[t] === "exclude");
  const hasFilters = includedTokens.length > 0 || excludedTokens.length > 0;

  const availableOptions = getNonNullOptions(options);

  return (
    <div className="space-y-4" data-testid="renderer-multi-statement">
      {/* Question Stem */}
      <div className="rounded-xl border-2 border-[#240747] bg-[#F0DCC8] p-4">
        <p className="font-sans text-[15.5px] font-semibold leading-relaxed text-[#240747] whitespace-pre-line">
          {stem}
        </p>
      </div>

      {/* Tier 1: Interactive Statement Matrix */}
      <div className="rounded-xl border-2 border-[#240747] bg-[#F5E6C8] p-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 font-mono text-xs font-bold uppercase tracking-wider text-[#240747]">
            <Layers size={14} className="text-[#F6851B]" />
            Step 1: Triage Statements (Include ✓ / Exclude ✗)
          </span>
          {hasFilters && (
            <button
              type="button"
              onClick={() => setMarks({})}
              className="font-mono text-[11px] font-bold text-[#240747] underline"
            >
              Reset Matrix
            </button>
          )}
        </div>

        <div className="space-y-2">
          {parsedStatements.map((stmt) => {
            const state = marks[stmt.token] ?? "neutral";
            return (
              <div
                key={stmt.token}
                onClick={() => cycleMark(stmt.token)}
                className={`flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2.5 sm:gap-3 rounded-lg border-2 border-[#240747] p-3 cursor-pointer transition-all ${
                  state === "include"
                    ? "bg-emerald-100 shadow-[3px_3px_0_#240747]"
                    : state === "exclude"
                    ? "bg-rose-100/75 opacity-75"
                    : "bg-[#F9EFE9] hover:bg-white"
                }`}
              >
                <div className="flex items-start gap-2.5 flex-1">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded border-2 border-[#240747] bg-[#240747] font-mono text-xs font-black text-[#F9EFE9]">
                    {stmt.token}
                  </span>
                  <p
                    className={`font-sans text-sm leading-relaxed text-[#240747] ${
                      state === "exclude" ? "line-through opacity-75" : ""
                    }`}
                  >
                    {stmt.body}
                  </p>
                </div>

                <div
                  className="grid grid-cols-2 sm:flex items-center gap-1.5 sm:gap-1 shrink-0"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={() => cycleMark(stmt.token, "include")}
                    className={`inline-flex items-center justify-center gap-1 rounded border border-[#240747] px-2.5 py-1.5 sm:py-1 font-mono text-[11px] font-bold ${
                      state === "include"
                        ? "bg-emerald-600 text-white"
                        : "bg-white text-[#240747] hover:bg-emerald-100"
                    }`}
                  >
                    <Check size={12} /> Include
                  </button>
                  <button
                    type="button"
                    onClick={() => cycleMark(stmt.token, "exclude")}
                    className={`inline-flex items-center justify-center gap-1 rounded border border-[#240747] px-2.5 py-1.5 sm:py-1 font-mono text-[11px] font-bold ${
                      state === "exclude"
                        ? "bg-rose-600 text-white"
                        : "bg-white text-[#240747] hover:bg-rose-100"
                    }`}
                  >
                    <X size={12} /> Exclude
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Tier 2: Combination Options */}
      <div className="space-y-2.5">
        <div className="font-mono text-xs font-bold uppercase tracking-wider text-[#240747]/75">
          Step 2: Select Final Combination
        </div>
        {availableOptions.map(({ key, text }) => {
          const optTokens = parseCombinationTokens(text, allTokens);
          const includesAllMarked = includedTokens.every((t) =>
            optTokens.includes(t)
          );
          const excludesAllRejected = excludedTokens.every(
            (t) => !optTokens.includes(t)
          );
          const isMatch = hasFilters && includesAllMarked && excludesAllRejected;
          const isMismatch = hasFilters && !isMatch;

          return (
            <OptionCardShell
              key={key}
              optionKey={key}
              optionText={text}
              isSelected={selectedOption === key}
              isEliminated={eliminatedOptions.includes(key)}
              dimmed={isMismatch}
              onSelect={onSelectOption}
              onToggleEliminate={onToggleEliminate}
              highlightBanner={
                isMatch ? (
                  <div className="inline-flex items-center gap-1 rounded-md border border-[#240747] bg-emerald-200 px-2 py-0.5 font-mono text-[10px] font-extrabold uppercase text-[#240747]">
                    <Sparkles size={11} /> Matches your statement filter
                  </div>
                ) : undefined
              }
            />
          );
        })}
      </div>
    </div>
  );
}

"use client";

import { useMemo, useState } from "react";
import {
  ArrowUp,
  ArrowDown,
  GripVertical,
  ListOrdered,
  RotateCcw,
  Sparkles,
  X,
} from "lucide-react";
import {
  detectRankingDirection,
  parseSequenceTokens,
  parseStatementItem,
} from "@/lib/dm/statement-parser";
import {
  getNonNullOptions,
  type RendererCommonProps,
} from "@/lib/dm/option-helpers";
import {
  OptionCardShell,
} from "./SharedOptionParts";

export function RankingSequenceQuestion({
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
  const stmtByToken = useMemo(
    () => new Map(parsedStatements.map((s) => [s.token, s])),
    [parsedStatements]
  );

  const availableOptions = getNonNullOptions(options);
  const targetLength = useMemo(() => {
    const lengths = availableOptions.map(
      (o) => parseSequenceTokens(o.text, allTokens).length
    );
    return lengths.length > 0 ? Math.max(...lengths) : parsedStatements.length;
  }, [availableOptions, allTokens, parsedStatements.length]);

  const direction = detectRankingDirection(stem);
  const [rankedTokens, setRankedTokens] = useState<string[]>([]);
  const [dragIdx, setDragIdx] = useState<number | null>(null);

  const addToken = (token: string) => {
    setRankedTokens((prev) => {
      if (prev.includes(token)) return prev;
      if (prev.length >= targetLength) return prev;
      return [...prev, token];
    });
  };

  const removeToken = (token: string) => {
    setRankedTokens((prev) => prev.filter((t) => t !== token));
  };

  const moveToken = (idx: number, delta: -1 | 1) => {
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= rankedTokens.length) return;
    setRankedTokens((prev) => {
      const copy = [...prev];
      const temp = copy[idx];
      copy[idx] = copy[nextIdx];
      copy[nextIdx] = temp;
      return copy;
    });
  };

  const handleDropOnRank = (dropIdx: number) => {
    if (dragIdx === null || dragIdx === dropIdx) return;
    setRankedTokens((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(dragIdx, 1);
      copy.splice(dropIdx, 0, moved);
      return copy;
    });
    setDragIdx(null);
  };

  const unrankedStatements = parsedStatements.filter(
    (s) => !rankedTokens.includes(s.token)
  );

  return (
    <div className="space-y-4" data-testid="renderer-ranking-sequence">
      {/* Question Stem */}
      <div className="rounded-xl border-2 border-[#240747] bg-[#F0DCC8] p-4 space-y-2">
        <div className="inline-flex items-center gap-1.5 rounded-md border-2 border-[#240747] bg-[#240747] px-2.5 py-0.5 font-mono text-[11px] font-bold uppercase text-[#F6851B]">
          <ListOrdered size={13} />
          {direction === "descending"
            ? "Order: Descending (Most Effective / Highest → Lowest)"
            : direction === "ascending"
            ? "Order: Ascending (Lowest → Highest)"
            : `Order: Select & Rank Top ${targetLength}`}
        </div>
        <p className="font-sans text-[15.5px] font-semibold leading-relaxed text-[#240747] whitespace-pre-line">
          {stem}
        </p>
      </div>

      {/* Rank Builder Workspace */}
      <div className="rounded-xl border-2 border-[#240747] bg-[#F5E6C8] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-xs font-bold uppercase tracking-wider text-[#240747]">
            Interactive Rank Builder ({rankedTokens.length}/{targetLength} slotted)
          </span>
          {rankedTokens.length > 0 && (
            <button
              type="button"
              onClick={() => setRankedTokens([])}
              className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-[#240747] underline"
            >
              <RotateCcw size={12} /> Reset Order
            </button>
          )}
        </div>

        {/* Slotted Sequence */}
        {rankedTokens.length > 0 ? (
          <div className="space-y-2">
            {rankedTokens.map((token, idx) => {
              const stmt = stmtByToken.get(token);
              if (!stmt) return null;
              return (
                <div
                  key={token}
                  draggable
                  onDragStart={() => setDragIdx(idx)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => handleDropOnRank(idx)}
                  className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 rounded-lg border-2 border-[#240747] bg-[#F9EFE9] p-2.5 shadow-[3px_3px_0_#240747] cursor-grab active:cursor-grabbing"
                >
                  <div className="flex items-start sm:items-center gap-2 min-w-0 flex-1">
                    <GripVertical size={15} className="hidden sm:block shrink-0 opacity-45" />
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 border-[#240747] bg-[#F6851B] font-mono text-xs font-black text-[#240747]">
                      {idx + 1}
                    </span>
                    <span className="rounded border border-[#240747] bg-[#240747] px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#F9EFE9] shrink-0">
                      {stmt.token}
                    </span>
                    <span className="font-sans text-xs sm:text-sm text-[#240747] line-clamp-2 sm:line-clamp-none sm:truncate">
                      {stmt.body}
                    </span>
                  </div>
                  <div className="flex items-center justify-end gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => moveToken(idx, -1)}
                      disabled={idx === 0}
                      className="rounded border border-[#240747] bg-[#F0DCC8] p-2 sm:p-1 disabled:opacity-30"
                      aria-label="Move up"
                    >
                      <ArrowUp size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveToken(idx, 1)}
                      disabled={idx === rankedTokens.length - 1}
                      className="rounded border border-[#240747] bg-[#F0DCC8] p-2 sm:p-1 disabled:opacity-30"
                      aria-label="Move down"
                    >
                      <ArrowDown size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeToken(token)}
                      className="rounded border border-[#240747] bg-rose-100 p-2 sm:p-1 text-rose-800"
                      aria-label="Remove from rank"
                    >
                      <X size={13} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="rounded-lg border-2 border-dashed border-[#240747]/40 bg-[#F9EFE9]/60 p-3 text-center font-mono text-xs text-[#240747]/70">
            Click statements below in order (1st → {targetLength}th) to build your sequence, or select an option directly.
          </div>
        )}

        {/* Unranked Pool */}
        {unrankedStatements.length > 0 && (
          <div className="space-y-1.5 pt-1">
            <div className="font-mono text-[11px] font-bold uppercase text-[#240747]/70">
              Click to place in sequence:
            </div>
            {unrankedStatements.map((stmt) => (
              <button
                key={stmt.token}
                type="button"
                disabled={rankedTokens.length >= targetLength}
                onClick={() => addToken(stmt.token)}
                className="flex w-full items-start gap-2.5 rounded-lg border-2 border-[#240747] bg-[#F9EFE9] p-2.5 text-left transition-all hover:bg-[#F6851B]/20 disabled:opacity-50"
              >
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded border-2 border-[#240747] bg-[#F0DCC8] font-mono text-xs font-black text-[#240747]">
                  {stmt.token}
                </span>
                <span className="font-sans text-sm leading-snug text-[#240747]">
                  {stmt.body}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Option Cards with Auto-Match Indicator */}
      <div className="space-y-2.5">
        <div className="font-mono text-xs font-bold uppercase tracking-wider text-[#240747]/75">
          Sequence Options
        </div>
        {availableOptions.map(({ key, text }) => {
          const optSeq = parseSequenceTokens(text, allTokens);
          const isExactMatch =
            rankedTokens.length > 0 &&
            rankedTokens.length === optSeq.length &&
            rankedTokens.every((tok, idx) => tok === optSeq[idx]);
          const isPrefixMatch =
            !isExactMatch &&
            rankedTokens.length > 0 &&
            rankedTokens.length < optSeq.length &&
            rankedTokens.every((tok, idx) => tok === optSeq[idx]);

          return (
            <OptionCardShell
              key={key}
              optionKey={key}
              optionText={text}
              isSelected={selectedOption === key}
              isEliminated={eliminatedOptions.includes(key)}
              onSelect={onSelectOption}
              onToggleEliminate={onToggleEliminate}
              highlightBanner={
                isExactMatch ? (
                  <div className="inline-flex items-center gap-1 rounded-md border border-[#240747] bg-emerald-300 px-2 py-0.5 font-mono text-[10px] font-black uppercase text-[#240747]">
                    <Sparkles size={11} /> Exact Match with your built sequence
                  </div>
                ) : isPrefixMatch ? (
                  <div className="inline-flex items-center gap-1 rounded-md border border-[#240747] bg-amber-200 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-[#240747]">
                    Matches first {rankedTokens.length} rank(s)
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

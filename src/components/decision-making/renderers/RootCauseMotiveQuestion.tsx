"use client";

import { useState } from "react";
import { Search, Star } from "lucide-react";
import type { OptionKey } from "@/types/decision-making";
import {
  getNonNullOptions,
  type RendererCommonProps,
} from "@/lib/dm/option-helpers";
import {
  OptionCardShell,
  StatementsReferenceBox,
} from "./SharedOptionParts";

export function RootCauseMotiveQuestion({
  stem,
  statements,
  options,
  selectedOption,
  eliminatedOptions,
  onSelectOption,
  onToggleEliminate,
}: RendererCommonProps) {
  const [starredHypotheses, setStarredHypotheses] = useState<OptionKey[]>([]);
  const availableOptions = getNonNullOptions(options);

  const toggleStar = (key: OptionKey) => {
    setStarredHypotheses((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  return (
    <div className="space-y-4" data-testid="renderer-root-cause">
      {/* Case Diagnosis Callout Box */}
      <div className="rounded-xl border-[2.5px] border-[#240747] bg-[#F5E6C8] p-4 shadow-[4px_4px_0_#240747]">
        <div className="mb-2 flex items-center gap-1.5 font-mono text-xs font-black uppercase tracking-wider text-[#240747]">
          <Search size={14} className="text-[#F6851B]" />
          Case Diagnosis
        </div>
        <p className="font-sans text-[15.5px] font-semibold leading-relaxed text-[#240747] whitespace-pre-line">
          {stem}
        </p>
      </div>

      <StatementsReferenceBox statements={statements} />

      {/* Hypothesis Cards */}
      <div className="space-y-3">
        {availableOptions.map(({ key, text }) => {
          const isStarred = starredHypotheses.includes(key);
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
                isStarred ? (
                  <div className="inline-flex items-center gap-1 rounded-md border border-[#240747] bg-amber-200 px-2 py-0.5 font-mono text-[10px] font-extrabold uppercase text-[#240747]">
                    <Star size={11} className="fill-[#F6851B] text-[#240747]" />
                    Top Hypothesis
                  </div>
                ) : undefined
              }
              topRightSlot={
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleStar(key);
                  }}
                  title={isStarred ? "Unstar hypothesis" : "Star as top hypothesis"}
                  className={`inline-flex items-center gap-1 rounded-md border-2 border-[#240747] px-2 py-0.5 font-mono text-[11px] font-bold transition-colors ${
                    isStarred
                      ? "bg-[#F6851B] text-[#240747]"
                      : "bg-[#F9EFE9] text-[#240747]/75 hover:bg-amber-100"
                  }`}
                >
                  <Star size={11} className={isStarred ? "fill-[#240747]" : ""} />
                  {isStarred ? "Starred" : "Star"}
                </button>
              }
            />
          );
        })}
      </div>
    </div>
  );
}

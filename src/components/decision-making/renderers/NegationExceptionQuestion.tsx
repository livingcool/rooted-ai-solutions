"use client";

import { Fragment, useState } from "react";
import { AlertTriangle, CheckSquare } from "lucide-react";
import type { OptionKey } from "@/types/decision-making";
import {
  getNonNullOptions,
  type RendererCommonProps,
} from "@/lib/dm/option-helpers";
import {
  OptionCardShell,
  StatementsReferenceBox,
} from "./SharedOptionParts";

const NEGATIVE_TRIGGER_REGEX =
  /\b(NOT|EXCEPT|LEAST|INCORRECT|FEWEST|FALSE|NEVER)\b/gi;

function highlightNegationTriggers(text: string) {
  const parts = text.split(NEGATIVE_TRIGGER_REGEX);
  return parts.map((part, idx) => {
    if (
      /^(NOT|EXCEPT|LEAST|INCORRECT|FEWEST|FALSE|NEVER)$/i.test(part)
    ) {
      return (
        <span
          key={idx}
          className="mx-0.5 rounded bg-rose-600 px-1.5 py-0.5 font-mono text-sm font-black uppercase text-white"
        >
          {part}
        </span>
      );
    }
    return <Fragment key={idx}>{part}</Fragment>;
  });
}

export function NegationExceptionQuestion({
  stem,
  statements,
  options,
  selectedOption,
  eliminatedOptions,
  onSelectOption,
  onToggleEliminate,
}: RendererCommonProps) {
  const [markedValidPoints, setMarkedValidPoints] = useState<OptionKey[]>([]);
  const availableOptions = getNonNullOptions(options);

  const toggleValidPoint = (key: OptionKey) => {
    setMarkedValidPoints((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
    // Also sync with elimination state so crossing out valid points helps isolate the exception
    onToggleEliminate(key);
  };

  return (
    <div className="space-y-4" data-testid="renderer-negation-exception">
      {/* High-Contrast Exception Alert Banner */}
      <div className="flex items-center gap-2.5 rounded-xl border-[2.5px] border-[#240747] bg-gradient-to-r from-amber-300 via-orange-200 to-rose-200 px-4 py-2.5 shadow-[3px_3px_0_#240747]">
        <AlertTriangle size={18} className="shrink-0 text-rose-700" />
        <div>
          <div className="font-mono text-xs font-black uppercase tracking-wider text-[#240747]">
            FIND THE EXCEPTION / LEAST LIKELY
          </div>
          <div className="font-sans text-xs text-[#240747]/80">
            Watch out for inverted wording — eliminate the valid points to isolate the exception.
          </div>
        </div>
      </div>

      {/* Stem with highlighted negative trigger words */}
      <div className="rounded-xl border-2 border-[#240747] bg-[#F0DCC8] p-4">
        <p className="font-sans text-[15.5px] font-semibold leading-relaxed text-[#240747] whitespace-pre-line">
          {highlightNegationTriggers(stem)}
        </p>
      </div>

      <StatementsReferenceBox statements={statements} />

      {/* Options with Eliminate Valid Points checklist helper */}
      <div className="space-y-3">
        {availableOptions.map(({ key, text }) => {
          const isEliminated =
            eliminatedOptions.includes(key) || markedValidPoints.includes(key);
          return (
            <OptionCardShell
              key={key}
              optionKey={key}
              optionText={text}
              isSelected={selectedOption === key}
              isEliminated={isEliminated}
              onSelect={onSelectOption}
              onToggleEliminate={onToggleEliminate}
              bottomSlot={
                <label className="inline-flex cursor-pointer items-center gap-2 font-mono text-[11px] font-bold text-[#240747]/80 hover:text-[#240747]">
                  <input
                    type="checkbox"
                    checked={isEliminated}
                    onChange={() => toggleValidPoint(key)}
                    className="h-3.5 w-3.5 accent-[#240747]"
                  />
                  <CheckSquare size={13} />
                  {isEliminated
                    ? "Marked as valid/expected point (eliminated)"
                    : "Mark as valid point (rule out)"}
                </label>
              }
            />
          );
        })}
      </div>
    </div>
  );
}

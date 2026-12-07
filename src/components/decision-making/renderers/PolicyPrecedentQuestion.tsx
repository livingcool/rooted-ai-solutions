"use client";

import { FileText, ShieldAlert } from "lucide-react";
import {
  getNonNullOptions,
  type RendererCommonProps,
} from "@/lib/dm/option-helpers";
import {
  OptionCardShell,
  StatementsReferenceBox,
} from "./SharedOptionParts";

export function PolicyPrecedentQuestion({
  stem,
  statements,
  options,
  selectedOption,
  eliminatedOptions,
  onSelectOption,
  onToggleEliminate,
}: RendererCommonProps) {
  const availableOptions = getNonNullOptions(options);

  return (
    <div className="space-y-4" data-testid="renderer-policy-precedent">
      {/* Stem */}
      <div className="rounded-xl border-2 border-[#240747] bg-[#F0DCC8] p-4">
        <p className="font-sans text-[15.5px] font-semibold leading-relaxed text-[#240747] whitespace-pre-line">
          {stem}
        </p>
      </div>

      <StatementsReferenceBox statements={statements} />

      {/* Policy Rubric Strip */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border-2 border-[#240747] bg-[#240747] px-3.5 py-2.5 text-[#F9EFE9]">
        <ShieldAlert size={15} className="text-[#F6851B] shrink-0" />
        <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#F9EFE9]">
          Check for:
        </span>
        <span className="font-mono text-[11px] text-[#F5E6C8]">
          Long-Term Precedent • Misuse Risk • Fairness Across Stakeholders
        </span>
      </div>

      {/* Policy Clause Blueprint Cards */}
      <div className="space-y-3">
        {availableOptions.map(({ key, text }) => (
          <OptionCardShell
            key={key}
            optionKey={key}
            optionText={text}
            isSelected={selectedOption === key}
            isEliminated={eliminatedOptions.includes(key)}
            onSelect={onSelectOption}
            onToggleEliminate={onToggleEliminate}
            highlightBanner={
              <div className="inline-flex items-center gap-1.5 font-mono text-[10px] font-extrabold uppercase tracking-widest text-[#240747]/70">
                <FileText size={11} className="text-[#F6851B]" />
                Policy Clause {key}
              </div>
            }
          />
        ))}
      </div>
    </div>
  );
}

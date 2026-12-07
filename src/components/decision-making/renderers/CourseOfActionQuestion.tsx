"use client";

import { useState } from "react";
import { Compass, ChevronDown, ChevronUp, ShieldCheck } from "lucide-react";
import {
  getNonNullOptions,
  type RendererCommonProps,
} from "@/lib/dm/option-helpers";
import {
  OptionCardShell,
  StatementsReferenceBox,
} from "./SharedOptionParts";

export function CourseOfActionQuestion({
  stem,
  statements,
  options,
  selectedOption,
  eliminatedOptions,
  onSelectOption,
  onToggleEliminate,
}: RendererCommonProps) {
  const [nudgeOpen, setNudgeOpen] = useState(true);
  const availableOptions = getNonNullOptions(options);

  return (
    <div className="space-y-4" data-testid="renderer-course-of-action">
      {/* Stem */}
      <div className="rounded-xl border-2 border-[#240747] bg-[#F0DCC8] p-4">
        <p className="font-sans text-[15.5px] font-semibold leading-relaxed text-[#240747] whitespace-pre-line">
          {stem}
        </p>
      </div>

      <StatementsReferenceBox statements={statements} />

      {/* Collapsible Decision Framework Nudge */}
      <div className="rounded-xl border-2 border-[#240747] bg-[#F5E6C8]">
        <button
          type="button"
          onClick={() => setNudgeOpen((prev) => !prev)}
          className="flex w-full items-center justify-between px-3.5 py-2 text-left"
        >
          <span className="flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-wider text-[#240747]">
            <Compass size={14} className="text-[#F6851B]" />
            Action Evaluation Lens
          </span>
          {nudgeOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
        </button>
        {nudgeOpen && (
          <div className="border-t border-[#240747]/20 px-3.5 py-2 font-mono text-xs text-[#240747]/85">
            Evaluate: <strong>Ethics</strong> • <strong>Stakeholder Impact</strong> •{" "}
            <strong>Practical Feasibility</strong>
          </div>
        )}
      </div>

      {/* Decision Action Cards */}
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
            leftBadge={
              <div
                className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border-2 border-[#240747] font-mono text-sm font-black ${
                  selectedOption === key
                    ? "bg-[#240747] text-[#F6851B]"
                    : "bg-[#F6851B]/25 text-[#240747]"
                }`}
              >
                {selectedOption === key ? <ShieldCheck size={16} /> : key}
              </div>
            }
          />
        ))}
      </div>
    </div>
  );
}

"use client";

import { useState } from "react";
import { Scale, ThumbsUp, ThumbsDown, MinusCircle } from "lucide-react";
import type { OptionKey } from "@/types/decision-making";
import {
  getNonNullOptions,
  type RendererCommonProps,
} from "@/lib/dm/option-helpers";
import {
  OptionCardShell,
  StatementsReferenceBox,
} from "./SharedOptionParts";

type EvidenceTag = "strengthens" | "weakens" | "irrelevant" | null;

export function InformationEvaluationQuestion({
  stem,
  statements,
  options,
  selectedOption,
  eliminatedOptions,
  onSelectOption,
  onToggleEliminate,
}: RendererCommonProps) {
  const [evidenceTags, setEvidenceTags] = useState<Partial<Record<OptionKey, EvidenceTag>>>(
    {}
  );
  const availableOptions = getNonNullOptions(options);

  const toggleTag = (key: OptionKey, tag: Exclude<EvidenceTag, null>) => {
    setEvidenceTags((prev) => ({
      ...prev,
      [key]: prev[key] === tag ? null : tag,
    }));
  };

  return (
    <div className="space-y-4" data-testid="renderer-information-evaluation">
      {/* Scenario Prompt */}
      <div className="rounded-xl border-2 border-[#240747] bg-[#F0DCC8] p-4">
        <p className="font-sans text-[15.5px] font-semibold leading-relaxed text-[#240747] whitespace-pre-line">
          {stem}
        </p>
      </div>

      <StatementsReferenceBox statements={statements} />

      {/* Evaluate New Evidence Divider Header */}
      <div className="flex items-center gap-2 rounded-lg border-2 border-[#240747] bg-[#240747] px-3.5 py-2 text-[#F9EFE9]">
        <Scale size={15} className="text-[#F6851B]" />
        <span className="font-mono text-xs font-bold uppercase tracking-widest text-[#F9EFE9]">
          Evaluate New Evidence
        </span>
        <span className="ml-auto font-mono text-[11px] text-[#F9EFE9]/70 hidden sm:inline">
          Tag impact while thinking, then select best option
        </span>
      </div>

      {/* Evidence Cards */}
      <div className="space-y-3">
        {availableOptions.map(({ key, text }) => {
          const currentTag = evidenceTags[key] ?? null;
          return (
            <OptionCardShell
              key={key}
              optionKey={key}
              optionText={text}
              isSelected={selectedOption === key}
              isEliminated={eliminatedOptions.includes(key)}
              onSelect={onSelectOption}
              onToggleEliminate={onToggleEliminate}
              bottomSlot={
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-mono text-[10px] font-bold uppercase text-[#240747]/60 mr-1">
                    Scratch Tag:
                  </span>
                  <button
                    type="button"
                    onClick={() => toggleTag(key, "strengthens")}
                    className={`inline-flex items-center gap-1 rounded-md border border-[#240747] px-2 py-0.5 font-mono text-[11px] font-bold transition-colors ${
                      currentTag === "strengthens"
                        ? "bg-emerald-600 text-white"
                        : "bg-[#F0DCC8]/60 text-[#240747] hover:bg-emerald-100"
                    }`}
                  >
                    <ThumbsUp size={11} /> Strengthens
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleTag(key, "weakens")}
                    className={`inline-flex items-center gap-1 rounded-md border border-[#240747] px-2 py-0.5 font-mono text-[11px] font-bold transition-colors ${
                      currentTag === "weakens"
                        ? "bg-rose-600 text-white"
                        : "bg-[#F0DCC8]/60 text-[#240747] hover:bg-rose-100"
                    }`}
                  >
                    <ThumbsDown size={11} /> Weakens
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleTag(key, "irrelevant")}
                    className={`inline-flex items-center gap-1 rounded-md border border-[#240747] px-2 py-0.5 font-mono text-[11px] font-bold transition-colors ${
                      currentTag === "irrelevant"
                        ? "bg-slate-600 text-white"
                        : "bg-[#F0DCC8]/60 text-[#240747] hover:bg-slate-200"
                    }`}
                  >
                    <MinusCircle size={11} /> Irrelevant
                  </button>
                </div>
              }
            />
          );
        })}
      </div>
    </div>
  );
}

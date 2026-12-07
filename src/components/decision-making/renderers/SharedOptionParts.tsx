"use client";

import type { ReactNode } from "react";
import { X, RotateCcw, Check } from "lucide-react";
import type { OptionKey } from "@/types/decision-making";

export function EliminateToggleButton({
  optionKey,
  isEliminated,
  label,
  onToggle,
}: {
  optionKey: OptionKey;
  isEliminated: boolean;
  label?: string;
  onToggle: (option: OptionKey) => void;
}) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onToggle(optionKey);
      }}
      title={
        isEliminated
          ? `Restore option ${optionKey}`
          : `Cross out option ${optionKey} (or right-click card)`
      }
      aria-label={
        isEliminated
          ? `Restore option ${optionKey}`
          : `Eliminate option ${optionKey}`
      }
      className={`inline-flex items-center gap-1 rounded-md border-2 border-[#240747] px-2 py-0.5 font-mono text-[11px] font-bold transition-colors ${
        isEliminated
          ? "bg-[#240747] text-[#F9EFE9]"
          : "bg-[#F9EFE9] text-[#240747]/75 hover:bg-[#EDD5C0] hover:text-[#240747]"
      }`}
    >
      {isEliminated ? (
        <>
          <RotateCcw size={11} /> Restore
        </>
      ) : (
        <>
          <X size={12} /> {label ?? "Eliminate"}
        </>
      )}
    </button>
  );
}

export function StatementsReferenceBox({ statements }: { statements: string[] }) {
  if (!statements || statements.length === 0) return null;
  return (
    <div className="rounded-xl border-2 border-[#240747] bg-[#F5E6C8] p-4 space-y-2">
      <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#240747]/75">
        Given Statements / Conditions
      </div>
      <ul className="space-y-1.5 font-sans text-sm text-[#240747]">
        {statements.map((stmt, idx) => (
          <li key={idx} className="leading-relaxed">
            {stmt}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function OptionCardShell({
  optionKey,
  optionText,
  isSelected,
  isEliminated,
  highlightBanner,
  dimmed = false,
  leftBadge,
  topRightSlot,
  bottomSlot,
  onSelect,
  onToggleEliminate,
}: {
  optionKey: OptionKey;
  optionText: string;
  isSelected: boolean;
  isEliminated: boolean;
  highlightBanner?: ReactNode;
  dimmed?: boolean;
  leftBadge?: ReactNode;
  topRightSlot?: ReactNode;
  bottomSlot?: ReactNode;
  onSelect: (option: OptionKey) => void;
  onToggleEliminate: (option: OptionKey) => void;
}) {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onSelect(optionKey)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect(optionKey);
        }
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        onToggleEliminate(optionKey);
      }}
      data-testid={`option-card-${optionKey}`}
      aria-pressed={isSelected}
      className={`group relative rounded-xl border-[2.5px] border-[#240747] p-4 transition-all cursor-pointer select-none ${
        isSelected
          ? "bg-[#F6851B]/25 shadow-[5px_5px_0_#240747] -translate-x-0.5 -translate-y-0.5"
          : isEliminated
          ? "bg-[#EDD5C0]/45 opacity-55 shadow-none"
          : dimmed
          ? "bg-[#F9EFE9]/65 opacity-60 shadow-[2px_2px_0_#240747]"
          : "bg-[#F9EFE9] shadow-[3px_3px_0_#240747] hover:bg-[#F5E6C8] hover:shadow-[5px_5px_0_#240747]"
      }`}
    >
      {highlightBanner && <div className="mb-2">{highlightBanner}</div>}

      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2.5 sm:gap-3">
        <div className="flex items-start gap-3 flex-1 min-w-0">
          {leftBadge ?? (
            <span
              className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border-2 border-[#240747] font-mono text-sm font-black transition-colors ${
                isSelected
                  ? "bg-[#240747] text-[#F6851B]"
                  : isEliminated
                  ? "bg-[#EDD5C0] text-[#240747]/50 line-through"
                  : "bg-[#F0DCC8] text-[#240747] group-hover:bg-[#F6851B]"
              }`}
            >
              {isSelected ? <Check size={16} strokeWidth={3} /> : optionKey}
            </span>
          )}
          <div className="flex-1 min-w-0">
            <p
              className={`font-sans text-[14.5px] leading-relaxed text-[#240747] ${
                isEliminated ? "line-through decoration-2 decoration-[#240747]/70" : ""
              } ${isSelected ? "font-semibold" : "font-normal"}`}
            >
              {optionText}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-end gap-1.5 shrink-0 pt-1 sm:pt-0">
          {topRightSlot}
          <EliminateToggleButton
            optionKey={optionKey}
            isEliminated={isEliminated}
            onToggle={onToggleEliminate}
          />
        </div>
      </div>

      {bottomSlot && (
        <div
          className="mt-3 pt-2.5 border-t border-[#240747]/15"
          onClick={(e) => e.stopPropagation()}
        >
          {bottomSlot}
        </div>
      )}
    </div>
  );
}

"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { Highlighter, StickyNote, Trash2, BookOpen } from "lucide-react";
import {
  getCaseletHighlights,
  getCaseletNotes,
  saveCaseletHighlights,
  saveCaseletNotes,
  type HighlightRange,
} from "@/lib/dm/client-storage";
import { formatDisplayCaseletCode } from "@/lib/dm/option-helpers";
import type { DmStructuredData } from "@/types/decision-making";
import { StructuredDataCard } from "./StructuredDataCard";

interface CaseletReaderProps {
  caseletId: string;
  userScope?: string;
  year: number;
  contentLabel?: string | null;
  contextText: string;
  structuredData: DmStructuredData;
  forceExpandStructured?: boolean;
}

function mergeRanges(ranges: HighlightRange[]): HighlightRange[] {
  if (ranges.length === 0) return [];
  const sorted = [...ranges].sort((a, b) => a.start - b.start);
  const merged: HighlightRange[] = [{ ...sorted[0] }];
  for (let i = 1; i < sorted.length; i++) {
    const prev = merged[merged.length - 1];
    const curr = sorted[i];
    if (curr.start <= prev.end) {
      prev.end = Math.max(prev.end, curr.end);
    } else {
      merged.push({ ...curr });
    }
  }
  return merged;
}

export function CaseletReader({
  caseletId,
  userScope = "guest",
  year,
  contentLabel = null,
  contextText,
  structuredData,
  forceExpandStructured = false,
}: CaseletReaderProps) {
  const [highlightMode, setHighlightMode] = useState(false);
  const [highlights, setHighlights] = useState<HighlightRange[]>([]);
  const [notesOpen, setNotesOpen] = useState(false);
  const [notes, setNotes] = useState("");
  const passageRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setHighlights(getCaseletHighlights(caseletId, userScope));
    setNotes(getCaseletNotes(caseletId, userScope));
  }, [caseletId, userScope]);

  const handleNotesChange = (value: string) => {
    setNotes(value);
    saveCaseletNotes(caseletId, value, userScope);
  };

  const handleTextSelection = () => {
    if (!highlightMode || !passageRef.current) return;
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return;

    const range = selection.getRangeAt(0);
    if (!passageRef.current.contains(range.commonAncestorContainer)) return;

    // Calculate character offsets relative to passageRef textContent
    const preRange = document.createRange();
    preRange.selectNodeContents(passageRef.current);
    preRange.setEnd(range.startContainer, range.startOffset);
    const start = preRange.toString().length;
    const selectedLength = range.toString().length;
    const end = start + selectedLength;

    if (end > start && start >= 0 && end <= contextText.length) {
      const updated = mergeRanges([...highlights, { start, end }]);
      setHighlights(updated);
      saveCaseletHighlights(caseletId, updated, userScope);
    }
    selection.removeAllRanges();
  };

  const removeHighlightAt = (rangeToRemove: HighlightRange) => {
    const updated = highlights.filter(
      (r) => !(r.start === rangeToRemove.start && r.end === rangeToRemove.end)
    );
    setHighlights(updated);
    saveCaseletHighlights(caseletId, updated, userScope);
  };

  const clearAllHighlights = () => {
    setHighlights([]);
    saveCaseletHighlights(caseletId, [], userScope);
  };

  // Render passage with safe offset-based <mark> segments (preserving paragraphs)
  const renderHighlightedPassage = () => {
    if (highlights.length === 0) {
      return <span className="whitespace-pre-line">{contextText}</span>;
    }

    const segments: Array<{
      text: string;
      highlighted: boolean;
      range?: HighlightRange;
    }> = [];
    let cursor = 0;

    for (const r of highlights) {
      const safeStart = Math.max(cursor, Math.min(r.start, contextText.length));
      const safeEnd = Math.max(safeStart, Math.min(r.end, contextText.length));
      if (safeStart > cursor) {
        segments.push({
          text: contextText.slice(cursor, safeStart),
          highlighted: false,
        });
      }
      if (safeEnd > safeStart) {
        segments.push({
          text: contextText.slice(safeStart, safeEnd),
          highlighted: true,
          range: r,
        });
      }
      cursor = safeEnd;
    }

    if (cursor < contextText.length) {
      segments.push({
        text: contextText.slice(cursor),
        highlighted: false,
      });
    }

    return (
      <span className="whitespace-pre-line">
        {segments.map((seg, idx) =>
          seg.highlighted && seg.range ? (
            <mark
              key={`${seg.range.start}-${seg.range.end}-${idx}`}
              onClick={() => removeHighlightAt(seg.range!)}
              title="Click to remove highlight"
              className="cursor-pointer rounded bg-yellow-300/90 px-0.5 text-[#240747] underline decoration-[#F6851B]/60 decoration-wavy"
            >
              {seg.text}
            </mark>
          ) : (
            <Fragment key={idx}>{seg.text}</Fragment>
          )
        )}
      </span>
    );
  };

  const wordCount = contextText.trim().split(/\s+/).length;
  const estMinutes = Math.max(1, Math.ceil(wordCount / 180));

  return (
    <div className="rounded-2xl border-[3px] border-[#240747] bg-[#F9EFE9] p-4 sm:p-6 shadow-[4px_4px_0_#240747] sm:shadow-[6px_6px_0_#240747]">
      {/* Top Meta Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b-2 border-[#240747]/20">
        <div className="flex flex-wrap items-center gap-2">
          <span className="nb-tag nb-tag-orange">
            {caseletId.startsWith("CORP_") ? `CORP ${year}` : `SET ${year}`}
          </span>
          <span className="nb-tag font-mono">{formatDisplayCaseletCode(caseletId)}</span>
          {contentLabel === "content" && (
            <span className="rounded-md border-2 border-[#240747] bg-amber-300 px-2 py-0.5 font-mono text-[10px] font-black uppercase tracking-wider text-[#240747]">
              CONTENT
            </span>
          )}
        </div>
        <span className="flex items-center gap-1.5 font-mono text-xs text-[#240747]/70">
          <BookOpen size={13} /> {wordCount} words • ~{estMinutes} min read
        </span>
      </div>

      {/* Toolbar: Highlighter + Stakeholder Notes */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setHighlightMode((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 rounded-lg border-2 border-[#240747] px-3 py-1.5 font-mono text-xs font-bold transition-all ${
              highlightMode
                ? "bg-yellow-300 text-[#240747] shadow-[2px_2px_0_#240747]"
                : "bg-[#F0DCC8] text-[#240747] hover:bg-[#F5E6C8]"
            }`}
          >
            <Highlighter size={14} />
            {highlightMode ? "Highlighter ON (Select Text)" : "Highlight Constraints"}
          </button>

          {highlights.length > 0 && (
            <button
              type="button"
              onClick={clearAllHighlights}
              className="inline-flex items-center gap-1 rounded-lg border-2 border-[#240747]/40 bg-transparent px-2.5 py-1.5 font-mono text-[11px] font-bold text-[#240747]/70 hover:border-[#240747] hover:text-[#240747]"
              title="Clear all highlights"
            >
              <Trash2 size={12} /> Clear ({highlights.length})
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => setNotesOpen((prev) => !prev)}
          className={`inline-flex items-center gap-1.5 rounded-lg border-2 border-[#240747] px-3 py-1.5 font-mono text-xs font-bold transition-all ${
            notesOpen || notes.trim().length > 0
              ? "bg-[#240747] text-[#F9EFE9]"
              : "bg-[#F0DCC8] text-[#240747] hover:bg-[#F5E6C8]"
          }`}
        >
          <StickyNote size={14} />
          Stakeholder Notes {notes.trim().length > 0 ? "•" : ""}
        </button>
      </div>

      {highlightMode && (
        <p className="mt-2 rounded-md border border-[#240747]/30 bg-yellow-100 px-3 py-1.5 font-mono text-[11px] text-[#240747]">
          Drag across any sentence below to highlight key constraints in yellow. Click any yellow highlight to remove it.
        </p>
      )}

      {/* Stakeholder / Notes Scratchpad */}
      {notesOpen && (
        <div className="mt-3 rounded-xl border-2 border-[#240747] bg-[#F5E6C8] p-3">
          <div className="mb-1.5 flex items-center justify-between">
            <label
              htmlFor={`notes-${caseletId}`}
              className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#240747]"
            >
              Stakeholder & Constraint Scratchpad (Auto-saved)
            </label>
          </div>
          <textarea
            id={`notes-${caseletId}`}
            value={notes}
            onChange={(e) => handleNotesChange(e.target.value)}
            rows={3}
            placeholder="Map stakeholders, ethical dilemmas, financial/time constraints..."
            className="w-full rounded-lg border-2 border-[#240747] bg-[#F9EFE9] p-2.5 font-sans text-sm text-[#240747] placeholder:text-[#240747]/40 focus:outline-none focus:ring-2 focus:ring-[#F6851B]"
          />
        </div>
      )}

      {/* Caselet Passage */}
      <div
        ref={passageRef}
        onMouseUp={handleTextSelection}
        onTouchEnd={handleTextSelection}
        className={`mt-4 max-w-[68ch] font-sans text-[15px] leading-[1.75] text-[#240747] ${
          highlightMode ? "select-text cursor-text" : ""
        }`}
      >
        {renderHighlightedPassage()}
      </div>

      {/* Structured Data Reference Card (2018 Timetable / 2023 PERT Network) */}
      {structuredData && (
        <StructuredDataCard
          data={structuredData}
          defaultExpanded={forceExpandStructured || true}
        />
      )}
    </div>
  );
}

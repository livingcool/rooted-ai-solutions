"use client";

import { useState } from "react";
import { Calculator, Clock, TableProperties, ChevronDown, ChevronUp } from "lucide-react";
import {
  getNonNullOptions,
  type RendererCommonProps,
} from "@/lib/dm/option-helpers";
import {
  OptionCardShell,
  StatementsReferenceBox,
} from "./SharedOptionParts";

/**
 * Safe recursive-descent arithmetic evaluator (+, -, *, /, parentheses) without eval().
 */
function evaluateArithmetic(expr: string): string {
  const sanitized = expr.replace(/\s+/g, "");
  if (!sanitized) return "";
  if (!/^[0-9+\-*/().]+$/.test(sanitized)) return "Invalid chars";

  let pos = 0;

  function parseExpr(): number {
    let left = parseTerm();
    while (pos < sanitized.length && (sanitized[pos] === "+" || sanitized[pos] === "-")) {
      const op = sanitized[pos++];
      const right = parseTerm();
      left = op === "+" ? left + right : left - right;
    }
    return left;
  }

  function parseTerm(): number {
    let left = parseFactor();
    while (pos < sanitized.length && (sanitized[pos] === "*" || sanitized[pos] === "/")) {
      const op = sanitized[pos++];
      const right = parseFactor();
      if (op === "/") {
        if (right === 0) throw new Error("Div by 0");
        left = left / right;
      } else {
        left = left * right;
      }
    }
    return left;
  }

  function parseFactor(): number {
    if (sanitized[pos] === "+") {
      pos++;
      return parseFactor();
    }
    if (sanitized[pos] === "-") {
      pos++;
      return -parseFactor();
    }
    if (sanitized[pos] === "(") {
      pos++;
      const val = parseExpr();
      if (sanitized[pos] !== ")") throw new Error("Unclosed");
      pos++;
      return val;
    }
    const start = pos;
    while (pos < sanitized.length && /[0-9.]/.test(sanitized[pos])) {
      pos++;
    }
    if (start === pos) throw new Error("Unexpected token");
    const num = Number(sanitized.slice(start, pos));
    if (Number.isNaN(num)) throw new Error("NaN");
    return num;
  }

  try {
    const val = parseExpr();
    if (pos !== sanitized.length || !Number.isFinite(val)) return "Error";
    return Number.isInteger(val) ? String(val) : val.toFixed(3).replace(/\.?0+$/, "");
  } catch {
    return "Syntax err";
  }
}

function computeTimeAdd(hhmm: string, addMinutes: string): string {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  const mins = Number(addMinutes);
  if (!m || Number.isNaN(mins)) return "--:--";
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return "--:--";
  const total = h * 60 + min + mins;
  const wrapped = ((total % 1440) + 1440) % 1440;
  const outH = String(Math.floor(wrapped / 60)).padStart(2, "0");
  const outM = String(wrapped % 60).padStart(2, "0");
  return `${outH}:${outM}`;
}

export function QuantitativeAnalyticalQuestion({
  stem,
  statements,
  options,
  selectedOption,
  eliminatedOptions,
  onSelectOption,
  onToggleEliminate,
  onOpenStructuredDataMobile,
}: RendererCommonProps) {
  const [workbenchOpen, setWorkbenchOpen] = useState(false);
  const [calcExpr, setCalcExpr] = useState("(10 + 4*12 + 13) / 6");
  const [baseTime, setBaseTime] = useState("09:05");
  const [addMins, setAddMins] = useState("90");
  const [scratchNotes, setScratchNotes] = useState("");

  const availableOptions = getNonNullOptions(options);
  const calcResult = evaluateArithmetic(calcExpr);
  const timeResult = computeTimeAdd(baseTime, addMins);

  return (
    <div className="space-y-4" data-testid="renderer-quantitative">
      {/* Stem + Mobile Reference Jump */}
      <div className="rounded-xl border-2 border-[#240747] bg-[#F0DCC8] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-mono text-xs font-black uppercase tracking-wider text-[#240747]">
            <TableProperties size={14} className="text-[#F6851B]" />
            Quantitative Data Workbench
          </span>
          {onOpenStructuredDataMobile && (
            <button
              type="button"
              onClick={onOpenStructuredDataMobile}
              className="lg:hidden rounded-lg border-2 border-[#240747] bg-[#F6851B] px-2.5 py-1 font-mono text-[11px] font-bold text-[#240747]"
            >
              Open Data Table / Diagram
            </button>
          )}
        </div>
        <p className="font-sans text-[15.5px] font-semibold leading-relaxed text-[#240747] whitespace-pre-line">
          {stem}
        </p>
      </div>

      <StatementsReferenceBox statements={statements} />

      {/* Split/Side-by-Side Layout on sm+: Options + Inline Scratchpad & Mini Calculator */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        <div className="xl:col-span-7 space-y-3">
          {availableOptions.map(({ key, text }) => (
            <OptionCardShell
              key={key}
              optionKey={key}
              optionText={text}
              isSelected={selectedOption === key}
              isEliminated={eliminatedOptions.includes(key)}
              onSelect={onSelectOption}
              onToggleEliminate={onToggleEliminate}
            />
          ))}
        </div>

        {/* Inline Scratchpad & Mini Calculator */}
        <div className="xl:col-span-5 rounded-xl border-2 border-[#240747] bg-[#F5E6C8] shadow-[4px_4px_0_#240747]">
          <button
            type="button"
            onClick={() => setWorkbenchOpen((prev) => !prev)}
            className="flex w-full items-center justify-between px-3.5 py-2.5 text-left"
          >
            <span className="flex items-center gap-1.5 font-mono text-xs font-extrabold uppercase text-[#240747]">
              <Calculator size={14} className="text-[#F6851B]" />
              Calculator & Scratchpad
            </span>
            {workbenchOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
          </button>

          {workbenchOpen && (
            <div className="border-t-2 border-[#240747] bg-[#F9EFE9] p-3.5 space-y-3">
              {/* Expression Calculator */}
              <div>
                <label className="block font-mono text-[10px] font-bold uppercase text-[#240747]/70 mb-1">
                  Quick Math (+ - * / parentheses)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={calcExpr}
                    onChange={(e) => setCalcExpr(e.target.value)}
                    placeholder="e.g. (1+12*4+13)/6"
                    className="w-full rounded-lg border-2 border-[#240747] bg-white px-2.5 py-1.5 font-mono text-xs text-[#240747] focus:outline-none focus:ring-2 focus:ring-[#F6851B]"
                  />
                  <div className="shrink-0 rounded-lg border-2 border-[#240747] bg-[#240747] px-2.5 py-1.5 font-mono text-xs font-bold text-[#F6851B]">
                    = {calcResult}
                  </div>
                </div>
              </div>

              {/* Time Addition Helper */}
              <div>
                <label className="flex items-center gap-1 font-mono text-[10px] font-bold uppercase text-[#240747]/70 mb-1">
                  <Clock size={11} /> Time Helper (HH:MM + mins)
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={baseTime}
                    onChange={(e) => setBaseTime(e.target.value)}
                    className="w-20 rounded-lg border-2 border-[#240747] bg-white px-2 py-1 font-mono text-xs text-[#240747]"
                    aria-label="Start time HH:MM"
                  />
                  <span className="font-mono text-xs font-bold">+</span>
                  <input
                    type="number"
                    value={addMins}
                    onChange={(e) => setAddMins(e.target.value)}
                    className="w-16 rounded-lg border-2 border-[#240747] bg-white px-2 py-1 font-mono text-xs text-[#240747]"
                    aria-label="Minutes to add"
                  />
                  <span className="font-mono text-xs font-bold">m =</span>
                  <span className="rounded-lg border-2 border-[#240747] bg-[#F5E6C8] px-2 py-1 font-mono text-xs font-black text-[#240747]">
                    {timeResult}
                  </span>
                </div>
              </div>

              {/* Calculation Scratchpad */}
              <div>
                <label className="block font-mono text-[10px] font-bold uppercase text-[#240747]/70 mb-1">
                  Calculation Notes
                </label>
                <textarea
                  value={scratchNotes}
                  onChange={(e) => setScratchNotes(e.target.value)}
                  rows={4}
                  placeholder="Jot route timings or PERT path totals..."
                  className="w-full rounded-lg border-2 border-[#240747] bg-white p-2 font-mono text-xs text-[#240747] focus:outline-none focus:ring-2 focus:ring-[#F6851B]"
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

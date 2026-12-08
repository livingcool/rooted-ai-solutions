"use client";

import React, { useState } from "react";
import { Camera, Cpu, ScanSearch, UserCheck, BarChart3, ArrowRight } from "lucide-react";
import { ROOTED_INSPECT_WORKFLOW } from "@/data/industrialData";

const STEP_ICONS = [Camera, Cpu, ScanSearch, UserCheck, BarChart3];

export default function InspectionWorkflowVisual() {
  const [activeIndex, setActiveIndex] = useState(0);
  const current = ROOTED_INSPECT_WORKFLOW[activeIndex];
  const ActiveIcon = STEP_ICONS[activeIndex];

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-5">
        {ROOTED_INSPECT_WORKFLOW.map((item, idx) => {
          const Icon = STEP_ICONS[idx];
          const isActive = idx === activeIndex;

          return (
            <button
              key={item.step}
              type="button"
              onClick={() => setActiveIndex(idx)}
              className={`relative flex flex-col justify-between rounded-2xl border-2 border-[#240747] p-4 text-left transition-all ${
                isActive
                  ? "bg-[#240747] text-[#F9EFE9] shadow-[4px_4px_0_#F6851B]"
                  : "bg-white text-[#240747] shadow-[3px_3px_0_#240747] hover:bg-[#F9EFE9]"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`font-mono text-[11px] font-bold uppercase tracking-wider ${
                    isActive ? "text-[#F6851B]" : "text-[#E06D06]"
                  }`}
                >
                  {item.step}
                </span>
                <div
                  className={`flex h-8 w-8 items-center justify-center rounded-lg border border-[#240747] ${
                    isActive
                      ? "bg-[#F6851B] text-[#240747]"
                      : "bg-[#F9EFE9] text-[#240747]"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </div>
              </div>

              <div className="mt-4">
                <h3
                  className={`font-display text-base font-bold ${
                    isActive ? "text-[#F9EFE9]" : "text-[#240747]"
                  }`}
                >
                  {item.title}
                </h3>
                <p
                  className={`mt-1.5 text-xs leading-relaxed ${
                    isActive ? "text-[#F9EFE9]/80" : "text-[#5C5266]"
                  }`}
                >
                  {item.summary}
                </p>
              </div>

              {idx < ROOTED_INSPECT_WORKFLOW.length - 1 && (
                <ArrowRight className="pointer-events-none absolute -right-2.5 top-1/2 z-10 hidden h-4 w-4 -translate-y-1/2 rounded-full border border-[#240747] bg-[#F6851B] p-0.5 text-[#240747] md:block" />
              )}
            </button>
          );
        })}
      </div>

      <div className="flex flex-col justify-between gap-4 rounded-2xl border-2 border-[#240747] bg-white p-6 shadow-[4px_4px_0_#240747] sm:flex-row sm:items-center">
        <div className="flex items-start gap-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-[#240747] bg-[#F6851B] text-[#240747]">
            <ActiveIcon className="h-5 w-5" />
          </div>
          <div>
            <span className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[#E06D06]">
              {current.step}
            </span>
            <h4 className="mt-1 font-display text-lg font-bold text-[#240747]">
              {current.title}
            </h4>
            <p className="mt-1 max-w-3xl text-sm leading-relaxed text-[#5C5266]">
              {current.cvRole}
            </p>
          </div>
        </div>
        <div className="shrink-0 font-mono text-xs font-bold text-[#240747]/65">
          Step {activeIndex + 1} of {ROOTED_INSPECT_WORKFLOW.length}
        </div>
      </div>
    </div>
  );
}

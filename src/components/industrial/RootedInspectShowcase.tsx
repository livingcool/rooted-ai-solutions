"use client";

import React, { useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { AlertTriangle, ArrowRight, CheckCircle2, Eye, RotateCcw } from "lucide-react";

type InspectSample = "gear" | "bracket" | "cap";
type InspectOutcome = "Defect" | "Review" | "Pass";

const SAMPLES: Record<
  InspectSample,
  {
    name: string;
    note: string;
    defaultOutcome: InspectOutcome;
    defectText: string;
  }
> = {
  gear: {
    name: "Machined Metal Gear",
    note: "Surface scratch spotted near the top tooth edge.",
    defaultOutcome: "Defect",
    defectText: "Scratch Highlighted",
  },
  bracket: {
    name: "Stamped Steel Bracket",
    note: "Small mark near corner — flagged for a quick human check.",
    defaultOutcome: "Review",
    defectText: "Edge Mark Highlighted",
  },
  cap: {
    name: "Molded Plastic Cap",
    note: "Clean surface and complete rim — no visible defects found.",
    defaultOutcome: "Pass",
    defectText: "All Areas Clear",
  },
};

const OUTCOME_STYLE: Record<
  InspectOutcome,
  { badge: string; label: string; desc: string }
> = {
  Pass: {
    badge: "bg-emerald-100 text-emerald-800 border-emerald-600",
    label: "Pass",
    desc: "No visible defects found. Ready to move forward.",
  },
  Review: {
    badge: "bg-[#F5E6C8] text-[#240747] border-[#F6851B]",
    label: "Review",
    desc: "Possible issue spotted. A quality inspector takes a quick look.",
  },
  Defect: {
    badge: "bg-red-100 text-red-800 border-red-600",
    label: "Defect",
    desc: "Clear defect highlighted on the product image for removal.",
  },
};

export default function RootedInspectShowcase() {
  const [sample, setSample] = useState<InspectSample>("gear");
  const [outcome, setOutcome] = useState<InspectOutcome>("Defect");

  const selectSample = (next: InspectSample) => {
    setSample(next);
    setOutcome(SAMPLES[next].defaultOutcome);
  };

  const current = SAMPLES[sample];
  const style = OUTCOME_STYLE[outcome];

  return (
    <div className="overflow-hidden rounded-[28px] border-2 border-[#240747] bg-white shadow-[8px_8px_0_#240747]">
      {/* Warm Editorial Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#240747] bg-[#F9EFE9] px-6 py-4">
        <div className="flex items-center gap-3">
          <span className="rounded-full border border-[#240747] bg-[#F6851B] px-3 py-1 font-mono text-[11px] font-bold uppercase text-[#240747]">
            Rooted Inspect
          </span>
          <span className="font-mono text-xs font-medium text-[#240747]/75">
            Product Demonstration · Configurable Solution
          </span>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: "gear", label: "Metal Gear" },
              { id: "bracket", label: "Steel Bracket" },
              { id: "cap", label: "Plastic Cap" },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => selectSample(item.id)}
              className={`rounded-full border border-[#240747] px-3 py-1 font-display text-xs font-bold transition ${
                sample === item.id
                  ? "bg-[#240747] text-[#F9EFE9]"
                  : "bg-white text-[#240747] hover:bg-[#F0DCC8]"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Split Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* Left: Sample Component with Defect Highlight */}
        <div className="relative flex min-h-[280px] flex-col items-center justify-center border-b-2 border-[#240747] bg-[#FAF7F4] p-6 soft-dot-grid lg:col-span-7 lg:border-b-0 lg:border-r-2">
          <div className="relative w-full max-w-[340px] rounded-2xl border-2 border-[#240747] bg-white p-5 shadow-[4px_4px_0_#240747]">
            <svg
              viewBox="0 0 280 175"
              className="h-44 w-full"
              role="img"
              aria-label={`Sample inspection preview of ${current.name}`}
            >
              {sample === "gear" && (
                <g transform="translate(140,88)">
                  {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
                    <rect
                      key={a}
                      x="-10"
                      y="-68"
                      width="20"
                      height="16"
                      rx="3"
                      fill="#D5DCE4"
                      stroke="#240747"
                      strokeWidth="2"
                      transform={`rotate(${a})`}
                    />
                  ))}
                  <circle r="56" fill="#D5DCE4" stroke="#240747" strokeWidth="2.5" />
                  <circle r="24" fill="#F9EFE9" stroke="#240747" strokeWidth="2" />
                  <path d="M 16 -40 L 40 -22" stroke="#DC2626" strokeWidth="3" strokeLinecap="round" />
                  <rect
                    x="10"
                    y="-48"
                    width="38"
                    height="34"
                    rx="6"
                    fill="rgba(220,38,38,0.12)"
                    stroke="#DC2626"
                    strokeWidth="2"
                  />
                </g>
              )}

              {sample === "bracket" && (
                <g>
                  <rect x="44" y="28" width="192" height="118" rx="14" fill="#DCE1E8" stroke="#240747" strokeWidth="2.5" />
                  <rect x="84" y="54" width="112" height="66" rx="8" fill="#F9EFE9" stroke="#240747" strokeWidth="2" />
                  <circle cx="64" cy="48" r="6" fill="#240747" />
                  <circle cx="216" cy="48" r="6" fill="#240747" />
                  <circle cx="64" cy="126" r="6" fill="#240747" />
                  <circle cx="216" cy="126" r="6" fill="#240747" />
                  <ellipse cx="204" cy="112" rx="10" ry="6" fill="#F6851B" opacity="0.7" />
                  <rect
                    x="186"
                    y="98"
                    width="36"
                    height="28"
                    rx="6"
                    fill="rgba(246,133,27,0.14)"
                    stroke="#F6851B"
                    strokeWidth="2"
                  />
                </g>
              )}

              {sample === "cap" && (
                <g transform="translate(140,88)">
                  <circle r="60" fill="#F0DCC8" stroke="#240747" strokeWidth="2.5" />
                  <circle r="44" fill="#FAF7F4" stroke="#240747" strokeWidth="2" />
                  <circle r="22" fill="#F5E6C8" stroke="#240747" strokeWidth="2" />
                  <circle r="56" fill="none" stroke="#16A34A" strokeWidth="2.5" strokeDasharray="6 4" />
                </g>
              )}
            </svg>

            <div className="mt-2 flex items-center justify-between border-t border-[#240747]/15 pt-2.5 text-xs">
              <span className="font-display font-bold text-[#240747]">
                {current.name}
              </span>
              <span className="font-mono text-[11px] font-semibold text-[#E06D06]">
                {current.defectText}
              </span>
            </div>
          </div>
        </div>

        {/* Right: Pass / Review / Defect Result + Human Review Explanation */}
        <div className="flex flex-col justify-between p-6 sm:p-8 lg:col-span-5">
          <div className="space-y-5">
            <div>
              <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#5C5266]">
                Inspection Result
              </span>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {(["Pass", "Review", "Defect"] as InspectOutcome[]).map((state) => (
                  <button
                    key={state}
                    type="button"
                    onClick={() => setOutcome(state)}
                    className={`inline-flex items-center gap-1.5 rounded-xl border-2 px-3.5 py-2 font-display text-sm font-bold transition ${
                      outcome === state
                        ? OUTCOME_STYLE[state].badge
                        : "border-[#240747]/20 bg-[#FAF7F4] text-[#240747]/65 hover:border-[#240747]"
                    }`}
                  >
                    {state === "Pass" && <CheckCircle2 className="h-4 w-4" />}
                    {state === "Review" && <Eye className="h-4 w-4" />}
                    {state === "Defect" && <AlertTriangle className="h-4 w-4" />}
                    {state}
                  </button>
                ))}
              </div>
            </div>

            <motion.div
              key={`${sample}-${outcome}`}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
              className="rounded-2xl border-2 border-[#240747]/15 bg-[#F9EFE9] p-4"
            >
              <span className="block font-display text-sm font-bold text-[#240747]">
                Status: {style.label}
              </span>
              <p className="mt-1 text-sm leading-relaxed text-[#5C5266]">
                {style.desc}
              </p>
              <p className="mt-2 text-xs text-[#240747]/75">
                <strong className="text-[#240747]">Sample note:</strong>{" "}
                {current.note}
              </p>
            </motion.div>

            <div className="space-y-1.5 text-xs leading-relaxed text-[#5C5266]">
              <strong className="block font-display text-sm text-[#240747]">
                How Your Team Reviews an Inspection
              </strong>
              <p>
                The camera takes a photo and Rooted Inspect marks any suspected
                problem area. Your quality inspector can immediately see why a
                part was flagged and choose to confirm the defect or approve it
                as a Pass.
              </p>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3 pt-4">
            <Link href="/rooted-inspect" className="rooted-btn rooted-btn-primary">
              Explore Rooted Inspect
              <ArrowRight className="h-4 w-4" />
            </Link>
            <button
              type="button"
              onClick={() => selectSample(sample)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#240747]/70 hover:text-[#240747]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset view
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

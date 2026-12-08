"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";
import { AlertCircle, Camera, CheckCircle2 } from "lucide-react";

type HeroPart = "gear" | "bracket";

export default function HeroInspectionVisual() {
  const [part, setPart] = useState<HeroPart>("gear");

  return (
    <div className="relative">
      {/* Main Warm Visual Frame */}
      <div className="overflow-hidden rounded-[28px] border-2 border-[#240747] bg-[#F9EFE9] shadow-[8px_8px_0_#240747]">
        {/* Top Studio Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#240747] bg-[#F0DCC8] px-5 py-3">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#240747] bg-[#F6851B] text-[#240747]">
              <Camera className="h-3.5 w-3.5" />
            </span>
            <span className="font-display text-xs font-bold text-[#240747]">
              Factory Inspection Camera
            </span>
          </div>

          <div className="flex items-center gap-1.5 rounded-full border border-[#240747] bg-white px-2.5 py-1">
            <button
              type="button"
              onClick={() => setPart("gear")}
              className={`rounded-full px-2.5 py-0.5 font-display text-[11px] font-bold transition ${
                part === "gear"
                  ? "bg-[#240747] text-[#F9EFE9]"
                  : "text-[#240747]/70 hover:text-[#240747]"
              }`}
            >
              Metal Gear
            </button>
            <button
              type="button"
              onClick={() => setPart("bracket")}
              className={`rounded-full px-2.5 py-0.5 font-display text-[11px] font-bold transition ${
                part === "bracket"
                  ? "bg-[#240747] text-[#F9EFE9]"
                  : "text-[#240747]/70 hover:text-[#240747]"
              }`}
            >
              Assembly Plate
            </button>
          </div>
        </div>

        {/* Visual Stage */}
        <div className="relative flex min-h-[340px] flex-col items-center justify-center bg-gradient-to-b from-[#FAF7F4] to-[#F0DCC8]/65 p-6 soft-dot-grid sm:min-h-[380px]">
          {/* Overhead Camera Mount Rig */}
          <div className="mb-3 flex flex-col items-center">
            <div className="h-3 w-40 rounded-full border-2 border-[#240747] bg-[#E5E0D8]" />
            <div className="flex flex-col items-center">
              <div className="h-6 w-12 rounded-b-lg border-2 border-t-0 border-[#240747] bg-[#240747]" />
              <div className="h-2.5 w-16 rounded-full border-2 border-[#240747] bg-[#F6851B]" />
            </div>
            {/* Soft Light Cone */}
            <div
              className="h-10 w-56 opacity-35 pointer-events-none"
              style={{
                background:
                  "linear-gradient(to bottom, rgba(246,133,27,0.45), rgba(246,133,27,0))",
                clipPath: "polygon(35% 0%, 65% 0%, 100% 100%, 0% 100%)",
              }}
            />
          </div>

          {/* Part on Light Platen */}
          <div className="relative flex w-full max-w-[340px] items-center justify-center rounded-2xl border-2 border-[#240747] bg-white p-5 shadow-[4px_4px_0_#240747]">
            {/* Gentle Inspection Sweep Line */}
            <motion.div
              aria-hidden="true"
              animate={{ y: [-75, 75, -75] }}
              transition={{ duration: 4.5, repeat: Infinity, ease: "easeInOut" }}
              className="pointer-events-none absolute left-4 right-4 h-[2px] bg-gradient-to-r from-transparent via-[#F6851B] to-transparent opacity-70"
            />

            {part === "gear" ? (
              <svg
                viewBox="0 0 280 180"
                className="h-44 w-full"
                role="img"
                aria-label="Precision metal gear inspected by AI camera showing a surface scratch"
              >
                <defs>
                  <linearGradient id="brightSteel" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#E4E7EC" />
                    <stop offset="50%" stopColor="#B8C0CC" />
                    <stop offset="100%" stopColor="#8E98A8" />
                  </linearGradient>
                </defs>
                {/* Gear Teeth */}
                <g transform="translate(140, 90)">
                  {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map(
                    (angle) => (
                      <rect
                        key={angle}
                        x="-9"
                        y="-74"
                        width="18"
                        height="16"
                        rx="3"
                        fill="url(#brightSteel)"
                        stroke="#240747"
                        strokeWidth="2"
                        transform={`rotate(${angle})`}
                      />
                    )
                  )}
                  <circle
                    r="62"
                    fill="url(#brightSteel)"
                    stroke="#240747"
                    strokeWidth="2.5"
                  />
                  <circle
                    r="42"
                    fill="#F9EFE9"
                    stroke="#240747"
                    strokeWidth="2"
                  />
                  <circle
                    r="22"
                    fill="#FAF7F4"
                    stroke="#240747"
                    strokeWidth="2.5"
                  />
                  {/* Bolt holes */}
                  {[0, 90, 180, 270].map((a) => {
                    const r = (a * Math.PI) / 180;
                    return (
                      <circle
                        key={a}
                        cx={Math.cos(r) * 32}
                        cy={Math.sin(r) * 32}
                        r="4.5"
                        fill="#240747"
                      />
                    );
                  })}
                  {/* Visible Surface Scratch */}
                  <path
                    d="M 18 -46 L 46 -26"
                    stroke="#DC2626"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                  />
                </g>

                {/* Tasteful Defect Indicator Box */}
                <motion.g
                  animate={{ opacity: [0.75, 1, 0.75] }}
                  transition={{ duration: 2.2, repeat: Infinity }}
                >
                  <rect
                    x="152"
                    y="36"
                    width="44"
                    height="36"
                    rx="6"
                    fill="rgba(246, 133, 27, 0.16)"
                    stroke="#F6851B"
                    strokeWidth="2.5"
                  />
                </motion.g>
              </svg>
            ) : (
              <svg
                viewBox="0 0 280 180"
                className="h-44 w-full"
                role="img"
                aria-label="Assembly plate inspected by AI camera showing a missing screw"
              >
                <rect
                  x="38"
                  y="24"
                  width="204"
                  height="132"
                  rx="16"
                  fill="#DDE2E8"
                  stroke="#240747"
                  strokeWidth="2.5"
                />
                <rect
                  x="88"
                  y="58"
                  width="104"
                  height="64"
                  rx="8"
                  fill="#F9EFE9"
                  stroke="#240747"
                  strokeWidth="2"
                />
                {/* Fitted Screws */}
                {[
                  { cx: 60, cy: 46 },
                  { cx: 60, cy: 134 },
                  { cx: 220, cy: 134 },
                ].map((pos, idx) => (
                  <g key={idx}>
                    <circle
                      cx={pos.cx}
                      cy={pos.cy}
                      r="10"
                      fill="#9AA3B2"
                      stroke="#240747"
                      strokeWidth="2"
                    />
                    <path
                      d={`M ${pos.cx - 4} ${pos.cy} L ${pos.cx + 4} ${pos.cy}`}
                      stroke="#240747"
                      strokeWidth="2"
                    />
                  </g>
                ))}
                {/* Missing Screw Slot */}
                <circle
                  cx="220"
                  cy="46"
                  r="10"
                  fill="#FFFFFF"
                  stroke="#DC2626"
                  strokeWidth="2.5"
                  strokeDasharray="3 3"
                />
                <motion.rect
                  animate={{ opacity: [0.75, 1, 0.75] }}
                  transition={{ duration: 2.2, repeat: Infinity }}
                  x="202"
                  y="28"
                  width="36"
                  height="36"
                  rx="8"
                  fill="rgba(220, 38, 38, 0.12)"
                  stroke="#DC2626"
                  strokeWidth="2.2"
                />
              </svg>
            )}

            {/* Floating Detection Callout Pill */}
            <motion.div
              key={part}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25 }}
              className="absolute -bottom-4 right-4 flex items-center gap-2 rounded-full border-2 border-[#240747] bg-[#F5E6C8] px-3.5 py-1.5 shadow-[3px_3px_0_#240747]"
            >
              <AlertCircle className="h-3.5 w-3.5 text-[#DC2626]" />
              <span className="font-display text-xs font-bold text-[#240747]">
                {part === "gear" ? "Surface Scratch Flagged" : "Missing Screw Flagged"}
              </span>
            </motion.div>
          </div>

          {/* Bottom Summary Strip */}
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3 text-xs font-semibold text-[#240747]">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#240747]/20 bg-white px-3 py-1">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              Checks every product clearly
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#240747]/20 bg-white px-3 py-1">
              <CheckCircle2 className="h-3.5 w-3.5 text-[#F6851B]" />
              Highlights defects for your team
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

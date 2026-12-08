"use client";

import React, { useState } from "react";
import { CheckCircle2, Eye, Layers, AlertTriangle, SlidersHorizontal } from "lucide-react";

type DemoScenario = "scratch" | "metal" | "plastic" | "assembly";

interface InspectionStationConsoleProps {
  defaultScenario?: DemoScenario;
  compact?: boolean;
  label?: string;
}

const SCENARIOS: Record<
  DemoScenario,
  {
    name: string;
    partId: string;
    station: string;
    status: "FLAGGED FOR REVIEW" | "PASS";
    defectClass: string;
    region: string;
    lighting: string;
    findings: { id: string; label: string; x: number; y: number; w: number; h: number; severity: "amber" | "red" }[];
  }
> = {
  scratch: {
    name: "Machined Shaft Collar",
    partId: "COMP-AX-402",
    station: "Station 01 · Surface Optics",
    status: "FLAGGED FOR REVIEW",
    defectClass: "Surface Scratch / Abrasion",
    region: "Outer Flange Face (Zone B)",
    lighting: "Low-Angle Darkfield Ring",
    findings: [
      { id: "DEF-01", label: "Linear Scratch", x: 54, y: 38, w: 22, h: 11, severity: "amber" },
      { id: "DEF-02", label: "Surface Pit", x: 31, y: 58, w: 12, h: 12, severity: "red" },
    ],
  },
  metal: {
    name: "Stamped Steel Bracket",
    partId: "COMP-MT-118",
    station: "Station 02 · Edge & Weld Check",
    status: "FLAGGED FOR REVIEW",
    defectClass: "Edge Dent & Burr",
    region: "Mounting Flange Corner",
    lighting: "Diffused Overhead Bar",
    findings: [
      { id: "DEF-03", label: "Edge Dent", x: 64, y: 27, w: 16, h: 15, severity: "red" },
      { id: "DEF-04", label: "Burr Zone", x: 24, y: 61, w: 18, h: 12, severity: "amber" },
    ],
  },
  plastic: {
    name: "Molded Polymer Housing",
    partId: "COMP-PL-089",
    station: "Station 03 · Prototype Cavity Check",
    status: "FLAGGED FOR REVIEW",
    defectClass: "Parting-Line Flash",
    region: "Lower Perimeter Seam",
    lighting: "Backlight + Top Diffused",
    findings: [
      { id: "DEF-05", label: "Mold Flash", x: 40, y: 68, w: 26, h: 10, severity: "amber" },
    ],
  },
  assembly: {
    name: "Sub-Assembly Plate",
    partId: "COMP-EL-304",
    station: "Station 04 · Presence Check",
    status: "FLAGGED FOR REVIEW",
    defectClass: "Missing Fastener (M4)",
    region: "Top-Right Boss",
    lighting: "Overhead Coaxial LED",
    findings: [
      { id: "DEF-06", label: "Missing Screw", x: 66, y: 24, w: 14, h: 14, severity: "red" },
    ],
  },
};

export default function InspectionStationConsole({
  defaultScenario = "scratch",
  compact = false,
  label = "Product Demonstration · Configurable Interface",
}: InspectionStationConsoleProps) {
  const [scenario, setScenario] = useState<DemoScenario>(defaultScenario);
  const [showOverlay, setShowOverlay] = useState(true);
  const [inspectorOverride, setInspectorOverride] = useState<"pending" | "confirmed" | "overridden">("pending");

  const active = SCENARIOS[scenario];

  const selectScenario = (next: DemoScenario) => {
    setScenario(next);
    setInspectorOverride("pending");
  };

  return (
    <div className="overflow-hidden rounded-2xl border border-[#272D35] bg-[#181C21] text-[#F6F5F0] shadow-2xl">
      {/* Top Telemetry Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#272D35] bg-[#121518] px-4 py-3">
        <div className="flex items-center gap-2.5">
          <span className="h-2 w-2 rounded-full bg-[#E59019]" />
          <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#D4D7DD]">
            Rooted Inspect · {label}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowOverlay((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-mono text-[11px] transition ${
              showOverlay
                ? "border-[#E59019] bg-[#E59019]/15 text-[#F59E0B]"
                : "border-[#2E3540] bg-[#1C2026] text-[#949CA8]"
            }`}
          >
            <Eye className="h-3.5 w-3.5" />
            {showOverlay ? "AI Overlay: ON" : "Raw Feed"}
          </button>
        </div>
      </div>

      {/* Scenario Selector Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-[#272D35] bg-[#15191E] px-4 py-2.5">
        {(
          [
            { key: "scratch", label: "Surface Scratch" },
            { key: "metal", label: "Metal Component" },
            { key: "plastic", label: "Plastic Molding" },
            { key: "assembly", label: "Assembly Check" },
          ] as { key: DemoScenario; label: string }[]
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => selectScenario(tab.key)}
            className={`rounded-md px-2.5 py-1 font-mono text-[11px] font-medium transition ${
              scenario === tab.key
                ? "bg-[#E59019] text-[#121518] font-bold"
                : "bg-[#20262E] text-[#949CA8] hover:text-[#F6F5F0]"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Optical Frame Canvas */}
      <div className="grid grid-cols-1 lg:grid-cols-12">
        <div className={`relative border-b border-[#272D35] bg-[#0F1215] p-4 lg:col-span-7 lg:border-b-0 lg:border-r ${compact ? "min-h-[250px]" : "min-h-[300px] sm:min-h-[340px]"}`}>
          {/* Optical Calibration Reticle */}
          <div className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-lg border border-[#272D35] bg-[#14181D] ind-grid-bg-dark p-4">
            {/* Corner Calibration Brackets */}
            <span className="pointer-events-none absolute left-3 top-3 h-4 w-4 border-l-2 border-t-2 border-[#E59019]/60" />
            <span className="pointer-events-none absolute right-3 top-3 h-4 w-4 border-r-2 border-t-2 border-[#E59019]/60" />
            <span className="pointer-events-none absolute bottom-3 left-3 h-4 w-4 border-b-2 border-l-2 border-[#E59019]/60" />
            <span className="pointer-events-none absolute bottom-3 right-3 h-4 w-4 border-b-2 border-r-2 border-[#E59019]/60" />

            {/* Top-left camera readout */}
            <div className="absolute left-5 top-4 font-mono text-[10px] text-[#8B93A1]">
              CAM_01 // {active.partId}
            </div>
            <div className="absolute right-5 top-4 font-mono text-[10px] text-[#8B93A1]">
              LIGHT: {active.lighting}
            </div>

            {/* Precision Component SVG Schematic */}
            <div className="relative h-48 w-full max-w-[340px] sm:h-56">
              <svg
                viewBox="0 0 320 220"
                className="h-full w-full"
                role="img"
                aria-label={`Conceptual inspection view of ${active.name}`}
              >
                <defs>
                  <linearGradient id="machinedSteel" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#6D7684" />
                    <stop offset="50%" stopColor="#454C56" />
                    <stop offset="100%" stopColor="#2A2F37" />
                  </linearGradient>
                  <linearGradient id="innerBore" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#121518" />
                    <stop offset="100%" stopColor="#232830" />
                  </linearGradient>
                </defs>

                {scenario === "scratch" && (
                  <g>
                    <circle cx="160" cy="110" r="78" fill="url(#machinedSteel)" stroke="#8E97A4" strokeWidth="2" />
                    <circle cx="160" cy="110" r="62" fill="none" stroke="#30363F" strokeWidth="1.5" strokeDasharray="4 4" />
                    <circle cx="160" cy="110" r="32" fill="url(#innerBore)" stroke="#76808E" strokeWidth="2" />
                    {[0, 60, 120, 180, 240, 300].map((deg) => {
                      const rad = (deg * Math.PI) / 180;
                      const cx = 160 + Math.cos(rad) * 52;
                      const cy = 110 + Math.sin(rad) * 52;
                      return <circle key={deg} cx={cx} cy={cy} r="5.5" fill="#14181D" stroke="#858E9B" strokeWidth="1.2" />;
                    })}
                    {/* Simulated scratch & pit */}
                    <path d="M174 86 L222 98" stroke="#E59019" strokeWidth="2" strokeLinecap="round" opacity="0.85" />
                    <circle cx="110" cy="134" r="4" fill="#DC2626" opacity="0.85" />
                  </g>
                )}

                {scenario === "metal" && (
                  <g>
                    <rect x="65" y="45" width="190" height="130" rx="12" fill="url(#machinedSteel)" stroke="#8E97A4" strokeWidth="2" />
                    <rect x="90" y="70" width="140" height="80" rx="6" fill="#2B3038" stroke="#5A626F" strokeWidth="1.5" />
                    <circle cx="88" cy="68" r="6" fill="#14181D" stroke="#8E97A4" strokeWidth="1.2" />
                    <circle cx="232" cy="68" r="6" fill="#14181D" stroke="#8E97A4" strokeWidth="1.2" />
                    <circle cx="88" cy="152" r="6" fill="#14181D" stroke="#8E97A4" strokeWidth="1.2" />
                    <circle cx="232" cy="152" r="6" fill="#14181D" stroke="#8E97A4" strokeWidth="1.2" />
                    {/* Edge dent & burr */}
                    <path d="M220 45 Q232 56 244 45" fill="#14181D" stroke="#DC2626" strokeWidth="2" />
                    <path d="M84 142 L116 146" stroke="#E59019" strokeWidth="2.5" strokeDasharray="3 2" />
                  </g>
                )}

                {scenario === "plastic" && (
                  <g>
                    <rect x="75" y="50" width="170" height="115" rx="18" fill="#2A3038" stroke="#5E6774" strokeWidth="2" />
                    <rect x="95" y="70" width="130" height="75" rx="8" fill="#1E232A" stroke="#454C56" strokeWidth="1.5" />
                    <circle cx="160" cy="107" r="20" fill="#14181D" stroke="#5C6470" strokeWidth="1.5" />
                    {/* Parting-line flash */}
                    <path d="M130 165 Q160 176 196 165" fill="none" stroke="#E59019" strokeWidth="3" />
                  </g>
                )}

                {scenario === "assembly" && (
                  <g>
                    <rect x="65" y="42" width="190" height="136" rx="10" fill="#233229" stroke="#4F6B5A" strokeWidth="2" />
                    <rect x="115" y="78" width="90" height="64" rx="4" fill="#1B2026" stroke="#76808E" strokeWidth="1.5" />
                    {/* Fasteners */}
                    <circle cx="88" cy="64" r="8" fill="#7D8794" stroke="#CBD5E1" strokeWidth="1.5" />
                    <circle cx="88" cy="156" r="8" fill="#7D8794" stroke="#CBD5E1" strokeWidth="1.5" />
                    <circle cx="232" cy="156" r="8" fill="#7D8794" stroke="#CBD5E1" strokeWidth="1.5" />
                    {/* Missing top-right fastener */}
                    <circle cx="232" cy="64" r="8" fill="#121518" stroke="#DC2626" strokeWidth="2" strokeDasharray="3 2" />
                  </g>
                )}
              </svg>

              {/* AI Detection Bounding Boxes */}
              {showOverlay &&
                active.findings.map((box) => (
                  <div
                    key={box.id}
                    style={{
                      left: `${box.x}%`,
                      top: `${box.y}%`,
                      width: `${box.w}%`,
                      height: `${box.h}%`,
                    }}
                    className={`pointer-events-none absolute rounded-sm border-2 ${
                      box.severity === "red"
                        ? "border-red-500 bg-red-500/15"
                        : "border-[#F59E0B] bg-[#F59E0B]/15"
                    }`}
                  >
                    <span
                      className={`absolute -top-5 left-0 whitespace-nowrap rounded px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase ${
                        box.severity === "red"
                          ? "bg-red-600 text-white"
                          : "bg-[#E59019] text-[#121518]"
                      }`}
                    >
                      {box.label}
                    </span>
                  </div>
                ))}
            </div>

            <div className="absolute bottom-3 left-5 font-mono text-[10px] text-[#8B93A1]">
              CONCEPTUAL SAMPLE FRAME
            </div>
          </div>
        </div>

        {/* Right Inspection Review Panel */}
        <div className="flex flex-col justify-between p-5 lg:col-span-5">
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="block font-mono text-[10px] uppercase tracking-wider text-[#949CA8]">
                  {active.station}
                </span>
                <h3 className="mt-1 font-display text-lg font-bold text-[#F6F5F0]">
                  {active.name}
                </h3>
              </div>
              <span
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-mono text-[10px] font-bold uppercase ${
                  inspectorOverride === "overridden"
                    ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                    : "bg-[#E59019]/15 text-[#F59E0B] border border-[#E59019]/30"
                }`}
              >
                {inspectorOverride === "overridden" ? (
                  <CheckCircle2 className="h-3 w-3" />
                ) : (
                  <AlertTriangle className="h-3 w-3" />
                )}
                {inspectorOverride === "overridden"
                  ? "OVERRODE: PASS"
                  : inspectorOverride === "confirmed"
                  ? "CONFIRMED FLAG"
                  : active.status}
              </span>
            </div>

            <div className="space-y-2.5 rounded-xl border border-[#272D35] bg-[#121518] p-3.5 text-xs">
              <div className="flex justify-between gap-2">
                <span className="text-[#949CA8]">Suspected Class</span>
                <span className="font-mono font-semibold text-[#F6F5F0]">
                  {active.defectClass}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#949CA8]">Inspection Zone</span>
                <span className="font-mono text-[#D4D7DD]">{active.region}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#949CA8]">Annotations</span>
                <span className="font-mono text-[#F59E0B]">
                  {active.findings.length} region(s) highlighted
                </span>
              </div>
            </div>

            {/* Step 4 Human Review Simulation */}
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-[#949CA8]">
                <SlidersHorizontal className="h-3 w-3 text-[#E59019]" />
                Step 4 · Inspector Review Action
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setInspectorOverride("confirmed")}
                  className={`rounded-lg border px-3 py-2 font-mono text-[11px] font-semibold transition ${
                    inspectorOverride === "confirmed"
                      ? "border-[#E59019] bg-[#E59019] text-[#121518]"
                      : "border-[#2E3540] bg-[#20262E] text-[#D4D7DD] hover:border-[#E59019]"
                  }`}
                >
                  Confirm Defect
                </button>
                <button
                  type="button"
                  onClick={() => setInspectorOverride("overridden")}
                  className={`rounded-lg border px-3 py-2 font-mono text-[11px] font-semibold transition ${
                    inspectorOverride === "overridden"
                      ? "border-emerald-500 bg-emerald-500/20 text-emerald-300"
                      : "border-[#2E3540] bg-[#20262E] text-[#D4D7DD] hover:border-emerald-500/60"
                  }`}
                >
                  Override to Pass
                </button>
              </div>
            </div>
          </div>

          <div className="mt-5 flex items-start gap-2 border-t border-[#272D35] pt-3 text-[11px] leading-relaxed text-[#949CA8]">
            <Layers className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#E59019]" />
            <span>
              Conceptual interface demonstration. Actual detection models and
              camera optics are configured per component after feasibility review.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

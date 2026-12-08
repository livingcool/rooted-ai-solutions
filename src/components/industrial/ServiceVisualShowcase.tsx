"use client";

import React, { useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight, Camera, CheckCircle2, Cpu, MonitorCheck, XCircle } from "lucide-react";

export default function ServiceVisualShowcase() {
  const [assemblyView, setAssemblyView] = useState<"compare" | "correct" | "wrong">("compare");

  return (
    <div className="space-y-8">
      {/* Service 1 & 2 — Two-column Visual Feature Row */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* 1. AI Visual Inspection */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-60px" }}
          transition={{ duration: 0.45 }}
          className="rooted-card flex flex-col justify-between p-6 sm:p-8"
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="nb-tag nb-tag-orange">01 · AI Visual Inspection</span>
              <Camera className="h-5 w-5 text-[#240747]" />
            </div>
            <h3 className="font-display text-2xl font-bold text-[#240747]">
              AI Visual Inspection
            </h3>
            <p className="text-sm leading-relaxed text-[#5C5266] sm:text-base">
              We build camera-based systems that inspect products and identify
              visible defects automatically.
            </p>
          </div>

          {/* Visual: Industrial camera inspecting a component */}
          <div className="mt-6 rounded-2xl border-2 border-[#240747] bg-[#F9EFE9] p-5">
            <svg viewBox="0 0 320 140" className="h-36 w-full" role="img" aria-label="Industrial camera inspecting a manufactured part">
              <rect x="20" y="106" width="280" height="18" rx="9" fill="#E4DCD2" stroke="#240747" strokeWidth="2" />
              {/* Camera mount */}
              <rect x="135" y="10" width="50" height="28" rx="7" fill="#240747" />
              <circle cx="160" cy="38" r="8" fill="#F6851B" stroke="#240747" strokeWidth="2" />
              <path d="M148 46 L112 90 M172 46 L208 90" stroke="#F6851B" strokeWidth="2" strokeDasharray="4 4" />
              {/* Inspected Part */}
              <rect x="116" y="74" width="88" height="32" rx="6" fill="#D5DCE4" stroke="#240747" strokeWidth="2.5" />
              <circle cx="136" cy="90" r="6" fill="#F9EFE9" stroke="#240747" strokeWidth="2" />
              <circle cx="184" cy="90" r="6" fill="#F9EFE9" stroke="#240747" strokeWidth="2" />
              <rect x="234" y="64" width="58" height="26" rx="13" fill="#22C55E" stroke="#240747" strokeWidth="2" />
              <text x="263" y="81" textAnchor="middle" fontSize="11" fontWeight="700" fill="#FFFFFF">PASS</text>
            </svg>
          </div>
        </motion.div>

        {/* 2. Defect Detection */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-60px" }}
          transition={{ duration: 0.45, delay: 0.08 }}
          className="rooted-card-cream flex flex-col justify-between p-6 sm:p-8"
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="nb-tag">02 · Defect Detection</span>
              <span className="font-mono text-xs font-bold text-[#F6851B]">
                Scratches · Dents · Cracks
              </span>
            </div>
            <h3 className="font-display text-2xl font-bold text-[#240747]">
              Defect Detection
            </h3>
            <p className="text-sm leading-relaxed text-[#5C5266] sm:text-base">
              Our AI systems can be developed to identify issues such as
              scratches, dents, cracks and other visible product defects.
            </p>
          </div>

          {/* Visual: Product image with clearly marked defect areas */}
          <div className="mt-6 rounded-2xl border-2 border-[#240747] bg-white p-5">
            <svg viewBox="0 0 320 140" className="h-36 w-full" role="img" aria-label="Product surface showing marked scratch, dent, and crack defect areas">
              <rect x="44" y="22" width="232" height="96" rx="14" fill="#DCE1E8" stroke="#240747" strokeWidth="2.5" />
              {/* Scratch */}
              <path d="M72 48 L116 62" stroke="#DC2626" strokeWidth="3" strokeLinecap="round" />
              <rect x="64" y="38" width="60" height="32" rx="6" fill="rgba(220,38,38,0.1)" stroke="#DC2626" strokeWidth="2" />
              <text x="94" y="32" textAnchor="middle" fontSize="10" fontWeight="700" fill="#DC2626">SCRATCH</text>
              {/* Dent */}
              <ellipse cx="176" cy="78" rx="14" ry="9" fill="#B8C1CE" stroke="#F6851B" strokeWidth="2" />
              <rect x="152" y="60" width="48" height="36" rx="6" fill="rgba(246,133,27,0.12)" stroke="#F6851B" strokeWidth="2" />
              <text x="176" y="109" textAnchor="middle" fontSize="10" fontWeight="700" fill="#D97706">DENT</text>
              {/* Crack */}
              <path d="M224 44 L234 62 L228 80 L242 94" fill="none" stroke="#DC2626" strokeWidth="2.5" strokeLinecap="round" />
              <rect x="214" y="38" width="38" height="62" rx="6" fill="rgba(220,38,38,0.1)" stroke="#DC2626" strokeWidth="2" />
              <text x="233" y="32" textAnchor="middle" fontSize="10" fontWeight="700" fill="#DC2626">CRACK</text>
            </svg>
          </div>
        </motion.div>
      </div>

      {/* 3. Assembly Inspection — Wide Visual Comparison Card */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: "-60px" }}
        transition={{ duration: 0.45 }}
        className="rooted-card p-6 sm:p-8"
      >
        <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-5">
            <span className="nb-tag nb-tag-orange">03 · Assembly Inspection</span>
            <h3 className="font-display text-2xl font-bold text-[#240747] sm:text-3xl">
              Assembly Inspection
            </h3>
            <p className="text-sm leading-relaxed text-[#5C5266] sm:text-base">
              We help manufacturers check whether components are present and
              assembled correctly.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              {(
                [
                  { id: "compare", label: "Compare Both" },
                  { id: "correct", label: "Correct Assembly" },
                  { id: "wrong", label: "Missing / Misaligned" },
                ] as const
              ).map((btn) => (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => setAssemblyView(btn.id)}
                  className={`rounded-full border border-[#240747] px-3 py-1 font-display text-xs font-bold transition ${
                    assemblyView === btn.id
                      ? "bg-[#240747] text-[#F9EFE9]"
                      : "bg-[#F9EFE9] text-[#240747] hover:bg-[#F0DCC8]"
                  }`}
                >
                  {btn.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-7">
            {/* Correct Assembly */}
            <div
              className={`rounded-2xl border-2 p-4 transition-all ${
                assemblyView === "wrong"
                  ? "border-[#240747]/20 bg-[#FAF7F4] opacity-55"
                  : "border-emerald-600 bg-emerald-50/70"
              }`}
            >
              <div className="mb-2 flex items-center justify-between">
                <span className="font-display text-sm font-bold text-[#240747]">
                  Correct Assembly
                </span>
                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
              </div>
              <svg viewBox="0 0 220 110" className="h-28 w-full" aria-hidden="true">
                <rect x="24" y="54" width="172" height="36" rx="8" fill="#D5DCE4" stroke="#240747" strokeWidth="2" />
                <rect x="52" y="28" width="116" height="26" rx="6" fill="#F5E6C8" stroke="#240747" strokeWidth="2" />
                <circle cx="72" cy="41" r="5" fill="#240747" />
                <circle cx="148" cy="41" r="5" fill="#240747" />
              </svg>
              <p className="text-xs font-medium text-emerald-800">
                Both fasteners seated and top clip aligned cleanly.
              </p>
            </div>

            {/* Incorrect Assembly */}
            <div
              className={`rounded-2xl border-2 p-4 transition-all ${
                assemblyView === "correct"
                  ? "border-[#240747]/20 bg-[#FAF7F4] opacity-55"
                  : "border-[#DC2626] bg-red-50/70"
              }`}
            >
              <div className="mb-2 flex items-center justify-between">
                <span className="font-display text-sm font-bold text-[#240747]">
                  Incorrect Assembly
                </span>
                <XCircle className="h-5 w-5 text-[#DC2626]" />
              </div>
              <svg viewBox="0 0 220 110" className="h-28 w-full" aria-hidden="true">
                <rect x="24" y="54" width="172" height="36" rx="8" fill="#D5DCE4" stroke="#240747" strokeWidth="2" />
                <g transform="rotate(-7 110 41)">
                  <rect x="52" y="28" width="116" height="26" rx="6" fill="#F5E6C8" stroke="#240747" strokeWidth="2" />
                </g>
                <circle cx="72" cy="44" r="5" fill="#240747" />
                <circle cx="148" cy="36" r="6" fill="#FFFFFF" stroke="#DC2626" strokeWidth="2" strokeDasharray="3 2" />
              </svg>
              <p className="text-xs font-medium text-red-700">
                Top plate tilted and right-side fastener missing.
              </p>
            </div>
          </div>
        </div>
      </motion.div>

      {/* Service 4 & 5 */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* 4. Custom Computer Vision Solutions */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-60px" }}
          transition={{ duration: 0.45 }}
          className="rooted-card-cream flex flex-col justify-between p-6 sm:p-8"
        >
          <div className="space-y-4">
            <span className="nb-tag">04 · Custom Solutions</span>
            <h3 className="font-display text-2xl font-bold text-[#240747]">
              Custom Computer Vision Solutions
            </h3>
            <p className="text-sm leading-relaxed text-[#5C5266] sm:text-base">
              Every factory has different inspection requirements. We develop
              AI vision solutions around your products, processes and quality
              needs.
            </p>
          </div>

          <div className="mt-6 grid grid-cols-3 gap-3 rounded-2xl border-2 border-[#240747] bg-white p-4 text-center">
            {[
              { icon: Camera, label: "Right Camera & Light" },
              { icon: Cpu, label: "Model for Your Part" },
              { icon: MonitorCheck, label: "Clear Screen View" },
            ].map((item) => (
              <div
                key={item.label}
                className="flex flex-col items-center gap-2 rounded-xl bg-[#F9EFE9] p-3"
              >
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#240747] text-[#F6851B]">
                  <item.icon className="h-4 w-4" />
                </div>
                <span className="font-display text-xs font-bold text-[#240747]">
                  {item.label}
                </span>
              </div>
            ))}
          </div>
        </motion.div>

        {/* 5. Inspection Automation and Integration */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-60px" }}
          transition={{ duration: 0.45, delay: 0.08 }}
          className="rooted-card flex flex-col justify-between p-6 sm:p-8"
        >
          <div className="space-y-4">
            <span className="nb-tag nb-tag-orange">05 · Automation &amp; Integration</span>
            <h3 className="font-display text-2xl font-bold text-[#240747]">
              Inspection Automation and Integration
            </h3>
            <p className="text-sm leading-relaxed text-[#5C5266] sm:text-base">
              We help connect visual inspection solutions with factory workflows
              and existing systems where suitable.
            </p>
          </div>

          {/* Camera -> Computer -> Quality Check Diagram */}
          <div className="mt-6 rounded-2xl border-2 border-[#240747] bg-[#F5E6C8]/65 p-5">
            <div className="flex items-center justify-between gap-2">
              {[
                { icon: Camera, title: "Camera", sub: "Captures photo" },
                { icon: Cpu, title: "Computer", sub: "Checks defects" },
                { icon: CheckCircle2, title: "Quality Check", sub: "Saves result" },
              ].map((step, i) => (
                <React.Fragment key={step.title}>
                  <div className="flex flex-1 flex-col items-center rounded-xl border-2 border-[#240747] bg-white p-3 text-center">
                    <step.icon className="h-5 w-5 text-[#F6851B]" />
                    <span className="mt-1.5 font-display text-xs font-bold text-[#240747]">
                      {step.title}
                    </span>
                    <span className="text-[11px] text-[#5C5266]">{step.sub}</span>
                  </div>
                  {i < 2 && (
                    <ArrowRight className="h-4 w-4 shrink-0 text-[#240747]" />
                  )}
                </React.Fragment>
              ))}
            </div>
          </div>
        </motion.div>
      </div>

      <div className="flex justify-center pt-2">
        <Link href="/ai-quality-inspection" className="rooted-btn rooted-btn-secondary">
          See All Solutions in Detail
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </div>
  );
}

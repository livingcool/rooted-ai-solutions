"use client";

import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Camera,
  CheckCircle2,
  MapPin,
  ScanLine,
  ShieldCheck,
  X,
} from "lucide-react";
import {
  CASE_STUDIES,
  CaseStudy,
  EngineLens,
  PORTFOLIO_ASSETS,
  VerificationStep,
} from "@/data/portfolioData";

interface CaseStudiesSectionProps {
  darkMode: boolean;
  activeLens: EngineLens;
  onSelectLens: (lens: EngineLens) => void;
}

const FILTER_TABS: { id: EngineLens; label: string }[] = [
  { id: "all", label: "All" },
  { id: "strategy", label: "Strategy & Advisory" },
  { id: "engineering", label: "AI & Systems" },
];

function EdgeInspectionGraphic({ darkMode }: { darkMode: boolean }) {
  const [imgErr, setImgErr] = useState(false);

  if (PORTFOLIO_ASSETS.edgeInspectionImage && !imgErr) {
    return (
      <div
        className={`mt-4 overflow-hidden rounded-xl border ${
          darkMode ? "border-[#24272F]" : "border-[#E4E4E0]"
        }`}
      >
        <img
          src={PORTFOLIO_ASSETS.edgeInspectionImage}
          alt="RootedAI Visual Quality Inspection System"
          onError={() => setImgErr(true)}
          className="h-44 w-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className={`relative mt-4 overflow-hidden rounded-xl border p-3.5 ${
        darkMode
          ? "border-[#24272F] bg-[#0E0F12]"
          : "border-[#E4E4E0] bg-[#F9F9F7]"
      }`}
    >
      {/* Micro Blueprint Grid */}
      <div
        className="pointer-events-none absolute inset-0 opacity-50"
        style={{
          backgroundImage: darkMode
            ? "linear-gradient(to right, #1D2028 1px, transparent 1px), linear-gradient(to bottom, #1D2028 1px, transparent 1px)"
            : "linear-gradient(to right, #E4E4E0 1px, transparent 1px), linear-gradient(to bottom, #E4E4E0 1px, transparent 1px)",
          backgroundSize: "18px 18px",
        }}
      />

      {/* Live Scan Sweep */}
      <motion.div
        animate={{ x: ["-10%", "110%"] }}
        transition={{ duration: 4.5, repeat: Infinity, ease: "linear" }}
        className={`pointer-events-none absolute inset-y-0 w-10 ${
          darkMode
            ? "bg-gradient-to-r from-transparent via-[#3B82F6]/15 to-transparent"
            : "bg-gradient-to-r from-transparent via-[#1D4ED8]/10 to-transparent"
        }`}
      />

      <div className="relative z-10 flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.12em]">
        <span className="inline-flex items-center gap-1.5 text-emerald-600">
          <ScanLine className="h-3.5 w-3.5" />
          EDGE VISION · LINE-01 ACTIVE
        </span>
        <span className={darkMode ? "text-[#9CA0A8]" : "text-[#52555A]"}>
          LATENCY: 11.4MS
        </span>
      </div>

      {/* Machined Part Schematic with Defect Bounding Box */}
      <div className="relative z-10 mt-3 grid grid-cols-12 items-center gap-3">
        <div
          className={`relative col-span-7 flex h-24 items-center justify-center rounded-lg border ${
            darkMode
              ? "border-[#24272F] bg-[#15171C]"
              : "border-[#E4E4E0] bg-white"
          }`}
        >
          {/* Precision Flange SVG */}
          <svg
            viewBox="0 0 180 80"
            className="h-16 w-full max-w-[160px]"
            fill="none"
          >
            <rect
              x="16"
              y="14"
              width="148"
              height="52"
              rx="6"
              stroke={darkMode ? "#4B5563" : "#9CA3AF"}
              strokeWidth="1.5"
            />
            <circle
              cx="44"
              cy="40"
              r="11"
              stroke={darkMode ? "#6B7280" : "#6B7280"}
              strokeWidth="1.5"
            />
            <circle
              cx="136"
              cy="40"
              r="11"
              stroke={darkMode ? "#6B7280" : "#6B7280"}
              strokeWidth="1.5"
            />
            {/* Simulated Micro-Scratch */}
            <path
              d="M78 27 L98 35"
              stroke="#EF4444"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
            {/* Detection Bounding Box */}
            <rect
              x="71"
              y="20"
              width="34"
              height="22"
              stroke={darkMode ? "#60A5FA" : "#1D4ED8"}
              strokeWidth="1.2"
              strokeDasharray="3 2"
            />
          </svg>
          <span
            className={`absolute bottom-1.5 right-2 font-mono text-[9px] font-semibold ${
              darkMode ? "text-[#60A5FA]" : "text-[#1D4ED8]"
            }`}
          >
            SCRATCH_ROI · 99.2%
          </span>
        </div>

        <div className="col-span-5 space-y-1.5 font-mono text-[10px]">
          <div
            className={`rounded border px-2 py-1 ${
              darkMode
                ? "border-[#24272F] bg-[#15171C] text-[#D1D5DB]"
                : "border-[#E4E4E0] bg-white text-[#111214]"
            }`}
          >
            <span className="opacity-60">MODE:</span> ZERO-TOUCH
          </div>
          <div
            className={`rounded border px-2 py-1 ${
              darkMode
                ? "border-[#24272F] bg-[#15171C] text-[#D1D5DB]"
                : "border-[#E4E4E0] bg-white text-[#111214]"
            }`}
          >
            <span className="opacity-60">GATE:</span> AUTO-REJECT
          </div>
        </div>
      </div>
    </div>
  );
}

function TaatomVerificationGlimpse({
  darkMode,
  steps,
}: {
  darkMode: boolean;
  steps: VerificationStep[];
}) {
  return (
    <div
      className={`mt-4 rounded-xl border p-3.5 ${
        darkMode
          ? "border-[#24272F] bg-[#0E0F12]"
          : "border-[#E4E4E0] bg-[#F9F9F7]"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-[0.12em]">
        <span className="inline-flex items-center gap-1.5 text-emerald-600">
          <ShieldCheck className="h-3.5 w-3.5" />
          HOW PHOTO VERIFICATION WORKS
        </span>
        <span
          className={`rounded-full px-2 py-0.5 text-[9.5px] font-semibold ${
            darkMode
              ? "bg-emerald-500/15 text-emerald-400"
              : "bg-emerald-600/10 text-emerald-700"
          }`}
        >
          AUTO-ACCEPT PIPELINE
        </span>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
        {steps.map((s, idx) => {
          const Icon = idx === 0 ? MapPin : idx === 1 ? Camera : ShieldCheck;
          return (
            <div
              key={s.step}
              className={`rounded-lg border p-2.5 ${
                darkMode
                  ? "border-[#24272F] bg-[#15171C]"
                  : "border-[#E4E4E0] bg-white"
              }`}
            >
              <div className="flex items-center justify-between">
                <span
                  className={`font-mono text-[9.5px] font-semibold ${
                    darkMode ? "text-[#60A5FA]" : "text-[#1D4ED8]"
                  }`}
                >
                  {s.step}
                </span>
                <Icon className="h-3 w-3 text-emerald-600" />
              </div>
              <div
                className={`mt-1 text-xs font-bold leading-snug ${
                  darkMode ? "text-[#F3F4F2]" : "text-[#111214]"
                }`}
              >
                {s.title}
              </div>
              <p
                className={`mt-1 text-[11px] leading-snug ${
                  darkMode ? "text-[#9CA0A8]" : "text-[#52555A]"
                }`}
              >
                {s.detail}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function CaseStudiesSection({
  darkMode,
  activeLens,
  onSelectLens,
}: CaseStudiesSectionProps) {
  const [selectedStudy, setSelectedStudy] = useState<CaseStudy | null>(null);

  const filteredStudies = CASE_STUDIES.filter((cs) => {
    if (activeLens === "all") return true;
    return cs.lens === activeLens || cs.secondaryLens === activeLens;
  });

  useEffect(() => {
    if (!selectedStudy) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSelectedStudy(null);
      } else if (e.key === "ArrowRight") {
        const idx = CASE_STUDIES.findIndex((c) => c.id === selectedStudy.id);
        setSelectedStudy(CASE_STUDIES[(idx + 1) % CASE_STUDIES.length]);
      } else if (e.key === "ArrowLeft") {
        const idx = CASE_STUDIES.findIndex((c) => c.id === selectedStudy.id);
        setSelectedStudy(
          CASE_STUDIES[(idx - 1 + CASE_STUDIES.length) % CASE_STUDIES.length]
        );
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedStudy]);

  const navigateDrawer = (direction: 1 | -1) => {
    if (!selectedStudy) return;
    const idx = CASE_STUDIES.findIndex((c) => c.id === selectedStudy.id);
    const nextIdx = (idx + direction + CASE_STUDIES.length) % CASE_STUDIES.length;
    setSelectedStudy(CASE_STUDIES[nextIdx]);
  };

  return (
    <section
      id="case-studies"
      className={`border-t py-16 sm:py-24 ${
        darkMode ? "border-[#24272F]" : "border-[#E4E4E0]"
      }`}
    >
      <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
        {/* Header + Filter Bar */}
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div>
            <div
              className={`font-mono text-[11px] uppercase tracking-[0.18em] ${
                darkMode ? "text-[#60A5FA]" : "text-[#1D4ED8]"
              }`}
            >
              03 / FEATURED CASE STUDIES
            </div>
            <h2
              className={`mt-2.5 font-display text-3xl font-bold tracking-[-0.03em] sm:text-4xl ${
                darkMode ? "text-[#F3F4F2]" : "text-[#111214]"
              }`}
            >
              Selected{" "}
              <span className="font-serif font-normal italic">
                Work &amp; Outcomes
              </span>
            </h2>
            <p
              className={`mt-3 max-w-2xl text-sm leading-relaxed sm:text-base ${
                darkMode ? "text-[#9CA0A8]" : "text-[#52555A]"
              }`}
            >
              Click any project card to read the simple Problem → Approach →
              Result story.
            </p>
          </div>

          {/* Filter Bar */}
          <div
            role="tablist"
            aria-label="Filter case studies"
            className={`inline-flex flex-wrap items-center gap-1 rounded-full border p-1 ${
              darkMode
                ? "border-[#24272F] bg-[#15171C]"
                : "border-[#E4E4E0] bg-white"
            }`}
          >
            {FILTER_TABS.map((tab) => {
              const selected = activeLens === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => onSelectLens(tab.id)}
                  className={`relative rounded-full px-4 py-2 text-xs font-medium tracking-tight transition-colors ${
                    selected
                      ? darkMode
                        ? "text-[#111214]"
                        : "text-[#F9F9F7]"
                      : darkMode
                      ? "text-[#9CA0A8] hover:text-[#F3F4F2]"
                      : "text-[#52555A] hover:text-[#111214]"
                  }`}
                >
                  {selected && (
                    <motion.span
                      layoutId="case-study-filter-pill"
                      transition={{ type: "spring", stiffness: 420, damping: 32 }}
                      className={`absolute inset-0 rounded-full ${
                        darkMode ? "bg-[#F3F4F2]" : "bg-[#111214]"
                      }`}
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 2-Column Interactive Grid */}
        <motion.div
          layout
          className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2"
        >
          <AnimatePresence mode="popLayout">
            {filteredStudies.map((study, index) => (
              <motion.article
                layout
                key={study.id}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.97 }}
                transition={{ duration: 0.35, delay: index * 0.04 }}
                onClick={() => setSelectedStudy(study)}
                className={`group relative flex cursor-pointer flex-col justify-between rounded-2xl border p-6 transition-all duration-200 sm:p-7 ${
                  darkMode
                    ? "border-[#24272F] bg-[#15171C] hover:border-[#3B82F6]"
                    : "border-[#E4E4E0] bg-white hover:border-[#1D4ED8]"
                }`}
              >
                {/* Hover Corner Hairlines */}
                <span className="pointer-events-none absolute left-2 top-2 h-2.5 w-2.5 border-l border-t border-[#1D4ED8] opacity-0 transition-opacity duration-200 group-hover:opacity-100" />
                <span className="pointer-events-none absolute right-2 top-2 h-2.5 w-2.5 border-r border-t border-[#1D4ED8] opacity-0 transition-opacity duration-200 group-hover:opacity-100" />
                <span className="pointer-events-none absolute bottom-2 left-2 h-2.5 w-2.5 border-b border-l border-[#1D4ED8] opacity-0 transition-opacity duration-200 group-hover:opacity-100" />
                <span className="pointer-events-none absolute bottom-2 right-2 h-2.5 w-2.5 border-b border-r border-[#1D4ED8] opacity-0 transition-opacity duration-200 group-hover:opacity-100" />

                <div>
                  {/* Top Metadata Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`font-mono text-[10.5px] font-semibold uppercase tracking-[0.14em] ${
                          darkMode ? "text-[#9CA0A8]" : "text-[#52555A]"
                        }`}
                      >
                        {study.code}
                      </span>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.12em] ${
                          study.lens === "strategy"
                            ? "border-emerald-600/30 bg-emerald-600/10 text-emerald-700 dark:text-emerald-400"
                            : darkMode
                            ? "border-[#3B82F6]/30 bg-[#3B82F6]/10 text-[#60A5FA]"
                            : "border-[#1D4ED8]/25 bg-[#1D4ED8]/5 text-[#1D4ED8]"
                        }`}
                      >
                        {study.tag}
                      </span>
                    </div>

                    <span
                      className={`font-mono text-[10px] font-semibold uppercase tracking-[0.12em] ${
                        darkMode ? "text-[#F3F4F2]" : "text-[#111214]"
                      }`}
                    >
                      {study.metricBadge}
                    </span>
                  </div>

                  {/* Title */}
                  <h3
                    className={`mt-4 font-display text-xl font-bold leading-snug tracking-tight transition-colors sm:text-2xl ${
                      darkMode
                        ? "text-[#F3F4F2] group-hover:text-[#60A5FA]"
                        : "text-[#111214] group-hover:text-[#1D4ED8]"
                    }`}
                  >
                    {study.title}
                  </h3>

                  {/* Summary */}
                  <p
                    className={`mt-3 text-sm leading-relaxed ${
                      darkMode ? "text-[#9CA0A8]" : "text-[#52555A]"
                    }`}
                  >
                    {study.summary}
                  </p>

                  {/* Optional Product Graphic on Case Study 1 (IMAGE_PLACEHOLDER_2) */}
                  {study.imagePlaceholder === "edge-inspection" && (
                    <EdgeInspectionGraphic darkMode={darkMode} />
                  )}

                  {/* TAATOM Photo & Location Verification Glimpse */}
                  {study.imagePlaceholder === "taatom-verification" &&
                    study.verificationSteps && (
                      <TaatomVerificationGlimpse
                        darkMode={darkMode}
                        steps={study.verificationSteps}
                      />
                    )}
                </div>

                {/* Footer Action */}
                <div
                  className={`mt-6 flex items-center justify-between border-t pt-4 ${
                    darkMode ? "border-[#24272F]" : "border-[#E4E4E0]"
                  }`}
                >
                  <div className="flex flex-wrap gap-1.5">
                    {study.stackOrFrameworks.slice(0, 3).map((item) => (
                      <span
                        key={item}
                        className={`rounded px-2 py-0.5 font-mono text-[10px] ${
                          darkMode
                            ? "bg-[#0E0F12] text-[#9CA0A8]"
                            : "bg-[#F9F9F7] text-[#52555A]"
                        }`}
                      >
                        {item}
                      </span>
                    ))}
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 font-mono text-[11px] font-medium uppercase tracking-[0.1em] ${
                      darkMode ? "text-[#F3F4F2]" : "text-[#111214]"
                    }`}
                  >
                    Inspect Dossier
                    <ArrowUpRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                  </span>
                </div>
              </motion.article>
            ))}
          </AnimatePresence>
        </motion.div>
      </div>

      {/* Interactive Slide-Over Deep-Dive Drawer */}
      <AnimatePresence>
        {selectedStudy && (
          <div className="fixed inset-0 z-50 flex justify-end">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelectedStudy(null)}
              className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
            />

            {/* Slide-Over Panel */}
            <motion.aside
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", stiffness: 360, damping: 34 }}
              role="dialog"
              aria-modal="true"
              aria-label={selectedStudy.title}
              className={`relative z-10 flex h-full w-full max-w-2xl flex-col overflow-y-auto border-l shadow-2xl ${
                darkMode
                  ? "border-[#24272F] bg-[#0E0F12] text-[#F3F4F2]"
                  : "border-[#E4E4E0] bg-[#F9F9F7] text-[#111214]"
              }`}
            >
              {/* Sticky Drawer Header */}
              <div
                className={`sticky top-0 z-20 flex items-center justify-between border-b px-6 py-4 backdrop-blur-md ${
                  darkMode
                    ? "border-[#24272F] bg-[#0E0F12]/90"
                    : "border-[#E4E4E0] bg-[#F9F9F7]/90"
                }`}
              >
                <div className="flex items-center gap-2.5 font-mono text-xs uppercase tracking-[0.14em]">
                  <span className={darkMode ? "text-[#60A5FA]" : "text-[#1D4ED8]"}>
                    {selectedStudy.code}
                  </span>
                  <span className="opacity-40">/</span>
                  <span>{selectedStudy.tag}</span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => navigateDrawer(-1)}
                    aria-label="Previous Case Study"
                    className={`flex h-8 w-8 items-center justify-center rounded-full border transition-colors ${
                      darkMode
                        ? "border-[#24272F] bg-[#15171C] hover:border-[#3B82F6]"
                        : "border-[#E4E4E0] bg-white hover:border-[#111214]"
                    }`}
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateDrawer(1)}
                    aria-label="Next Case Study"
                    className={`flex h-8 w-8 items-center justify-center rounded-full border transition-colors ${
                      darkMode
                        ? "border-[#24272F] bg-[#15171C] hover:border-[#3B82F6]"
                        : "border-[#E4E4E0] bg-white hover:border-[#111214]"
                    }`}
                  >
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedStudy(null)}
                    aria-label="Close Case Study"
                    className={`ml-1 flex h-8 w-8 items-center justify-center rounded-full border transition-colors ${
                      darkMode
                        ? "border-[#24272F] bg-[#15171C] hover:border-[#F3F4F2]"
                        : "border-[#E4E4E0] bg-white hover:border-[#111214]"
                    }`}
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Drawer Body */}
              <div className="flex-1 space-y-7 p-6 sm:p-8">
                <div>
                  <div className="inline-flex items-center gap-2 rounded-full border border-emerald-600/30 bg-emerald-600/10 px-3 py-1 font-mono text-[10.5px] font-semibold uppercase tracking-[0.14em] text-emerald-700 dark:text-emerald-400">
                    OUTCOME BENCHMARK · {selectedStudy.metricBadge}
                  </div>
                  <h3
                    className={`mt-4 font-display text-2xl font-bold leading-tight tracking-tight sm:text-3xl ${
                      darkMode ? "text-[#F3F4F2]" : "text-[#111214]"
                    }`}
                  >
                    {selectedStudy.title}
                  </h3>
                  <p
                    className={`mt-2 font-mono text-xs uppercase tracking-[0.12em] ${
                      darkMode ? "text-[#9CA0A8]" : "text-[#52555A]"
                    }`}
                  >
                    CONTEXT: {selectedStudy.clientOrVenture}
                  </p>
                </div>

                {selectedStudy.imagePlaceholder === "taatom-verification" &&
                  selectedStudy.verificationSteps && (
                    <TaatomVerificationGlimpse
                      darkMode={darkMode}
                      steps={selectedStudy.verificationSteps}
                    />
                  )}

                {/* 01 // Problem */}
                <div
                  className={`rounded-2xl border p-5 ${
                    darkMode
                      ? "border-[#24272F] bg-[#15171C]"
                      : "border-[#E4E4E0] bg-white"
                  }`}
                >
                  <div
                    className={`font-mono text-[11px] font-semibold uppercase tracking-[0.16em] ${
                      darkMode ? "text-[#60A5FA]" : "text-[#1D4ED8]"
                    }`}
                  >
                    01 · PROBLEM STATEMENT
                  </div>
                  <p
                    className={`mt-2.5 text-sm leading-[1.7] ${
                      darkMode ? "text-[#D1D5DB]" : "text-[#374151]"
                    }`}
                  >
                    {selectedStudy.problem}
                  </p>
                </div>

                {/* 02 // Approach */}
                <div
                  className={`rounded-2xl border p-5 ${
                    darkMode
                      ? "border-[#24272F] bg-[#15171C]"
                      : "border-[#E4E4E0] bg-white"
                  }`}
                >
                  <div
                    className={`font-mono text-[11px] font-semibold uppercase tracking-[0.16em] ${
                      darkMode ? "text-[#60A5FA]" : "text-[#1D4ED8]"
                    }`}
                  >
                    02 · EXECUTION APPROACH
                  </div>
                  <ul className="mt-3 space-y-2.5">
                    {selectedStudy.approach.map((step, i) => (
                      <li
                        key={step}
                        className={`flex items-start gap-3 text-sm leading-relaxed ${
                          darkMode ? "text-[#D1D5DB]" : "text-[#374151]"
                        }`}
                      >
                        <span
                          className={`mt-0.5 font-mono text-[11px] font-semibold ${
                            darkMode ? "text-[#60A5FA]" : "text-[#1D4ED8]"
                          }`}
                        >
                          0{i + 1}.
                        </span>
                        <span>{step}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* 03 // Outcome */}
                <div
                  className={`rounded-2xl border-l-4 border p-5 ${
                    darkMode
                      ? "border-[#24272F] border-l-emerald-500 bg-[#15171C]"
                      : "border-[#E4E4E0] border-l-emerald-700 bg-white"
                  }`}
                >
                  <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-emerald-600">
                    03 · MEASURABLE OUTCOME
                  </div>
                  <p
                    className={`mt-2.5 text-sm font-medium leading-[1.7] ${
                      darkMode ? "text-[#F3F4F2]" : "text-[#111214]"
                    }`}
                  >
                    {selectedStudy.outcome}
                  </p>
                </div>

                {/* Deliverables & Stack */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div
                    className={`rounded-2xl border p-5 ${
                      darkMode
                        ? "border-[#24272F] bg-[#15171C]"
                        : "border-[#E4E4E0] bg-white"
                    }`}
                  >
                    <div
                      className={`font-mono text-[10.5px] uppercase tracking-[0.14em] ${
                        darkMode ? "text-[#9CA0A8]" : "text-[#52555A]"
                      }`}
                    >
                      DELIVERABLES
                    </div>
                    <ul className="mt-3 space-y-2">
                      {selectedStudy.deliverables.map((del) => (
                        <li
                          key={del}
                          className="flex items-start gap-2 text-xs font-medium leading-relaxed"
                        >
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                          <span>{del}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div
                    className={`rounded-2xl border p-5 ${
                      darkMode
                        ? "border-[#24272F] bg-[#15171C]"
                        : "border-[#E4E4E0] bg-white"
                    }`}
                  >
                    <div
                      className={`font-mono text-[10.5px] uppercase tracking-[0.14em] ${
                        darkMode ? "text-[#9CA0A8]" : "text-[#52555A]"
                      }`}
                    >
                      STACK &amp; FRAMEWORKS
                    </div>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {selectedStudy.stackOrFrameworks.map((tech) => (
                        <span
                          key={tech}
                          className={`rounded border px-2.5 py-1 font-mono text-[11px] ${
                            darkMode
                              ? "border-[#24272F] bg-[#0E0F12] text-[#D1D5DB]"
                              : "border-[#E4E4E0] bg-[#F9F9F7] text-[#111214]"
                          }`}
                        >
                          {tech}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Drawer Footer CTA */}
              <div
                className={`border-t px-6 py-4 ${
                  darkMode ? "border-[#24272F] bg-[#15171C]" : "border-[#E4E4E0] bg-white"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span
                    className={`font-mono text-[11px] ${
                      darkMode ? "text-[#9CA0A8]" : "text-[#52555A]"
                    }`}
                  >
                    NEED SIMILAR EXECUTION?
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedStudy(null);
                      document
                        .getElementById("contact")
                        ?.scrollIntoView({ behavior: "smooth" });
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-xs font-semibold transition-colors ${
                      darkMode
                        ? "bg-[#3B82F6] text-white hover:bg-[#2563EB]"
                        : "bg-[#111214] text-[#F9F9F7] hover:bg-[#1D4ED8]"
                    }`}
                  >
                    Discuss This Engagement
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </section>
  );
}

"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight, Briefcase, Cpu, Gauge, Terminal } from "lucide-react";
import {
  DUAL_ENGINE_CAPABILITIES,
  EngineLens,
  SILICON_TO_BOARDROOM_PIPELINE,
} from "@/data/portfolioData";

interface DualEngineSectionProps {
  darkMode: boolean;
  activeLens: EngineLens;
  onSelectLens: (lens: EngineLens) => void;
}

const LENS_OPTIONS: { id: EngineLens; label: string; code: string }[] = [
  { id: "all", label: "All", code: "BOTH ENGINES" },
  { id: "strategy", label: "Business & Strategy", code: "01 · STRATEGY" },
  { id: "engineering", label: "AI & Embedded", code: "02 · AI & SYSTEMS" },
];

export default function DualEngineSection({
  darkMode,
  activeLens,
  onSelectLens,
}: DualEngineSectionProps) {
  const [hoveredStage, setHoveredStage] = useState<string>(
    SILICON_TO_BOARDROOM_PIPELINE[0].id
  );

  return (
    <section
      id="capabilities"
      className={`border-t py-16 sm:py-24 ${
        darkMode ? "border-[#24272F]" : "border-[#E4E4E0]"
      }`}
    >
      <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
        {/* Section Header + Signature Dual-Engine Toggle */}
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div>
            <div
              className={`font-mono text-[11px] uppercase tracking-[0.18em] ${
                darkMode ? "text-[#60A5FA]" : "text-[#1D4ED8]"
              }`}
            >
              01 / THE DUAL-ENGINE MATRIX
            </div>
            <h2
              className={`mt-2.5 font-display text-3xl font-bold tracking-[-0.03em] sm:text-4xl ${
                darkMode ? "text-[#F3F4F2]" : "text-[#111214]"
              }`}
            >
              How I Operate:{" "}
              <span className="font-serif font-normal italic">
                Both Sides of the Table
              </span>
            </h2>
            <p
              className={`mt-3 max-w-2xl text-sm leading-relaxed sm:text-base ${
                darkMode ? "text-[#9CA0A8]" : "text-[#52555A]"
              }`}
            >
              Projects often stall between business planning and technical
              execution. Use the filter to explore either side—or view both
              working together.
            </p>
          </div>

          {/* Interactive Lens Toggle */}
          <div
            role="tablist"
            aria-label="Dual-Engine Capability Filter"
            className={`inline-flex flex-wrap items-center gap-1 rounded-full border p-1 ${
              darkMode
                ? "border-[#24272F] bg-[#15171C]"
                : "border-[#E4E4E0] bg-white"
            }`}
          >
            {LENS_OPTIONS.map((option) => {
              const selected = activeLens === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => onSelectLens(option.id)}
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
                      layoutId="dual-engine-pill"
                      transition={{ type: "spring", stiffness: 420, damping: 32 }}
                      className={`absolute inset-0 rounded-full ${
                        darkMode ? "bg-[#F3F4F2]" : "bg-[#111214]"
                      }`}
                    />
                  )}
                  <span className="relative z-10">{option.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Engine Coupling Telemetry Readout */}
        <div
          className={`mt-8 flex flex-wrap items-center justify-between gap-4 rounded-xl border px-4 py-3 font-mono text-[11px] ${
            darkMode
              ? "border-[#24272F] bg-[#15171C] text-[#9CA0A8]"
              : "border-[#E4E4E0] bg-white text-[#52555A]"
          }`}
        >
          <div className="flex items-center gap-2.5">
            <Gauge className="h-4 w-4 text-[#1D4ED8]" />
            <span className="uppercase tracking-[0.12em]">
              ACTIVE LENS:{" "}
              <strong className={darkMode ? "text-[#F3F4F2]" : "text-[#111214]"}>
                {LENS_OPTIONS.find((o) => o.id === activeLens)?.code}
              </strong>
            </span>
          </div>
          <div className="flex items-center gap-3">
            <span>COMMERCIAL 50%</span>
            <div
              className={`relative h-1.5 w-32 overflow-hidden rounded-full ${
                darkMode ? "bg-[#24272F]" : "bg-[#E4E4E0]"
              }`}
            >
              <motion.div
                animate={{
                  left:
                    activeLens === "all"
                      ? "0%"
                      : activeLens === "strategy"
                      ? "0%"
                      : "50%",
                  width: activeLens === "all" ? "100%" : "50%",
                }}
                transition={{ type: "spring", stiffness: 300, damping: 28 }}
                className={`absolute inset-y-0 rounded-full ${
                  activeLens === "strategy"
                    ? "bg-emerald-600"
                    : darkMode
                    ? "bg-[#3B82F6]"
                    : "bg-[#1D4ED8]"
                }`}
              />
            </div>
            <span>50% SYSTEMS</span>
          </div>
        </div>

        {/* 2-Column Bento Matrix */}
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
          {DUAL_ENGINE_CAPABILITIES.map((cap, idx) => {
            const isHighlighted = activeLens === "all" || activeLens === cap.id;
            const isFocused = activeLens === cap.id;
            const Icon = cap.id === "strategy" ? Briefcase : Cpu;

            return (
              <motion.div
                key={cap.id}
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.5, delay: idx * 0.08 }}
                animate={{
                  opacity: isHighlighted ? 1 : 0.42,
                  scale: isFocused ? 1.006 : 1,
                }}
                onClick={() => onSelectLens(isFocused ? "all" : cap.id)}
                className={`group relative cursor-pointer overflow-hidden rounded-2xl border p-6 transition-colors duration-200 sm:p-8 ${
                  isFocused
                    ? darkMode
                      ? "border-[#3B82F6] bg-[#15171C]"
                      : "border-[#1D4ED8] bg-white"
                    : darkMode
                    ? "border-[#24272F] bg-[#15171C] hover:border-[#3B82F6]/50"
                    : "border-[#E4E4E0] bg-white hover:border-[#111214]/40"
                }`}
              >
                {/* Top Row */}
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div
                      className={`font-mono text-[11px] font-medium uppercase tracking-[0.16em] ${
                        cap.id === "strategy"
                          ? "text-emerald-600"
                          : darkMode
                          ? "text-[#60A5FA]"
                          : "text-[#1D4ED8]"
                      }`}
                    >
                      {cap.code}
                    </div>
                    <h3
                      className={`mt-2 font-display text-2xl font-bold tracking-tight ${
                        darkMode ? "text-[#F3F4F2]" : "text-[#111214]"
                      }`}
                    >
                      {cap.title}
                    </h3>
                    <div
                      className={`mt-1 font-mono text-[10.5px] uppercase tracking-[0.12em] ${
                        darkMode ? "text-[#9CA0A8]" : "text-[#52555A]"
                      }`}
                    >
                      {cap.subtitle}
                    </div>
                  </div>

                  <div
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition-colors ${
                      isFocused
                        ? darkMode
                          ? "border-[#3B82F6]/60 bg-[#3B82F6]/10 text-[#60A5FA]"
                          : "border-[#1D4ED8]/40 bg-[#1D4ED8]/5 text-[#1D4ED8]"
                        : darkMode
                        ? "border-[#24272F] bg-[#0E0F12] text-[#9CA0A8]"
                        : "border-[#E4E4E0] bg-[#F9F9F7] text-[#111214]"
                    }`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                </div>

                {/* Philosophy Quote Box */}
                <div
                  className={`mt-6 rounded-xl border-l-2 px-4 py-3 ${
                    cap.id === "strategy"
                      ? "border-emerald-600"
                      : darkMode
                      ? "border-[#3B82F6]"
                      : "border-[#1D4ED8]"
                  } ${darkMode ? "bg-[#0E0F12]" : "bg-[#F9F9F7]"}`}
                >
                  <p
                    className={`text-sm leading-relaxed ${
                      darkMode ? "text-[#D1D5DB]" : "text-[#111214]"
                    }`}
                  >
                    <span className="font-serif text-[1.06em] italic">
                      {cap.philosophyLead}
                    </span>{" "}
                    <span className={darkMode ? "text-[#9CA0A8]" : "text-[#52555A]"}>
                      {cap.philosophyBody}
                    </span>
                  </p>
                </div>

                {/* Core Pillars */}
                <div className="mt-6">
                  <div
                    className={`mb-3 font-mono text-[10.5px] uppercase tracking-[0.14em] ${
                      darkMode ? "text-[#9CA0A8]" : "text-[#52555A]"
                    }`}
                  >
                    CORE PILLARS ({cap.pillars.length})
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {cap.pillars.map((pillar) => (
                      <span
                        key={pillar}
                        className={`rounded-md border px-2.5 py-1.5 font-mono text-[11.5px] transition-colors ${
                          darkMode
                            ? "border-[#24272F] bg-[#0E0F12] text-[#E5E7EB] group-hover:border-[#3B82F6]/30"
                            : "border-[#E4E4E0] bg-[#F9F9F7] text-[#111214] group-hover:border-[#1D4ED8]/30"
                        }`}
                      >
                        {pillar}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Bottom Output */}
                <div
                  className={`mt-6 flex items-center justify-between border-t pt-4 font-mono text-[10.5px] uppercase tracking-[0.12em] ${
                    darkMode
                      ? "border-[#24272F] text-[#9CA0A8]"
                      : "border-[#E4E4E0] text-[#52555A]"
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Terminal className="h-3.5 w-3.5" />
                    {cap.signalOutput}
                  </span>
                  <span className="opacity-0 transition-opacity group-hover:opacity-100">
                    {isFocused ? "RESET LENS" : "ISOLATE"}
                  </span>
                </div>
              </motion.div>
            );
          })}
        </div>

        {/* Creative Interactive Silicon-to-Boardroom Signal Pipeline */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.55 }}
          className={`mt-8 rounded-2xl border p-6 sm:p-8 ${
            darkMode ? "border-[#24272F] bg-[#15171C]" : "border-[#E4E4E0] bg-white"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span
                className={`font-mono text-[10.5px] uppercase tracking-[0.16em] ${
                  darkMode ? "text-[#60A5FA]" : "text-[#1D4ED8]"
                }`}
              >
                HOW AN IDEA SHIPS
              </span>
              <h3
                className={`mt-1 font-display text-lg font-bold tracking-tight sm:text-xl ${
                  darkMode ? "text-[#F3F4F2]" : "text-[#111214]"
                }`}
              >
                From Hardware &amp; Sensors to Business Launch
              </h3>
            </div>
            <span
              className={`font-mono text-[10.5px] uppercase tracking-[0.14em] ${
                darkMode ? "text-[#9CA0A8]" : "text-[#52555A]"
              }`}
            >
              CLICK ANY STEP
            </span>
          </div>

          {/* 4-Stage Interactive Flow */}
          <div className="relative mt-6 grid grid-cols-1 gap-3 md:grid-cols-4">
            {SILICON_TO_BOARDROOM_PIPELINE.map((stage, i) => {
              const isSelected = hoveredStage === stage.id;
              const matchesLens = activeLens === "all" || activeLens === stage.lens;

              return (
                <div key={stage.id} className="relative flex items-stretch">
                  <button
                    type="button"
                    onMouseEnter={() => setHoveredStage(stage.id)}
                    onClick={() => setHoveredStage(stage.id)}
                    className={`relative flex w-full flex-col justify-between rounded-xl border p-4 text-left transition-all duration-200 ${
                      isSelected
                        ? darkMode
                          ? "border-[#3B82F6] bg-[#0E0F12]"
                          : "border-[#1D4ED8] bg-[#F9F9F7]"
                        : darkMode
                        ? "border-[#24272F] bg-[#0E0F12]/50 hover:border-[#3B82F6]/40"
                        : "border-[#E4E4E0] bg-[#F9F9F7]/60 hover:border-[#111214]/30"
                    } ${!matchesLens ? "opacity-45" : "opacity-100"}`}
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span
                          className={`font-mono text-[10px] uppercase tracking-[0.14em] ${
                            stage.lens === "strategy"
                              ? "text-emerald-600"
                              : darkMode
                              ? "text-[#60A5FA]"
                              : "text-[#1D4ED8]"
                          }`}
                        >
                          {stage.step}
                        </span>
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            isSelected
                              ? stage.lens === "strategy"
                                ? "bg-emerald-600"
                                : "bg-[#1D4ED8]"
                              : darkMode
                              ? "bg-[#24272F]"
                              : "bg-[#D1D5DB]"
                          }`}
                        />
                      </div>
                      <div
                        className={`mt-1.5 font-mono text-[9.5px] uppercase tracking-[0.12em] ${
                          darkMode ? "text-[#9CA0A8]" : "text-[#52555A]"
                        }`}
                      >
                        {stage.layer}
                      </div>
                      <div
                        className={`mt-1.5 font-display text-sm font-bold leading-snug ${
                          darkMode ? "text-[#F3F4F2]" : "text-[#111214]"
                        }`}
                      >
                        {stage.title}
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-1">
                      {stage.artifacts.map((art) => (
                        <span
                          key={art}
                          className={`rounded border px-1.5 py-0.5 font-mono text-[9.5px] ${
                            darkMode
                              ? "border-[#24272F] text-[#9CA0A8]"
                              : "border-[#E4E4E0] bg-white text-[#52555A]"
                          }`}
                        >
                          {art}
                        </span>
                      ))}
                    </div>
                  </button>

                  {i < SILICON_TO_BOARDROOM_PIPELINE.length - 1 && (
                    <div className="hidden items-center px-1 md:flex">
                      <ArrowRight
                        className={`h-3.5 w-3.5 shrink-0 ${
                          darkMode ? "text-[#3B82F6]/60" : "text-[#1D4ED8]/50"
                        }`}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Active Stage Detail Readout */}
          {(() => {
            const active =
              SILICON_TO_BOARDROOM_PIPELINE.find((s) => s.id === hoveredStage) ||
              SILICON_TO_BOARDROOM_PIPELINE[0];
            return (
              <motion.div
                key={active.id}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2 }}
                className={`mt-4 flex flex-col justify-between gap-2 rounded-xl border px-4 py-3 sm:flex-row sm:items-center ${
                  darkMode
                    ? "border-[#24272F] bg-[#0E0F12]"
                    : "border-[#E4E4E0] bg-[#F9F9F7]"
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className={`font-mono text-[10.5px] font-semibold uppercase tracking-[0.14em] ${
                      active.lens === "strategy"
                        ? "text-emerald-600"
                        : darkMode
                        ? "text-[#60A5FA]"
                        : "text-[#1D4ED8]"
                    }`}
                  >
                    [{active.step}]
                  </span>
                  <span
                    className={`text-xs sm:text-sm ${
                      darkMode ? "text-[#D1D5DB]" : "text-[#111214]"
                    }`}
                  >
                    {active.description}
                  </span>
                </div>
              </motion.div>
            );
          })()}
        </motion.div>
      </div>
    </section>
  );
}

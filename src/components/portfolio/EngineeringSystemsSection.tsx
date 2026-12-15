"use client";

import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  CheckCircle2,
  FileCode2,
  GitBranch,
  Play,
  RotateCcw,
  Search,
  Sparkles,
  Video,
} from "lucide-react";
import {
  CORTEX_EVENTS,
  DOCSMITH_SIMULATION_STEPS,
  EngineLens,
} from "@/data/portfolioData";

interface EngineeringSystemsSectionProps {
  darkMode: boolean;
  activeLens: EngineLens;
}

function DocSmithInteractiveDemo({ darkMode }: { darkMode: boolean }) {
  const [stepIdx, setStepIdx] = useState(0);
  const [autoPlay, setAutoPlay] = useState(false);

  useEffect(() => {
    if (!autoPlay) return;
    const timer = setInterval(() => {
      setStepIdx((prev) => {
        if (prev >= DOCSMITH_SIMULATION_STEPS.length - 1) {
          setAutoPlay(false);
          return prev;
        }
        return prev + 1;
      });
    }, 1800);
    return () => clearInterval(timer);
  }, [autoPlay]);

  const current = DOCSMITH_SIMULATION_STEPS[stepIdx];

  return (
    <div
      className={`mt-5 overflow-hidden rounded-xl border transition-colors ${
        darkMode
          ? "border-[#24272F] bg-[#0B0C0F] text-[#F3F4F2]"
          : "border-[#E4E4E0] bg-[#F9F9F7] text-[#111214]"
      }`}
    >
      {/* Top Bar */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5 ${
          darkMode ? "border-white/10" : "border-[#E4E4E0]"
        }`}
      >
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-emerald-500" />
          <span
            className={`font-mono text-[10px] uppercase tracking-[0.14em] ${
              darkMode ? "text-[#9CA0A8]" : "text-[#52555A]"
            }`}
          >
            DOCSMITH LIVE WORKFLOW
          </span>
        </div>

        <button
          type="button"
          onClick={() => {
            setStepIdx(0);
            setAutoPlay(true);
          }}
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider transition-colors ${
            darkMode
              ? "border-white/15 bg-white/5 text-white hover:border-[#3B82F6] hover:bg-[#3B82F6]/20"
              : "border-[#E4E4E0] bg-white text-[#111214] hover:border-[#1D4ED8] hover:text-[#1D4ED8]"
          }`}
        >
          {autoPlay ? (
            <>
              <RotateCcw className="h-3 w-3 animate-spin" />
              Running...
            </>
          ) : (
            <>
              <Play className="h-3 w-3" />
              Replay Flow
            </>
          )}
        </button>
      </div>

      {/* Step Selector Pills */}
      <div
        className={`grid grid-cols-2 gap-1.5 border-b p-2.5 sm:grid-cols-4 ${
          darkMode ? "border-white/10" : "border-[#E4E4E0]"
        }`}
      >
        {DOCSMITH_SIMULATION_STEPS.map((step, i) => {
          const active = i === stepIdx;
          return (
            <button
              key={step.id}
              type="button"
              onClick={() => {
                setAutoPlay(false);
                setStepIdx(i);
              }}
              className={`rounded-lg border px-2.5 py-1.5 text-left font-mono text-[10px] transition-all ${
                active
                  ? "border-[#1D4ED8] bg-[#1D4ED8] text-white"
                  : darkMode
                  ? "border-transparent bg-white/5 text-[#9CA0A8] hover:bg-white/10 hover:text-white"
                  : "border-[#E4E4E0] bg-white text-[#52555A] hover:border-[#111214]/30 hover:text-[#111214]"
              }`}
            >
              {step.label}
            </button>
          );
        })}
      </div>

      {/* Live Diff + Doc Output Split */}
      <AnimatePresence mode="wait">
        <motion.div
          key={current.id}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.2 }}
          className="space-y-3 p-4"
        >
          <div className="flex items-center justify-between">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider ${
                darkMode
                  ? "bg-emerald-500/15 text-emerald-400"
                  : "bg-emerald-600/10 text-emerald-700"
              }`}
            >
              <CheckCircle2 className="h-3 w-3" />
              {current.status}
            </span>
            <span
              className={`font-mono text-[10px] ${
                darkMode ? "text-[#9CA0A8]" : "text-[#52555A]"
              }`}
            >
              STEP 0{stepIdx + 1} / 04
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div
              className={`rounded-lg border p-3 ${
                darkMode
                  ? "border-white/10 bg-black/40"
                  : "border-[#E4E4E0] bg-white"
              }`}
            >
              <div
                className={`mb-1.5 flex items-center gap-1.5 font-mono text-[9.5px] font-semibold uppercase tracking-wider ${
                  darkMode ? "text-[#60A5FA]" : "text-[#1D4ED8]"
                }`}
              >
                <FileCode2 className="h-3 w-3" />
                Code Signal
              </div>
              <pre
                className={`overflow-x-auto whitespace-pre-wrap font-mono text-[11px] leading-relaxed ${
                  darkMode ? "text-[#E5E7EB]" : "text-[#111214]"
                }`}
              >
                {current.codeDiff}
              </pre>
            </div>

            <div
              className={`rounded-lg border p-3 ${
                darkMode
                  ? "border-white/10 bg-black/40"
                  : "border-[#E4E4E0] bg-white"
              }`}
            >
              <div
                className={`mb-1.5 flex items-center gap-1.5 font-mono text-[9.5px] font-semibold uppercase tracking-wider ${
                  darkMode ? "text-emerald-400" : "text-emerald-700"
                }`}
              >
                <Sparkles className="h-3 w-3" />
                Doc Sync Output
              </div>
              <pre
                className={`overflow-x-auto whitespace-pre-wrap font-mono text-[11px] leading-relaxed ${
                  darkMode ? "text-[#D1D5DB]" : "text-[#374151]"
                }`}
              >
                {current.docUpdate}
              </pre>
            </div>
          </div>

          <p
            className={`text-xs leading-relaxed ${
              darkMode ? "text-[#9CA0A8]" : "text-[#52555A]"
            }`}
          >
            {current.explanation}
          </p>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

function ProjectCortexInteractiveDemo({ darkMode }: { darkMode: boolean }) {
  const [selectedEventId, setSelectedEventId] = useState(CORTEX_EVENTS[0].id);
  const activeEvent =
    CORTEX_EVENTS.find((ev) => ev.id === selectedEventId) || CORTEX_EVENTS[0];

  const waveformBars = [
    24, 42, 68, 35, 80, 54, 28, 72, 90, 48, 36, 65, 84, 40, 26, 62, 76, 44, 58,
    88, 38, 52, 70, 32,
  ];

  return (
    <div
      className={`mt-5 overflow-hidden rounded-xl border transition-colors ${
        darkMode
          ? "border-[#24272F] bg-[#0B0C0F] text-[#F3F4F2]"
          : "border-[#E4E4E0] bg-[#F9F9F7] text-[#111214]"
      }`}
    >
      {/* Top Search Bar Simulation */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5 ${
          darkMode ? "border-white/10" : "border-[#E4E4E0]"
        }`}
      >
        <div className="flex items-center gap-2">
          <Search
            className={`h-3.5 w-3.5 ${
              darkMode ? "text-[#60A5FA]" : "text-[#1D4ED8]"
            }`}
          />
          <span
            className={`font-mono text-[11px] ${
              darkMode ? "text-[#E5E7EB]" : "text-[#111214]"
            }`}
          >
            &ldquo;Find defects &amp; QA sign-off in 2h shift video&rdquo;
          </span>
        </div>
        <span
          className={`rounded-full px-2.5 py-0.5 font-mono text-[9.5px] font-semibold uppercase tracking-wider ${
            darkMode
              ? "bg-[#3B82F6]/20 text-[#60A5FA]"
              : "bg-[#1D4ED8]/10 text-[#1D4ED8]"
          }`}
        >
          3 EVENTS INDEXED
        </span>
      </div>

      {/* Animated Audio/Video Scrubber */}
      <div className="p-4">
        <div
          className={`relative rounded-lg border p-3.5 ${
            darkMode
              ? "border-white/10 bg-black/40"
              : "border-[#E4E4E0] bg-white"
          }`}
        >
          {/* Waveform Bars */}
          <div className="flex h-12 items-end justify-between gap-1">
            {waveformBars.map((height, idx) => {
              const pct = (idx / (waveformBars.length - 1)) * 100;
              const isNearActive = Math.abs(pct - activeEvent.positionPct) < 12;
              return (
                <motion.div
                  key={idx}
                  animate={{
                    height: isNearActive
                      ? `${Math.min(100, height + 12)}%`
                      : `${height}%`,
                  }}
                  transition={{ duration: 0.3 }}
                  className={`w-full rounded-sm transition-colors ${
                    isNearActive
                      ? darkMode
                        ? "bg-[#3B82F6]"
                        : "bg-[#1D4ED8]"
                      : darkMode
                      ? "bg-white/20"
                      : "bg-[#D8D8D2]"
                  }`}
                />
              );
            })}
          </div>

          {/* Interactive Timeline Pins */}
          <div
            className={`relative mt-3 h-6 border-t pt-2 ${
              darkMode ? "border-white/10" : "border-[#E4E4E0]"
            }`}
          >
            {CORTEX_EVENTS.map((ev) => {
              const isSelected = ev.id === activeEvent.id;
              return (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => setSelectedEventId(ev.id)}
                  style={{ left: `${ev.positionPct}%` }}
                  className={`-translate-x-1/2 absolute top-1.5 inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[9.5px] font-semibold transition-all ${
                    isSelected
                      ? darkMode
                        ? "z-10 scale-105 bg-[#3B82F6] text-white shadow"
                        : "z-10 scale-105 bg-[#1D4ED8] text-white shadow"
                      : darkMode
                      ? "bg-white/10 text-[#9CA0A8] hover:bg-white/20 hover:text-white"
                      : "border border-[#E4E4E0] bg-[#F9F9F7] text-[#52555A] hover:text-[#111214]"
                  }`}
                >
                  {ev.timestamp}
                </button>
              );
            })}
          </div>
        </div>

        {/* Event Buttons for Quick Mobile Tap */}
        <div className="mt-3 flex flex-wrap gap-1.5">
          {CORTEX_EVENTS.map((ev) => {
            const isSelected = ev.id === activeEvent.id;
            return (
              <button
                key={ev.id}
                type="button"
                onClick={() => setSelectedEventId(ev.id)}
                className={`rounded-lg border px-2.5 py-1 font-mono text-[10px] transition-colors ${
                  isSelected
                    ? darkMode
                      ? "border-[#3B82F6] bg-[#3B82F6]/15 text-white"
                      : "border-[#1D4ED8] bg-[#1D4ED8] text-white"
                    : darkMode
                    ? "border-white/10 bg-white/5 text-[#9CA0A8] hover:text-white"
                    : "border-[#E4E4E0] bg-white text-[#52555A] hover:text-[#111214]"
                }`}
              >
                {ev.timestamp} · {ev.tag}
              </button>
            );
          })}
        </div>

        {/* Selected Moment Output */}
        <AnimatePresence mode="wait">
          <motion.div
            key={activeEvent.id}
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18 }}
            className={`mt-3 rounded-lg border p-3.5 ${
              darkMode
                ? "border-white/10 bg-black/40"
                : "border-[#E4E4E0] bg-white"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span
                className={`font-mono text-[10px] font-semibold uppercase tracking-wider ${
                  darkMode ? "text-emerald-400" : "text-emerald-700"
                }`}
              >
                JUMPED TO {activeEvent.timestamp} · {activeEvent.tag}
              </span>
              <span
                className={`font-mono text-[10px] ${
                  darkMode ? "text-[#9CA0A8]" : "text-[#52555A]"
                }`}
              >
                MATCH {activeEvent.confidence}
              </span>
            </div>
            <div
              className={`mt-1.5 text-sm font-semibold ${
                darkMode ? "text-white" : "text-[#111214]"
              }`}
            >
              {activeEvent.title}
            </div>
            <p
              className={`mt-1 font-mono text-[11px] leading-relaxed ${
                darkMode ? "text-[#9CA0A8]" : "text-[#52555A]"
              }`}
            >
              {activeEvent.transcriptSnippet}
            </p>
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}

export default function EngineeringSystemsSection({
  darkMode,
  activeLens,
}: EngineeringSystemsSectionProps) {
  const dimmed = activeLens === "strategy";

  return (
    <section
      id="engineering"
      className={`border-t py-16 transition-opacity duration-200 sm:py-24 ${
        darkMode ? "border-[#24272F]" : "border-[#E4E4E0]"
      } ${dimmed ? "opacity-60" : "opacity-100"}`}
    >
      <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <div
              className={`font-mono text-[11px] uppercase tracking-[0.18em] ${
                darkMode ? "text-[#60A5FA]" : "text-[#1D4ED8]"
              }`}
            >
              04 / FEATURED ENGINEERING BUILDS
            </div>
            <h2
              className={`mt-2.5 font-display text-3xl font-bold tracking-[-0.03em] sm:text-4xl ${
                darkMode ? "text-[#F3F4F2]" : "text-[#111214]"
              }`}
            >
              Interactive{" "}
              <span className="font-serif font-normal italic">
                AI System Demos
              </span>
            </h2>
          </div>
          <p
            className={`max-w-md text-sm ${
              darkMode ? "text-[#9CA0A8]" : "text-[#52555A]"
            }`}
          >
            Click through how each system works in real life—watch DocSmith sync
            code changes to docs, or scrub Project Cortex&apos;s searchable video
            timeline.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Card 1: DocSmith */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.5 }}
            className={`flex flex-col justify-between rounded-2xl border p-6 sm:p-7 ${
              darkMode
                ? "border-[#24272F] bg-[#15171C]"
                : "border-[#E4E4E0] bg-white"
            }`}
          >
            <div>
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div
                    className={`font-mono text-[10.5px] uppercase tracking-[0.16em] ${
                      darkMode ? "text-[#60A5FA]" : "text-[#1D4ED8]"
                    }`}
                  >
                    SYS-01 · CODE-TO-DOCS AUTOMATION
                  </div>
                  <h3
                    className={`mt-2 font-display text-xl font-bold tracking-tight sm:text-2xl ${
                      darkMode ? "text-[#F3F4F2]" : "text-[#111214]"
                    }`}
                  >
                    DocSmith — Autonomous Code Governance Agent
                  </h3>
                </div>
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
                    darkMode
                      ? "border-[#24272F] bg-[#0E0F12] text-[#60A5FA]"
                      : "border-[#E4E4E0] bg-[#F9F9F7] text-[#1D4ED8]"
                  }`}
                >
                  <GitBranch className="h-5 w-5" />
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-1.5">
                {["Python", "LangChain", "Vector Search"].map((tech) => (
                  <span
                    key={tech}
                    className={`rounded-md border px-2.5 py-1 font-mono text-[11px] font-medium ${
                      darkMode
                        ? "border-[#24272F] bg-[#0E0F12] text-[#E5E7EB]"
                        : "border-[#E4E4E0] bg-[#F9F9F7] text-[#111214]"
                    }`}
                  >
                    {tech}
                  </span>
                ))}
              </div>

              <p
                className={`mt-4 text-sm leading-relaxed ${
                  darkMode ? "text-[#9CA0A8]" : "text-[#52555A]"
                }`}
              >
                Automatically checks code commits against project docs, catches
                outdated documentation before merge, and double-checks its own
                edit before opening a clean PR patch.
              </p>
            </div>

            <DocSmithInteractiveDemo darkMode={darkMode} />
          </motion.div>

          {/* Card 2: Project Cortex */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.5, delay: 0.1 }}
            className={`flex flex-col justify-between rounded-2xl border p-6 sm:p-7 ${
              darkMode
                ? "border-[#24272F] bg-[#15171C]"
                : "border-[#E4E4E0] bg-white"
            }`}
          >
            <div>
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div
                    className={`font-mono text-[10.5px] uppercase tracking-[0.16em] ${
                      darkMode ? "text-[#60A5FA]" : "text-[#1D4ED8]"
                    }`}
                  >
                    SYS-02 · SEARCHABLE VIDEO INTELLIGENCE
                  </div>
                  <h3
                    className={`mt-2 font-display text-xl font-bold tracking-tight sm:text-2xl ${
                      darkMode ? "text-[#F3F4F2]" : "text-[#111214]"
                    }`}
                  >
                    Project Cortex — Multimodal Video Intelligence
                  </h3>
                </div>
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
                    darkMode
                      ? "border-[#24272F] bg-[#0E0F12] text-[#60A5FA]"
                      : "border-[#E4E4E0] bg-[#F9F9F7] text-[#1D4ED8]"
                  }`}
                >
                  <Video className="h-5 w-5" />
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-1.5">
                {["FastAPI", "Celery", "Redis", "Whisper"].map((tech) => (
                  <span
                    key={tech}
                    className={`rounded-md border px-2.5 py-1 font-mono text-[11px] font-medium ${
                      darkMode
                        ? "border-[#24272F] bg-[#0E0F12] text-[#E5E7EB]"
                        : "border-[#E4E4E0] bg-[#F9F9F7] text-[#111214]"
                    }`}
                  >
                    {tech}
                  </span>
                ))}
              </div>

              <p
                className={`mt-4 text-sm leading-relaxed ${
                  darkMode ? "text-[#9CA0A8]" : "text-[#52555A]"
                }`}
              >
                Processes long videos asynchronously in background queues so the
                app stays fast—then lets users search and jump straight to any
                spoken line or visual moment.
              </p>
            </div>

            <ProjectCortexInteractiveDemo darkMode={darkMode} />
          </motion.div>
        </div>
      </div>
    </section>
  );
}

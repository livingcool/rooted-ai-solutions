"use client";

import React, { useRef, useState } from "react";
import { motion, useScroll, useTransform, AnimatePresence } from "framer-motion";
import { ChevronDown, MapPin, Milestone } from "lucide-react";
import { EngineLens, JOURNEY_MILESTONES } from "@/data/portfolioData";

interface JourneyTimelineProps {
  darkMode: boolean;
  activeLens: EngineLens;
}

export default function JourneyTimeline({
  darkMode,
  activeLens,
}: JourneyTimelineProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [expandedId, setExpandedId] = useState<string>("rootedai");

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start 80%", "end 60%"],
  });

  const spineHeight = useTransform(scrollYProgress, [0, 1], ["0%", "100%"]);

  return (
    <section
      id="ventures"
      className={`border-t py-16 sm:py-24 ${
        darkMode ? "border-[#24272F]" : "border-[#E4E4E0]"
      }`}
    >
      <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
          {/* Left Sticky Editorial Intro (4 cols) */}
          <div className="lg:col-span-4">
            <div className="lg:sticky lg:top-24">
              <div
                className={`font-mono text-[11px] uppercase tracking-[0.18em] ${
                  darkMode ? "text-[#60A5FA]" : "text-[#1D4ED8]"
                }`}
              >
                02 / FOUNDER &amp; INDUSTRY JOURNEY
              </div>
              <h2
                className={`mt-2.5 font-display text-3xl font-bold tracking-[-0.03em] sm:text-4xl ${
                  darkMode ? "text-[#F3F4F2]" : "text-[#111214]"
                }`}
              >
                Built Across{" "}
                <span className="font-serif font-normal italic">
                  Startups, EV Labs &amp; Operations
                </span>
              </h2>
              <p
                className={`mt-4 text-sm leading-relaxed sm:text-base ${
                  darkMode ? "text-[#9CA0A8]" : "text-[#52555A]"
                }`}
              >
                2.5+ years across startups and engineering teams—from EV battery
                and motor validation to launching ventures and leading AI product
                delivery at RootedAI.
              </p>

              <div
                className={`mt-6 rounded-xl border p-4 font-mono text-xs ${
                  darkMode
                    ? "border-[#24272F] bg-[#15171C] text-[#9CA0A8]"
                    : "border-[#E4E4E0] bg-white text-[#52555A]"
                }`}
              >
                <div className="flex items-center gap-2">
                  <Milestone className="h-4 w-4 text-[#1D4ED8]" />
                  <span
                    className={`uppercase tracking-[0.12em] ${
                      darkMode ? "text-[#F3F4F2]" : "text-[#111214]"
                    }`}
                  >
                    CORE LESSON
                  </span>
                </div>
                <p className="mt-2 font-sans text-xs leading-relaxed">
                  Validate customer demand and practical operations early—before
                  over-building technology.
                </p>
              </div>
            </div>
          </div>

          {/* Right Scroll-Linked Vertical Timeline (8 cols) */}
          <div ref={containerRef} className="relative pl-6 sm:pl-10 lg:col-span-8">
            {/* Background Track */}
            <div
              className={`absolute bottom-4 left-2 top-4 w-[1px] sm:left-3 ${
                darkMode ? "bg-[#24272F]" : "bg-[#E4E4E0]"
              }`}
            />
            {/* Animated Scroll-Drawn Spine */}
            <motion.div
              style={{ height: spineHeight }}
              className={`absolute left-2 top-4 w-[2px] origin-top sm:left-3 ${
                darkMode ? "bg-[#3B82F6]" : "bg-[#1D4ED8]"
              }`}
            />

            <div className="space-y-6">
              {JOURNEY_MILESTONES.map((item, idx) => {
                const isExpanded = expandedId === item.id;
                const lensDimmed =
                  activeLens !== "all" &&
                  item.lens !== "all" &&
                  item.lens !== activeLens;

                return (
                  <motion.div
                    key={item.id}
                    initial={{ opacity: 0, x: 16 }}
                    whileInView={{ opacity: 1, x: 0 }}
                    viewport={{ once: true, amount: 0.25 }}
                    transition={{ duration: 0.5, delay: idx * 0.08 }}
                    className={`relative transition-opacity duration-200 ${
                      lensDimmed ? "opacity-50" : "opacity-100"
                    }`}
                  >
                    {/* Timeline Node Dot */}
                    <span
                      className={`absolute -left-[22px] top-6 flex h-4 w-4 items-center justify-center rounded-full border sm:-left-[34px] ${
                        idx === 0
                          ? darkMode
                            ? "border-[#3B82F6] bg-[#0E0F12]"
                            : "border-[#1D4ED8] bg-white"
                          : darkMode
                          ? "border-[#24272F] bg-[#15171C]"
                          : "border-[#E4E4E0] bg-white"
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          idx === 0
                            ? "bg-emerald-600"
                            : darkMode
                            ? "bg-[#3B82F6]"
                            : "bg-[#1D4ED8]"
                        }`}
                      />
                    </span>

                    {/* Card */}
                    <div
                      className={`rounded-2xl border p-5 transition-colors sm:p-6 ${
                        isExpanded
                          ? darkMode
                            ? "border-[#3B82F6]/60 bg-[#15171C]"
                            : "border-[#1D4ED8]/50 bg-white"
                          : darkMode
                          ? "border-[#24272F] bg-[#15171C] hover:border-[#3B82F6]/30"
                          : "border-[#E4E4E0] bg-white hover:border-[#111214]/30"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedId(isExpanded ? "" : item.id)
                        }
                        className="w-full text-left focus:outline-none"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span
                            className={`font-mono text-[11px] font-medium uppercase tracking-[0.14em] ${
                              darkMode ? "text-[#60A5FA]" : "text-[#1D4ED8]"
                            }`}
                          >
                            {item.period}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 font-mono text-[10.5px] uppercase tracking-[0.1em] ${
                              darkMode ? "text-[#9CA0A8]" : "text-[#52555A]"
                            }`}
                          >
                            <MapPin className="h-3 w-3" />
                            {item.location}
                          </span>
                        </div>

                        <div className="mt-2 flex items-start justify-between gap-4">
                          <div>
                            <h3
                              className={`font-display text-xl font-bold tracking-tight sm:text-2xl ${
                                darkMode ? "text-[#F3F4F2]" : "text-[#111214]"
                              }`}
                            >
                              {item.organization} —{" "}
                              <span className="font-serif font-normal italic">
                                {item.role}
                              </span>
                            </h3>
                            <p
                              className={`mt-1.5 text-xs font-medium uppercase tracking-[0.08em] ${
                                darkMode ? "text-[#9CA0A8]" : "text-[#52555A]"
                              }`}
                            >
                              {item.headline}
                            </p>
                          </div>

                          <motion.span
                            animate={{ rotate: isExpanded ? 180 : 0 }}
                            transition={{ duration: 0.2 }}
                            className={`mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border ${
                              darkMode
                                ? "border-[#24272F] text-[#9CA0A8]"
                                : "border-[#E4E4E0] text-[#52555A]"
                            }`}
                          >
                            <ChevronDown className="h-4 w-4" />
                          </motion.span>
                        </div>

                        <p
                          className={`mt-3 text-sm leading-relaxed ${
                            darkMode ? "text-[#D1D5DB]" : "text-[#374151]"
                          }`}
                        >
                          {item.summary}
                        </p>
                      </button>

                      <AnimatePresence initial={false}>
                        {isExpanded && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: "auto", opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                            className="overflow-hidden"
                          >
                            <div
                              className={`mt-5 space-y-3 border-t pt-4 ${
                                darkMode ? "border-[#24272F]" : "border-[#E4E4E0]"
                              }`}
                            >
                              <div
                                className={`font-mono text-[10.5px] uppercase tracking-[0.14em] ${
                                  darkMode ? "text-[#9CA0A8]" : "text-[#52555A]"
                                }`}
                              >
                                KEY EXECUTION &amp; OUTCOMES
                              </div>
                              <ul className="space-y-2">
                                {item.highlights.map((hl) => (
                                  <li
                                    key={hl}
                                    className={`flex items-start gap-2.5 text-sm leading-relaxed ${
                                      darkMode ? "text-[#9CA0A8]" : "text-[#52555A]"
                                    }`}
                                  >
                                    <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-[#1D4ED8]" />
                                    <span>{hl}</span>
                                  </li>
                                ))}
                              </ul>
                              <div
                                className={`rounded-lg border px-3.5 py-2.5 font-mono text-[11px] ${
                                  darkMode
                                    ? "border-[#24272F] bg-[#0E0F12] text-[#D1D5DB]"
                                    : "border-[#E4E4E0] bg-[#F9F9F7] text-[#111214]"
                                }`}
                              >
                                <span className="text-emerald-600">TAKEAWAY · </span>
                                {item.lessonOrImpact}
                              </div>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

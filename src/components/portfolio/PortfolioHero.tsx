"use client";

import React, { useState, useRef } from "react";
import { motion, useMotionValue, useSpring, useTransform } from "framer-motion";
import { ArrowDownRight, ArrowUpRight, Cpu, Layers, MapPin, ShieldCheck } from "lucide-react";
import {
  EngineLens,
  HERO_PROOF_STATS,
  PORTFOLIO_ASSETS,
  PORTFOLIO_PROFILE,
} from "@/data/portfolioData";

interface PortfolioHeroProps {
  darkMode: boolean;
  activeLens: EngineLens;
  onSelectLens: (lens: EngineLens) => void;
}

export default function PortfolioHero({
  darkMode,
  activeLens,
  onSelectLens,
}: PortfolioHeroProps) {
  const frameRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState({ x: 420, y: 540 });
  const [imgError, setImgError] = useState(false);

  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const rotateX = useSpring(useTransform(mouseY, [-0.5, 0.5], [4, -4]), {
    stiffness: 220,
    damping: 26,
  });
  const rotateY = useSpring(useTransform(mouseX, [-0.5, 0.5], [-4, 4]), {
    stiffness: 220,
    damping: 26,
  });

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!frameRef.current) return;
    const rect = frameRef.current.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / rect.width;
    const relY = (e.clientY - rect.top) / rect.height;
    mouseX.set(relX - 0.5);
    mouseY.set(relY - 0.5);
    setCoords({
      x: Math.round(relX * 1000),
      y: Math.round(relY * 1250),
    });
  };

  const handleMouseLeave = () => {
    mouseX.set(0);
    mouseY.set(0);
  };

  const scrollTo = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const showRealPortrait = Boolean(PORTFOLIO_ASSETS.portraitImage) && !imgError;

  return (
    <section
      id="about"
      className="relative overflow-hidden pb-16 pt-10 sm:pb-24 sm:pt-16 lg:pt-20"
    >
      <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
        {/* Top Metadata Strip */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className={`mb-8 flex flex-wrap items-center justify-between gap-3 border-b pb-4 font-mono text-[11px] uppercase tracking-[0.16em] ${
            darkMode ? "border-[#24272F] text-[#9CA0A8]" : "border-[#E4E4E0] text-[#52555A]"
          }`}
        >
          <span>PORTFOLIO · {PORTFOLIO_PROFILE.fullName.toUpperCase()}</span>
          <span className="inline-flex items-center gap-2">
            <MapPin className="h-3.5 w-3.5" />
            {PORTFOLIO_PROFILE.shortLocation.toUpperCase()}
          </span>
        </motion.div>

        {/* Split Editorial Grid (60% / 40%) */}
        <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-12 lg:gap-12">
          {/* Left Column (60% -> 7 cols) */}
          <div className="lg:col-span-7">
            {/* Status Badge */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.05 }}
              className={`inline-flex items-center gap-2.5 rounded-full border px-3.5 py-1.5 ${
                darkMode
                  ? "border-[#24272F] bg-[#15171C] text-[#D1D5DB]"
                  : "border-[#E4E4E0] bg-white text-[#111214]"
              }`}
            >
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-600" />
              </span>
              <span className="font-mono text-[10.5px] font-medium uppercase tracking-[0.14em]">
                {PORTFOLIO_PROFILE.statusBadge}
              </span>
            </motion.div>

            {/* Kinetic Editorial Headline */}
            <motion.h1
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
              className={`mt-7 font-display text-[2.6rem] font-bold leading-[1.03] tracking-[-0.035em] sm:text-[3.5rem] lg:text-[4.15rem] ${
                darkMode ? "text-[#F3F4F2]" : "text-[#111214]"
              }`}
            >
              {PORTFOLIO_PROFILE.heroHeadlinePrefix}{" "}
              <span className="relative inline-block">
                <span
                  className={`font-serif text-[1.08em] font-normal italic ${
                    darkMode ? "text-[#60A5FA]" : "text-[#1D4ED8]"
                  }`}
                >
                  {PORTFOLIO_PROFILE.heroHeadlineAccentOne}
                </span>
                <motion.span
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: 0.7, delay: 0.5, ease: [0.22, 1, 0.36, 1] }}
                  className={`absolute -bottom-0.5 left-0 right-0 h-[2px] origin-left ${
                    darkMode ? "bg-[#3B82F6]/70" : "bg-[#1D4ED8]/60"
                  }`}
                />
              </span>{" "}
              {PORTFOLIO_PROFILE.heroHeadlineMiddle}{" "}
              <span className="font-serif text-[1.08em] font-normal italic">
                {PORTFOLIO_PROFILE.heroHeadlineAccentTwo}
              </span>
            </motion.h1>

            {/* Subheadline */}
            <motion.p
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.22 }}
              className={`mt-6 max-w-2xl text-base leading-[1.7] sm:text-[1.1rem] ${
                darkMode ? "text-[#9CA0A8]" : "text-[#52555A]"
              }`}
            >
              {PORTFOLIO_PROFILE.heroSubheadline}
            </motion.p>

            {/* Primary & Secondary CTAs + Quick Lens Hint */}
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.3 }}
              className="mt-8 flex flex-wrap items-center gap-3.5"
            >
              <button
                type="button"
                onClick={() => scrollTo("case-studies")}
                className={`group inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-semibold tracking-tight transition-all duration-200 ${
                  darkMode
                    ? "bg-[#3B82F6] text-white hover:bg-[#2563EB]"
                    : "bg-[#1D4ED8] text-white hover:bg-[#1E40AF]"
                }`}
              >
                Explore Case Studies
                <ArrowDownRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:translate-y-0.5" />
              </button>

              <button
                type="button"
                onClick={() => scrollTo("contact")}
                className={`group inline-flex items-center gap-2 rounded-full border px-6 py-3 text-sm font-semibold tracking-tight transition-all duration-200 ${
                  darkMode
                    ? "border-[#24272F] bg-[#15171C] text-[#F3F4F2] hover:border-[#F3F4F2]"
                    : "border-[#E4E4E0] bg-white text-[#111214] hover:border-[#111214]"
                }`}
              >
                Let&apos;s Connect
                <ArrowUpRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </button>
            </motion.div>

            {/* Quick Proof Bar (3 crisp monospace stat blocks) */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.38 }}
              className="mt-10 grid grid-cols-1 gap-3 sm:grid-cols-3"
            >
              {HERO_PROOF_STATS.map((stat, idx) => {
                const isLensMatch = activeLens === "all" || activeLens === stat.lens;
                return (
                  <motion.button
                    key={stat.id}
                    type="button"
                    onClick={() => {
                      onSelectLens(stat.lens);
                      scrollTo("capabilities");
                    }}
                    whileHover={{ y: -2 }}
                    transition={{ duration: 0.18 }}
                    className={`group relative overflow-hidden rounded-xl border p-4 text-left transition-all ${
                      darkMode
                        ? "border-[#24272F] bg-[#15171C] hover:border-[#3B82F6]/60"
                        : "border-[#E4E4E0] bg-white hover:border-[#1D4ED8]/60"
                    } ${!isLensMatch ? "opacity-55" : "opacity-100"}`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`font-mono text-[10px] uppercase tracking-[0.14em] ${
                          darkMode ? "text-[#9CA0A8]" : "text-[#52555A]"
                        }`}
                      >
                        0{idx + 1} / {stat.lens === "strategy" ? "STRATEGY" : "AI SYS"}
                      </span>
                      <span
                        className={`h-1.5 w-1.5 rounded-full transition-colors ${
                          stat.lens === "strategy"
                            ? "bg-emerald-600"
                            : darkMode
                            ? "bg-[#3B82F6]"
                            : "bg-[#1D4ED8]"
                        }`}
                      />
                    </div>
                    <div
                      className={`mt-2 font-mono text-xl font-bold tracking-tight sm:text-2xl ${
                        darkMode ? "text-[#F3F4F2]" : "text-[#111214]"
                      }`}
                    >
                      {stat.value}
                    </div>
                    <div
                      className={`mt-1 text-xs font-medium ${
                        darkMode ? "text-[#9CA0A8]" : "text-[#52555A]"
                      }`}
                    >
                      {stat.label}
                    </div>
                  </motion.button>
                );
              })}
            </motion.div>
          </div>

          {/* Right Column (40% -> 5 cols): Editorial Portrait Calibration Frame */}
          <motion.div
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.7, delay: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-5"
          >
            <div
              ref={frameRef}
              onMouseMove={handleMouseMove}
              onMouseLeave={handleMouseLeave}
              style={{ perspective: 900 }}
              className="relative mx-auto max-w-[420px] lg:ml-auto lg:mr-0"
            >
              <motion.div
                style={{ rotateX, rotateY }}
                className={`relative aspect-[4/5] w-full overflow-hidden rounded-2xl border p-3 transition-colors ${
                  darkMode
                    ? "border-[#24272F] bg-[#15171C]"
                    : "border-[#E4E4E0] bg-white"
                }`}
              >
                {/* Technical Corner Brackets */}
                <span className="pointer-events-none absolute left-2 top-2 z-20 h-3 w-3 border-l-2 border-t-2 border-[#1D4ED8]" />
                <span className="pointer-events-none absolute right-2 top-2 z-20 h-3 w-3 border-r-2 border-t-2 border-[#1D4ED8]" />
                <span className="pointer-events-none absolute bottom-2 left-2 z-20 h-3 w-3 border-b-2 border-l-2 border-[#1D4ED8]" />
                <span className="pointer-events-none absolute bottom-2 right-2 z-20 h-3 w-3 border-b-2 border-r-2 border-[#1D4ED8]" />

                {/* Inner Aspect 4:5 Viewport */}
                <div
                  className={`relative h-full w-full overflow-hidden rounded-xl border ${
                    darkMode
                      ? "border-[#24272F] bg-[#0E0F12]"
                      : "border-[#E4E4E0] bg-[#F4F4F0]"
                  }`}
                >
                  {showRealPortrait ? (
                    <div className="group/photo relative h-full w-full">
                      <img
                        src={PORTFOLIO_ASSETS.portraitImage}
                        alt={PORTFOLIO_ASSETS.portraitAlt}
                        onError={() => setImgError(true)}
                        className="h-full w-full object-cover object-top transition-all duration-500 group-hover/photo:scale-[1.02]"
                      />
                      <div
                        className={`absolute inset-x-3 bottom-3 flex items-center justify-between rounded-lg border px-3 py-2 backdrop-blur-md transition-colors ${
                          darkMode
                            ? "border-[#24272F]/80 bg-[#0E0F12]/80 text-[#F3F4F2]"
                            : "border-[#E4E4E0]/90 bg-white/85 text-[#111214]"
                        }`}
                      >
                        <div>
                          <div className="font-display text-xs font-bold leading-none">
                            {PORTFOLIO_PROFILE.fullName}
                          </div>
                          <div
                            className={`mt-1 font-mono text-[9.5px] uppercase tracking-[0.12em] ${
                              darkMode ? "text-[#9CA0A8]" : "text-[#52555A]"
                            }`}
                          >
                            RootedAI · Strategy &amp; Edge AI
                          </div>
                        </div>
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600/10 px-2 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider text-emerald-600">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
                          ACTIVE
                        </span>
                      </div>
                    </div>
                  ) : (
                    /* Studio Editorial Calibration Portrait Frame (IMAGE_PLACEHOLDER_1) */
                    <div className="relative flex h-full w-full flex-col justify-between p-5">
                      {/* Precision Coordinate Grid Background */}
                      <div
                        className="pointer-events-none absolute inset-0 opacity-60"
                        style={{
                          backgroundImage: darkMode
                            ? "linear-gradient(to right, #1D2028 1px, transparent 1px), linear-gradient(to bottom, #1D2028 1px, transparent 1px)"
                            : "linear-gradient(to right, #E4E4E0 1px, transparent 1px), linear-gradient(to bottom, #E4E4E0 1px, transparent 1px)",
                          backgroundSize: "28px 28px",
                        }}
                      />

                      {/* Animated Optical Scan Hairline */}
                      <motion.div
                        animate={{ y: ["0%", "420%", "0%"] }}
                        transition={{ duration: 9, repeat: Infinity, ease: "easeInOut" }}
                        className={`pointer-events-none absolute inset-x-0 top-0 h-[1px] ${
                          darkMode ? "bg-[#3B82F6]/35" : "bg-[#1D4ED8]/30"
                        }`}
                      />

                      {/* Top Frame Readout */}
                      <div className="relative z-10 flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.14em]">
                        <span className={darkMode ? "text-[#9CA0A8]" : "text-[#52555A]"}>
                          FIG. 01 · EXECUTIVE PROFILE
                        </span>
                        <span
                          className={`rounded border px-2 py-0.5 ${
                            darkMode
                              ? "border-[#24272F] bg-[#15171C] text-[#60A5FA]"
                              : "border-[#E4E4E0] bg-white text-[#1D4ED8]"
                          }`}
                        >
                          4:5 CALIBRATED
                        </span>
                      </div>

                      {/* Center Architectural Monogram & Dual-Engine Rings */}
                      <div className="relative z-10 my-auto flex flex-col items-center justify-center py-6">
                        <div className="relative flex h-44 w-44 items-center justify-center">
                          {/* Outer Rotating Calibration Ring */}
                          <motion.div
                            animate={{ rotate: 360 }}
                            transition={{ duration: 48, repeat: Infinity, ease: "linear" }}
                            className={`absolute inset-0 rounded-full border border-dashed ${
                              darkMode ? "border-[#3B82F6]/35" : "border-[#1D4ED8]/30"
                            }`}
                          />
                          {/* Inner Counter-Rotating Ring */}
                          <motion.div
                            animate={{ rotate: -360 }}
                            transition={{ duration: 32, repeat: Infinity, ease: "linear" }}
                            className={`absolute inset-4 rounded-full border ${
                              darkMode ? "border-[#24272F]" : "border-[#D8D8D2]"
                            }`}
                          />
                          {/* Center Studio Monogram */}
                          <div
                            className={`relative flex h-28 w-28 flex-col items-center justify-center rounded-full border shadow-sm ${
                              darkMode
                                ? "border-[#24272F] bg-[#15171C]"
                                : "border-[#E4E4E0] bg-white"
                            }`}
                          >
                            <span
                              className={`font-serif text-4xl italic tracking-tight ${
                                darkMode ? "text-[#F3F4F2]" : "text-[#111214]"
                              }`}
                            >
                              GK
                            </span>
                            <span
                              className={`mt-0.5 font-mono text-[9px] uppercase tracking-[0.2em] ${
                                darkMode ? "text-[#60A5FA]" : "text-[#1D4ED8]"
                              }`}
                            >
                              EST. 2023
                            </span>
                          </div>
                        </div>

                        <div className="mt-5 text-center">
                          <div
                            className={`font-display text-lg font-bold tracking-tight ${
                              darkMode ? "text-[#F3F4F2]" : "text-[#111214]"
                            }`}
                          >
                            {PORTFOLIO_PROFILE.fullName}
                          </div>
                          <div
                            className={`mt-1 font-mono text-[11px] uppercase tracking-[0.1em] ${
                              darkMode ? "text-[#9CA0A8]" : "text-[#52555A]"
                            }`}
                          >
                            Mechatronics · Edge AI · Strategy
                          </div>
                        </div>
                      </div>

                      {/* Bottom Telemetry Specs */}
                      <div
                        className={`relative z-10 grid grid-cols-2 gap-2 border-t pt-3 font-mono text-[10px] ${
                          darkMode
                            ? "border-[#24272F] text-[#9CA0A8]"
                            : "border-[#E4E4E0] text-[#52555A]"
                        }`}
                      >
                        <div className="flex items-center gap-1.5">
                          <Cpu className="h-3.5 w-3.5 text-[#1D4ED8]" />
                          <span>TINYML / EDGE CV</span>
                        </div>
                        <div className="flex items-center justify-end gap-1.5">
                          <Layers className="h-3.5 w-3.5 text-emerald-600" />
                          <span>GTM &amp; ENTERPRISE</span>
                        </div>
                        <div className="col-span-2 flex items-center justify-between pt-1 text-[9.5px] opacity-80">
                          <span>
                            AXIS X:{String(coords.x).padStart(4, "0")} Y:
                            {String(coords.y).padStart(4, "0")}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <ShieldCheck className="h-3 w-3 text-emerald-600" />
                            ROOTEDAI CO-FOUNDER
                          </span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </motion.div>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}

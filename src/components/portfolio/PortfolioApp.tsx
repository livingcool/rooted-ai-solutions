"use client";

import React, { useEffect, useState } from "react";
import { motion, useScroll, useSpring } from "framer-motion";
import ErrorBoundary from "@/components/ErrorBoundary";
import { EngineLens, PORTFOLIO_ASSETS } from "@/data/portfolioData";
import PortfolioNav from "./PortfolioNav";
import PortfolioHero from "./PortfolioHero";
import DualEngineSection from "./DualEngineSection";
import JourneyTimeline from "./JourneyTimeline";
import CaseStudiesSection from "./CaseStudiesSection";
import EngineeringSystemsSection from "./EngineeringSystemsSection";
import CredentialsAndContact from "./CredentialsAndContact";
import ResumeDossierModal from "./ResumeDossierModal";

const OBSERVED_SECTIONS = [
  "about",
  "ventures",
  "case-studies",
  "engineering",
  "contact",
];

export default function PortfolioApp() {
  const [darkMode, setDarkMode] = useState(false);
  const [activeLens, setActiveLens] = useState<EngineLens>("all");
  const [activeSection, setActiveSection] = useState("about");
  const [resumeOpen, setResumeOpen] = useState(false);

  const { scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 260,
    damping: 32,
    restDelta: 0.001,
  });

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActiveSection(entry.target.id);
          }
        }
      },
      { rootMargin: "-35% 0px -55% 0px", threshold: 0.01 }
    );

    OBSERVED_SECTIONS.forEach((id) => {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, []);

  const handleOpenResume = () => {
    if (PORTFOLIO_ASSETS.resumePdfUrl) {
      window.open(PORTFOLIO_ASSETS.resumePdfUrl, "_blank", "noopener,noreferrer");
      return;
    }
    setResumeOpen(true);
  };

  return (
    <ErrorBoundary>
      <div
        data-portfolio="ganesh-k"
        className={`relative min-h-screen overflow-x-clip font-sans transition-colors duration-300 ${
          darkMode
            ? "bg-[#0E0F12] text-[#F3F4F2]"
            : "bg-[#F9F9F7] text-[#111214]"
        }`}
      >
        {/* Top Scroll Telemetry Hairline */}
        <motion.div
          style={{ scaleX: smoothProgress }}
          className={`fixed left-0 right-0 top-0 z-50 h-[2px] origin-left ${
            darkMode ? "bg-[#3B82F6]" : "bg-[#1D4ED8]"
          }`}
        />

        {/* Subtle Architectural Blueprint Grid */}
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-0 opacity-[0.45]"
          style={{
            backgroundImage: darkMode
              ? "linear-gradient(to right, rgba(255,255,255,0.03) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.03) 1px, transparent 1px)"
              : "linear-gradient(to right, rgba(17,18,20,0.035) 1px, transparent 1px), linear-gradient(to bottom, rgba(17,18,20,0.035) 1px, transparent 1px)",
            backgroundSize: "64px 64px",
          }}
        />

        <div className="relative z-10">
          <PortfolioNav
            darkMode={darkMode}
            onToggleDarkMode={() => setDarkMode((prev) => !prev)}
            onOpenResume={handleOpenResume}
            activeSection={activeSection}
          />

          <main>
            <PortfolioHero
              darkMode={darkMode}
              activeLens={activeLens}
              onSelectLens={setActiveLens}
            />

            <DualEngineSection
              darkMode={darkMode}
              activeLens={activeLens}
              onSelectLens={setActiveLens}
            />

            <JourneyTimeline darkMode={darkMode} activeLens={activeLens} />

            <CaseStudiesSection
              darkMode={darkMode}
              activeLens={activeLens}
              onSelectLens={setActiveLens}
            />

            <EngineeringSystemsSection
              darkMode={darkMode}
              activeLens={activeLens}
            />

            <CredentialsAndContact
              darkMode={darkMode}
              onOpenResume={handleOpenResume}
            />
          </main>
        </div>

        <ResumeDossierModal
          open={resumeOpen}
          onClose={() => setResumeOpen(false)}
          darkMode={darkMode}
        />
      </div>
    </ErrorBoundary>
  );
}

"use client";

import React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight, Camera, CheckCircle2 } from "lucide-react";
import { useModal } from "@/context/ModalContext";
import HeroInspectionVisual from "@/components/industrial/HeroInspectionVisual";

export default function HeroSection() {
  const { openLeadModal } = useModal();

  return (
    <section className="relative overflow-hidden border-b-2 border-[#240747] bg-[#F9EFE9] py-12 sm:py-16 lg:py-20">
      {/* Subtle warm radial tint */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-32 -top-32 h-[420px] w-[420px] rounded-full bg-[#F6851B]/12 blur-3xl"
      />

      <div className="relative mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
          {/* Left Copy */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-6 lg:col-span-6"
          >
            <div className="inline-flex items-center gap-2 rounded-full border-2 border-[#240747] bg-[#F5E6C8] px-3.5 py-1.5 shadow-[3px_3px_0_#240747]">
              <Camera className="h-3.5 w-3.5 text-[#240747]" />
              <span className="font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-[#240747]">
                AI Visual Inspection for Factories
              </span>
            </div>

            <div className="space-y-4">
              <h1 className="font-display text-4xl font-extrabold leading-[1.03] tracking-tight text-[#240747] sm:text-5xl lg:text-[3.55rem]">
                Better Quality Starts with{" "}
                <span className="text-[#F6851B]">Better Inspection.</span>
              </h1>

              <p className="max-w-xl text-base leading-relaxed text-[#433A4D] sm:text-lg">
                RootedAI helps manufacturers find product defects using
                AI-powered cameras and smart inspection systems.
              </p>
            </div>

            <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center">
              <button
                type="button"
                onClick={openLeadModal}
                id="cta-primary-demo"
                className="rooted-btn rooted-btn-primary"
              >
                Discuss Your Inspection Needs
                <ArrowRight className="h-4 w-4" />
              </button>
              <Link
                href="/ai-quality-inspection"
                id="cta-explore-solutions"
                className="rooted-btn rooted-btn-secondary"
              >
                Explore Our Solutions
              </Link>
            </div>

            <div className="flex flex-wrap gap-x-6 gap-y-2 border-t border-[#240747]/15 pt-5 text-xs font-semibold text-[#240747]/80">
              {[
                "Find scratches, dents & missing parts",
                "Built around your factory products",
                "Start small with real sample tests",
              ].map((item) => (
                <span key={item} className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#F6851B]" />
                  {item}
                </span>
              ))}
            </div>
          </motion.div>

          {/* Right Inspection Visual */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-6"
          >
            <HeroInspectionVisual />
          </motion.div>
        </div>
      </div>
    </section>
  );
}

"use client";

import React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  Eye,
  FlaskConical,
  Layers,
  UserCheck,
  Wrench,
} from "lucide-react";
import HeroSection from "@/components/landing/HeroSection";
import {
  AssemblyErrorIllustration,
  ManualInspectionIllustration,
  MissingComponentIllustration,
  ScratchDamageIllustration,
} from "@/components/industrial/ProblemIllustrations";
import ServiceVisualShowcase from "@/components/industrial/ServiceVisualShowcase";
import RootedInspectShowcase from "@/components/industrial/RootedInspectShowcase";
import { IndustryVisualIllustration } from "@/components/industrial/IndustryVisualCard";
import { useModal } from "@/context/ModalContext";

const PROBLEM_CARDS = [
  {
    title: "Scratches and Surface Damage",
    desc: "Finding marks, scratches and dents on products before they reach customers.",
    bg: "bg-[#F9EFE9]",
    Visual: ScratchDamageIllustration,
  },
  {
    title: "Missing Components",
    desc: "Checking whether all required screws, clips and parts are present on every unit.",
    bg: "bg-[#F0DCC8]",
    Visual: MissingComponentIllustration,
  },
  {
    title: "Assembly Errors",
    desc: "Identifying incorrectly fitted, tilted or wrongly assembled parts early on the line.",
    bg: "bg-[#F5E6C8]",
    Visual: AssemblyErrorIllustration,
  },
  {
    title: "Manual Inspection",
    desc: "Reducing the dependence on repetitive manual checking that tires inspectors across long shifts.",
    bg: "bg-[#EDD5C0]",
    Visual: ManualInspectionIllustration,
  },
];

const HOW_IT_WORKS_STEPS = [
  {
    step: "01",
    title: "Understand Your Product",
    desc: "We learn about your product, inspection process and quality challenges.",
  },
  {
    step: "02",
    title: "Study the Defects",
    desc: "We examine product samples and understand what needs to be detected.",
  },
  {
    step: "03",
    title: "Build the Inspection Solution",
    desc: "We develop and test a suitable camera-based AI inspection system.",
  },
  {
    step: "04",
    title: "Test It in Your Factory",
    desc: "We validate the solution with real samples and agreed inspection requirements before discussing deployment.",
  },
];

const INDUSTRIES_HOME = [
  {
    id: "automotive",
    kind: "automotive" as const,
    name: "Automotive Components",
    desc: "Check gears, castings, shafts and fasteners for surface damage or missing features.",
    bg: "bg-[#F9EFE9]",
  },
  {
    id: "cnc",
    kind: "cnc" as const,
    name: "CNC Machining",
    desc: "Spot tool marks, burrs, dents and surface flaws on precision-machined metal parts.",
    bg: "bg-[#F0DCC8]",
  },
  {
    id: "plastic",
    kind: "plastic" as const,
    name: "Plastic Manufacturing",
    desc: "Catch molding defects, extra flash, incomplete fills and missing clips on polymer parts.",
    bg: "bg-[#F5E6C8]",
  },
  {
    id: "metal",
    kind: "metal" as const,
    name: "Metal Fabrication",
    desc: "Inspect sheet metal panels, brackets and welded joints for visible cracks, dents and scratches.",
    bg: "bg-[#EDD5C0]",
  },
  {
    id: "electronics",
    kind: "industrial" as const,
    name: "Industrial Components",
    desc: "Verify component placement, labels and final assembly completeness before packing.",
    bg: "bg-white",
  },
];

const WHY_POINTS = [
  {
    icon: Wrench,
    title: "Built Around Your Needs",
    desc: "Solutions designed around your products and inspection requirements.",
  },
  {
    icon: FlaskConical,
    title: "Start with a Pilot",
    desc: "Test feasibility using real product samples before making a larger investment.",
  },
  {
    icon: Eye,
    title: "Clear Inspection Results",
    desc: "Make defects easier to identify and review.",
  },
  {
    icon: UserCheck,
    title: "Human Review When Needed",
    desc: "Keep people involved in inspection decisions where required.",
  },
];

export default function HomePage() {
  const { openLeadModal } = useModal();

  return (
    <div className="bg-[#FAF7F4] text-[#1E1926]">
      {/* SECTION 1 — HERO */}
      <HeroSection />

      {/* SECTION 2 — THE PROBLEM WE SOLVE */}
      <section className="border-b-2 border-[#240747] bg-[#FAF7F4] py-16 lg:py-24">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-60px" }}
            transition={{ duration: 0.4 }}
            className="max-w-2xl space-y-3"
          >
            <span className="rooted-eyebrow">The Problem We Solve</span>
            <h2 className="font-display text-3xl font-extrabold tracking-tight text-[#240747] sm:text-4xl lg:text-5xl">
              Small Defects Can Create Big Problems.
            </h2>
            <p className="text-base leading-relaxed text-[#5C5266]">
              Even small scratches or missing parts can lead to costly rework,
              rejections and unhappy customers. Cameras and AI help your quality
              team spot issues early.
            </p>
          </motion.div>

          <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {PROBLEM_CARDS.map((card, idx) => (
              <motion.div
                key={card.title}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-50px" }}
                transition={{ duration: 0.4, delay: idx * 0.06 }}
                className={`flex flex-col justify-between rounded-[20px] border-2 border-[#240747] ${card.bg} p-5 shadow-[5px_5px_0_#240747] transition-transform duration-200 hover:-translate-y-1`}
              >
                <div className="mb-4 overflow-hidden rounded-xl border border-[#240747]/15 bg-white p-3">
                  <card.Visual />
                </div>
                <div>
                  <h3 className="font-display text-lg font-bold text-[#240747]">
                    {card.title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#433A4D]">
                    {card.desc}
                  </p>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 3 — WHAT WE DO */}
      <section className="border-b-2 border-[#240747] bg-[#F0DCC8]/45 py-16 lg:py-24">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-60px" }}
            transition={{ duration: 0.4 }}
            className="mb-12 max-w-2xl space-y-3"
          >
            <span className="rooted-eyebrow">What We Do</span>
            <h2 className="font-display text-3xl font-extrabold tracking-tight text-[#240747] sm:text-4xl lg:text-5xl">
              How RootedAI Helps Your Factory
            </h2>
            <p className="text-base leading-relaxed text-[#5C5266]">
              From checking surface quality to verifying complete assemblies, we
              build visual inspection systems tailored to how your factory runs.
            </p>
          </motion.div>

          <ServiceVisualShowcase />
        </div>
      </section>

      {/* SECTION 4 — INTRODUCE OUR PRODUCT */}
      <section className="border-b-2 border-[#240747] bg-[#F9EFE9] py-16 lg:py-24">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-60px" }}
            transition={{ duration: 0.4 }}
            className="mb-10 max-w-2xl space-y-3"
          >
            <span className="rooted-eyebrow">Our Inspection Solution</span>
            <h2 className="font-display text-3xl font-extrabold tracking-tight text-[#240747] sm:text-4xl lg:text-5xl">
              Meet Rooted Inspect
            </h2>
            <p className="text-base leading-relaxed text-[#5C5266]">
              An AI-powered visual inspection solution designed to help
              manufacturers identify defects and review product quality.
            </p>
          </motion.div>

          <RootedInspectShowcase />
        </div>
      </section>

      {/* SECTION 5 — HOW IT WORKS */}
      <section className="border-b-2 border-[#240747] bg-white py-16 lg:py-24">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-60px" }}
            transition={{ duration: 0.4 }}
            className="mb-12 flex flex-col justify-between gap-4 md:flex-row md:items-end"
          >
            <div className="max-w-2xl space-y-3">
              <span className="rooted-eyebrow">How It Works</span>
              <h2 className="font-display text-3xl font-extrabold tracking-tight text-[#240747] sm:text-4xl lg:text-5xl">
                From Your Product to Smarter Inspection.
              </h2>
              <p className="text-base leading-relaxed text-[#5C5266]">
                A straightforward four-step path from studying your product
                samples to testing a working system on your line.
              </p>
            </div>
            <Link href="/how-we-work" className="rooted-btn rooted-btn-secondary">
              See Full Process
              <ArrowRight className="h-4 w-4" />
            </Link>
          </motion.div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-4">
            {HOW_IT_WORKS_STEPS.map((st, idx) => (
              <motion.div
                key={st.step}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-50px" }}
                transition={{ duration: 0.4, delay: idx * 0.08 }}
                className="relative flex flex-col justify-between rounded-[20px] border-2 border-[#240747] bg-[#F9EFE9] p-6 shadow-[4px_4px_0_#240747]"
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-[#240747] bg-[#F6851B] font-mono text-sm font-extrabold text-[#240747]">
                      {st.step}
                    </span>
                    {idx < HOW_IT_WORKS_STEPS.length - 1 && (
                      <ArrowRight className="hidden h-5 w-5 text-[#240747]/45 lg:block" />
                    )}
                  </div>
                  <h3 className="font-display text-xl font-bold text-[#240747]">
                    {st.title}
                  </h3>
                  <p className="text-sm leading-relaxed text-[#433A4D]">
                    {st.desc}
                  </p>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 6 — INDUSTRIES WE SERVE */}
      <section className="border-b-2 border-[#240747] bg-[#FAF7F4] py-16 lg:py-24">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-60px" }}
            transition={{ duration: 0.4 }}
            className="mb-10 flex flex-col justify-between gap-4 md:flex-row md:items-end"
          >
            <div className="max-w-2xl space-y-3">
              <span className="rooted-eyebrow">Industries We Serve</span>
              <h2 className="font-display text-3xl font-extrabold tracking-tight text-[#240747] sm:text-4xl lg:text-5xl">
                Built for Real Manufacturing Challenges.
              </h2>
              <p className="text-base leading-relaxed text-[#5C5266]">
                Every factory makes different parts. We adapt camera setups and
                AI inspection models to match your material and finish.
              </p>
            </div>
            <Link
              href="/industries/manufacturing"
              className="rooted-btn rooted-btn-secondary"
            >
              Explore Industries
              <ArrowRight className="h-4 w-4" />
            </Link>
          </motion.div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {INDUSTRIES_HOME.map((ind, idx) => (
              <motion.div
                key={ind.name}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-40px" }}
                transition={{ duration: 0.4, delay: idx * 0.05 }}
                className={`flex flex-col justify-between rounded-[20px] border-2 border-[#240747] ${ind.bg} p-6 shadow-[4px_4px_0_#240747] transition-transform duration-200 hover:-translate-y-1`}
              >
                <div>
                  <div className="mb-4 overflow-hidden rounded-xl border border-[#240747]/15 bg-white p-3">
                    <IndustryVisualIllustration kind={ind.kind} />
                  </div>
                  <h3 className="font-display text-xl font-bold text-[#240747]">
                    {ind.name}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#433A4D]">
                    {ind.desc}
                  </p>
                </div>

                <div className="mt-5 pt-3">
                  <Link
                    href={`/industries/manufacturing#${ind.id}`}
                    className="inline-flex items-center gap-1.5 font-display text-sm font-bold text-[#240747] hover:text-[#F6851B]"
                  >
                    See examples
                    <ArrowRight className="h-4 w-4 text-[#F6851B]" />
                  </Link>
                </div>
              </motion.div>
            ))}

            {/* 6th Card: Custom Part Check */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-40px" }}
              transition={{ duration: 0.4, delay: 0.25 }}
              className="flex flex-col justify-between rounded-[20px] border-2 border-[#240747] bg-[#240747] p-6 text-[#F9EFE9] shadow-[4px_4px_0_#F6851B]"
            >
              <div className="space-y-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#F6851B] text-[#240747]">
                  <Layers className="h-5 w-5" />
                </div>
                <h3 className="font-display text-2xl font-bold text-[#F9EFE9]">
                  Make Another Type of Part?
                </h3>
                <p className="text-sm leading-relaxed text-[#F9EFE9]/80">
                  Tell us what you manufacture and show us sample defects. We
                  will let you know honestly if camera inspection is a good fit.
                </p>
              </div>
              <button
                type="button"
                onClick={openLeadModal}
                className="rooted-btn rooted-btn-primary mt-6 w-full"
              >
                Ask Our Team
                <ArrowRight className="h-4 w-4" />
              </button>
            </motion.div>
          </div>
        </div>
      </section>

      {/* SECTION 7 — WHY ROOTEDAI */}
      <section className="border-b-2 border-[#240747] bg-[#F5E6C8]/45 py-16 lg:py-24">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-60px" }}
              transition={{ duration: 0.4 }}
              className="space-y-4 lg:col-span-5"
            >
              <span className="rooted-eyebrow">Why RootedAI</span>
              <h2 className="font-display text-3xl font-extrabold tracking-tight text-[#240747] sm:text-4xl lg:text-5xl">
                Practical AI. Real Manufacturing Problems.
              </h2>
              <p className="text-base leading-relaxed text-[#433A4D]">
                No big promises before testing. We focus on clear results using
                your actual factory samples and keep your quality team in full
                control.
              </p>
              <div className="pt-2">
                <Link href="/about" className="rooted-btn rooted-btn-dark">
                  About RootedAI
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </motion.div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-7">
              {WHY_POINTS.map((pt, idx) => (
                <motion.div
                  key={pt.title}
                  initial={{ opacity: 0, y: 14 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: "-40px" }}
                  transition={{ duration: 0.4, delay: idx * 0.06 }}
                  className="rooted-card p-6"
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-[#240747] bg-[#F6851B] text-[#240747]">
                    <pt.icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 font-display text-lg font-bold text-[#240747]">
                    {pt.title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#5C5266]">
                    {pt.desc}
                  </p>
                </motion.div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 8 — FINAL CALL TO ACTION */}
      <section className="bg-[#FAF7F4] py-16 lg:py-24">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-60px" }}
            transition={{ duration: 0.45 }}
            className="grid grid-cols-1 items-center gap-8 rounded-[28px] border-2 border-[#240747] bg-[#F6851B] p-8 shadow-[8px_8px_0_#240747] sm:p-12 lg:grid-cols-12"
          >
            <div className="space-y-4 lg:col-span-7">
              <span className="inline-block rounded-full border-2 border-[#240747] bg-[#F9EFE9] px-3 py-1 font-mono text-xs font-bold uppercase text-[#240747]">
                Start a Conversation
              </span>
              <h2 className="font-display text-3xl font-extrabold tracking-tight text-[#240747] sm:text-4xl lg:text-5xl">
                Let&apos;s Improve the Way Your Factory Inspects Products.
              </h2>
              <p className="max-w-xl text-base leading-relaxed text-[#240747]/90">
                Tell us what you manufacture and what inspection challenges you
                face. Let&apos;s explore whether AI visual inspection can help.
              </p>
              <div className="flex flex-wrap gap-3 pt-2">
                <button
                  type="button"
                  onClick={openLeadModal}
                  className="rooted-btn rooted-btn-dark"
                >
                  Discuss Your Inspection Challenge
                  <ArrowRight className="h-4 w-4" />
                </button>
                <Link href="/contact" className="rooted-btn rooted-btn-secondary">
                  Go to Contact Page
                </Link>
              </div>
            </div>

            {/* Visual Inspection Card */}
            <div className="rounded-2xl border-2 border-[#240747] bg-[#F9EFE9] p-5 shadow-[5px_5px_0_#240747] lg:col-span-5">
              <div className="flex items-center justify-between border-b border-[#240747]/15 pb-3">
                <span className="flex items-center gap-2 font-display text-sm font-bold text-[#240747]">
                  <Camera className="h-4 w-4 text-[#F6851B]" />
                  Pilot Sample Check
                </span>
                <span className="font-mono text-[11px] font-bold text-emerald-700">
                  Ready to Test
                </span>
              </div>
              <div className="mt-4 space-y-2.5 text-sm text-[#240747]">
                {[
                  "Share what component you make",
                  "Tell us what defects matter most",
                  "Review sample feasibility together",
                ].map((line) => (
                  <div key={line} className="flex items-center gap-2.5">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[#F6851B]" />
                    <span className="font-medium">{line}</span>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        </div>
      </section>
    </div>
  );
}

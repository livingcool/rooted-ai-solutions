"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, FileText } from "lucide-react";
import { ENGAGEMENT_OPTIONS, HOW_WE_WORK_STAGES } from "@/data/industrialData";
import { useModal } from "@/context/ModalContext";

export default function HowWeWorkPage() {
  const { openLeadModal } = useModal();

  return (
    <div className="bg-[#FAF7F4] text-[#1E1926]">
      <section className="border-b-2 border-[#240747] bg-[#F9EFE9] py-14 lg:py-20">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl space-y-5">
            <span className="rooted-eyebrow">How We Work</span>
            <h1 className="font-display text-4xl font-extrabold tracking-tight text-[#240747] sm:text-5xl">
              From First Sample Check to Working Inspection
            </h1>
            <p className="text-base leading-relaxed text-[#433A4D] sm:text-lg">
              We never ask a factory to commit blindly. First we study your
              parts and defects, then test a pilot with real samples before
              discussing full deployment.
            </p>
            <div className="inline-flex flex-wrap items-center gap-2 rounded-full border-2 border-[#240747] bg-[#F5E6C8] px-4 py-2 font-mono text-xs font-bold text-[#240747]">
              Discovery → Feasibility → Pilot → Validation → Deployment → Support
            </div>
          </div>
        </div>
      </section>

      <section className="border-b-2 border-[#240747] py-16">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {HOW_WE_WORK_STAGES.map((stage) => (
              <div key={stage.step} className="rooted-card flex flex-col justify-between p-6">
                <div className="space-y-3">
                  <span className="nb-tag nb-tag-orange">{stage.step}</span>
                  <h2 className="font-display text-xl font-bold text-[#240747]">
                    {stage.title}
                  </h2>
                  <p className="text-sm leading-relaxed text-[#5C5266]">
                    {stage.desc}
                  </p>
                </div>

                <div className="mt-5 border-t border-[#240747]/15 pt-4">
                  <ul className="space-y-1.5">
                    {stage.outputs.map((out) => (
                      <li key={out} className="flex items-center gap-2 text-xs font-semibold text-[#240747]">
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#F6851B]" />
                        {out}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="engagement" className="bg-[#F0DCC8]/45 py-16">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
          <div className="mb-10 max-w-2xl space-y-2.5">
            <span className="rooted-eyebrow">Working Together</span>
            <h2 className="font-display text-3xl font-extrabold text-[#240747]">
              Flexible Ways to Start
            </h2>
            <p className="text-sm text-[#5C5266]">
              Every project is quoted around your parts, defect types, and
              camera requirements — never rigid package pricing.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {ENGAGEMENT_OPTIONS.map((opt) => (
              <div key={opt.title} className="rooted-card-cream flex flex-col justify-between p-6">
                <div className="space-y-3">
                  <span className="nb-tag">{opt.badge}</span>
                  <h3 className="font-display text-xl font-bold text-[#240747]">
                    {opt.title}
                  </h3>
                  <p className="text-sm leading-relaxed text-[#433A4D]">
                    {opt.summary}
                  </p>
                </div>
                <p className="mt-5 border-t border-[#240747]/15 pt-3 text-xs font-medium text-[#5C5266]">
                  <strong className="text-[#240747]">Best for:</strong> {opt.idealFor}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-8 flex flex-col justify-between gap-4 rounded-[24px] border-2 border-[#240747] bg-[#240747] p-6 text-[#F9EFE9] shadow-[6px_6px_0_#F6851B] sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <FileText className="mt-0.5 h-5 w-5 shrink-0 text-[#F6851B]" />
              <div>
                <h3 className="font-display text-lg font-bold text-[#F9EFE9]">
                  Ready to Check Sample Feasibility?
                </h3>
                <p className="text-xs text-[#F9EFE9]/75">
                  Tell us about your part and what defects you want to catch.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-3">
              <button type="button" onClick={openLeadModal} className="rooted-btn rooted-btn-primary">
                Discuss Your Inspection Challenge
                <ArrowRight className="h-4 w-4" />
              </button>
              <Link href="/contact" className="rooted-btn rooted-btn-secondary">
                Contact Us
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

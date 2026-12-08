"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, ChevronDown, HelpCircle, ScanSearch } from "lucide-react";
import RootedInspectShowcase from "@/components/industrial/RootedInspectShowcase";
import InspectionWorkflowVisual from "@/components/industrial/InspectionWorkflowVisual";
import QualityAnalyticsMockup from "@/components/industrial/QualityAnalyticsMockup";
import {
  PRODUCT_FAQS,
  ROOTED_INSPECT_BENEFITS,
  ROOTED_INSPECT_CAPABILITIES,
  SUITABILITY_FACTORS,
} from "@/data/industrialData";
import { useModal } from "@/context/ModalContext";

export default function RootedInspectPage() {
  const { openLeadModal } = useModal();
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  return (
    <div className="bg-[#FAF7F4] text-[#1E1926]">
      {/* Hero */}
      <section className="border-b-2 border-[#240747] bg-[#F9EFE9] py-14 lg:py-20">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl space-y-5">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="rooted-eyebrow">Our Product</span>
              <span className="nb-tag nb-tag-orange">
                Product Demonstration · Configurable Solution
              </span>
            </div>

            <h1 className="font-display text-4xl font-extrabold tracking-tight text-[#240747] sm:text-5xl lg:text-6xl">
              Meet <span className="text-[#F6851B]">Rooted Inspect</span>
            </h1>
            <p className="text-base leading-relaxed text-[#433A4D] sm:text-lg">
              An AI-powered visual inspection solution designed to help
              manufacturers identify product defects and review product quality
              more consistently.
            </p>

            <div className="flex flex-wrap gap-3 pt-2">
              <button
                type="button"
                onClick={openLeadModal}
                className="rooted-btn rooted-btn-primary"
              >
                Request an Inspection Assessment
                <ArrowRight className="h-4 w-4" />
              </button>
              <Link href="/demonstrations" className="rooted-btn rooted-btn-secondary">
                See Inspection Demos
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Product Visual */}
      <section className="border-b-2 border-[#240747] bg-[#FAF7F4] py-16">
        <div className="mx-auto max-w-[1320px] space-y-10 px-4 sm:px-6 lg:px-8">
          <RootedInspectShowcase />
          <QualityAnalyticsMockup />
        </div>
      </section>

      {/* 5-Step Workflow */}
      <section id="workflow" className="border-b-2 border-[#240747] bg-[#F0DCC8]/45 py-16">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
          <div className="mb-10 max-w-2xl space-y-2.5">
            <span className="rooted-eyebrow">How It Works</span>
            <h2 className="font-display text-3xl font-extrabold text-[#240747]">
              From Camera Photo to Quality Report
            </h2>
          </div>
          <InspectionWorkflowVisual />
        </div>
      </section>

      {/* Capabilities & Benefits */}
      <section className="border-b-2 border-[#240747] bg-white py-16">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
            <div className="rounded-[24px] border-2 border-[#240747] bg-[#F9EFE9] p-7 shadow-[5px_5px_0_#240747]">
              <span className="rooted-eyebrow">What It Can Check</span>
              <h2 className="mt-2 font-display text-2xl font-bold text-[#240747]">
                Configured Around Your Products
              </h2>
              <p className="mt-2 text-sm text-[#5C5266]">
                We configure each setup for your specific components and defect
                types after testing real samples.
              </p>
              <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {ROOTED_INSPECT_CAPABILITIES.map((cap) => (
                  <div
                    key={cap}
                    className="flex items-center gap-2 rounded-xl border border-[#240747]/15 bg-white px-3 py-2 text-xs font-semibold text-[#240747]"
                  >
                    <ScanSearch className="h-3.5 w-3.5 shrink-0 text-[#F6851B]" />
                    <span>{cap}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-[24px] border-2 border-[#240747] bg-[#F5E6C8] p-7 shadow-[5px_5px_0_#240747]">
              <span className="rooted-eyebrow">Benefits for Your Factory</span>
              <h2 className="mt-2 font-display text-2xl font-bold text-[#240747]">
                Practical Improvements on the Shop Floor
              </h2>
              <ul className="mt-5 space-y-2.5">
                {ROOTED_INSPECT_BENEFITS.map((b) => (
                  <li key={b} className="flex items-start gap-2.5 text-sm font-medium text-[#240747]">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#F6851B]" />
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Suitability */}
      <section className="border-b-2 border-[#240747] bg-[#F0DCC8]/45 py-16">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
          <div className="mb-8 max-w-2xl space-y-2.5">
            <span className="rooted-eyebrow">Feasibility Check</span>
            <h2 className="font-display text-3xl font-extrabold text-[#240747]">
              Is Your Product Suitable for AI Inspection?
            </h2>
            <p className="text-sm text-[#5C5266]">
              Every product is different. We look at these practical factors
              before recommending a pilot:
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {SUITABILITY_FACTORS.map((f, idx) => (
              <div key={f.title} className="rooted-card p-5">
                <span className="font-mono text-xs font-bold text-[#F6851B]">
                  0{idx + 1}
                </span>
                <h3 className="mt-2 font-display text-base font-bold text-[#240747]">
                  {f.title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#5C5266]">
                  {f.detail}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="bg-[#FAF7F4] py-16">
        <div className="mx-auto max-w-4xl space-y-3 px-4 sm:px-6">
          <div className="mb-6">
            <span className="rooted-eyebrow">Questions</span>
            <h2 className="mt-1 font-display text-3xl font-extrabold text-[#240747]">
              Common Questions About Rooted Inspect
            </h2>
          </div>

          {PRODUCT_FAQS.map((faq, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div
                key={faq.q}
                className="overflow-hidden rounded-2xl border-2 border-[#240747] bg-white shadow-[3px_3px_0_#240747]"
              >
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left"
                >
                  <span className="flex items-center gap-2.5 font-display text-sm font-bold text-[#240747] sm:text-base">
                    <HelpCircle className="h-4 w-4 shrink-0 text-[#F6851B]" />
                    {faq.q}
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-[#240747] transition-transform ${
                      isOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="border-t-2 border-[#240747]/15 bg-[#F9EFE9] px-5 py-4 text-sm leading-relaxed text-[#433A4D]">
                    {faq.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, Camera, CheckCircle2 } from "lucide-react";
import ServiceVisualShowcase from "@/components/industrial/ServiceVisualShowcase";
import { useModal } from "@/context/ModalContext";

export default function AIQualityInspectionPage() {
  const { openLeadModal } = useModal();

  return (
    <div className="bg-[#FAF7F4] text-[#1E1926]">
      <section className="border-b-2 border-[#240747] bg-[#F9EFE9] py-14 lg:py-20">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl space-y-5">
            <span className="rooted-eyebrow">Our Solutions</span>
            <h1 className="font-display text-4xl font-extrabold tracking-tight text-[#240747] sm:text-5xl">
              AI Visual Quality Inspection for Factories
            </h1>
            <p className="text-base leading-relaxed text-[#433A4D] sm:text-lg">
              We build camera-based inspection systems that help factory teams
              spot scratches, dents, missing components, and assembly errors
              earlier and more consistently.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <button type="button" onClick={openLeadModal} className="rooted-btn rooted-btn-primary">
                Discuss Your Inspection Needs
                <ArrowRight className="h-4 w-4" />
              </button>
              <Link href="/rooted-inspect" className="rooted-btn rooted-btn-secondary">
                Meet Rooted Inspect
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className="border-b-2 border-[#240747] bg-[#FAF7F4] py-16">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
          <div className="mb-10 max-w-2xl space-y-2">
            <span className="rooted-eyebrow">What We Build</span>
            <h2 className="font-display text-3xl font-extrabold text-[#240747]">
              Visual Solutions for Everyday Factory Inspection
            </h2>
          </div>
          <ServiceVisualShowcase />
        </div>
      </section>

      <section className="bg-white py-14">
        <div className="mx-auto flex max-w-[1320px] flex-col justify-between gap-6 px-4 sm:px-6 lg:flex-row lg:items-center lg:px-8">
          <div className="flex items-start gap-3">
            <Camera className="mt-1 h-6 w-6 shrink-0 text-[#F6851B]" />
            <div>
              <h2 className="font-display text-2xl font-bold text-[#240747]">
                Not sure which camera or AI approach fits your product?
              </h2>
              <p className="mt-1 text-sm text-[#5C5266]">
                We start by reviewing your component and sample defects before suggesting a pilot.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <CheckCircle2 className="hidden h-5 w-5 text-emerald-600 sm:block" />
            <Link href="/how-we-work" className="rooted-btn rooted-btn-dark">
              See How We Work
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}

"use client";

import Link from "next/link";
import { ArrowRight, Globe, MapPin } from "lucide-react";
import { useModal } from "@/context/ModalContext";

export default function LocationsClient() {
  const { openLeadModal } = useModal();

  return (
    <div className="bg-[#FAF7F4] text-[#1E1926]">
      <section className="border-b-2 border-[#240747] bg-[#F9EFE9] py-14 lg:py-20">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl space-y-5">
            <span className="rooted-eyebrow">Where We Operate</span>
            <h1 className="font-display text-4xl font-extrabold tracking-tight text-[#240747] sm:text-5xl">
              Hosur &amp; <span className="text-[#F6851B]">Remote.</span>
            </h1>
            <p className="text-base leading-relaxed text-[#433A4D] sm:text-lg">
              RootedAI is based in Hosur, Tamil Nadu and works remotely with
              manufacturing companies across India to evaluate sample parts,
              build visual inspection models, and support pilot testing.
            </p>
          </div>
        </div>
      </section>

      <section className="py-16">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {/* Hosur Card */}
            <Link
              href="/locations/hosur"
              className="rooted-card-cream flex flex-col justify-between p-8 no-underline"
            >
              <div className="space-y-4">
                <span className="inline-flex items-center gap-1.5 font-mono text-xs font-bold uppercase tracking-wider text-[#E06D06]">
                  <MapPin className="h-4 w-4" /> Tamil Nadu · On-Site Hub
                </span>
                <h2 className="font-display text-3xl font-extrabold text-[#240747]">
                  Hosur
                </h2>
                <p className="text-sm leading-relaxed text-[#433A4D]">
                  Supporting automotive component makers, CNC machine shops,
                  plastic molders, and metal fabricators across the Hosur
                  industrial belt with AI-powered visual inspection.
                </p>
              </div>
              <span className="mt-6 inline-flex items-center gap-2 font-display text-sm font-bold text-[#240747]">
                Explore Hosur Operations <ArrowRight className="h-4 w-4 text-[#F6851B]" />
              </span>
            </Link>

            {/* Remote Card */}
            <div className="rooted-card flex flex-col justify-between p-8">
              <div className="space-y-4">
                <span className="inline-flex items-center gap-1.5 font-mono text-xs font-bold uppercase tracking-wider text-[#E06D06]">
                  <Globe className="h-4 w-4" /> Pan-India · Remote Delivery
                </span>
                <h2 className="font-display text-3xl font-extrabold text-[#240747]">
                  Remote Engineering
                </h2>
                <p className="text-sm leading-relaxed text-[#433A4D]">
                  Factories outside Hosur can share product sample images or
                  ship sample parts so we can test visual defect detection
                  feasibility and build pilot systems remotely.
                </p>
              </div>
              <button
                type="button"
                onClick={openLeadModal}
                className="rooted-btn rooted-btn-primary mt-6 w-fit"
              >
                Discuss Remote Pilot <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

"use client";

import Link from "next/link";
import { ArrowRight, Globe, MapPin } from "lucide-react";
import { LOCATION_DETAILS } from "@/data/locations";
import { useModal } from "@/context/ModalContext";

export default function LocationsClient() {
  const { openLeadModal } = useModal();
  const cityEntries = Object.entries(LOCATION_DETAILS);

  return (
    <div className="bg-[#FAF7F4] text-[#1E1926]">
      <section className="border-b-2 border-[#240747] bg-[#F9EFE9] py-14 lg:py-20">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl space-y-5">
            <span className="rooted-eyebrow">Where We Operate</span>
            <h1 className="font-display text-4xl font-extrabold tracking-tight text-[#240747] sm:text-5xl">
              Hosur, Industrial Belts &amp;{" "}
              <span className="text-[#F6851B]">Pan-India Remote.</span>
            </h1>
            <p className="text-base leading-relaxed text-[#433A4D] sm:text-lg">
              RootedAI operates from Hosur, Tamil Nadu and partners with
              manufacturing plants and software/FinTech teams across India to
              deploy visual quality inspection, custom ML models, AI agents, and
              production software systems.
            </p>
          </div>
        </div>
      </section>

      <section className="py-16">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {cityEntries.map(([slug, loc]) => (
              <Link
                key={slug}
                href={`/locations/${slug}`}
                className="rooted-card-cream flex flex-col justify-between p-7 no-underline"
              >
                <div className="space-y-3">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-[#9E4000]">
                    <MapPin className="h-3.5 w-3.5" /> {loc.state}
                  </span>
                  <h2 className="font-display text-2xl font-extrabold text-[#240747]">
                    {loc.city}
                  </h2>
                  <p className="text-sm leading-relaxed text-[#433A4D]">
                    {loc.tagline}
                  </p>
                </div>
                <span className="mt-5 inline-flex items-center gap-2 font-display text-sm font-bold text-[#240747]">
                  Explore {loc.city} <ArrowRight className="h-4 w-4 text-[#F6851B]" />
                </span>
              </Link>
            ))}
          </div>

          <div className="rooted-card flex flex-col justify-between gap-6 p-8 md:flex-row md:items-center">
            <div className="space-y-2 max-w-2xl">
              <span className="inline-flex items-center gap-1.5 font-mono text-xs font-bold uppercase tracking-wider text-[#9E4000]">
                <Globe className="h-4 w-4" /> Global &amp; Pan-India Remote Engineering
              </span>
              <h2 className="font-display text-2xl font-extrabold text-[#240747]">
                Not in one of these hubs? We ship remotely worldwide.
              </h2>
              <p className="text-sm leading-relaxed text-[#433A4D]">
                Share sample part photos for AI inspection feasibility, or share
                your software/ML roadmap for a custom engineering scope.
              </p>
            </div>
            <button
              type="button"
              onClick={openLeadModal}
              className="rooted-btn rooted-btn-primary shrink-0"
            >
              Discuss Remote Project <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

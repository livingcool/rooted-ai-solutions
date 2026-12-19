"use client";

import Link from "next/link";
import { ArrowRight, CheckCircle2, Cpu, MapPin } from "lucide-react";
import { LOCATION_DETAILS, LocationDetail } from "@/data/locations";
import { useModal } from "@/context/ModalContext";

interface Props {
  detail: LocationDetail;
}

export default function LocationDetailClient({ detail }: Props) {
  const { openLeadModal } = useModal();
  const otherCities = Object.entries(LOCATION_DETAILS).filter(
    ([, loc]) => loc.city !== detail.city
  );

  return (
    <div className="bg-[#FAF7F4] text-[#1E1926]">
      <section className="border-b-2 border-[#240747] bg-[#F9EFE9] py-14 lg:py-20">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-7">
              <span className="inline-flex items-center gap-1.5 font-mono text-xs font-bold uppercase tracking-wider text-[#9E4000]">
                <MapPin className="h-4 w-4" /> {detail.state}
              </span>
              <h1 className="font-display text-4xl font-extrabold tracking-tight text-[#240747] sm:text-5xl lg:text-6xl">
                AI, ML &amp; Visual Inspection in{" "}
                <span className="text-[#F6851B]">{detail.city}</span>
              </h1>
              <p className="text-base leading-relaxed text-[#433A4D] sm:text-lg">
                {detail.tagline}
              </p>
              <div className="flex flex-wrap gap-3 pt-2">
                <button
                  type="button"
                  onClick={openLeadModal}
                  className="rooted-btn rooted-btn-primary"
                >
                  Discuss Your Project
                  <ArrowRight className="h-4 w-4" />
                </button>
                <Link href="/solutions" className="rooted-btn rooted-btn-secondary">
                  Browse Problem Solutions
                </Link>
              </div>
            </div>

            <div className="rounded-[24px] border-2 border-[#240747] bg-white p-6 shadow-[6px_6px_0_#240747] lg:col-span-5 space-y-5">
              <div>
                <span className="rooted-eyebrow">Industries Served</span>
                <ul className="mt-3 space-y-2">
                  {detail.industries.map((ind) => (
                    <li
                      key={ind}
                      className="flex items-center gap-2.5 text-sm font-bold text-[#240747]"
                    >
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-[#F6851B]" />
                      {ind}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="border-t border-[#240747]/15 pt-4">
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-[#9E4000]">
                  <Cpu className="h-3.5 w-3.5" /> Software &amp; Vision Capabilities
                </span>
                <ul className="mt-2.5 space-y-1.5">
                  {detail.softwareCapabilities.map((cap) => (
                    <li
                      key={cap}
                      className="text-xs font-semibold text-[#433A4D]"
                    >
                      • {cap}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="py-16">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div className="rooted-card-cream p-8">
              <h2 className="font-display text-2xl font-extrabold text-[#240747] sm:text-3xl">
                {detail.headline}
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-[#433A4D] sm:text-base">
                {detail.body}
              </p>
            </div>

            <div className="rooted-card p-8">
              <span className="rooted-eyebrow">Get In Touch</span>
              <div className="mt-4 divide-y divide-[#240747]/15">
                {detail.contacts.map((c) => (
                  <div key={c.label} className="py-4 first:pt-0 last:pb-0">
                    <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#5C5266]">
                      {c.label}
                    </p>
                    <p className="mt-1 font-display text-base font-bold text-[#240747]">
                      {c.value}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Internal links across cities for strong SEO crawlability */}
          <div className="rounded-2xl border-2 border-[#240747] bg-[#F0DCC8] p-6">
            <p className="font-mono text-xs font-bold uppercase tracking-wider text-[#240747] mb-3">
              Other Industrial &amp; Software Hubs Across India
            </p>
            <div className="flex flex-wrap gap-2">
              {otherCities.map(([slug, loc]) => (
                <Link
                  key={slug}
                  href={`/locations/${slug}`}
                  className="rounded-full border-2 border-[#240747] bg-white px-4 py-1.5 text-xs font-bold text-[#240747] no-underline hover:bg-[#F6851B]"
                >
                  {loc.city}
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

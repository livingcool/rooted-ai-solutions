"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, Camera, CheckCircle2, Factory } from "lucide-react";
import { IndustryVisualIllustration } from "@/components/industrial/IndustryVisualCard";
import { useModal } from "@/context/ModalContext";

const SECTORS = [
  {
    id: "automotive",
    kind: "automotive" as const,
    name: "Automotive Components",
    bg: "bg-[#F9EFE9]",
    summary:
      "Inspecting gears, castings, shafts, fasteners, and brackets for visible surface damage or missing parts.",
    challenges:
      "Shiny metal surfaces and high part counts make manual checking tiring across long shifts.",
    examples: [
      "Surface scratches and casting marks",
      "Missing bolts or pins",
      "Incorrect sub-assembly fitting",
    ],
  },
  {
    id: "cnc",
    kind: "cnc" as const,
    name: "CNC Machining",
    bg: "bg-[#F0DCC8]",
    summary:
      "Spotting tool marks, edge burrs, dents, and surface blemishes on precision-machined parts.",
    challenges:
      "Small surface marks on brushed or turned steel are easy to miss under ordinary shop lighting.",
    examples: [
      "Edge dents and burrs",
      "Machined face scratches",
      "Thread or bore presence checks",
    ],
  },
  {
    id: "plastic",
    kind: "plastic" as const,
    name: "Plastic Manufacturing",
    bg: "bg-[#F5E6C8]",
    summary:
      "Catching molding defects, extra flash, incomplete fills, and missing clips on plastic parts.",
    challenges:
      "Dark or glossy molded parts need careful lighting so molding flaws stand out clearly.",
    examples: [
      "Extra flash along seams",
      "Incomplete mold fills (short shots)",
      "Missing molded clips or holes",
    ],
  },
  {
    id: "metal",
    kind: "metal" as const,
    name: "Metal Fabrication",
    bg: "bg-[#EDD5C0]",
    summary:
      "Checking sheet metal panels, brackets, and welded joints for visible cracks, dents, and scratches.",
    challenges:
      "Large sheet parts and reflective finishes make consistent human inspection difficult.",
    examples: [
      "Sheet surface scratches and dents",
      "Visible cracks on bent edges",
      "External weld appearance checks",
    ],
  },
  {
    id: "electronics",
    kind: "industrial" as const,
    name: "Industrial Components",
    bg: "bg-white",
    summary:
      "Checking component placement, labels, connectors, and complete assemblies before packing.",
    challenges:
      "Tightly packed boards and assemblies need close-up camera views to spot missing or tilted parts.",
    examples: [
      "Missing or crooked parts",
      "Connector pin alignment",
      "Final assembly and label checks",
    ],
  },
];

export default function ManufacturingIndustriesPage() {
  const { openLeadModal } = useModal();

  return (
    <div className="bg-[#FAF7F4] text-[#1E1926]">
      <section className="border-b-2 border-[#240747] bg-[#F9EFE9] py-14 lg:py-20">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl space-y-5">
            <span className="rooted-eyebrow">Industries We Serve</span>
            <h1 className="font-display text-4xl font-extrabold tracking-tight text-[#240747] sm:text-5xl">
              Built for Real Manufacturing Challenges
            </h1>
            <p className="text-base leading-relaxed text-[#433A4D] sm:text-lg">
              Every part and material behaves differently under a camera. We
              configure lighting, camera setups, and AI inspection models
              around your exact product.
            </p>
            <div className="flex flex-wrap gap-2 pt-2">
              {SECTORS.map((s) => (
                <a
                  key={s.id}
                  href={`#${s.id}`}
                  className="rounded-full border border-[#240747] bg-white px-3.5 py-1.5 font-display text-xs font-bold text-[#240747] transition hover:bg-[#F6851B]"
                >
                  {s.name}
                </a>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="py-16">
        <div className="mx-auto max-w-[1320px] space-y-8 px-4 sm:px-6 lg:px-8">
          {SECTORS.map((sector) => (
            <div
              key={sector.id}
              id={sector.id}
              className={`grid grid-cols-1 items-center gap-8 rounded-[24px] border-2 border-[#240747] ${sector.bg} p-6 shadow-[5px_5px_0_#240747] sm:p-8 lg:grid-cols-12`}
            >
              <div className="rounded-2xl border-2 border-[#240747]/20 bg-white p-5 lg:col-span-4">
                <IndustryVisualIllustration kind={sector.kind} />
              </div>

              <div className="space-y-4 lg:col-span-8">
                <div className="flex items-center gap-2 font-mono text-xs font-bold uppercase text-[#E06D06]">
                  <Factory className="h-4 w-4" />
                  Manufacturing Sector
                </div>
                <h2 className="font-display text-2xl font-extrabold text-[#240747] sm:text-3xl">
                  {sector.name}
                </h2>
                <p className="text-sm leading-relaxed text-[#433A4D] sm:text-base">
                  {sector.summary}
                </p>

                <div className="grid grid-cols-1 gap-4 pt-2 sm:grid-cols-2">
                  <div className="rounded-xl border border-[#240747]/15 bg-white/85 p-4">
                    <span className="block font-mono text-[10px] font-bold uppercase text-[#E06D06]">
                      Common Challenge
                    </span>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#433A4D]">
                      {sector.challenges}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#240747]/15 bg-white/85 p-4">
                    <span className="block font-mono text-[10px] font-bold uppercase text-[#E06D06]">
                      What Cameras Check
                    </span>
                    <ul className="mt-1.5 space-y-1">
                      {sector.examples.map((ex) => (
                        <li key={ex} className="flex items-center gap-1.5 text-xs font-medium text-[#240747]">
                          <Camera className="h-3 w-3 shrink-0 text-[#F6851B]" />
                          {ex}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="pt-2">
                  <button
                    type="button"
                    onClick={openLeadModal}
                    className="rooted-btn rooted-btn-primary text-xs py-3"
                  >
                    Discuss {sector.name} Inspection
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="border-t-2 border-[#240747] bg-[#F0DCC8] py-12">
        <div className="mx-auto flex max-w-[1320px] flex-col justify-between gap-4 px-4 sm:px-6 lg:flex-row lg:items-center lg:px-8">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="h-5 w-5 text-[#240747]" />
            <p className="text-sm font-bold text-[#240747]">
              Not listed here? Tell us what part you make — we check sample suitability first.
            </p>
          </div>
          <Link href="/contact" className="rooted-btn rooted-btn-dark">
            Contact RootedAI
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>
    </div>
  );
}

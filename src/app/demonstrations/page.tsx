"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, FlaskConical, Info, ScanEye } from "lucide-react";
import RootedInspectShowcase from "@/components/industrial/RootedInspectShowcase";
import { DEMONSTRATIONS } from "@/data/industrialData";
import { useModal } from "@/context/ModalContext";

export default function DemonstrationsPage() {
  const { openLeadModal } = useModal();

  return (
    <div className="bg-[#FAF7F4] text-[#1E1926]">
      <section className="border-b-2 border-[#240747] bg-[#F9EFE9] py-14 lg:py-20">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl space-y-5">
            <span className="rooted-eyebrow">Visual Examples</span>
            <h1 className="font-display text-4xl font-extrabold tracking-tight text-[#240747] sm:text-5xl">
              AI Inspection Demonstrations
            </h1>
            <p className="text-base leading-relaxed text-[#433A4D] sm:text-lg">
              See how visual inspection helps spot scratches, metal defects,
              molding issues, and missing parts. We clearly label working demos
              and early prototypes.
            </p>
          </div>
        </div>
      </section>

      <section className="border-b-2 border-[#240747] bg-[#F0DCC8]/40 py-14">
        <div className="mx-auto max-w-[1320px] space-y-6 px-4 sm:px-6 lg:px-8">
          <RootedInspectShowcase />
        </div>
      </section>

      <section className="py-16">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {DEMONSTRATIONS.map((demo) => (
              <div key={demo.id} className="rooted-card flex flex-col justify-between p-6">
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold uppercase text-[#5C5266]">
                      {demo.category}
                    </span>
                    <span
                      className={`nb-tag ${
                        demo.status === "Working Demonstration" ? "nb-tag-orange" : ""
                      }`}
                    >
                      {demo.status}
                    </span>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-[#240747] bg-[#F9EFE9] text-[#240747]">
                      {demo.status === "Experimental Prototype" ? (
                        <FlaskConical className="h-5 w-5" />
                      ) : (
                        <ScanEye className="h-5 w-5" />
                      )}
                    </div>
                    <div>
                      <h2 className="font-display text-xl font-bold text-[#240747]">
                        {demo.title}
                      </h2>
                      <p className="mt-1.5 text-sm leading-relaxed text-[#5C5266]">
                        {demo.summary}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-5 flex items-start gap-2 border-t border-[#240747]/15 pt-4 text-xs text-[#5C5266]">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#F6851B]" />
                  <span>{demo.limitationsNote}</span>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-10 flex flex-wrap items-center justify-between gap-4 rounded-[24px] border-2 border-[#240747] bg-[#F5E6C8] p-6 shadow-[5px_5px_0_#240747]">
            <div>
              <h2 className="font-display text-2xl font-bold text-[#240747]">
                Want to test this on your own product samples?
              </h2>
              <p className="text-sm text-[#433A4D]">
                Start with a simple sample check before deciding on a pilot.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <button type="button" onClick={openLeadModal} className="rooted-btn rooted-btn-primary">
                Discuss Your Inspection Needs
                <ArrowRight className="h-4 w-4" />
              </button>
              <Link href="/rooted-inspect" className="rooted-btn rooted-btn-secondary">
                Explore Rooted Inspect
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

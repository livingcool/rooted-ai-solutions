"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Camera, Cpu } from "lucide-react";
import { PROBLEM_SOLUTIONS } from "@/data/problemSolutions";
import { useModal } from "@/context/ModalContext";

type TrackFilter = "All" | "Software & ML" | "Industrial Vision";

export default function SolutionsClient() {
  const [track, setTrack] = useState<TrackFilter>("All");
  const { openLeadModal } = useModal();

  const visible =
    track === "All"
      ? PROBLEM_SOLUTIONS
      : PROBLEM_SOLUTIONS.filter((s) => s.track === track);

  return (
    <div className="bg-[#FAF7F4] text-[#1E1926]">
      <section className="border-b-2 border-[#240747] bg-[#F9EFE9] py-14 lg:py-20">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl space-y-5">
            <span className="rooted-eyebrow">Problem-Led Engineering</span>
            <h1 className="font-display text-4xl font-extrabold tracking-tight text-[#240747] sm:text-5xl">
              Software, Machine Learning &amp;{" "}
              <span className="text-[#F6851B]">Industrial Vision Solutions</span>
            </h1>
            <p className="text-base leading-relaxed text-[#433A4D] sm:text-lg">
              Whether you are shipping an AI-native software product, integrating
              ML and autonomous agents into your CRM/ERP, or automating factory
              quality inspection, explore our dedicated solution blueprints.
            </p>
            <div className="flex flex-wrap gap-2 pt-2">
              {(["All", "Software & ML", "Industrial Vision"] as TrackFilter[]).map(
                (item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setTrack(item)}
                    className={`rounded-full border-2 border-[#240747] px-4 py-1.5 font-display text-xs font-bold transition ${
                      track === item
                        ? "bg-[#240747] text-[#F9EFE9]"
                        : "bg-white text-[#240747] hover:bg-[#F0DCC8]"
                    }`}
                  >
                    {item}
                  </button>
                )
              )}
            </div>
          </div>
        </div>
      </section>

      <section className="py-16">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8 space-y-12">
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {visible.map((item) => {
              const Icon = item.track === "Software & ML" ? Cpu : Camera;
              return (
                <Link
                  key={item.slug}
                  href={`/solutions/${item.slug}`}
                  className="rooted-card flex flex-col justify-between p-6 no-underline"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`rounded-full border border-[#240747] px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase ${
                          item.track === "Software & ML"
                            ? "bg-[#F5E6C8] text-[#240747]"
                            : "bg-[#F6851B] text-[#1E1926]"
                        }`}
                      >
                        {item.track}
                      </span>
                      <Icon className="h-4 w-4 text-[#240747]" />
                    </div>
                    <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#9E4000]">
                      {item.eyebrow}
                    </p>
                    <h2 className="font-display text-xl font-extrabold leading-snug text-[#240747]">
                      {item.title}
                    </h2>
                    <p className="text-sm leading-relaxed text-[#5C5266]">
                      {item.summary}
                    </p>
                  </div>

                  <span className="mt-6 inline-flex items-center gap-1.5 font-display text-xs font-bold text-[#240747]">
                    View Solution Blueprint{" "}
                    <ArrowRight className="h-3.5 w-3.5 text-[#F6851B]" />
                  </span>
                </Link>
              );
            })}
          </div>

          <div className="rounded-[24px] border-2 border-[#240747] bg-[#240747] p-8 text-[#F9EFE9] shadow-[6px_6px_0_#F6851B] flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
            <div className="space-y-2 max-w-2xl">
              <span className="font-mono text-xs font-bold uppercase tracking-wider text-[#F6851B]">
                Custom Architecture Scoping
              </span>
              <h2 className="font-display text-2xl font-extrabold">
                Have a specific ML, software, or defect-inspection problem?
              </h2>
              <p className="text-sm text-[#F0DCC8]">
                Tell us what you are trying to build or automate—we will scope
                feasibility, architecture, and timeline cleanly.
              </p>
            </div>
            <button
              type="button"
              onClick={openLeadModal}
              className="rooted-btn rooted-btn-primary shrink-0"
            >
              Discuss Your Problem <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

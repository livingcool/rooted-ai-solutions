"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, Box, Grid, Layers, ScanLine } from "lucide-react";
import RootedInspectShowcase from "@/components/industrial/RootedInspectShowcase";
import { useModal } from "@/context/ModalContext";

const CV_METHODS = [
  {
    icon: Layers,
    title: "Pass or Defect Sorting",
    desc: "Checks the whole part photo to sort clean parts from parts with visible issues.",
  },
  {
    icon: Box,
    title: "Finding Specific Parts or Defects",
    desc: "Draws clear boxes around missing screws, dents, or misplaced components.",
  },
  {
    icon: Grid,
    title: "Outlining Scratches & Cracks",
    desc: "Traces the exact shape of surface scratches, cracks, or excess molding plastic.",
  },
  {
    icon: ScanLine,
    title: "Spotting Unusual Changes",
    desc: "Learns what a normal good part looks like so unexpected flaws stand out right away.",
  },
];

export default function ComputerVisionDevelopmentPage() {
  const { openLeadModal } = useModal();

  return (
    <div className="bg-[#FAF7F4] text-[#1E1926]">
      <section className="border-b-2 border-[#240747] bg-[#F9EFE9] py-14 lg:py-20">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl space-y-5">
            <span className="rooted-eyebrow">Custom Computer Vision</span>
            <h1 className="font-display text-4xl font-extrabold tracking-tight text-[#240747] sm:text-5xl">
              Custom Camera &amp; AI Solutions Built Around Your Products
            </h1>
            <p className="text-base leading-relaxed text-[#433A4D] sm:text-lg">
              Every product looks different under a camera. We choose the
              simplest, most dependable vision method for your parts, lighting,
              and quality standards.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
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

      <section id="defect-detection" className="border-b-2 border-[#240747] py-16">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
          <div className="mb-10 max-w-2xl space-y-2">
            <span className="rooted-eyebrow">How Cameras Check Parts</span>
            <h2 className="font-display text-3xl font-extrabold text-[#240747]">
              Different Ways AI Can Inspect Your Products
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {CV_METHODS.map((m) => (
              <div key={m.title} className="rooted-card p-6">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-[#240747] bg-[#F6851B] text-[#240747]">
                  <m.icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 font-display text-xl font-bold text-[#240747]">
                  {m.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#5C5266]">
                  {m.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-[#F0DCC8]/45 py-16">
        <div className="mx-auto max-w-[1320px] space-y-6 px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <span className="rooted-eyebrow">See It In Action</span>
            <h2 className="mt-1 font-display text-3xl font-extrabold text-[#240747]">
              Clear Visual Highlights for Quality Teams
            </h2>
          </div>
          <RootedInspectShowcase />
        </div>
      </section>
    </div>
  );
}

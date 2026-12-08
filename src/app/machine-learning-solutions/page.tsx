"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Database, Gauge, GitBranch, Sliders } from "lucide-react";
import { useModal } from "@/context/ModalContext";

export default function MachineLearningSolutionsPage() {
  const { openLeadModal } = useModal();

  return (
    <div className="bg-[#FAF7F4] text-[#1E1926]">
      <section className="border-b-2 border-[#240747] bg-[#F9EFE9] py-14 lg:py-20">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl space-y-5">
            <span className="rooted-eyebrow">Custom AI Models</span>
            <h1 className="font-display text-4xl font-extrabold tracking-tight text-[#240747] sm:text-5xl">
              Practical Machine Learning Trained on Your Part Samples
            </h1>
            <p className="text-base leading-relaxed text-[#433A4D] sm:text-lg">
              We prepare sample images, train and test inspection models, and
              keep things simple so your system runs reliably on the shop floor.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <button type="button" onClick={openLeadModal} className="rooted-btn rooted-btn-primary">
                Discuss Your Project
                <ArrowRight className="h-4 w-4" />
              </button>
              <Link href="/how-we-work" className="rooted-btn rooted-btn-secondary">
                How We Test Samples
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className="py-16">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {[
              {
                icon: Database,
                title: "Organizing & Labeling Sample Photos",
                desc: "We help gather clear images of good parts and defective parts and mark exactly what matters.",
              },
              {
                icon: GitBranch,
                title: "Building & Tuning the Model",
                desc: "We use the right method for your problem — avoiding unnecessary complexity when a simpler check works better.",
              },
              {
                icon: Gauge,
                title: "Testing With Real Examples",
                desc: "We check how the model performs on fresh samples before recommending any factory deployment.",
              },
              {
                icon: Sliders,
                title: "Keeping Speed & Accuracy Balanced",
                desc: "We tune thresholds and speed so the inspection matches your production pace.",
              },
            ].map((item) => (
              <div key={item.title} className="rooted-card p-6">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-[#240747] bg-[#F6851B] text-[#240747]">
                  <item.icon className="h-5 w-5" />
                </div>
                <h2 className="mt-4 font-display text-xl font-bold text-[#240747]">
                  {item.title}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[#5C5266]">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-8 flex flex-wrap gap-4 rounded-2xl border-2 border-[#240747] bg-[#F5E6C8] p-6">
            {[
              "Honest sample check first",
              "Clear test results before investing more",
              "Ongoing updates when parts change",
            ].map((pt) => (
              <span key={pt} className="inline-flex items-center gap-2 text-sm font-bold text-[#240747]">
                <CheckCircle2 className="h-4 w-4 text-[#F6851B]" />
                {pt}
              </span>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

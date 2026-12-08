"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, Compass, Cpu, Eye, Handshake, Layers, MapPin } from "lucide-react";
import { useModal } from "@/context/ModalContext";

export default function AboutPage() {
  const { openLeadModal } = useModal();

  return (
    <div className="bg-[#FAF7F4] text-[#1E1926]">
      <section className="border-b-2 border-[#240747] bg-[#F9EFE9] py-14 lg:py-20">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl space-y-5">
            <span className="rooted-eyebrow">About RootedAI</span>
            <h1 className="font-display text-4xl font-extrabold tracking-tight text-[#240747] sm:text-5xl">
              Practical AI Built for Real Factories.
            </h1>
            <p className="text-base leading-relaxed text-[#433A4D] sm:text-lg">
              RootedAI exists to make artificial intelligence practical for
              real-world manufacturing. We combine machine learning, computer
              vision and software engineering to build inspection systems that
              help factories improve quality control.
            </p>
          </div>
        </div>
      </section>

      <section className="border-b-2 border-[#240747] py-16">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {[
              {
                icon: Compass,
                title: "Focused on Manufacturing",
                desc: "We focus on camera-based quality inspection for factories rather than building generic consumer apps or chatbots.",
              },
              {
                icon: Eye,
                title: "Visual Inspection Engineering",
                desc: "We combine cameras, lighting advice, and custom AI models to help spot scratches, dents, cracks, and missing parts.",
              },
              {
                icon: Cpu,
                title: "Built to Run Smoothly",
                desc: "Every model is paired with clear operator review screens and practical software your factory team can actually use.",
              },
              {
                icon: Layers,
                title: "Honest Feasibility First",
                desc: "We always test real product samples in a pilot first rather than making unrealistic promises upfront.",
              },
              {
                icon: Handshake,
                title: "Working Alongside Your Team",
                desc: "We collaborate closely with plant managers and quality teams so people stay in control of inspection decisions.",
              },
              {
                icon: MapPin,
                title: "Serving Indian Manufacturing",
                desc: "Working with manufacturers in Hosur, Bengaluru, Chennai, Coimbatore, Salem, and industrial hubs across India.",
              },
            ].map((item) => (
              <div key={item.title} className="rooted-card p-6">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-[#240747] bg-[#F6851B] text-[#240747]">
                  <item.icon className="h-5 w-5" />
                </div>
                <h2 className="mt-4 font-display text-lg font-bold text-[#240747]">
                  {item.title}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[#5C5266]">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-white py-16">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-6 rounded-[24px] border-2 border-[#240747] bg-[#F5E6C8] p-8 shadow-[6px_6px_0_#240747] sm:p-10 lg:flex-row lg:items-center">
            <div className="max-w-xl space-y-2">
              <span className="rooted-eyebrow">Work With Us</span>
              <h2 className="font-display text-2xl font-extrabold text-[#240747] sm:text-3xl">
                Explore Whether Camera Inspection Fits Your Line
              </h2>
              <p className="text-sm text-[#433A4D]">
                Tell us what components you make and what visual defects your
                team checks today.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <button type="button" onClick={openLeadModal} className="rooted-btn rooted-btn-primary">
                Discuss Your Inspection Needs
                <ArrowRight className="h-4 w-4" />
              </button>
              <Link href="/rooted-inspect" className="rooted-btn rooted-btn-dark">
                Meet Rooted Inspect
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, Activity, Camera, Code2, Cpu, Database, Server } from "lucide-react";
import { useModal } from "@/context/ModalContext";

const INTEGRATION_PILLARS = [
  {
    icon: Camera,
    title: "Camera & Lighting Setup",
    desc: "Connecting cameras and inspection lights so every part photo comes out clear and consistent.",
  },
  {
    icon: Code2,
    title: "Simple Operator Screens",
    desc: "Easy-to-read screens showing Pass, Review, or Defect with clear highlights on the part.",
  },
  {
    icon: Database,
    title: "Connecting to Factory Records",
    desc: "Saving inspection photos and results into your existing logs or reporting tools where needed.",
  },
  {
    icon: Cpu,
    title: "Local Shop-Floor Computing",
    desc: "Running checks right at the inspection station when fast decisions or offline use are needed.",
  },
  {
    icon: Server,
    title: "On-Site or Cloud Options",
    desc: "Flexible setup on factory computers, local servers, or cloud environments depending on your IT rules.",
  },
  {
    icon: Activity,
    title: "Ongoing Support & Maintenance",
    desc: "Monitoring the system over time and updating models when new product versions arrive.",
  },
];

export default function AIIntegrationDeploymentPage() {
  const { openLeadModal } = useModal();

  return (
    <div className="bg-[#FAF7F4] text-[#1E1926]">
      <section className="border-b-2 border-[#240747] bg-[#F9EFE9] py-14 lg:py-20">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl space-y-5">
            <span className="rooted-eyebrow">Automation &amp; Integration</span>
            <h1 className="font-display text-4xl font-extrabold tracking-tight text-[#240747] sm:text-5xl">
              Inspection Automation and Factory Integration
            </h1>
            <p className="text-base leading-relaxed text-[#433A4D] sm:text-lg">
              A camera and AI model only help when they fit smoothly into how
              your factory operates. We build the software, review screens, and
              connections that make inspection practical every day.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <button type="button" onClick={openLeadModal} className="rooted-btn rooted-btn-primary">
                Discuss Integration Needs
                <ArrowRight className="h-4 w-4" />
              </button>
              <Link href="/rooted-inspect" className="rooted-btn rooted-btn-secondary">
                Meet Rooted Inspect
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className="py-16">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {INTEGRATION_PILLARS.map((item) => (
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
    </div>
  );
}

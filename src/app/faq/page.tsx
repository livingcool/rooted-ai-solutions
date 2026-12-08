"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, ChevronDown } from "lucide-react";
import { PRODUCT_FAQS } from "@/data/industrialData";

const GENERAL_FAQS = [
  ...PRODUCT_FAQS,
  {
    q: "Which manufacturing industries do you work with?",
    a: "We work with automotive component makers, CNC machining shops, plastic manufacturers, metal fabricators, and industrial component plants.",
  },
  {
    q: "How do we get started?",
    a: "Send us a short note through our Contact page telling us what you make and what defects you want to catch. We'll discuss your parts and check sample feasibility first.",
  },
];

export default function FAQPage() {
  const [open, setOpen] = useState<number | null>(0);

  return (
    <div className="bg-[#FAF7F4] text-[#1E1926]">
      <section className="border-b-2 border-[#240747] bg-[#F9EFE9] py-14">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl space-y-3">
            <span className="rooted-eyebrow">FAQ</span>
            <h1 className="font-display text-4xl font-extrabold text-[#240747] sm:text-5xl">
              Frequently Asked Questions
            </h1>
            <p className="text-sm text-[#433A4D] sm:text-base">
              Simple answers about how camera inspection works and how to start
              a small pilot.
            </p>
          </div>
        </div>
      </section>

      <section className="py-16">
        <div className="mx-auto max-w-4xl space-y-3 px-4 sm:px-6">
          {GENERAL_FAQS.map((faq, idx) => {
            const isOpen = open === idx;
            return (
              <div
                key={faq.q}
                className="overflow-hidden rounded-2xl border-2 border-[#240747] bg-white shadow-[3px_3px_0_#240747]"
              >
                <button
                  type="button"
                  onClick={() => setOpen(isOpen ? null : idx)}
                  className="flex w-full items-center justify-between gap-4 px-6 py-4 text-left"
                >
                  <span className="font-display text-base font-bold text-[#240747]">
                    {faq.q}
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-[#240747] transition-transform ${
                      isOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="border-t border-[#240747]/15 bg-[#F9EFE9] px-6 py-4 text-sm leading-relaxed text-[#433A4D]">
                    {faq.a}
                  </div>
                )}
              </div>
            );
          })}

          <div className="mt-8 flex flex-col justify-between gap-4 rounded-[24px] border-2 border-[#240747] bg-[#F5E6C8] p-6 shadow-[5px_5px_0_#240747] sm:flex-row sm:items-center">
            <div>
              <h2 className="font-display text-xl font-bold text-[#240747]">
                Still have a question about your product?
              </h2>
              <p className="mt-1 text-xs text-[#433A4D]">
                Send us a quick message and our team will reply.
              </p>
            </div>
            <Link href="/contact" className="rooted-btn rooted-btn-primary">
              Contact Us
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}

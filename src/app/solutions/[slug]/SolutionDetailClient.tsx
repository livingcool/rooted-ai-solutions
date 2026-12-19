"use client";

import Link from "next/link";
import { ArrowLeft, ArrowRight, CheckCircle2, Layers } from "lucide-react";
import { ProblemSolution, PROBLEM_SOLUTIONS } from "@/data/problemSolutions";
import { useModal } from "@/context/ModalContext";

interface Props {
  solution: ProblemSolution;
}

export default function SolutionDetailClient({ solution }: Props) {
  const { openLeadModal } = useModal();
  const related = PROBLEM_SOLUTIONS.filter(
    (s) => s.slug !== solution.slug && s.track === solution.track
  ).slice(0, 3);

  return (
    <div className="bg-[#FAF7F4] text-[#1E1926]">
      <section className="border-b-2 border-[#240747] bg-[#F9EFE9] py-14 lg:py-20">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8 space-y-5">
          <Link
            href="/solutions"
            className="inline-flex items-center gap-1.5 font-mono text-xs font-bold uppercase tracking-wider text-[#240747] no-underline hover:text-[#F6851B]"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> All Solutions
          </Link>

          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-[#240747] bg-[#F6851B] px-3 py-0.5 font-mono text-[11px] font-bold uppercase text-[#1E1926]">
              {solution.track}
            </span>
            <span className="rooted-eyebrow">{solution.eyebrow}</span>
          </div>

          <h1 className="max-w-4xl font-display text-3xl font-extrabold tracking-tight text-[#240747] sm:text-5xl">
            {solution.title}
          </h1>

          <p className="max-w-3xl text-base leading-relaxed text-[#433A4D] sm:text-lg">
            {solution.summary}
          </p>

          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="button"
              onClick={openLeadModal}
              className="rooted-btn rooted-btn-primary"
            >
              Scope This Solution <ArrowRight className="h-4 w-4" />
            </button>
            <Link
              href={solution.relatedServiceHref}
              className="rooted-btn rooted-btn-secondary"
            >
              {solution.relatedServiceLabel}
            </Link>
          </div>
        </div>
      </section>

      <section className="py-16">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8 space-y-12">
          {/* Problem & Why Generic Fails */}
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div className="rooted-card p-7 space-y-3">
              <span className="font-mono text-xs font-bold uppercase tracking-wider text-[#9E4000]">
                The Operational Challenge
              </span>
              <h2 className="font-display text-2xl font-extrabold text-[#240747]">
                What Breaks Today
              </h2>
              <p className="text-sm leading-relaxed text-[#433A4D]">
                {solution.problemStatement}
              </p>
            </div>

            <div className="rooted-card-cream p-7 space-y-3">
              <span className="font-mono text-xs font-bold uppercase tracking-wider text-[#9E4000]">
                Why Off-the-Shelf Falls Short
              </span>
              <h2 className="font-display text-2xl font-extrabold text-[#240747]">
                Why Generic Tools Miss the Mark
              </h2>
              <p className="text-sm leading-relaxed text-[#433A4D]">
                {solution.whyGenericFails}
              </p>
            </div>
          </div>

          {/* Engineering Architecture */}
          <div className="space-y-4">
            <h2 className="font-display text-2xl font-extrabold text-[#240747]">
              How RootedAI Engineers This System
            </h2>
            <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
              {solution.architectureSteps.map((step, idx) => (
                <div key={step.title} className="rooted-card p-6 space-y-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl border-2 border-[#240747] bg-[#F6851B] font-mono text-xs font-black text-[#1E1926]">
                    0{idx + 1}
                  </div>
                  <h3 className="font-display text-lg font-extrabold text-[#240747]">
                    {step.title}
                  </h3>
                  <p className="text-sm leading-relaxed text-[#5C5266]">
                    {step.detail}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Deliverables & Industries */}
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div className="rooted-card-cream p-7 space-y-4">
              <div className="flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-wider text-[#240747]">
                <Layers className="h-4 w-4 text-[#F6851B]" /> Concrete Deliverables
              </div>
              <ul className="space-y-2.5">
                {solution.deliverables.map((d) => (
                  <li
                    key={d}
                    className="flex items-start gap-2.5 text-sm font-bold text-[#240747]"
                  >
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#F6851B]" />
                    {d}
                  </li>
                ))}
              </ul>
            </div>

            <div className="rooted-card p-7 space-y-4">
              <span className="font-mono text-xs font-bold uppercase tracking-wider text-[#9E4000]">
                Target Sectors
              </span>
              <div className="flex flex-wrap gap-2">
                {solution.industries.map((ind) => (
                  <span
                    key={ind}
                    className="rounded-full border-2 border-[#240747] bg-[#F9EFE9] px-3.5 py-1.5 text-xs font-bold text-[#240747]"
                  >
                    {ind}
                  </span>
                ))}
              </div>
              <div className="pt-3 border-t border-[#240747]/15">
                <p className="text-sm text-[#433A4D] mb-3">
                  Ready to evaluate feasibility or technical architecture for your team?
                </p>
                <button
                  type="button"
                  onClick={openLeadModal}
                  className="rooted-btn rooted-btn-primary"
                >
                  Book a Scoping Call <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          {/* FAQs */}
          <div className="rounded-2xl border-2 border-[#240747] bg-white p-7 shadow-[5px_5px_0_#240747] space-y-4">
            <h2 className="font-display text-2xl font-extrabold text-[#240747]">
              Frequently Asked Questions
            </h2>
            <div className="divide-y divide-[#240747]/15">
              {solution.faqs.map((faq) => (
                <div key={faq.question} className="py-4 first:pt-0 last:pb-0">
                  <h3 className="font-display text-base font-bold text-[#240747]">
                    {faq.question}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#5C5266]">
                    {faq.answer}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Related Solutions */}
          {related.length > 0 && (
            <div className="space-y-4">
              <h2 className="font-display text-xl font-extrabold text-[#240747]">
                Related {solution.track} Solutions
              </h2>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                {related.map((item) => (
                  <Link
                    key={item.slug}
                    href={`/solutions/${item.slug}`}
                    className="rooted-card-cream p-5 no-underline space-y-2"
                  >
                    <span className="font-mono text-[10px] font-bold uppercase text-[#9E4000]">
                      {item.eyebrow}
                    </span>
                    <h3 className="font-display text-base font-extrabold text-[#240747]">
                      {item.title}
                    </h3>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

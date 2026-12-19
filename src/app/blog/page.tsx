"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, Calendar, Clock } from "lucide-react";
import { blogPosts } from "@/data/blogPosts";
import { useModal } from "@/context/ModalContext";

export default function BlogListing() {
  const { openLeadModal } = useModal();
  const [activeCategory, setActiveCategory] = useState<string>("All");

  const categories = [
    "All",
    "Software & ML",
    "AI Agents",
    "Visual Inspection",
    "Feasibility Guide",
    "Applications",
  ];
  const filteredPosts =
    activeCategory === "All"
      ? blogPosts
      : blogPosts.filter((p) => p.category === activeCategory);

  return (
    <div className="bg-[#FAF7F4] text-[#1E1926]">
      <section className="border-b-2 border-[#240747] bg-[#F9EFE9] py-14 lg:py-20">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl space-y-4">
            <span className="rooted-eyebrow">Insights &amp; Guides</span>
            <h1 className="font-display text-4xl font-extrabold tracking-tight text-[#240747] sm:text-5xl">
              Guides on Applied ML, Software &amp; Visual AI
            </h1>
            <p className="text-base leading-relaxed text-[#433A4D] sm:text-lg">
              Practical engineering articles for founders, CTOs, plant heads, and
              quality managers building production ML, AI agents, and camera inspection systems.
            </p>
          </div>
        </div>
      </section>

      <section className="py-14 lg:py-16">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
          <div className="mb-8 flex flex-wrap gap-2">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveCategory(cat)}
                className={`rounded-full border-2 border-[#240747] px-4 py-1.5 font-display text-xs font-bold transition ${
                  activeCategory === cat
                    ? "bg-[#240747] text-[#F9EFE9]"
                    : "bg-white text-[#240747] hover:bg-[#F0DCC8]"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            {filteredPosts.map((post) => (
              <Link
                key={post.id}
                href={`/blog/${post.slug}`}
                className="rooted-card flex flex-col justify-between p-6 no-underline"
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="nb-tag nb-tag-orange">{post.category}</span>
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#5C5266]">
                      <Clock className="h-3.5 w-3.5" />
                      {post.read_time}
                    </span>
                  </div>

                  <h2 className="font-display text-xl font-bold leading-snug text-[#240747]">
                    {post.title}
                  </h2>

                  <p className="text-sm leading-relaxed text-[#5C5266]">
                    {post.excerpt}
                  </p>
                </div>

                <div className="mt-6 flex items-center justify-between border-t border-[#240747]/15 pt-4 text-xs font-bold text-[#240747]">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[#5C5266]">
                    <Calendar className="h-3.5 w-3.5 text-[#F6851B]" />
                    {post.date}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[#240747]">
                    Read <ArrowRight className="h-3.5 w-3.5 text-[#F6851B]" />
                  </span>
                </div>
              </Link>
            ))}
          </div>

          <div className="mt-12 flex flex-col justify-between gap-4 rounded-[24px] border-2 border-[#240747] bg-[#F5E6C8] p-6 shadow-[5px_5px_0_#240747] sm:flex-row sm:items-center sm:p-8">
            <div className="flex items-start gap-3">
              <BookOpen className="mt-1 h-5 w-5 shrink-0 text-[#F6851B]" />
              <div>
                <h2 className="font-display text-xl font-bold text-[#240747]">
                  Want to discuss a specific defect on your line?
                </h2>
                <p className="mt-1 text-sm text-[#433A4D]">
                  Tell us what you manufacture and we will share honest feedback.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={openLeadModal}
              className="rooted-btn rooted-btn-primary shrink-0"
            >
              Discuss Your Inspection Needs
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Briefcase, Camera, Cpu, Factory, MapPin, Users } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { CAREER_ROLE_PROFILES } from "@/data/careersData";

interface ActiveJob {
  id: string;
  title: string;
  department?: string;
  type?: string;
  location?: string;
  description?: string;
}

const FALLBACK_JOBS: ActiveJob[] = Object.values(CAREER_ROLE_PROFILES).map((r) => ({
  id: r.jobId,
  title: r.title,
  department: r.department,
  type: r.type,
  location: r.location,
  description: r.summary,
}));

const VALUES = [
  {
    icon: Camera,
    title: "Real Factory Problems",
    desc: "We build camera and AI inspection systems for real parts on real shop floors — not toy demos.",
  },
  {
    icon: Cpu,
    title: "Working Products Over Hype",
    desc: "We care about building usable software and reliable inspection tools rather than academic slides.",
  },
  {
    icon: Factory,
    title: "Built for Indian Manufacturing",
    desc: "Operating from Hosur and remotely across India to help quality teams and plant heads modernize inspection.",
  },
];

export default function CareersPage() {
  const [jobs, setJobs] = useState<ActiveJob[]>(FALLBACK_JOBS);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchJobs = async () => {
      try {
        const { data, error } = await supabase
          .from("jobs" as any)
          .select("id, title, department, type, location, description")
          .eq("is_active", true)
          .order("created_at", { ascending: true });

        if (!error && Array.isArray(data) && data.length > 0) {
          setJobs(data as unknown as ActiveJob[]);
        }
      } catch (err) {
        console.error("Error fetching active jobs:", err);
      } finally {
        setLoading(false);
      }
    };

    fetchJobs();
  }, []);

  return (
    <div className="bg-[#FAF7F4] text-[#1E1926]">
      {/* Hero */}
      <section className="border-b-2 border-[#240747] bg-[#F9EFE9] py-14 lg:py-20">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
            <div className="space-y-5 lg:col-span-8">
              <span className="rooted-eyebrow">Careers at RootedAI</span>
              <h1 className="font-display text-4xl font-extrabold tracking-tight text-[#240747] sm:text-5xl lg:text-6xl">
                Build Practical AI for{" "}
                <span className="text-[#F6851B]">Real Manufacturing.</span>
              </h1>
              <p className="max-w-2xl text-base leading-relaxed text-[#433A4D] sm:text-lg">
                We are building camera-based quality inspection systems for
                Indian manufacturing companies. Join a focused team turning
                computer vision into reliable factory tools.
              </p>
              <div className="flex flex-wrap items-center gap-4 pt-2">
                <a href="#open-roles" className="rooted-btn rooted-btn-primary">
                  View Open Positions
                  <ArrowRight className="h-4 w-4" />
                </a>
                <span className="inline-flex items-center gap-2 font-mono text-xs font-bold uppercase text-[#240747]/70">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                  {jobs.length} Active Opening{jobs.length === 1 ? "" : "s"}
                </span>
              </div>
            </div>

            <div className="rounded-[24px] border-2 border-[#240747] bg-white p-6 shadow-[6px_6px_0_#240747] lg:col-span-4">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl border-2 border-[#240747] bg-[#F6851B] text-[#240747]">
                <Users className="h-5 w-5" />
              </div>
              <h2 className="mt-4 font-display text-xl font-bold text-[#240747]">
                What We Value
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#5C5266]">
                Practical engineering, honest customer conversations, and
                shipping tools that factory teams can rely on every day.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Values */}
      <section className="border-b-2 border-[#240747] bg-[#F0DCC8]/45 py-14">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            {VALUES.map((v) => (
              <div key={v.title} className="rooted-card p-6">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-[#240747] bg-[#F6851B] text-[#240747]">
                  <v.icon className="h-5 w-5" />
                </div>
                <h2 className="mt-4 font-display text-lg font-bold text-[#240747]">
                  {v.title}
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-[#5C5266]">
                  {v.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Open Roles */}
      <section id="open-roles" className="py-16 lg:py-20">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
          <div className="mb-10 space-y-2">
            <span className="rooted-eyebrow">Open Positions</span>
            <h2 className="font-display text-3xl font-extrabold text-[#240747]">
              Current Hiring Priorities
            </h2>
            <p className="text-sm text-[#5C5266]">
              Select a role below to read the full responsibilities, skills, and
              first 90-day focus before applying.
            </p>
          </div>

          <div className="space-y-5">
            {loading && jobs.length === 0 ? (
              <div className="rounded-2xl border-2 border-[#240747]/20 bg-white p-8 text-center text-sm text-[#5C5266]">
                Loading open positions...
              </div>
            ) : jobs.length === 0 ? (
              <div className="rounded-2xl border-2 border-dashed border-[#240747]/25 bg-white p-10 text-center">
                <p className="font-display text-base font-bold text-[#240747]">
                  No open positions at this moment.
                </p>
              </div>
            ) : (
              jobs.map((role) => {
                const profile = CAREER_ROLE_PROFILES[role.id];
                const targetHref = `/careers/${profile?.slug || role.id}`;

                return (
                  <div
                    key={role.id}
                    className="rooted-card flex flex-col justify-between gap-6 p-6 sm:p-8 md:flex-row md:items-center"
                  >
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="nb-tag nb-tag-orange">
                          {profile?.priorityBadge || role.department || "Hiring"}
                        </span>
                        <span className="nb-tag">
                          {role.type || "Full-time"}
                        </span>
                      </div>

                      <h3 className="font-display text-2xl font-extrabold text-[#240747]">
                        {role.title}
                      </h3>

                      <p className="max-w-2xl text-sm leading-relaxed text-[#5C5266]">
                        {profile?.summary || role.description}
                      </p>

                      <div className="flex flex-wrap items-center gap-5 pt-1 text-xs font-semibold text-[#240747]/75">
                        <span className="inline-flex items-center gap-1.5">
                          <MapPin className="h-3.5 w-3.5 text-[#F6851B]" />
                          {role.location || "Remote & Hosur, Tamil Nadu"}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <Briefcase className="h-3.5 w-3.5 text-[#F6851B]" />
                          {role.department || "Team"}
                        </span>
                      </div>
                    </div>

                    <Link
                      href={targetHref}
                      className="rooted-btn rooted-btn-primary shrink-0"
                    >
                      View Role &amp; Apply
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </div>
                );
              })
            )}
          </div>

          <div className="mt-12 flex flex-col justify-between gap-4 rounded-[24px] border-2 border-[#240747] bg-[#F5E6C8] p-6 shadow-[5px_5px_0_#240747] sm:flex-row sm:items-center sm:p-8">
            <div>
              <h3 className="font-display text-xl font-bold text-[#240747]">
                Built real computer vision or industrial sales systems?
              </h3>
              <p className="mt-1 text-sm text-[#433A4D]">
                You can also write to us directly with your work samples or CV.
              </p>
            </div>
            <a href="mailto:info@rootedai.co.in" className="rooted-btn rooted-btn-dark shrink-0">
              Email info@rootedai.co.in
              <ArrowRight className="h-4 w-4" />
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}

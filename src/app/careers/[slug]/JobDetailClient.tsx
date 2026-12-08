"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  Briefcase,
  CheckCircle2,
  Clock,
  MapPin,
  Target,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { JobApplicationForm } from "@/components/hiring/JobApplicationForm";
import type { RoleDetailProfile } from "@/data/careersData";

const PRIORITY_BADGE: Record<string, string> = {
  Essential: "bg-[#F6851B] text-[#240747] border-[#240747]",
  Important: "bg-[#F5E6C8] text-[#240747] border-[#240747]",
  Useful: "bg-white text-[#240747] border-[#240747]/30",
};

export default function JobDetailClient({
  job,
  profile,
}: {
  job: any;
  profile?: RoleDetailProfile;
}) {
  const [isApplyOpen, setIsApplyOpen] = useState(false);

  const title = profile?.title || job.title;
  const location = profile?.location || job.location || "Hybrid / On-site";
  const type = profile?.type || job.type || "Full-time";
  const department = profile?.department || job.department || "Team";

  return (
    <div className="min-h-screen bg-[#FAF7F4] text-[#1E1926]">
      {/* Header */}
      <header className="border-b-2 border-[#240747] bg-[#F9EFE9] py-12 lg:py-16">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
          <Link
            href="/careers"
            className="rooted-btn rooted-btn-secondary mb-8 px-4 py-2 text-xs"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Careers
          </Link>

          <div className="max-w-4xl space-y-5">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="nb-tag nb-tag-orange">
                {profile?.priorityBadge || department}
              </span>
              <span className="nb-tag">{type}</span>
            </div>

            <h1 className="font-display text-3xl font-extrabold leading-tight tracking-tight text-[#240747] sm:text-4xl lg:text-5xl">
              {title}
            </h1>

            {profile?.alternativeTitles && (
              <p className="text-xs font-medium text-[#5C5266]">
                <strong className="text-[#240747]">Alternative titles:</strong>{" "}
                {profile.alternativeTitles.join(" · ")}
              </p>
            )}

            <p className="text-base leading-relaxed text-[#433A4D]">
              {profile?.summary || job.description}
            </p>

            <div className="flex flex-wrap items-center gap-6 border-t border-[#240747]/15 pt-4 text-xs font-bold text-[#240747]/75">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-4 w-4 text-[#F6851B]" />
                {location}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Briefcase className="h-4 w-4 text-[#F6851B]" />
                {department}
              </span>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="py-14 lg:py-16">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
            {/* Sidebar Apply Box */}
            <aside className="lg:order-last lg:col-span-4">
              <div className="sticky top-28 space-y-6">
                <div className="rounded-[24px] border-2 border-[#240747] bg-[#240747] p-7 text-[#F9EFE9] shadow-[6px_6px_0_#F6851B]">
                  <h2 className="font-display text-2xl font-bold text-[#F9EFE9]">
                    Apply for This Role
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-[#F9EFE9]/80">
                    Share your resume, GitHub or project portfolio, and a brief
                    note on relevant work you have built or sold.
                  </p>

                  <Dialog open={isApplyOpen} onOpenChange={setIsApplyOpen}>
                    <DialogTrigger asChild>
                      <Button
                        size="lg"
                        className="mt-6 w-full rounded-xl border-2 border-[#240747] bg-[#F6851B] py-6 font-display text-base font-extrabold text-[#240747] hover:bg-[#F9EFE9]"
                      >
                        Apply Now
                      </Button>
                    </DialogTrigger>
                    <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto border-2 border-[#240747] bg-[#F9EFE9] p-0">
                      <div className="sticky top-0 z-10 border-b-2 border-[#240747] bg-[#240747] p-6">
                        <h2 className="font-display text-xl font-bold text-[#F9EFE9]">
                          Application Form
                        </h2>
                        <p className="mt-1 font-mono text-xs uppercase text-[#F6851B]">
                          Role: {title}
                        </p>
                      </div>
                      <div className="p-6 sm:p-8">
                        <JobApplicationForm
                          jobId={job.id}
                          jobTitle={title}
                          onSuccess={() => setIsApplyOpen(false)}
                        />
                      </div>
                    </DialogContent>
                  </Dialog>

                  <div className="mt-6 space-y-2.5 border-t border-[#F9EFE9]/15 pt-5 text-xs text-[#F9EFE9]/85">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-[#F6851B]" />
                      <span>Direct review by RootedAI leadership</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-[#F6851B]" />
                      <span>Practical skills valued over formal degrees</span>
                    </div>
                  </div>
                </div>

                <div className="rounded-[24px] border-2 border-[#240747] bg-white p-6 shadow-[4px_4px_0_#240747]">
                  <span className="rooted-eyebrow">Questions?</span>
                  <p className="mt-2 text-xs leading-relaxed text-[#5C5266]">
                    Have a question before applying? Reach out at:
                  </p>
                  <a
                    href="mailto:info@rootedai.co.in"
                    className="mt-2 block font-display text-sm font-bold text-[#240747] underline decoration-[#F6851B]"
                  >
                    info@rootedai.co.in
                  </a>
                </div>
              </div>
            </aside>

            {/* Left Detailed Breakdown */}
            <div className="space-y-10 lg:col-span-8">
              {profile ? (
                <>
                  {/* Responsibilities */}
                  <section className="space-y-4">
                    <h2 className="font-display text-2xl font-extrabold text-[#240747]">
                      What You Will Be Responsible For
                    </h2>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {profile.responsibilities.map((r) => (
                        <div
                          key={r.area}
                          className="rounded-xl border-2 border-[#240747]/15 bg-white p-4"
                        >
                          <span className="block font-display text-sm font-bold text-[#240747]">
                            {r.area}
                          </span>
                          <p className="mt-1 text-xs leading-relaxed text-[#5C5266]">
                            {r.detail}
                          </p>
                        </div>
                      ))}
                    </div>
                  </section>

                  {/* Skills Matrix (for ML/CV Engineer) */}
                  {profile.skills && (
                    <section className="space-y-4">
                      <h2 className="font-display text-2xl font-extrabold text-[#240747]">
                        Skills We Look For
                      </h2>
                      <div className="flex flex-wrap gap-2.5">
                        {profile.skills.map((s) => (
                          <span
                            key={s.skill}
                            className={`inline-flex items-center gap-2 rounded-xl border-2 px-3.5 py-2 text-xs font-bold ${
                              PRIORITY_BADGE[s.priority]
                            }`}
                          >
                            <span>{s.skill}</span>
                            <span className="font-mono text-[10px] uppercase opacity-75">
                              · {s.priority}
                            </span>
                          </span>
                        ))}
                      </div>
                      {profile.selectionPhilosophy && (
                        <div className="rounded-2xl border-2 border-[#240747] bg-[#F9EFE9] p-5 space-y-2">
                          {profile.selectionPhilosophy.map((note) => (
                            <p
                              key={note}
                              className="flex items-start gap-2 text-sm text-[#240747]"
                            >
                              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#F6851B]" />
                              <span>{note}</span>
                            </p>
                          ))}
                        </div>
                      )}
                    </section>
                  )}

                  {/* Target Industries & Decision Makers (for BDE) */}
                  {profile.targetIndustries && (
                    <section className="space-y-4">
                      <h2 className="font-display text-2xl font-extrabold text-[#240747]">
                        Target Manufacturing Sectors
                      </h2>
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        {profile.targetIndustries.map((ind) => (
                          <div
                            key={ind.sector}
                            className="rounded-2xl border-2 border-[#240747]/15 bg-white p-5"
                          >
                            <div className="flex items-center gap-2 font-display text-base font-bold text-[#240747]">
                              <Target className="h-4 w-4 text-[#F6851B]" />
                              {ind.sector}
                            </div>
                            <p className="mt-1.5 text-xs leading-relaxed text-[#5C5266]">
                              {ind.problem}
                            </p>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                  {profile.decisionMakers && (
                    <section className="space-y-4">
                      <h2 className="font-display text-2xl font-extrabold text-[#240747]">
                        Who You Will Contact Inside Factories
                      </h2>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {profile.decisionMakers.map((dm) => (
                          <div
                            key={dm.title}
                            className="rounded-xl border border-[#240747]/15 bg-[#F9EFE9] p-4"
                          >
                            <div className="flex items-center gap-2 font-display text-sm font-bold text-[#240747]">
                              <Users className="h-4 w-4 text-[#F6851B]" />
                              {dm.title}
                            </div>
                            <p className="mt-1 text-xs text-[#5C5266]">{dm.why}</p>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                  {profile.dailyRoutine && (
                    <section className="space-y-4">
                      <h2 className="font-display text-2xl font-extrabold text-[#240747]">
                        Initial Daily Activity Routine
                      </h2>
                      <div className="overflow-hidden rounded-2xl border-2 border-[#240747] bg-white">
                        <table className="w-full text-left text-sm">
                          <thead className="border-b-2 border-[#240747] bg-[#F0DCC8] font-mono text-xs uppercase text-[#240747]">
                            <tr>
                              <th className="px-4 py-3">Daily Activity</th>
                              <th className="px-4 py-3">Target</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#240747]/10">
                            {profile.dailyRoutine.map((row) => (
                              <tr key={row.activity}>
                                <td className="px-4 py-3 font-medium text-[#240747]">
                                  {row.activity}
                                </td>
                                <td className="px-4 py-3 font-mono text-xs font-bold text-[#E06D06]">
                                  {row.target}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </section>
                  )}

                  {/* First 90 Days Plan */}
                  <section className="space-y-4">
                    <div className="flex items-center gap-2">
                      <Clock className="h-5 w-5 text-[#F6851B]" />
                      <h2 className="font-display text-2xl font-extrabold text-[#240747]">
                        Proposed First 90 Days
                      </h2>
                    </div>

                    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                      {profile.ninetyDayPlan.map((phase) => (
                        <div
                          key={phase.period}
                          className="rounded-2xl border-2 border-[#240747] bg-white p-5 shadow-[4px_4px_0_#240747]"
                        >
                          <span className="nb-tag nb-tag-orange">
                            {phase.period}
                          </span>
                          <h3 className="mt-3 font-display text-lg font-bold text-[#240747]">
                            {phase.label}
                          </h3>
                          <ul className="mt-3 space-y-2">
                            {phase.items.map((item) => (
                              <li
                                key={item}
                                className="flex items-start gap-2 text-xs leading-relaxed text-[#433A4D]"
                              >
                                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#F6851B]" />
                                <span>{item}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>

                    {profile.ninetyDayNote && (
                      <p className="text-xs leading-relaxed text-[#5C5266]">
                        {profile.ninetyDayNote}
                      </p>
                    )}
                  </section>

                  {/* Who Should Not Apply */}
                  {profile.avoidHiringNote && (
                    <section className="rounded-2xl border-2 border-[#240747]/20 bg-[#F0DCC8]/60 p-6">
                      <div className="flex items-center gap-2 font-display text-base font-bold text-[#240747]">
                        <AlertCircle className="h-4 w-4 text-[#F6851B]" />
                        Who This Role Is Not For
                      </div>
                      <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {profile.avoidHiringNote.map((item) => (
                          <li
                            key={item}
                            className="text-xs font-medium text-[#433A4D]"
                          >
                            • {item}
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}
                </>
              ) : (
                <>
                  <section className="space-y-4">
                    <h2 className="font-display text-2xl font-extrabold text-[#240747]">
                      Role Overview
                    </h2>
                    <div className="whitespace-pre-wrap rounded-2xl border-2 border-[#240747]/15 bg-white p-6 text-sm leading-relaxed text-[#433A4D]">
                      {job.description}
                    </div>
                  </section>

                  {Array.isArray(job.requirements) && job.requirements.length > 0 && (
                    <section className="space-y-4">
                      <h2 className="font-display text-2xl font-extrabold text-[#240747]">
                        Requirements
                      </h2>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {job.requirements.map((req: string, i: number) => (
                          <div
                            key={i}
                            className="flex items-start gap-2.5 rounded-xl border-2 border-[#240747]/15 bg-white p-4 text-sm font-medium text-[#240747]"
                          >
                            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#F6851B]" />
                            <span>{req}</span>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

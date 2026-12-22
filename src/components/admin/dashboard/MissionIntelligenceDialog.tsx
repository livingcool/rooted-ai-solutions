"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  Award,
  Briefcase,
  CheckCircle2,
  Download,
  Eye,
  Loader2,
  MapPin,
  RefreshCcw,
  Sparkles,
  TrendingUp,
  Users,
  X,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { LillyLogo } from "@/components/ui/LillyLogo";
import { getStatusColor } from "@/utils/adminUtils";
import { downloadMissionReportPdf } from "@/lib/hiring/mission-report-pdf";
import type { MissionReportData } from "@/lib/hiring/mission-report";
import type { Job } from "@/types/hiring";

interface MissionIntelligenceDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  report: MissionReportData | null;
  loading: boolean;
  errorMessage: string | null;
  jobs: Job[];
  selectedJobId: string;
  onSelectJobId: (jobId: string) => void;
  onRegenerate: (jobId?: string) => void;
  onInspectCandidate: (applicationId: string) => void;
}

export function MissionIntelligenceDialog({
  open,
  onOpenChange,
  report,
  loading,
  errorMessage,
  jobs,
  selectedJobId,
  onSelectJobId,
  onRegenerate,
  onInspectCandidate,
}: MissionIntelligenceDialogProps) {
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  const handleDownloadPdf = () => {
    if (!report) return;
    setDownloadingPdf(true);
    try {
      downloadMissionReportPdf(report);
    } finally {
      setTimeout(() => setDownloadingPdf(false), 350);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-[#FAF7F4] border border-[#240747]/15 p-0 overflow-hidden max-w-5xl w-[95vw] h-[88vh] flex flex-col shadow-[0_28px_80px_-16px_rgba(36,7,71,0.42)] rounded-3xl [&>button.absolute]:hidden">
        {/* Header */}
        <div className="relative overflow-hidden bg-gradient-to-r from-[#240747] via-[#351162] to-[#240747] px-6 py-5 border-b-4 border-[#F6851B]">
          <div className="pointer-events-none absolute -top-12 right-16 h-40 w-40 rounded-full bg-[#F6851B]/20 blur-2xl" />
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
            <DialogHeader className="text-left space-y-1">
              <DialogTitle
                className="text-2xl font-black uppercase tracking-tight flex items-center gap-3"
                style={{ color: "#FFFFFF" }}
              >
                <LillyLogo size={34} />
                AI Mission Intelligence
              </DialogTitle>
              <DialogDescription
                className="text-xs font-bold uppercase tracking-widest"
                style={{ color: "rgba(249, 239, 233, 0.78)" }}
              >
                Executive candidate ranking, pipeline health &amp; tactical brief
              </DialogDescription>
            </DialogHeader>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter report by role"
                value={selectedJobId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  onSelectJobId(nextId);
                  onRegenerate(nextId);
                }}
                disabled={loading}
                className="rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-xs font-bold text-white backdrop-blur-md focus:outline-none focus:ring-2 focus:ring-[#F6851B] [&>option]:text-[#240747]"
              >
                <option value="">All Roles</option>
                {jobs.map((job) => (
                  <option key={job.id} value={job.id}>
                    {job.title}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => onRegenerate(selectedJobId)}
                disabled={loading}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-white/20 disabled:opacity-50"
              >
                <RefreshCcw
                  className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
                />
                Refresh
              </button>

              <button
                type="button"
                onClick={handleDownloadPdf}
                disabled={!report || loading || downloadingPdf}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#F6851B] to-[#FF9F43] px-4 py-2 text-xs font-black uppercase tracking-wider text-[#1E1926] shadow-md shadow-[#F6851B]/30 transition hover:brightness-105 disabled:opacity-45"
              >
                {downloadingPdf ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                Download PDF
              </button>

              <button
                type="button"
                onClick={() => onOpenChange(false)}
                aria-label="Close AI Mission Intelligence"
                className="rounded-xl p-2 text-white/85 transition hover:bg-white/15 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {loading ? (
            <div className="flex flex-col items-center justify-center h-full min-h-[320px] gap-5">
              <LillyLogo size={56} />
              <div className="text-center space-y-1.5">
                <p className="font-black text-xl text-[#240747] uppercase tracking-tight">
                  Synthesizing Mission Intelligence...
                </p>
                <p className="text-[#240747]/60 text-xs font-bold uppercase tracking-[0.18em]">
                  Ranking candidates, computing metrics, and preparing executive brief.
                </p>
              </div>
            </div>
          ) : errorMessage ? (
            <div className="rounded-2xl border-2 border-red-300 bg-red-50 p-6 text-center space-y-3">
              <AlertTriangle className="h-8 w-8 text-red-600 mx-auto" />
              <p className="text-sm font-bold text-red-900">{errorMessage}</p>
              <button
                type="button"
                onClick={() => onRegenerate(selectedJobId)}
                className="rounded-xl bg-[#240747] px-5 py-2 text-xs font-bold text-white"
              >
                Try Again
              </button>
            </div>
          ) : report ? (
            <>
              {/* Metadata bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold text-[#5C5266]">
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-[#240747] px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider text-white">
                    {report.roleFilter.title}
                  </span>
                  {report.aiEnhanced && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#FFF4EA] px-2.5 py-1 text-[10px] font-bold text-[#9E4000] ring-1 ring-[#F6851B]/40">
                      <Sparkles className="h-3 w-3 text-[#F6851B]" />
                      AI Executive Synthesis
                    </span>
                  )}
                </div>
                <span>
                  Generated{" "}
                  {new Date(report.generatedAt).toLocaleString("en-IN", {
                    timeZone: "Asia/Kolkata",
                    day: "2-digit",
                    month: "short",
                    year: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}{" "}
                  IST
                </span>
              </div>

              {/* KPI Strip */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div className="rounded-2xl bg-white p-4 border-2 border-[#240747]/12 shadow-sm">
                  <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-[#5C5266]">
                    Total Candidates
                    <Users className="h-4 w-4 text-[#240747]/60" />
                  </div>
                  <div className="mt-2 text-2xl font-black text-[#240747]">
                    {report.kpis.totalCandidates}
                  </div>
                  <div className="text-[11px] font-semibold text-[#5C5266]">
                    {report.kpis.finalInterviewCount} in Final Interview
                  </div>
                </div>

                <div className="rounded-2xl bg-white p-4 border-2 border-[#240747]/12 shadow-sm">
                  <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-[#5C5266]">
                    Active Roles
                    <Briefcase className="h-4 w-4 text-[#240747]/60" />
                  </div>
                  <div className="mt-2 text-2xl font-black text-[#240747]">
                    {report.kpis.activeRoles}
                  </div>
                  <div className="text-[11px] font-semibold text-[#5C5266]">
                    Open hiring tracks
                  </div>
                </div>

                <div className="rounded-2xl bg-white p-4 border-2 border-[#240747]/12 shadow-sm">
                  <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-[#5C5266]">
                    Avg Match Score
                    <TrendingUp className="h-4 w-4 text-[#240747]/60" />
                  </div>
                  <div className="mt-2 text-2xl font-black text-[#240747]">
                    {report.kpis.avgScore !== null
                      ? `${report.kpis.avgScore}/100`
                      : "—"}
                  </div>
                  <div className="text-[11px] font-semibold text-[#5C5266]">
                    {report.scoreBuckets.gte80} scored 80+
                  </div>
                </div>

                <div className="rounded-2xl bg-[#FFF4EA] p-4 border-2 border-[#F6851B]/45 shadow-sm">
                  <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-[#9E4000]">
                    Shortlist Ready (&ge;70)
                    <Award className="h-4 w-4 text-[#F6851B]" />
                  </div>
                  <div className="mt-2 text-2xl font-black text-[#9E4000]">
                    {report.kpis.readyCount}
                  </div>
                  <div className="text-[11px] font-semibold text-[#7A3408]">
                    {report.kpis.rejectedCount} rejected
                  </div>
                </div>
              </div>

              {/* Executive Summary */}
              <div className="rounded-2xl bg-white p-5 border-l-4 border-l-[#F6851B] border border-[#240747]/12 shadow-sm space-y-2">
                <h3 className="text-xs font-black uppercase tracking-widest text-[#240747]">
                  Executive Summary
                </h3>
                <p className="text-sm font-medium leading-relaxed text-[#240747]/85">
                  {report.executiveSummary}
                </p>
                {report.stageBreakdown.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-2">
                    {report.stageBreakdown.map((s) => (
                      <span
                        key={s.stage}
                        className="rounded-full bg-[#FAF7F4] px-2.5 py-1 text-[11px] font-bold text-[#240747] ring-1 ring-[#240747]/12"
                      >
                        {s.stage}: {s.count}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Top 3 Recommendations */}
              {report.topRecommendations.length > 0 && (
                <div className="space-y-3">
                  <h3 className="text-xs font-black uppercase tracking-widest text-[#240747]">
                    Top Candidate Spotlight
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {report.topRecommendations.map((cand) => (
                      <div
                        key={cand.applicationId}
                        className="rounded-2xl bg-white p-4 border-2 border-[#240747]/15 shadow-sm flex flex-col justify-between gap-3"
                      >
                        <div className="space-y-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#240747] text-[10px] font-black text-white shrink-0">
                                  #{cand.rank}
                                </span>
                                <h4 className="truncate text-sm font-black text-[#240747]">
                                  {cand.fullName}
                                </h4>
                              </div>
                              <p className="truncate text-[11px] font-semibold text-[#5C5266] mt-0.5">
                                {cand.roleTitle}
                              </p>
                              {cand.location && (
                                <p className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#5C5266] mt-0.5">
                                  <MapPin className="h-3 w-3 text-[#F6851B]" />
                                  {cand.location}
                                </p>
                              )}
                            </div>
                            <span className="shrink-0 rounded-lg bg-[#FFF4EA] px-2 py-1 text-xs font-black text-[#9E4000] ring-1 ring-[#F6851B]/40">
                              {cand.resumeScore ?? "—"}/100
                            </span>
                          </div>

                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#FAF7F4]">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-[#240747] to-[#F6851B]"
                              style={{
                                width: `${Math.max(
                                  5,
                                  Math.min(100, cand.resumeScore ?? 0)
                                )}%`,
                              }}
                            />
                          </div>

                          <p className="text-xs leading-relaxed text-[#240747]/80">
                            {cand.highlight}
                          </p>

                          <div className="space-y-1">
                            {cand.strengths.map((s, i) => (
                              <div
                                key={i}
                                className="flex items-start gap-1.5 text-[11px] font-semibold text-emerald-900"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                                <span>{s}</span>
                              </div>
                            ))}
                            {cand.caution && (
                              <div className="flex items-start gap-1.5 text-[11px] font-semibold text-amber-900">
                                <AlertTriangle className="h-3.5 w-3.5 text-amber-600 shrink-0 mt-0.5" />
                                <span>{cand.caution}</span>
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center justify-between pt-2 border-t border-[#240747]/10">
                          <span className={getStatusColor(cand.status)}>
                            {cand.status}
                          </span>
                          <button
                            type="button"
                            onClick={() => onInspectCandidate(cand.applicationId)}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#FAF7F4] px-2.5 py-1 text-[11px] font-bold text-[#240747] ring-1 ring-[#240747]/15 hover:bg-[#240747] hover:text-white transition"
                          >
                            <Eye className="h-3 w-3" />
                            Inspect
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Ranked Candidate Matrix */}
              <div className="rounded-2xl bg-white border border-[#240747]/15 shadow-sm overflow-hidden">
                <div className="bg-[#240747] px-5 py-3 flex items-center justify-between">
                  <h3
                    className="text-xs font-black uppercase tracking-widest"
                    style={{ color: "#FFFFFF" }}
                  >
                    Ranked Candidate Matrix ({report.rankedCandidates.length})
                  </h3>
                  <span className="text-[11px] font-semibold text-[#F9EFE9]/75">
                    Sorted by stage &amp; composite score
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-[#FAF7F4] border-b border-[#240747]/15 text-[10px] font-black uppercase tracking-wider text-[#5C5266]">
                        <th className="py-2.5 px-4 w-12">Rank</th>
                        <th className="py-2.5 px-4">Candidate</th>
                        <th className="py-2.5 px-4 w-36">Score</th>
                        <th className="py-2.5 px-4 w-40">Status</th>
                        <th className="py-2.5 px-4">Assessment Notes</th>
                        <th className="py-2.5 px-4 w-20 text-right">Profile</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#240747]/10 text-xs">
                      {report.rankedCandidates.map((row) => (
                        <tr
                          key={row.applicationId}
                          className="hover:bg-[#FAF7F4]/70 transition-colors"
                        >
                          <td className="py-2.5 px-4 font-black text-[#240747]">
                            #{row.rank}
                          </td>
                          <td className="py-2.5 px-4">
                            <div className="font-bold text-[#240747]">
                              {row.fullName}
                            </div>
                            <div className="text-[11px] text-[#5C5266]">
                              {row.roleTitle}
                              {row.location ? ` · ${row.location}` : ""}
                            </div>
                          </td>
                          <td className="py-2.5 px-4">
                            {row.resumeScore !== null ? (
                              <div className="space-y-1">
                                <span className="font-black text-[#240747]">
                                  {row.resumeScore}/100
                                </span>
                                <div className="h-1.5 w-24 overflow-hidden rounded-full bg-[#FAF7F4]">
                                  <div
                                    className={`h-full rounded-full ${
                                      row.resumeScore >= 70
                                        ? "bg-emerald-600"
                                        : row.resumeScore >= 50
                                        ? "bg-[#F6851B]"
                                        : "bg-red-500"
                                    }`}
                                    style={{ width: `${row.resumeScore}%` }}
                                  />
                                </div>
                              </div>
                            ) : (
                              <span className="text-[#5C5266] font-semibold">
                                Unscored
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-4 whitespace-nowrap">
                            <span className={getStatusColor(row.status)}>
                              {row.status}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-[#433A4D] font-medium">
                            {row.comment}
                          </td>
                          <td className="py-2.5 px-4 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                onInspectCandidate(row.applicationId)
                              }
                              className="inline-flex items-center gap-1 rounded-lg bg-[#FAF7F4] px-2.5 py-1 text-[11px] font-bold text-[#240747] ring-1 ring-[#240747]/15 hover:bg-[#240747] hover:text-white transition"
                            >
                              View
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Risks & Recommended Next Actions */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-2xl bg-amber-50/70 p-4 border border-amber-200 space-y-2">
                  <h4 className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-amber-900">
                    <AlertTriangle className="h-4 w-4 text-amber-600" />
                    Concerns &amp; Bottlenecks
                  </h4>
                  <ul className="space-y-1.5 text-xs font-medium text-amber-950">
                    {report.concernsAndRisks.map((c, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-amber-600 shrink-0" />
                        <span>{c}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-2xl bg-emerald-50/70 p-4 border border-emerald-200 space-y-2">
                  <h4 className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-emerald-900">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    Recommended Next Actions
                  </h4>
                  <ul className="space-y-1.5 text-xs font-medium text-emerald-950">
                    {report.recommendedActions.map((a, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-emerald-600 shrink-0" />
                        <span>{a}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </>
          ) : null}
        </div>

        {/* Footer */}
        <div className="border-t border-[#240747]/12 bg-white px-6 py-3.5 flex items-center justify-between gap-3">
          <span className="text-[11px] font-semibold text-[#5C5266]">
            RootedAI Talent Ops · Mission Intelligence Brief
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={!report || loading || downloadingPdf}
              className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#240747] bg-white px-4 py-2 text-xs font-bold text-[#240747] transition hover:bg-[#FAF7F4] disabled:opacity-45"
            >
              <Download className="h-3.5 w-3.5" />
              Download PDF
            </button>
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="rounded-xl bg-[#240747] px-6 py-2 text-xs font-bold text-white shadow-md shadow-[#240747]/20 transition hover:bg-[#351162]"
            >
              Acknowledge Brief
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

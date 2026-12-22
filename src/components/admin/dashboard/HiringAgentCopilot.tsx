"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  Bot,
  Briefcase,
  Check,
  CheckCircle2,
  Clipboard,
  Command,
  Eye,
  Filter,
  Loader2,
  Mail,
  MapPin,
  RotateCcw,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
  UserCheck,
  X,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import type { Job, JobApplication } from "@/types/hiring";
import type {
  AgentPlanResponse,
  AgentProposal,
  ExecutedActionResult,
  RollbackStatusEntry,
  UiCommand,
} from "@/lib/hiring/agent";

interface CopilotMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  plan?: AgentPlanResponse;
  executedResults?: ExecutedActionResult[];
  rollbackStatusUpdates?: RollbackStatusEntry[];
  undone?: boolean;
}

interface HiringAgentCopilotProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  jobs: Job[];
  applications: JobApplication[];
  activeJobId?: string;
  onApplyUiCommand: (cmd: UiCommand) => void;
  onOpenCandidate: (appId: string) => void;
  onRefresh: () => void | Promise<void>;
}

const QUICK_COMMANDS: Array<{ label: string; prompt: string }> = [
  {
    label: "Pipeline Bottlenecks & Stats",
    prompt:
      "Give me a full hiring analytics breakdown, stage counts, role averages, and highlight any bottlenecks or uncontacted high-scoring candidates.",
  },
  {
    label: "Compare Top 3 Candidates",
    prompt:
      "Compare the top 3 highest-scoring candidates side-by-side with strengths, red flags, acceptable trade-offs, and hiring verdict.",
  },
  {
    label: "Filter High Scorers (>= 70)",
    prompt:
      "Filter the applications table to show all candidates scoring 70 or above.",
  },
  {
    label: "Draft Bulk Reject (< 40)",
    prompt:
      "Find all unrejected candidates scoring below 40 and prepare a polite bulk rejection email preview.",
  },
  {
    label: "Generate Interview Questions",
    prompt:
      "Generate 5 targeted technical interview questions for our highest-scoring candidate based on their gaps and role requirements.",
  },
  {
    label: "Create New Role Draft",
    prompt:
      "Create a new Full-time Remote Senior AI Systems Engineer role in Engineering (₹18–26 LPA) with production LLM, RAG, and TypeScript requirements.",
  },
];

const RISK_STYLE: Record<string, string> = {
  low: "border-emerald-600 bg-emerald-100 text-emerald-900",
  medium: "border-amber-600 bg-amber-100 text-amber-900",
  high: "border-red-600 bg-red-100 text-red-900",
};

export function HiringAgentCopilot({
  open,
  onOpenChange,
  jobs,
  applications,
  activeJobId,
  onApplyUiCommand,
  onOpenCandidate,
  onRefresh,
}: HiringAgentCopilotProps) {
  const { toast } = useToast();
  const [promptInput, setPromptInput] = useState("");
  const [messages, setMessages] = useState<CopilotMessage[]>([]);
  const [planning, setPlanning] = useState(false);
  const [executingMsgId, setExecutingMsgId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Per-proposal candidate inclusion and editable template overrides keyed by proposal.id
  const [excludedCandidateMap, setExcludedCandidateMap] = useState<
    Record<string, Set<string>>
  >({});
  const [proposalEdits, setProposalEdits] = useState<
    Record<
      string,
      {
        subjectTemplate?: string;
        bodyTemplate?: string;
        reason?: string;
      }
    >
  >({});

  const bottomRef = useRef<HTMLDivElement | null>(null);

  // Global Cmd+K / Ctrl+K shortcut to toggle Copilot
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onOpenChange(!open);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onOpenChange, open]);

  useEffect(() => {
    if (open) {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, open, planning]);

  const getAuthHeaders = async (): Promise<Record<string, string>> => {
    const headers: Record<string, string> = {};
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (session?.access_token) {
        headers["Authorization"] = `Bearer ${session.access_token}`;
      }
    } catch (err) {
      console.error("Failed to fetch Supabase token:", err);
    }
    return headers;
  };

  const runPrompt = async (customPrompt?: string) => {
    const text = (customPrompt ?? promptInput).trim();
    if (!text || planning) return;

    const userMsg: CopilotMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      content: text,
    };

    const historyPayload = messages.slice(-6).map((m) => ({
      role: m.role,
      content: m.content,
    }));

    setMessages((prev) => [...prev, userMsg]);
    if (!customPrompt) setPromptInput("");
    setPlanning(true);

    try {
      const authHeaders = await getAuthHeaders();
      const res = await fetch("/api/admin/hiring/agent", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders,
        },
        credentials: "include",
        body: JSON.stringify({
          prompt: text,
          history: historyPayload,
          activeJobId: activeJobId || "",
        }),
      });

      const raw = await res.text();
      let data: (AgentPlanResponse & { error?: string }) | null = null;
      try {
        data = JSON.parse(raw) as AgentPlanResponse & { error?: string };
      } catch {
        throw new Error(
          `Server returned unexpected response (${res.status}).`
        );
      }

      if (!res.ok || !data) {
        throw new Error(data?.error || "Copilot failed to process command.");
      }

      if (data.uiCommand) {
        onApplyUiCommand(data.uiCommand);
      }

      const assistantMsg: CopilotMessage = {
        id: `asst-${Date.now()}`,
        role: "assistant",
        content: data.assistantMessage,
        plan: data,
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Failed to run hiring copilot.";
      toast({
        title: "Copilot Error",
        description: msg,
        variant: "destructive",
      });
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: "assistant",
          content: `Could not complete command: ${msg}`,
        },
      ]);
    } finally {
      setPlanning(false);
    }
  };

  const toggleCandidateInProposal = (proposalId: string, candidateId: string) => {
    setExcludedCandidateMap((prev) => {
      const curr = new Set(prev[proposalId] ?? []);
      if (curr.has(candidateId)) curr.delete(candidateId);
      else curr.add(candidateId);
      return { ...prev, [proposalId]: curr };
    });
  };

  const buildHydratedProposal = (proposal: AgentProposal): AgentProposal | null => {
    const excluded = excludedCandidateMap[proposal.id];
    const edit = proposalEdits[proposal.id];

    let updated: AgentProposal = { ...proposal };

    if ("applicationIds" in updated) {
      const remainingIds = updated.applicationIds.filter(
        (id) => !excluded?.has(id)
      );
      if (remainingIds.length === 0) return null;
      updated = {
        ...updated,
        applicationIds: remainingIds,
        candidatesPreview: updated.candidatesPreview.filter((c) =>
          remainingIds.includes(c.id)
        ),
      };
    }

    if (
      edit &&
      (updated.actionType === "bulk_email" ||
        updated.actionType === "bulk_reject" ||
        updated.actionType === "schedule_final_interview" ||
        updated.actionType === "assign_technical_assessment")
    ) {
      updated = {
        ...updated,
        ...(edit.subjectTemplate !== undefined
          ? { subjectTemplate: edit.subjectTemplate }
          : {}),
        ...(edit.bodyTemplate !== undefined
          ? { bodyTemplate: edit.bodyTemplate }
          : {}),
        ...(updated.actionType === "bulk_reject" && edit.reason !== undefined
          ? { reason: edit.reason }
          : {}),
      };
    }

    return updated;
  };

  const handleExecuteProposals = async (
    msgId: string,
    rawProposals: AgentProposal[]
  ) => {
    const hydrated = rawProposals
      .map(buildHydratedProposal)
      .filter((p): p is AgentProposal => p !== null);

    if (hydrated.length === 0) {
      toast({
        title: "Nothing Selected",
        description: "Select at least one candidate to execute this action.",
        variant: "destructive",
      });
      return;
    }

    setExecutingMsgId(msgId);
    try {
      const authHeaders = await getAuthHeaders();
      const res = await fetch("/api/admin/hiring/agent/execute", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders,
        },
        credentials: "include",
        body: JSON.stringify({ proposals: hydrated }),
      });

      const raw = await res.text();
      const data = JSON.parse(raw) as {
        error?: string;
        results?: ExecutedActionResult[];
        rollbackStatusUpdates?: RollbackStatusEntry[];
      };

      if (!res.ok || !data.results) {
        throw new Error(data.error || "Execution failed.");
      }

      setMessages((prev) =>
        prev.map((m) =>
          m.id === msgId
            ? {
                ...m,
                executedResults: data.results,
                rollbackStatusUpdates: data.rollbackStatusUpdates || [],
                undone: false,
              }
            : m
        )
      );

      toast({
        title: "Actions Executed",
        description: data.results.map((r) => r.summary).join(" "),
      });
      await onRefresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Execution failed.";
      toast({
        title: "Execution Error",
        description: msg,
        variant: "destructive",
      });
    } finally {
      setExecutingMsgId(null);
    }
  };

  const handleUndo = async (
    msgId: string,
    rollback: RollbackStatusEntry[]
  ) => {
    if (rollback.length === 0) return;
    setExecutingMsgId(msgId);
    try {
      const authHeaders = await getAuthHeaders();
      const res = await fetch("/api/admin/hiring/agent/execute", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders,
        },
        credentials: "include",
        body: JSON.stringify({ rollbackStatusUpdates: rollback }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Undo failed.");

      setMessages((prev) =>
        prev.map((m) => (m.id === msgId ? { ...m, undone: true } : m))
      );
      toast({
        title: "Changes Undone",
        description: `Restored ${rollback.length} candidate status(es).`,
      });
      await onRefresh();
    } catch (err) {
      toast({
        title: "Undo Failed",
        description: err instanceof Error ? err.message : "Could not undo.",
        variant: "destructive",
      });
    } finally {
      setExecutingMsgId(null);
    }
  };

  const copyQuestions = async (msgId: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(msgId);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      toast({
        title: "Copy Failed",
        description: "Clipboard permission blocked by browser.",
        variant: "destructive",
      });
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[#240747]/45 backdrop-blur-xs">
      <div className="flex h-full w-full max-w-2xl flex-col border-l-4 border-[#240747] bg-[#F9EFE9] shadow-[-10px_0_30px_rgba(36,7,71,0.35)]">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b-4 border-[#240747] bg-[#240747] px-6 py-4 text-[#F9EFE9]">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-[#F6851B] bg-[#F6851B] text-[#1E1926]">
              <Bot className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-black uppercase tracking-tight">
                  RootedAI Hiring Copilot
                </h2>
                <span className="rounded-full bg-[#F6851B] px-2 py-0.5 text-[10px] font-black uppercase text-[#1E1926]">
                  Agentic
                </span>
              </div>
              <p className="text-[11px] font-semibold text-[#F9EFE9]/70">
                {jobs.length} roles · {applications.length} applications live ·
                Preview &amp; approve before mutations
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setMessages([]);
                  setExcludedCandidateMap({});
                  setProposalEdits({});
                }}
                className="rounded-lg border border-[#F9EFE9]/30 px-2.5 py-1 text-[11px] font-bold text-[#F9EFE9]/80 hover:bg-white/10"
              >
                Clear
              </button>
            )}
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              aria-label="Close Copilot"
              className="rounded-xl border-2 border-[#F9EFE9]/30 p-1.5 text-[#F9EFE9] hover:bg-white/10"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Chat Stream */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {messages.length === 0 && (
            <div className="space-y-4">
              <div className="rounded-2xl border-2 border-[#240747] bg-white p-5 shadow-[5px_5px_0_#240747]">
                <div className="flex items-center gap-2 text-xs font-black uppercase text-[#F6851B]">
                  <Sparkles className="h-4 w-4" />
                  Command Anything in Hiring
                </div>
                <p className="mt-2 text-sm font-medium text-[#240747]/85">
                  Type any instruction—filtering, side-by-side candidate trade-offs,
                  bulk stage updates, personalized Gmail outreach/rejections,
                  technical assessments, final interview scheduling, or creating
                  new job roles. All changes and emails show a dry-run preview
                  for 1-click confirmation.
                </p>
              </div>

              <div>
                <div className="mb-2 text-[11px] font-black uppercase tracking-wider text-[#5C5266]">
                  Quick Tactical Commands
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {QUICK_COMMANDS.map((cmd) => (
                    <button
                      key={cmd.label}
                      type="button"
                      onClick={() => void runPrompt(cmd.prompt)}
                      className="rounded-xl border-2 border-[#240747] bg-white p-3 text-left transition hover:bg-[#FFF6EE] hover:shadow-[3px_3px_0_#240747]"
                    >
                      <div className="text-xs font-black text-[#240747]">
                        {cmd.label}
                      </div>
                      <div className="mt-0.5 line-clamp-2 text-[11px] text-[#5C5266]">
                        {cmd.prompt}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {messages.map((msg) => {
            if (msg.role === "user") {
              return (
                <div key={msg.id} className="flex justify-end">
                  <div className="max-w-[85%] rounded-2xl border-2 border-[#240747] bg-[#240747] px-4 py-3 text-sm font-semibold text-[#F9EFE9] shadow-[4px_4px_0_#F6851B]">
                    {msg.content}
                  </div>
                </div>
              );
            }

            const plan = msg.plan;
            const hasExecuted = Boolean(
              msg.executedResults && msg.executedResults.length > 0
            );

            return (
              <div key={msg.id} className="space-y-3">
                {/* Main Assistant Bubble */}
                <div className="rounded-2xl border-2 border-[#240747] bg-white p-4 shadow-[4px_4px_0_#240747] space-y-2.5">
                  <div className="flex items-center gap-2 text-[11px] font-black uppercase text-[#F6851B]">
                    <Bot className="h-3.5 w-3.5" />
                    Copilot Response
                  </div>
                  <p className="text-sm font-medium leading-relaxed text-[#240747]">
                    {msg.content}
                  </p>

                  {plan?.summaryBullets && plan.summaryBullets.length > 0 && (
                    <ul className="space-y-1 border-t border-[#240747]/15 pt-2 text-xs text-[#240747]/85">
                      {plan.summaryBullets.map((b, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[#F6851B]" />
                          <span>{b}</span>
                        </li>
                      ))}
                    </ul>
                  )}

                  {plan?.uiCommand && (
                    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#240747]/20 bg-[#FAF7F4] px-3 py-2 text-[11px] font-bold text-[#240747]">
                      <Filter className="h-3.5 w-3.5 text-[#F6851B]" />
                      <span>Applied live dashboard filter / navigation</span>
                    </div>
                  )}

                  {plan?.warnings &&
                    plan.warnings.map((w, idx) => (
                      <div
                        key={idx}
                        className="flex items-start gap-2 rounded-lg border border-amber-400 bg-amber-50 px-3 py-2 text-xs text-amber-900"
                      >
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span>{w}</span>
                      </div>
                    ))}
                </div>

                {/* Analytics Card */}
                {plan?.analytics && (
                  <div className="rounded-2xl border-2 border-[#240747] bg-white p-4 shadow-[4px_4px_0_#240747] space-y-3">
                    <div className="flex items-center gap-2 text-xs font-black uppercase text-[#240747]">
                      <BarChart3 className="h-4 w-4 text-[#F6851B]" />
                      Live Pipeline Intelligence
                    </div>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      <div className="rounded-xl border border-[#240747]/20 bg-[#FAF7F4] p-2.5">
                        <div className="text-[10px] font-bold uppercase text-[#5C5266]">
                          Total Apps
                        </div>
                        <div className="text-lg font-black text-[#240747]">
                          {plan.analytics.totalApplications}
                        </div>
                      </div>
                      <div className="rounded-xl border border-[#240747]/20 bg-[#FAF7F4] p-2.5">
                        <div className="text-[10px] font-bold uppercase text-[#5C5266]">
                          Active Roles
                        </div>
                        <div className="text-lg font-black text-[#240747]">
                          {plan.analytics.activeJobsCount}
                        </div>
                      </div>
                      <div className="rounded-xl border border-[#240747]/20 bg-[#FAF7F4] p-2.5">
                        <div className="text-[10px] font-bold uppercase text-[#5C5266]">
                          Avg Score
                        </div>
                        <div className="text-lg font-black text-[#240747]">
                          {plan.analytics.avgScore ?? "—"}
                        </div>
                      </div>
                      <div className="rounded-xl border border-[#240747]/20 bg-[#FAF7F4] p-2.5">
                        <div className="text-[10px] font-bold uppercase text-[#5C5266]">
                          Uncontacted &ge;70
                        </div>
                        <div className="text-lg font-black text-[#F6851B]">
                          {plan.analytics.uncontactedHighScorers}
                        </div>
                      </div>
                    </div>

                    {plan.analytics.stageBreakdown.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {plan.analytics.stageBreakdown.map((s) => (
                          <span
                            key={s.stage}
                            className="rounded-full border border-[#240747]/25 bg-[#F9EFE9] px-2.5 py-0.5 text-[11px] font-bold text-[#240747]"
                          >
                            {s.stage}: {s.count}
                          </span>
                        ))}
                      </div>
                    )}

                    {plan.analytics.locationBreakdown &&
                      plan.analytics.locationBreakdown.length > 0 && (
                        <div className="space-y-1">
                          <div className="text-[10px] font-black uppercase text-[#5C5266]">
                            Candidate Locations
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {plan.analytics.locationBreakdown.map((loc) => (
                              <span
                                key={loc.location}
                                className="inline-flex items-center gap-1 rounded-full border border-[#240747]/20 bg-[#FAF7F4] px-2.5 py-0.5 text-[11px] font-bold text-[#240747]"
                              >
                                <MapPin className="h-3 w-3 text-[#F6851B]" />
                                {loc.location}: {loc.count}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}

                    {plan.analytics.bottlenecks.length > 0 && (
                      <div className="space-y-1 rounded-xl border border-amber-400 bg-amber-50 p-3 text-xs text-amber-950">
                        <div className="font-black uppercase text-[10px]">
                          Detected Bottlenecks
                        </div>
                        {plan.analytics.bottlenecks.map((b, i) => (
                          <div key={i}>• {b}</div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Candidate Comparison Cards */}
                {plan?.comparison && plan.comparison.length > 0 && (
                  <div className="space-y-2.5">
                    <div className="text-[11px] font-black uppercase tracking-wider text-[#240747]">
                      Side-by-Side Candidate Comparison ({plan.comparison.length})
                    </div>
                    <div className="grid grid-cols-1 gap-3">
                      {plan.comparison.map((row) => (
                        <div
                          key={row.applicationId}
                          className="rounded-2xl border-2 border-[#240747] bg-white p-4 shadow-[4px_4px_0_#240747] space-y-2"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <div className="text-sm font-black text-[#240747]">
                                {row.fullName}
                              </div>
                              <div className="text-[11px] font-semibold text-[#5C5266]">
                                {row.jobTitle}
                                {row.location ? ` · ${row.location}` : ""} ·{" "}
                                {row.status} · Score:{" "}
                                <span className="font-black text-[#240747]">
                                  {row.aiScore ?? "N/A"}
                                </span>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => onOpenCandidate(row.applicationId)}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#240747] bg-[#F9EFE9] px-2.5 py-1 text-[11px] font-bold text-[#240747] hover:bg-[#F6851B]"
                            >
                              <Eye className="h-3 w-3" />
                              Inspect
                            </button>
                          </div>

                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 text-xs">
                            <div className="rounded-xl border border-emerald-300 bg-emerald-50/80 p-2.5">
                              <div className="text-[10px] font-black uppercase text-emerald-800 mb-1">
                                Reasons to Select
                              </div>
                              <ul className="space-y-0.5 text-emerald-950">
                                {row.strengths.map((s, idx) => (
                                  <li key={idx}>+ {s}</li>
                                ))}
                              </ul>
                            </div>
                            <div className="rounded-xl border border-red-300 bg-red-50/80 p-2.5">
                              <div className="text-[10px] font-black uppercase text-red-800 mb-1">
                                Risks / Red Flags
                              </div>
                              <ul className="space-y-0.5 text-red-950">
                                {row.redFlags.map((r, idx) => (
                                  <li key={idx}>- {r}</li>
                                ))}
                              </ul>
                            </div>
                          </div>

                          <div className="text-xs font-bold text-[#240747]">
                            Verdict:{" "}
                            <span className="font-semibold text-[#5C5266]">
                              {row.verdict}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Interview Questions Card */}
                {plan?.interviewQuestions && (
                  <div className="rounded-2xl border-2 border-[#240747] bg-white p-4 shadow-[4px_4px_0_#240747] space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-black uppercase text-[#240747]">
                          Targeted Interview Questions:{" "}
                          {plan.interviewQuestions.candidateName}
                        </div>
                        <div className="text-[11px] font-semibold text-[#5C5266]">
                          {plan.interviewQuestions.roleTitle}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const text = plan
                            .interviewQuestions!.questions.map(
                              (q, i) =>
                                `${i + 1}. ${q.question}\n   Why: ${q.whyAsk}\n   Look for: ${q.whatToLookFor}`
                            )
                            .join("\n\n");
                          void copyQuestions(msg.id, text);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#240747] bg-[#F9EFE9] px-2.5 py-1 text-[11px] font-bold text-[#240747]"
                      >
                        {copiedId === msg.id ? (
                          <Check className="h-3 w-3 text-emerald-700" />
                        ) : (
                          <Clipboard className="h-3 w-3" />
                        )}
                        {copiedId === msg.id ? "Copied" : "Copy All"}
                      </button>
                    </div>
                    <div className="space-y-2">
                      {plan.interviewQuestions.questions.map((q, idx) => (
                        <div
                          key={idx}
                          className="rounded-xl border border-[#240747]/20 bg-[#FAF7F4] p-3 text-xs space-y-1"
                        >
                          <div className="font-black text-[#240747]">
                            Q{idx + 1}. {q.question}
                          </div>
                          <div className="text-[#5C5266]">
                            <span className="font-bold">Why ask:</span>{" "}
                            {q.whyAsk}
                          </div>
                          <div className="text-emerald-900">
                            <span className="font-bold">Look for:</span>{" "}
                            {q.whatToLookFor}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Proposed Action Preview & Confirmation Cards */}
                {plan?.proposals && plan.proposals.length > 0 && !hasExecuted && (
                  <div className="rounded-2xl border-2 border-[#240747] bg-[#FFF8F2] p-4 shadow-[5px_5px_0_#F6851B] space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="inline-flex items-center gap-1.5 text-xs font-black uppercase text-[#240747]">
                        <ShieldAlert className="h-4 w-4 text-[#F6851B]" />
                        Action Preview — Review &amp; Approve (
                        {plan.proposals.length})
                      </div>
                    </div>

                    <div className="space-y-3">
                      {plan.proposals.map((prop) => {
                        const excludedSet =
                          excludedCandidateMap[prop.id] ?? new Set<string>();
                        const editState = proposalEdits[prop.id] ?? {};

                        return (
                          <div
                            key={prop.id}
                            className="rounded-xl border-2 border-[#240747] bg-white p-3.5 space-y-2.5"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="text-sm font-black text-[#240747]">
                                {prop.title}
                              </div>
                              <span
                                className={`rounded-full border px-2 py-0.5 text-[10px] font-black uppercase ${
                                  RISK_STYLE[prop.riskLevel] || RISK_STYLE.medium
                                }`}
                              >
                                {prop.riskLevel} risk
                              </span>
                            </div>

                            <p className="text-xs text-[#5C5266]">
                              {prop.description}
                            </p>

                            {"candidatesPreview" in prop &&
                              prop.candidatesPreview.length > 0 && (
                                <div className="space-y-1 max-h-40 overflow-y-auto rounded-lg border border-[#240747]/20 bg-[#FAF7F4] p-2">
                                  <div className="text-[10px] font-black uppercase text-[#5C5266]">
                                    Target Candidates (
                                    {prop.candidatesPreview.length -
                                      excludedSet.size}
                                    /{prop.candidatesPreview.length} selected)
                                  </div>
                                  {prop.candidatesPreview.map((cand) => {
                                    const included = !excludedSet.has(cand.id);
                                    return (
                                      <label
                                        key={cand.id}
                                        className="flex cursor-pointer items-center justify-between gap-2 rounded bg-white px-2.5 py-1.5 text-xs"
                                      >
                                        <span className="flex items-center gap-2 font-bold text-[#240747]">
                                          <input
                                            type="checkbox"
                                            checked={included}
                                            onChange={() =>
                                              toggleCandidateInProposal(
                                                prop.id,
                                                cand.id
                                              )
                                            }
                                            className="h-3.5 w-3.5 accent-[#240747]"
                                          />
                                          {cand.fullName}
                                          <span className="font-normal text-[#5C5266]">
                                            ({cand.jobTitle}
                                            {cand.location
                                              ? ` · ${cand.location}`
                                              : ""}
                                            )
                                          </span>
                                        </span>
                                        <span className="text-[11px] font-semibold text-[#5C5266]">
                                          {cand.currentStatus} ·{" "}
                                          {cand.aiScore ?? "—"}
                                        </span>
                                      </label>
                                    );
                                  })}
                                </div>
                              )}

                            {(prop.actionType === "bulk_email" ||
                              prop.actionType === "bulk_reject" ||
                              prop.actionType === "schedule_final_interview" ||
                              prop.actionType ===
                                "assign_technical_assessment") && (
                              <div className="space-y-2 rounded-lg border border-[#240747]/20 bg-[#FAF7F4] p-2.5">
                                <div className="inline-flex items-center gap-1 text-[10px] font-black uppercase text-[#240747]">
                                  <Mail className="h-3 w-3 text-[#F6851B]" />
                                  Editable Email Template
                                </div>
                                <input
                                  type="text"
                                  aria-label="Email subject template"
                                  value={
                                    editState.subjectTemplate ??
                                    prop.subjectTemplate
                                  }
                                  onChange={(e) =>
                                    setProposalEdits((prev) => ({
                                      ...prev,
                                      [prop.id]: {
                                        ...prev[prop.id],
                                        subjectTemplate: e.target.value,
                                      },
                                    }))
                                  }
                                  className="w-full rounded-lg border border-[#240747]/40 bg-white px-2.5 py-1.5 text-xs font-bold text-[#240747]"
                                />
                                <textarea
                                  rows={4}
                                  aria-label="Email body template"
                                  value={
                                    editState.bodyTemplate ?? prop.bodyTemplate
                                  }
                                  onChange={(e) =>
                                    setProposalEdits((prev) => ({
                                      ...prev,
                                      [prop.id]: {
                                        ...prev[prop.id],
                                        bodyTemplate: e.target.value,
                                      },
                                    }))
                                  }
                                  className="w-full rounded-lg border border-[#240747]/40 bg-white p-2 text-xs text-[#240747]"
                                />
                              </div>
                            )}

                            {prop.actionType === "create_job" && (
                              <div className="rounded-lg border border-[#240747]/20 bg-[#FAF7F4] p-2.5 text-xs space-y-1">
                                <div className="inline-flex items-center gap-1 font-black text-[#240747]">
                                  <Briefcase className="h-3.5 w-3.5 text-[#F6851B]" />
                                  {prop.job.title} ({prop.job.type} ·{" "}
                                  {prop.job.location})
                                </div>
                                {prop.job.salaryRange && (
                                  <div className="text-[#5C5266]">
                                    Salary: {prop.job.salaryRange}
                                  </div>
                                )}
                                <div className="line-clamp-3 text-[#240747]/80">
                                  {prop.job.description}
                                </div>
                              </div>
                            )}

                            {prop.actionType === "delete_applications" && (
                              <div className="flex items-center gap-2 rounded-lg border border-red-400 bg-red-50 px-3 py-2 text-xs font-bold text-red-900">
                                <Trash2 className="h-4 w-4 shrink-0" />
                                Permanent deletion cannot be undone.
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={executingMsgId === msg.id}
                        onClick={() =>
                          void handleExecuteProposals(msg.id, plan.proposals)
                        }
                        className="inline-flex items-center gap-2 rounded-xl border-2 border-[#240747] bg-[#F6851B] px-5 py-2.5 text-xs font-black uppercase tracking-wider text-[#1E1926] shadow-[3px_3px_0_#240747] transition hover:translate-y-[-1px] disabled:opacity-60"
                      >
                        {executingMsgId === msg.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <UserCheck className="h-4 w-4" />
                        )}
                        Approve &amp; Execute
                      </button>
                    </div>
                  </div>
                )}

                {/* Execution Results & Rollback Banner */}
                {hasExecuted && msg.executedResults && (
                  <div className="rounded-2xl border-2 border-emerald-700 bg-emerald-50 p-4 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="inline-flex items-center gap-1.5 text-xs font-black uppercase text-emerald-900">
                        <CheckCircle2 className="h-4 w-4" />
                        Executed Successfully
                      </div>
                      {msg.rollbackStatusUpdates &&
                        msg.rollbackStatusUpdates.length > 0 &&
                        !msg.undone && (
                          <button
                            type="button"
                            disabled={executingMsgId === msg.id}
                            onClick={() =>
                              void handleUndo(
                                msg.id,
                                msg.rollbackStatusUpdates!
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-[#240747] bg-white px-2.5 py-1 text-[11px] font-bold text-[#240747] hover:bg-[#FAF7F4]"
                          >
                            <RotateCcw className="h-3 w-3" />
                            Undo Status Changes
                          </button>
                        )}
                      {msg.undone && (
                        <span className="text-[11px] font-bold text-emerald-800">
                          Reverted
                        </span>
                      )}
                    </div>
                    {msg.executedResults.map((res) => (
                      <div
                        key={res.proposalId}
                        className="rounded-lg border border-emerald-300 bg-white p-2.5 text-xs"
                      >
                        <div className="font-bold text-[#240747]">
                          {res.title}: {res.summary}
                        </div>
                        {res.details.length > 0 && (
                          <div className="mt-1 space-y-0.5 text-[11px] text-[#5C5266]">
                            {res.details.slice(0, 8).map((d, idx) => (
                              <div key={idx}>• {d}</div>
                            ))}
                            {res.details.length > 8 && (
                              <div>
                                …and {res.details.length - 8} more item(s)
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}

          {planning && (
            <div className="flex items-center gap-2 rounded-2xl border-2 border-[#240747] bg-white px-4 py-3 text-xs font-black uppercase text-[#240747] shadow-[4px_4px_0_#240747]">
              <Loader2 className="h-4 w-4 animate-spin text-[#F6851B]" />
              Planning hiring actions from live pipeline data...
            </div>
          )}

          <div ref={bottomRef} />
        </div>

        {/* Bottom Command Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runPrompt();
          }}
          className="border-t-4 border-[#240747] bg-white p-4 space-y-2"
        >
          <div className="flex items-end gap-2">
            <textarea
              rows={2}
              value={promptInput}
              onChange={(e) => setPromptInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void runPrompt();
                }
              }}
              placeholder="Ask anything: e.g. 'Compare top 3 AI Engineer candidates' or 'Move everyone above 80 to Technical Round and reject below 40'..."
              className="flex-1 resize-none rounded-xl border-2 border-[#240747] bg-[#FAF7F4] p-3 text-xs font-semibold text-[#240747] focus:outline-none focus:ring-2 focus:ring-[#F6851B]"
            />
            <button
              type="submit"
              disabled={planning || !promptInput.trim()}
              className="inline-flex h-11 items-center gap-1.5 rounded-xl border-2 border-[#240747] bg-[#F6851B] px-4 text-xs font-black uppercase text-[#1E1926] shadow-[3px_3px_0_#240747] disabled:opacity-50"
            >
              {planning ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              Run
            </button>
          </div>
          <div className="flex items-center justify-between text-[10px] font-bold text-[#5C5266]">
            <span className="inline-flex items-center gap-1">
              <Command className="h-3 w-3" />K to toggle · Enter to send ·
              Shift+Enter for newline
            </span>
            <span>All mutations require preview confirmation</span>
          </div>
        </form>
      </div>
    </div>
  );
}

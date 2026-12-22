"use client";

import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  BarChart3,
  Briefcase,
  Check,
  CheckCircle2,
  Clipboard,
  Eye,
  Filter,
  Loader2,
  Mail,
  MapPin,
  Maximize2,
  Minimize2,
  RotateCcw,
  Send,
  Sparkles,
  Trash2,
  UserCheck,
  X,
} from "lucide-react";
import { LillyLogo } from "@/components/ui/LillyLogo";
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
    label: "Pipeline stats",
    prompt:
      "Give me a concise hiring analytics breakdown, stage counts, and bottlenecks.",
  },
  {
    label: "Compare top 3",
    prompt:
      "Compare the top 3 highest-scoring candidates side-by-side with strengths, risks, and verdict.",
  },
  {
    label: "Score ≥ 70",
    prompt:
      "Filter the applications table to show all candidates scoring 70 or above.",
  },
  {
    label: "Reject < 40",
    prompt:
      "Find unrejected candidates scoring below 40 and prepare a polite bulk rejection email preview.",
  },
  {
    label: "Interview Qs",
    prompt:
      "Generate 5 targeted technical interview questions for our highest-scoring candidate.",
  },
  {
    label: "New role draft",
    prompt:
      "Create a new Full-time Remote Senior AI Systems Engineer role in Engineering (₹18–26 LPA).",
  },
];

const RISK_STYLE: Record<string, string> = {
  low: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200",
  medium: "bg-amber-50 text-amber-700 ring-1 ring-amber-200",
  high: "bg-red-50 text-red-700 ring-1 ring-red-200",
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
  const [expanded, setExpanded] = useState(false);

  const [excludedCandidateMap, setExcludedCandidateMap] = useState<
    Record<string, Set<string>>
  >({});
  const [proposalEdits, setProposalEdits] = useState<
    Record<
      string,
      {
        subjectTemplate?: string;
        bodyTemplate?: string;
        ccText?: string;
        reason?: string;
      }
    >
  >({});

  const bottomRef = useRef<HTMLDivElement | null>(null);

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

    const historyPayload = messages.slice(-8).map((m) => {
      if (m.role !== "assistant" || !m.plan) {
        return { role: m.role, content: m.content };
      }
      const contextNotes: string[] = [];
      if (m.plan.comparison?.length) {
        contextNotes.push(
          `Compared: ${m.plan.comparison
            .map((c) => `${c.fullName} (id:${c.applicationId}, score:${c.aiScore ?? "N/A"})`)
            .join("; ")}`
        );
      }
      if (m.plan.proposals?.length) {
        contextNotes.push(
          `Proposed: ${m.plan.proposals
            .map((p) => {
              const cands =
                "candidatesPreview" in p && p.candidatesPreview.length > 0
                  ? p.candidatesPreview.map((c) => `${c.fullName}(${c.id})`).join(", ")
                  : "";
              const cc =
                "cc" in p && Array.isArray(p.cc) && p.cc.length > 0
                  ? ` CC:[${p.cc.join(", ")}]`
                  : "";
              return `${p.actionType}${cands ? ` [${cands}]` : ""}${cc}`;
            })
            .join(" | ")}`
        );
      }
      if (m.executedResults?.length) {
        contextNotes.push(
          `Executed: ${m.executedResults.map((r) => r.summary).join("; ")}`
        );
      }
      const enriched =
        contextNotes.length > 0
          ? `${m.content}\n[CONTEXT: ${contextNotes.join(" || ")}]`
          : m.content;
      return { role: m.role, content: enriched.slice(0, 5800) };
    });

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
        throw new Error(data?.error || "Lilly failed to process command.");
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
        err instanceof Error ? err.message : "Failed to reach Lilly.";
      toast({
        title: "Lilly Error",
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
      const parsedCc =
        edit.ccText !== undefined
          ? edit.ccText
              .split(/[,;]+/)
              .map((s) => s.trim())
              .filter((s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s))
          : undefined;
      updated = {
        ...updated,
        ...(edit.subjectTemplate !== undefined
          ? { subjectTemplate: edit.subjectTemplate }
          : {}),
        ...(edit.bodyTemplate !== undefined
          ? { bodyTemplate: edit.bodyTemplate }
          : {}),
        ...(parsedCc !== undefined &&
        (updated.actionType === "bulk_email" ||
          updated.actionType === "bulk_reject" ||
          updated.actionType === "schedule_final_interview")
          ? { cc: parsedCc }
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
      let data: {
        error?: string;
        results?: ExecutedActionResult[];
        rollbackStatusUpdates?: RollbackStatusEntry[];
      } | null = null;
      try {
        data = JSON.parse(raw) as {
          error?: string;
          results?: ExecutedActionResult[];
          rollbackStatusUpdates?: RollbackStatusEntry[];
        };
      } catch {
        throw new Error(
          `Server returned unexpected response (${res.status}).`
        );
      }

      if (!res.ok || !data?.results) {
        throw new Error(data?.error || "Execution failed.");
      }

      const anyFailed = data.results.some((r) => r.status === "failed");
      const anyPartial = data.results.some((r) => r.status === "partial");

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
        title: anyFailed
          ? "Action Failed"
          : anyPartial
          ? "Partially Completed"
          : "Actions Executed",
        description: data.results.map((r) => r.summary).join(" "),
        ...(anyFailed ? { variant: "destructive" as const } : {}),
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

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0, y: 24, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 20, scale: 0.96 }}
          transition={{ type: "spring", stiffness: 360, damping: 28 }}
          className={`fixed bottom-4 right-4 z-50 flex flex-col overflow-hidden rounded-3xl border border-[#240747]/15 bg-[#FAF7F4]/95 backdrop-blur-xl shadow-[0_24px_64px_-12px_rgba(36,7,71,0.38)] ${
            expanded
              ? "h-[86vh] w-[calc(100vw-2rem)] sm:w-[620px]"
              : "h-[min(600px,80vh)] w-[calc(100vw-2rem)] sm:w-[430px]"
          }`}
        >
          {/* Sleek Gradient Header */}
          <div className="relative flex items-center justify-between gap-2 bg-gradient-to-r from-[#240747] via-[#340E63] to-[#240747] px-4 py-3.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="relative shrink-0">
                <LillyLogo size={38} />
                <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#240747] bg-emerald-400" />
              </div>

              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2
                    className="truncate text-base font-extrabold tracking-tight"
                    style={{ color: "#FFFFFF" }}
                  >
                    Lilly
                  </h2>
                  <span className="rounded-full bg-[#F6851B]/20 px-2 py-0.5 text-[10px] font-bold tracking-wide text-[#FFB347] ring-1 ring-[#F6851B]/40">
                    RootedAI
                  </span>
                </div>
                <p
                  className="truncate text-[11px] font-medium"
                  style={{ color: "rgba(249, 239, 233, 0.72)" }}
                >
                  {jobs.length} roles · {applications.length} candidates
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1">
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setMessages([]);
                    setExcludedCandidateMap({});
                    setProposalEdits({});
                  }}
                  className="rounded-lg px-2 py-1 text-[11px] font-semibold transition hover:bg-white/10"
                  style={{ color: "rgba(255,255,255,0.8)" }}
                >
                  Clear
                </button>
              )}
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                aria-label={expanded ? "Compact Lilly" : "Expand Lilly"}
                className="rounded-lg p-1.5 transition hover:bg-white/10"
                style={{ color: "rgba(255,255,255,0.85)" }}
              >
                {expanded ? (
                  <Minimize2 className="h-4 w-4" />
                ) : (
                  <Maximize2 className="h-4 w-4" />
                )}
              </button>
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                aria-label="Close Lilly"
                className="rounded-lg p-1.5 transition hover:bg-white/10"
                style={{ color: "#FFFFFF" }}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Chat Body */}
          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
            {messages.length === 0 && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25 }}
                className="space-y-4 pt-2"
              >
                <div className="space-y-1 px-1">
                  <p className="text-sm font-bold text-[#240747]">
                    Hey! What should we do in hiring?
                  </p>
                  <p className="text-xs text-[#5C5266]">
                    Filter candidates, compare profiles, move stages, or send
                    emails.
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {QUICK_COMMANDS.map((cmd, idx) => (
                    <motion.button
                      key={cmd.label}
                      type="button"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: idx * 0.04, duration: 0.2 }}
                      whileHover={{ scale: 1.03, y: -1 }}
                      whileTap={{ scale: 0.97 }}
                      onClick={() => void runPrompt(cmd.prompt)}
                      className="ai-glossy-chip rounded-full px-3 py-1.5 text-xs font-semibold"
                    >
                      <Sparkles className="h-3 w-3 text-[#F6851B]" />
                      {cmd.label}
                    </motion.button>
                  ))}
                </div>
              </motion.div>
            )}

            {messages.map((msg) => {
              if (msg.role === "user") {
                return (
                  <motion.div
                    key={msg.id}
                    initial={{ opacity: 0, y: 8, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ duration: 0.18 }}
                    className="flex justify-end"
                  >
                    <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-gradient-to-br from-[#240747] to-[#3B126E] px-3.5 py-2 text-xs font-medium leading-relaxed text-white shadow-sm">
                      {msg.content}
                    </div>
                  </motion.div>
                );
              }

              const plan = msg.plan;
              const hasExecuted = Boolean(
                msg.executedResults && msg.executedResults.length > 0
              );

              return (
                <motion.div
                  key={msg.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.22 }}
                  className="space-y-2.5"
                >
                  {/* Lilly Bubble */}
                  <div className="rounded-2xl rounded-tl-sm bg-white/80 backdrop-blur-md p-3.5 shadow-sm ring-1 ring-[#240747]/10 space-y-2">
                    <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#F6851B]">
                      <LillyLogo size={16} animated={false} variant="bare" />
                      Lilly
                    </div>
                    <p className="text-xs font-medium leading-relaxed text-[#240747]">
                      {msg.content}
                    </p>

                    {plan?.summaryBullets && plan.summaryBullets.length > 0 && (
                      <ul className="space-y-1 border-t border-[#240747]/10 pt-2 text-[11px] text-[#433A4D]">
                        {plan.summaryBullets.map((b, i) => (
                          <li key={i} className="flex items-start gap-1.5">
                            <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[#F6851B]" />
                            <span>{b}</span>
                          </li>
                        ))}
                      </ul>
                    )}

                    {plan?.uiCommand && (
                      <div className="inline-flex items-center gap-1.5 rounded-full bg-[#FAF7F4] px-2.5 py-1 text-[10px] font-semibold text-[#240747] ring-1 ring-[#240747]/10">
                        <Filter className="h-3 w-3 text-[#F6851B]" />
                        Dashboard view updated
                      </div>
                    )}

                    {plan?.warnings &&
                      plan.warnings.map((w, idx) => (
                        <div
                          key={idx}
                          className="flex items-start gap-1.5 rounded-xl bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-900 ring-1 ring-amber-200"
                        >
                          <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                          <span>{w}</span>
                        </div>
                      ))}
                  </div>

                  {/* Compact Analytics Card */}
                  {plan?.analytics && (
                    <div className="rounded-2xl bg-white p-3.5 shadow-sm ring-1 ring-[#240747]/10 space-y-2.5">
                      <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#240747]">
                        <BarChart3 className="h-3.5 w-3.5 text-[#F6851B]" />
                        Pipeline Snapshot
                      </div>
                      <div className="grid grid-cols-4 gap-1.5 text-center">
                        <div className="rounded-xl bg-[#FAF7F4] p-2">
                          <div className="text-[9px] font-bold uppercase text-[#5C5266]">
                            Apps
                          </div>
                          <div className="text-sm font-extrabold text-[#240747]">
                            {plan.analytics.totalApplications}
                          </div>
                        </div>
                        <div className="rounded-xl bg-[#FAF7F4] p-2">
                          <div className="text-[9px] font-bold uppercase text-[#5C5266]">
                            Roles
                          </div>
                          <div className="text-sm font-extrabold text-[#240747]">
                            {plan.analytics.activeJobsCount}
                          </div>
                        </div>
                        <div className="rounded-xl bg-[#FAF7F4] p-2">
                          <div className="text-[9px] font-bold uppercase text-[#5C5266]">
                            Avg
                          </div>
                          <div className="text-sm font-extrabold text-[#240747]">
                            {plan.analytics.avgScore ?? "—"}
                          </div>
                        </div>
                        <div className="rounded-xl bg-[#FFF4EA] p-2">
                          <div className="text-[9px] font-bold uppercase text-[#5C5266]">
                            Wait &ge;70
                          </div>
                          <div className="text-sm font-extrabold text-[#F6851B]">
                            {plan.analytics.uncontactedHighScorers}
                          </div>
                        </div>
                      </div>

                      {plan.analytics.stageBreakdown.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {plan.analytics.stageBreakdown.map((s) => (
                            <span
                              key={s.stage}
                              className="rounded-full bg-[#FAF7F4] px-2 py-0.5 text-[10px] font-semibold text-[#240747] ring-1 ring-[#240747]/10"
                            >
                              {s.stage}: {s.count}
                            </span>
                          ))}
                        </div>
                      )}

                      {plan.analytics.locationBreakdown &&
                        plan.analytics.locationBreakdown.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {plan.analytics.locationBreakdown.map((loc) => (
                              <span
                                key={loc.location}
                                className="inline-flex items-center gap-1 rounded-full bg-[#FAF7F4] px-2 py-0.5 text-[10px] font-semibold text-[#240747] ring-1 ring-[#240747]/10"
                              >
                                <MapPin className="h-2.5 w-2.5 text-[#F6851B]" />
                                {loc.location}: {loc.count}
                              </span>
                            ))}
                          </div>
                        )}

                      {plan.analytics.bottlenecks.length > 0 && (
                        <div className="rounded-xl bg-amber-50/90 p-2.5 text-[11px] text-amber-900 space-y-0.5">
                          {plan.analytics.bottlenecks.map((b, i) => (
                            <div key={i}>• {b}</div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Compact Comparison Cards */}
                  {plan?.comparison && plan.comparison.length > 0 && (
                    <div className="space-y-2">
                      {plan.comparison.map((row) => (
                        <div
                          key={row.applicationId}
                          className="rounded-2xl bg-white p-3 shadow-sm ring-1 ring-[#240747]/10 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="truncate text-xs font-extrabold text-[#240747]">
                                {row.fullName}
                              </div>
                              <div className="truncate text-[10px] text-[#5C5266]">
                                {row.jobTitle}
                                {row.location ? ` · ${row.location}` : ""} ·{" "}
                                <span className="font-bold text-[#240747]">
                                  {row.aiScore ?? "N/A"}%
                                </span>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => onOpenCandidate(row.applicationId)}
                              className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#FAF7F4] px-2.5 py-1 text-[10px] font-bold text-[#240747] ring-1 ring-[#240747]/15 hover:bg-[#F6851B] hover:text-[#1E1926]"
                            >
                              <Eye className="h-3 w-3" />
                              View
                            </button>
                          </div>

                          <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                            <div className="rounded-xl bg-emerald-50/70 p-2 text-emerald-950">
                              {row.strengths.map((s, idx) => (
                                <div key={idx}>+ {s}</div>
                              ))}
                            </div>
                            <div className="rounded-xl bg-red-50/70 p-2 text-red-950">
                              {row.redFlags.map((r, idx) => (
                                <div key={idx}>- {r}</div>
                              ))}
                            </div>
                          </div>

                          <div className="text-[11px] font-semibold text-[#433A4D]">
                            {row.verdict}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Compact Interview Questions */}
                  {plan?.interviewQuestions && (
                    <div className="rounded-2xl bg-white p-3.5 shadow-sm ring-1 ring-[#240747]/10 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-xs font-extrabold text-[#240747]">
                          Questions · {plan.interviewQuestions.candidateName}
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
                          className="inline-flex items-center gap-1 rounded-full bg-[#FAF7F4] px-2.5 py-1 text-[10px] font-bold text-[#240747] ring-1 ring-[#240747]/12"
                        >
                          {copiedId === msg.id ? (
                            <Check className="h-3 w-3 text-emerald-600" />
                          ) : (
                            <Clipboard className="h-3 w-3" />
                          )}
                          {copiedId === msg.id ? "Copied" : "Copy"}
                        </button>
                      </div>
                      <div className="space-y-1.5">
                        {plan.interviewQuestions.questions.map((q, idx) => (
                          <div
                            key={idx}
                            className="rounded-xl bg-[#FAF7F4] p-2.5 text-[11px] space-y-0.5"
                          >
                            <div className="font-bold text-[#240747]">
                              {idx + 1}. {q.question}
                            </div>
                            <div className="text-[#5C5266]">{q.whyAsk}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Sleek Action Preview Card */}
                  {plan?.proposals &&
                    plan.proposals.length > 0 &&
                    !hasExecuted && (
                      <div className="rounded-2xl bg-white p-3.5 shadow-md ring-1 ring-[#F6851B]/40 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-[#F6851B]">
                            Confirm Action ({plan.proposals.length})
                          </span>
                        </div>

                        <div className="space-y-2.5">
                          {plan.proposals.map((prop) => {
                            const excludedSet =
                              excludedCandidateMap[prop.id] ??
                              new Set<string>();
                            const editState = proposalEdits[prop.id] ?? {};

                            return (
                              <div
                                key={prop.id}
                                className="rounded-xl bg-[#FAF7F4] p-2.5 space-y-2"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <div className="text-xs font-extrabold text-[#240747]">
                                    {prop.title}
                                  </div>
                                  <span
                                    className={`rounded-full px-2 py-0.5 text-[9px] font-bold uppercase ${
                                      RISK_STYLE[prop.riskLevel] ||
                                      RISK_STYLE.medium
                                    }`}
                                  >
                                    {prop.riskLevel}
                                  </span>
                                </div>

                                {"candidatesPreview" in prop &&
                                  prop.candidatesPreview.length > 0 && (
                                    <div className="max-h-32 overflow-y-auto space-y-1">
                                      {prop.candidatesPreview.map((cand) => {
                                        const included = !excludedSet.has(
                                          cand.id
                                        );
                                        return (
                                          <label
                                            key={cand.id}
                                            className="flex cursor-pointer items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-1 text-[11px]"
                                          >
                                            <span className="flex items-center gap-1.5 font-semibold text-[#240747] truncate">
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
                                              <span className="truncate">
                                                {cand.fullName}
                                              </span>
                                              {cand.location && (
                                                <span className="text-[10px] font-normal text-[#5C5266]">
                                                  · {cand.location}
                                                </span>
                                              )}
                                            </span>
                                            <span className="shrink-0 text-[10px] text-[#5C5266]">
                                              {cand.aiScore ?? "—"}
                                            </span>
                                          </label>
                                        );
                                      })}
                                    </div>
                                  )}

                                {(prop.actionType === "bulk_email" ||
                                  prop.actionType === "bulk_reject" ||
                                  prop.actionType ===
                                    "schedule_final_interview" ||
                                  prop.actionType ===
                                    "assign_technical_assessment") && (
                                  <div className="space-y-1.5">
                                    <div className="inline-flex items-center gap-1 text-[10px] font-bold text-[#5C5266]">
                                      <Mail className="h-3 w-3 text-[#F6851B]" />
                                      Email Preview
                                    </div>
                                    {(prop.actionType === "bulk_email" ||
                                      prop.actionType === "bulk_reject" ||
                                      prop.actionType ===
                                        "schedule_final_interview") && (
                                      <input
                                        type="text"
                                        aria-label="CC email addresses"
                                        placeholder="CC emails (optional, comma-separated) e.g. founder@rootedai.co.in"
                                        value={
                                          editState.ccText ??
                                          (prop.cc || []).join(", ")
                                        }
                                        onChange={(e) =>
                                          setProposalEdits((prev) => ({
                                            ...prev,
                                            [prop.id]: {
                                              ...prev[prop.id],
                                              ccText: e.target.value,
                                            },
                                          }))
                                        }
                                        className="w-full rounded-lg bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#240747] ring-1 ring-[#240747]/12 placeholder:text-[#5C5266]/60 focus:outline-none focus:ring-[#F6851B]"
                                      />
                                    )}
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
                                      className="w-full rounded-lg bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#240747] ring-1 ring-[#240747]/12 focus:outline-none focus:ring-[#F6851B]"
                                    />
                                    <textarea
                                      rows={3}
                                      aria-label="Email body template"
                                      value={
                                        editState.bodyTemplate ??
                                        prop.bodyTemplate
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
                                      className="w-full rounded-lg bg-white p-2 text-[11px] text-[#240747] ring-1 ring-[#240747]/12 focus:outline-none focus:ring-[#F6851B]"
                                    />
                                  </div>
                                )}

                                {prop.actionType === "create_job" && (
                                  <div className="rounded-lg bg-white p-2 text-[11px]">
                                    <div className="inline-flex items-center gap-1 font-bold text-[#240747]">
                                      <Briefcase className="h-3 w-3 text-[#F6851B]" />
                                      {prop.job.title} · {prop.job.type} ·{" "}
                                      {prop.job.location}
                                    </div>
                                  </div>
                                )}

                                {prop.actionType === "delete_applications" && (
                                  <div className="flex items-center gap-1.5 rounded-lg bg-red-50 px-2.5 py-1.5 text-[11px] font-semibold text-red-800">
                                    <Trash2 className="h-3.5 w-3.5 shrink-0" />
                                    Permanent deletion cannot be undone.
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>

                        <div className="flex justify-end">
                          <motion.button
                            type="button"
                            whileHover={{ scale: 1.02 }}
                            whileTap={{ scale: 0.98 }}
                            disabled={executingMsgId === msg.id}
                            onClick={() =>
                              void handleExecuteProposals(
                                msg.id,
                                plan.proposals
                              )
                            }
                            className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#F6851B] to-[#FF9F43] px-4 py-2 text-xs font-extrabold text-[#1E1926] shadow-md shadow-[#F6851B]/25 disabled:opacity-60"
                          >
                            {executingMsgId === msg.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <UserCheck className="h-3.5 w-3.5" />
                            )}
                            Approve &amp; Execute
                          </motion.button>
                        </div>
                      </div>
                    )}

                  {/* Execution Result */}
                  {hasExecuted &&
                    msg.executedResults &&
                    (() => {
                      const hasFailed = msg.executedResults.some(
                        (r) => r.status === "failed"
                      );
                      const hasPartial = msg.executedResults.some(
                        (r) => r.status === "partial"
                      );
                      const boxTone = hasFailed
                        ? "bg-red-50 ring-red-200"
                        : hasPartial
                        ? "bg-amber-50 ring-amber-200"
                        : "bg-emerald-50 ring-emerald-200";
                      const headerTone = hasFailed
                        ? "text-red-800"
                        : hasPartial
                        ? "text-amber-800"
                        : "text-emerald-800";

                      return (
                        <div
                          className={`rounded-2xl p-3 ring-1 space-y-1.5 ${boxTone}`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div
                              className={`inline-flex items-center gap-1.5 text-[11px] font-bold uppercase ${headerTone}`}
                            >
                              {hasFailed || hasPartial ? (
                                <AlertTriangle className="h-3.5 w-3.5" />
                              ) : (
                                <CheckCircle2 className="h-3.5 w-3.5" />
                              )}
                              {hasFailed
                                ? "Failed"
                                : hasPartial
                                ? "Partial"
                                : "Done"}
                            </div>
                            {(hasFailed || hasPartial) &&
                              plan?.proposals &&
                              plan.proposals.length > 0 && (
                                <button
                                  type="button"
                                  disabled={executingMsgId === msg.id}
                                  onClick={() =>
                                    void handleExecuteProposals(
                                      msg.id,
                                      plan.proposals
                                    )
                                  }
                                  className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[10px] font-bold text-[#240747] ring-1 ring-[#240747]/15 hover:bg-[#FAF7F4]"
                                >
                                  <RotateCcw className="h-2.5 w-2.5" />
                                  Retry
                                </button>
                              )}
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
                                  className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[10px] font-bold text-[#240747] ring-1 ring-[#240747]/15"
                                >
                                  <RotateCcw className="h-2.5 w-2.5" />
                                  Undo
                                </button>
                              )}
                            {msg.undone && (
                              <span className="text-[10px] font-bold text-emerald-700">
                                Reverted
                              </span>
                            )}
                          </div>
                          {msg.executedResults.map((res) => (
                            <div
                              key={res.proposalId}
                              className="rounded-xl bg-white/90 p-2 text-[11px]"
                            >
                              <div className="font-bold text-[#240747]">
                                {res.summary}
                              </div>
                              {res.details.length > 0 && (
                                <div className="mt-0.5 space-y-0.5 text-[10px] text-[#5C5266]">
                                  {(hasFailed || hasPartial
                                    ? res.details
                                    : res.details.slice(0, 6)
                                  ).map((d, idx) => (
                                    <div
                                      key={idx}
                                      className={
                                        d.includes("FAILED")
                                          ? "font-semibold text-red-700"
                                          : undefined
                                      }
                                    >
                                      • {d}
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      );
                    })()}
                </motion.div>
              );
            })}

            {planning && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                className="inline-flex items-center gap-2 rounded-2xl bg-white px-3.5 py-2.5 text-xs font-semibold text-[#240747] shadow-sm ring-1 ring-[#240747]/10"
              >
                <span className="flex gap-1">
                  {[0, 1, 2].map((dot) => (
                    <motion.span
                      key={dot}
                      animate={{ y: [0, -4, 0] }}
                      transition={{
                        repeat: Infinity,
                        duration: 0.7,
                        delay: dot * 0.14,
                      }}
                      className="h-1.5 w-1.5 rounded-full bg-[#F6851B]"
                    />
                  ))}
                </span>
                Lilly is thinking...
              </motion.div>
            )}

            <div ref={bottomRef} />
          </div>

          {/* Sleek Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runPrompt();
            }}
            className="border-t border-[#240747]/10 bg-white/90 p-3"
          >
            <div className="flex items-center gap-2 rounded-2xl bg-[#FAF7F4] px-3 py-1.5 ring-1 ring-[#240747]/12 focus-within:ring-2 focus-within:ring-[#F6851B]/60">
              <textarea
                rows={1}
                value={promptInput}
                onChange={(e) => setPromptInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void runPrompt();
                  }
                }}
                placeholder="Ask Lilly anything... (⌘K)"
                className="max-h-24 flex-1 resize-none bg-transparent py-1.5 text-xs font-medium text-[#240747] placeholder:text-[#5C5266]/70 focus:outline-none"
              />
              <motion.button
                type="submit"
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.94 }}
                disabled={planning || !promptInput.trim()}
                aria-label="Send command to Lilly"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#F6851B] to-[#FF9F43] text-[#1E1926] shadow-sm disabled:opacity-40"
              >
                {planning ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
              </motion.button>
            </div>
          </form>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

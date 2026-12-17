"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Filter,
  Loader2,
  Lock,
  Mail,
  MessageSquare,
  Phone,
  RefreshCw,
  Save,
  Search,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import type {
  EnrichedProspect,
  LeadPriority,
  OutreachLogRow,
  ProspectStatus,
} from "@/lib/leads/pipeline";

function computeCounts(list: EnrichedProspect[]): PipelineCounts {
  return {
    total: list.length,
    pending: list.filter((p) => p.status === "pending").length,
    drafted: list.filter((p) => p.status === "drafted").length,
    queued: list.filter((p) => p.status === "queued").length,
    sent: list.filter((p) => p.status === "sent").length,
    replied: list.filter((p) => p.status === "replied").length,
    optOut: list.filter((p) => p.status === "opt_out").length,
    highPriority: list.filter(
      (p) =>
        p.analysis.priority === "high" &&
        p.analysis.isActionable &&
        p.status !== "opt_out"
    ).length,
  };
}

interface PipelineCounts {
  total: number;
  pending: number;
  drafted: number;
  queued: number;
  sent: number;
  replied: number;
  optOut: number;
  highPriority: number;
}

type FilterTab =
  | "actionable"
  | "drafted"
  | "sent"
  | "replied"
  | "opt_out"
  | "all"
  | "logs";

const PRIORITY_STYLES: Record<string, string> = {
  high: "bg-[#F6851B] text-[#1E1926] border-[#240747]",
  medium: "bg-[#240747] text-[#F9EFE9] border-[#240747]",
  low: "bg-[#F0DCC8] text-[#240747] border-[#240747]",
  spam: "bg-red-100 text-red-800 border-red-400",
};

const STATUS_STYLES: Record<ProspectStatus, string> = {
  pending: "bg-amber-100 text-amber-900 border-amber-400",
  drafted: "bg-blue-100 text-blue-900 border-blue-400",
  queued: "bg-indigo-100 text-indigo-900 border-indigo-400",
  sent: "bg-emerald-100 text-emerald-900 border-emerald-500",
  replied: "bg-purple-100 text-purple-900 border-purple-500",
  failed: "bg-red-100 text-red-800 border-red-400",
  opt_out: "bg-stone-200 text-stone-700 border-stone-400",
};

function getDisplayName(lead: EnrichedProspect): string {
  return (
    [lead.first_name, lead.last_name]
      .filter((v): v is string => Boolean(v && v.trim()))
      .join(" ")
      .trim() || lead.email
  );
}

function formatIstDate(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function LeadPipelineClient() {
  const searchParams = useSearchParams();
  const { toast } = useToast();

  const urlLeadId = searchParams.get("leadId");
  const urlToken = searchParams.get("token");

  const [prospects, setProspects] = useState<EnrichedProspect[]>([]);
  const [logs, setLogs] = useState<OutreachLogRow[]>([]);
  const [counts, setCounts] = useState<PipelineCounts>({
    total: 0,
    pending: 0,
    drafted: 0,
    queued: 0,
    sent: 0,
    replied: 0,
    optOut: 0,
    highPriority: 0,
  });

  const [loading, setLoading] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(false);
  const [loginEmail, setLoginEmail] = useState("rootedaiofficial@gmail.com");
  const [loginPassword, setLoginPassword] = useState("");
  const [authSubmitting, setAuthSubmitting] = useState(false);

  const [activeTab, setActiveTab] = useState<FilterTab>("actionable");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(urlLeadId);

  const [draftSubject, setDraftSubject] = useState("");
  const [draftBody, setDraftBody] = useState("");
  const [correctionNotes, setCorrectionNotes] = useState("");

  const [syncing, setSyncing] = useState(false);
  const [sendingDigest, setSendingDigest] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [rewritingDraft, setRewritingDraft] = useState(false);
  const [sendingEmail, setSendingEmail] = useState(false);

  const accessTokenRef = useRef<string | null>(null);
  const initialSelectedAppliedRef = useRef(false);

  useEffect(() => {
    void supabase.auth.getSession().then(({ data: { session } }) => {
      accessTokenRef.current = session?.access_token || null;
    });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      accessTokenRef.current = session?.access_token || null;
    });
    return () => subscription.unsubscribe();
  }, []);

  const buildAuthHeaders = useCallback((): Record<string, string> => {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (urlToken) {
      headers["x-lead-token"] = urlToken;
    }
    if (accessTokenRef.current) {
      headers.Authorization = `Bearer ${accessTokenRef.current}`;
    }
    return headers;
  }, [urlToken]);

  const applySelectedLead = useCallback((lead: EnrichedProspect | null) => {
    setSelectedId(lead ? lead.id : null);
    setDraftSubject(lead?.humanized_subject || "");
    setDraftBody(lead?.humanized_body || "");
    setCorrectionNotes(lead?.analysis.correctionNotes || "");
  }, []);

  const fetchPipeline = useCallback(
    async (showInitialSpinner = false) => {
      if (showInitialSpinner) {
        setLoading(true);
      }
      try {
        const headers = buildAuthHeaders();
        const res = await fetch(`/api/leads?t=${Date.now()}`, {
          method: "GET",
          headers,
          cache: "no-store",
        });

        if (res.status === 401) {
          setNeedsAuth(true);
          return;
        }

        if (!res.ok) {
          const errBody = (await res.json().catch(() => ({}))) as {
            error?: string;
          };
          throw new Error(errBody.error || "Failed to load leads");
        }

        const data = (await res.json()) as {
          prospects: EnrichedProspect[];
          logs: OutreachLogRow[];
          counts: PipelineCounts;
        };

        setNeedsAuth(false);
        setProspects(data.prospects);
        setLogs(data.logs);
        setCounts(computeCounts(data.prospects));

        if (!initialSelectedAppliedRef.current) {
          initialSelectedAppliedRef.current = true;
          if (urlLeadId) {
            const target =
              data.prospects.find((p) => p.id === urlLeadId) || null;
            if (target) {
              if (target.status === "opt_out") {
                setActiveTab("all");
              }
              applySelectedLead(target);
              return;
            }
          }
          if (data.prospects.length > 0) {
            const firstActionable =
              data.prospects.find((p) => p.analysis.isActionable) ||
              data.prospects[0];
            applySelectedLead(firstActionable);
          }
        }
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Failed to load pipeline";
        console.error("Pipeline fetch error:", message);
        toast({
          title: "Error Loading Leads",
          description: message,
          variant: "destructive",
        });
      } finally {
        if (showInitialSpinner) {
          setLoading(false);
        }
      }
    },
    [applySelectedLead, buildAuthHeaders, toast, urlLeadId]
  );

  useEffect(() => {
    void fetchPipeline(true);
  }, [fetchPipeline]);

  const selectedLead = useMemo(
    () => prospects.find((p) => p.id === selectedId) || null,
    [prospects, selectedId]
  );

  const filteredProspects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return prospects.filter((p) => {
      if (activeTab === "actionable" && !p.analysis.isActionable) return false;
      if (activeTab === "drafted" && p.status !== "drafted" && p.status !== "pending")
        return false;
      if (activeTab === "sent" && p.status !== "sent") return false;
      if (activeTab === "replied" && p.status !== "replied") return false;
      if (activeTab === "opt_out" && p.status !== "opt_out") return false;

      if (!q) return true;
      const haystack = [
        p.first_name,
        p.last_name || "",
        p.email,
        p.company_name || "",
        p.pain_point || "",
        p.analysis.category,
        p.analysis.requirementSummary,
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [activeTab, prospects, searchQuery]);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthSubmitting(true);
    try {
      const res = await fetch("/api/leads/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });

      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error || "Invalid credentials");
      }

      toast({
        title: "Access Granted",
        description: "Lead Pipeline unlocked.",
      });
      await fetchPipeline(true);
    } catch (err) {
      toast({
        title: "Authentication Failed",
        description: err instanceof Error ? err.message : "Invalid login",
        variant: "destructive",
      });
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleSync = async (sendDigest: boolean) => {
    if (sendDigest) setSendingDigest(true);
    else setSyncing(true);

    try {
      const headers = buildAuthHeaders();
      const res = await fetch("/api/leads/sync", {
        method: "POST",
        headers,
        body: JSON.stringify({ sendDigest }),
      });
      const data = (await res.json()) as {
        error?: string;
        backfilledCount?: number;
        analyzedCount?: number;
        digest?: { sentTo: string; draftedCount: number } | null;
      };
      if (!res.ok) throw new Error(data.error || "Sync failed");

      toast({
        title: sendDigest ? "Approval Digest Sent" : "Pipeline Synced",
        description: sendDigest
          ? `Sent ${data.digest?.draftedCount || 0} drafts to ${
              data.digest?.sentTo || "ganeshkhovalan2203@gmail.com"
            }.`
          : `Backfilled ${data.backfilledCount || 0} leads, analyzed ${
              data.analyzedCount || 0
            } leads.`,
      });
      await fetchPipeline(false);
    } catch (err) {
      toast({
        title: "Action Failed",
        description: err instanceof Error ? err.message : "Sync failed",
        variant: "destructive",
      });
    } finally {
      setSyncing(false);
      setSendingDigest(false);
    }
  };

  const handleSaveCorrections = async (
    newStatus?: ProspectStatus,
    newPriority?: LeadPriority
  ) => {
    if (!selectedLead) return;
    const prevProspects = prospects;
    const targetId = selectedLead.id;

    // Optimistic update so UI responds immediately
    const optimisticNext = prospects.map((p) => {
      if (p.id !== targetId) return p;
      const nextStatus = newStatus ?? p.status;
      const nextPriority =
        newPriority ??
        (newStatus === "opt_out"
          ? "spam"
          : p.analysis.priority === "spam" && newStatus
          ? "medium"
          : p.analysis.priority);
      const nextActionable =
        newStatus === "opt_out"
          ? false
          : newStatus
          ? true
          : p.analysis.isActionable;
      return {
        ...p,
        status: nextStatus,
        humanized_subject: draftSubject,
        humanized_body: draftBody,
        analysis: {
          ...p.analysis,
          priority: nextPriority,
          isActionable: nextActionable,
          correctionNotes,
        },
      };
    });
    setProspects(optimisticNext);
    setCounts(computeCounts(optimisticNext));

    setSavingDraft(true);
    try {
      const headers = buildAuthHeaders();
      const res = await fetch(`/api/leads/${targetId}`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({
          status: newStatus,
          priority: newPriority,
          humanized_subject: draftSubject,
          humanized_body: draftBody,
          correctionNotes,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        prospect?: EnrichedProspect;
      };
      if (!res.ok || !data.prospect) {
        throw new Error(data.error || "Failed to save draft");
      }

      const saved = data.prospect;
      setProspects((curr) => {
        const next = curr.map((p) => (p.id === saved.id ? saved : p));
        setCounts(computeCounts(next));
        return next;
      });
      if (newStatus === "opt_out" && activeTab === "actionable") {
        const nextVisible = optimisticNext.find(
          (p) => p.id !== saved.id && p.analysis.isActionable
        );
        if (nextVisible) {
          applySelectedLead(nextVisible);
        }
      }

      toast({
        title: newPriority
          ? `Priority Updated: ${newPriority.toUpperCase()}`
          : newStatus
          ? `Updated Status: ${newStatus}`
          : "Draft Saved",
        description: "Changes persisted to Supabase.",
      });
    } catch (err) {
      setProspects(prevProspects);
      setCounts(computeCounts(prevProspects));
      toast({
        title: "Save Failed",
        description: err instanceof Error ? err.message : "Could not save",
        variant: "destructive",
      });
    } finally {
      setSavingDraft(false);
    }
  };

  const handleRewriteWithCorrections = async () => {
    if (!selectedLead) return;
    const instructions = correctionNotes.trim();
    if (!instructions) {
      toast({
        title: "Add Correction Instructions",
        description:
          "Describe what you want changed (e.g., tone, pricing, local visit, shorter length), then click Apply Corrections with AI.",
        variant: "destructive",
      });
      return;
    }

    setRewritingDraft(true);
    try {
      const headers = buildAuthHeaders();
      const res = await fetch(`/api/leads/${selectedLead.id}/rewrite`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          instructions,
          currentSubject: draftSubject,
          currentBody: draftBody,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        prospect?: EnrichedProspect;
      };
      if (!res.ok || !data.prospect) {
        throw new Error(data.error || "Failed to rewrite draft");
      }

      const updated = data.prospect;
      setDraftSubject(updated.humanized_subject || "");
      setDraftBody(updated.humanized_body || "");
      setProspects((curr) => {
        const next = curr.map((p) => (p.id === updated.id ? updated : p));
        setCounts(computeCounts(next));
        return next;
      });
      toast({
        title: "Draft Rewritten & Saved",
        description:
          "AI updated Subject and Reply Body from your correction instructions. Review and click Approve & Send Now when ready.",
      });
    } catch (err) {
      toast({
        title: "AI Rewrite Failed",
        description: err instanceof Error ? err.message : "Could not rewrite",
        variant: "destructive",
      });
    } finally {
      setRewritingDraft(false);
    }
  };

  const handleApproveAndSend = async () => {
    if (!selectedLead) return;
    if (!draftSubject.trim() || !draftBody.trim()) {
      toast({
        title: "Draft Incomplete",
        description: "Please provide both a subject and reply body.",
        variant: "destructive",
      });
      return;
    }

    setSendingEmail(true);
    try {
      const headers = buildAuthHeaders();
      const res = await fetch("/api/leads/send", {
        method: "POST",
        headers,
        body: JSON.stringify({
          leadId: selectedLead.id,
          subject: draftSubject,
          body: draftBody,
          correctionNotes,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        prospect?: EnrichedProspect;
        recipient?: string;
      };
      if (!res.ok || !data.prospect) {
        throw new Error(data.error || "Failed to send email");
      }

      const updatedProspect = data.prospect;
      setProspects((prev) => {
        const next = prev.map((p) =>
          p.id === updatedProspect.id ? updatedProspect : p
        );
        setCounts(computeCounts(next));
        return next;
      });
      setLogs((prev) => [
        {
          id: `local-${Date.now()}`,
          prospect_id: updatedProspect.id,
          sender_email: "rootedaiofficial@gmail.com",
          recipient_email: data.recipient || updatedProspect.email,
          subject: draftSubject,
          status: "sent",
          error_message: null,
          created_at: new Date().toISOString(),
        },
        ...prev,
      ]);

      toast({
        title: "Approved & Email Sent",
        description: `Sent from rootedaiofficial@gmail.com to ${data.recipient}`,
      });
    } catch (err) {
      toast({
        title: "Send Failed",
        description: err instanceof Error ? err.message : "SMTP error",
        variant: "destructive",
      });
    } finally {
      setSendingEmail(false);
    }
  };

  const handleDeleteLead = async () => {
    if (!selectedLead) return;
    const prevProspects = prospects;
    const targetId = selectedLead.id;

    const remaining = prospects.filter((p) => p.id !== targetId);
    setProspects(remaining);
    setCounts(computeCounts(remaining));
    const nextLead =
      remaining.find((p) =>
        activeTab === "actionable" ? p.analysis.isActionable : true
      ) ||
      remaining[0] ||
      null;
    applySelectedLead(nextLead);

    setSavingDraft(true);
    try {
      const headers = buildAuthHeaders();
      const res = await fetch(`/api/leads/${targetId}`, {
        method: "DELETE",
        headers,
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Failed to delete lead");
      }
      toast({
        title: "Lead Deleted",
        description: "Removed permanently from Supabase.",
      });
    } catch (err) {
      setProspects(prevProspects);
      setCounts(computeCounts(prevProspects));
      toast({
        title: "Delete Failed",
        description: err instanceof Error ? err.message : "Could not delete",
        variant: "destructive",
      });
    } finally {
      setSavingDraft(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAF7F4] pt-28 px-4 flex items-center justify-center">
        <div className="flex items-center gap-3 rounded-2xl border-2 border-[#240747] bg-[#F9EFE9] px-6 py-4 shadow-[4px_4px_0_#240747]">
          <Loader2 className="h-5 w-5 animate-spin text-[#F6851B]" />
          <span className="font-display text-sm font-bold uppercase tracking-wider text-[#240747]">
            Loading Lead Pipeline...
          </span>
        </div>
      </div>
    );
  }

  if (needsAuth) {
    return (
      <div className="min-h-screen bg-[#FAF7F4] pt-28 pb-16 px-4 flex items-center justify-center">
        <div className="w-full max-w-md rounded-2xl border-2 border-[#240747] bg-[#FFFFFF] p-8 shadow-[6px_6px_0_#240747]">
          <div className="flex items-center gap-3 mb-6">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border-2 border-[#240747] bg-[#F6851B] text-[#1E1926]">
              <Lock className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-display text-xl font-black uppercase text-[#240747]">
                Lead Pipeline Access
              </h1>
              <p className="text-xs font-medium text-[#5C5266]">
                Sign in with your RootedAI admin credentials
              </p>
            </div>
          </div>
          <form onSubmit={handleUnlock} className="space-y-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[#240747] mb-1">
                Admin Email
              </label>
              <input
                type="email"
                required
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                className="w-full rounded-xl border-2 border-[#240747] bg-[#F9EFE9] px-3.5 py-2.5 text-sm font-semibold text-[#1E1926] focus:outline-none focus:ring-2 focus:ring-[#F6851B]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[#240747] mb-1">
                Password
              </label>
              <input
                type="password"
                required
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="Enter admin password"
                className="w-full rounded-xl border-2 border-[#240747] bg-[#F9EFE9] px-3.5 py-2.5 text-sm font-semibold text-[#1E1926] focus:outline-none focus:ring-2 focus:ring-[#F6851B]"
              />
            </div>
            <button
              type="submit"
              disabled={authSubmitting}
              className="w-full rounded-xl border-2 border-[#240747] bg-[#F6851B] px-4 py-3 font-display text-sm font-black uppercase tracking-wider text-[#1E1926] shadow-[3px_3px_0_#240747] transition hover:translate-y-[-1px] disabled:opacity-60"
            >
              {authSubmitting ? "Verifying..." : "Unlock Lead Pipeline"}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF7F4] pt-24 pb-16 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-[1400px] space-y-6">
        {/* Top Command Header */}
        <div className="rounded-2xl border-2 border-[#240747] bg-[#240747] p-6 text-[#F9EFE9] shadow-[6px_6px_0_#F6851B]">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2.5 mb-2">
                <Link
                  href="/admin-hiring"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#F9EFE9]/25 bg-[#F9EFE9]/10 px-2.5 py-1 text-xs font-bold text-[#F0DCC8] hover:bg-[#F9EFE9]/20"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Hiring Dashboard
                </Link>
                <span className="rounded-full bg-[#F6851B] px-3 py-0.5 text-[11px] font-black uppercase tracking-wider text-[#1E1926]">
                  Sender: rootedaiofficial@gmail.com
                </span>
                <span className="rounded-full border border-[#F0DCC8]/30 px-3 py-0.5 text-[11px] font-bold text-[#F0DCC8]">
                  Approvals &rarr; ganeshkhovalan2203@gmail.com
                </span>
              </div>
              <h1 className="font-display text-2xl sm:text-3xl font-black tracking-tight">
                RootedAI Lead Pipeline Dashboard
              </h1>
              <p className="mt-1 text-sm text-[#F0DCC8]/85">
                Analyze prospect requirements, review or correct AI-prepared reply drafts, and send approved responses via Gmail.
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => void handleSync(false)}
                disabled={syncing || sendingDigest}
                className="inline-flex items-center gap-2 rounded-xl border-2 border-[#F9EFE9]/30 bg-[#F9EFE9]/10 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-[#F9EFE9] transition hover:bg-[#F9EFE9]/20 disabled:opacity-60"
              >
                {syncing ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <RefreshCw className="h-4 w-4" />
                )}
                Sync &amp; Analyze Leads
              </button>
              <button
                type="button"
                onClick={() => void handleSync(true)}
                disabled={syncing || sendingDigest}
                className="inline-flex items-center gap-2 rounded-xl border-2 border-[#1E1926] bg-[#F6851B] px-4 py-2.5 text-xs font-black uppercase tracking-wider text-[#1E1926] shadow-[3px_3px_0_#FAF7F4] transition hover:translate-y-[-1px] disabled:opacity-60"
              >
                {sendingDigest ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Mail className="h-4 w-4" />
                )}
                Send Approval Digest to Ganesh
              </button>
            </div>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[
            { label: "Total Stored", value: counts.total, bg: "bg-[#F9EFE9]" },
            {
              label: "High Priority",
              value: counts.highPriority,
              bg: "bg-[#F5E6C8]",
            },
            {
              label: "Awaiting Approval",
              value: counts.drafted + counts.pending + counts.queued,
              bg: "bg-[#FFFFFF]",
            },
            { label: "Sent", value: counts.sent, bg: "bg-emerald-50" },
            { label: "Replied", value: counts.replied, bg: "bg-purple-50" },
            {
              label: "Filtered Spam/Test",
              value: counts.optOut,
              bg: "bg-[#F0DCC8]",
            },
          ].map((stat) => (
            <div
              key={stat.label}
              className={`rounded-xl border-2 border-[#240747] ${stat.bg} p-4 shadow-[3px_3px_0_#240747]`}
            >
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#5C5266]">
                {stat.label}
              </div>
              <div className="mt-1 font-display text-2xl font-black text-[#240747]">
                {stat.value}
              </div>
            </div>
          ))}
        </div>

        {/* Filter & Search Bar */}
        <div className="flex flex-col gap-3 rounded-2xl border-2 border-[#240747] bg-[#FFFFFF] p-4 shadow-[4px_4px_0_#240747] md:flex-row md:items-center md:justify-between">
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: "actionable", label: "Actionable Leads" },
                { id: "drafted", label: "Awaiting Approval" },
                { id: "sent", label: "Sent" },
                { id: "replied", label: "Replied" },
                { id: "opt_out", label: "Spam / Opt-Out" },
                { id: "all", label: "All Records" },
                { id: "logs", label: `Outreach Logs (${logs.length})` },
              ] as Array<{ id: FilterTab; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`rounded-lg border-2 px-3 py-1.5 text-xs font-bold transition ${
                  activeTab === tab.id
                    ? "border-[#240747] bg-[#240747] text-[#F9EFE9]"
                    : "border-[#240747]/20 bg-[#FAF7F4] text-[#240747] hover:border-[#240747]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5C5266]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search lead, company, defect..."
              className="w-full rounded-xl border-2 border-[#240747] bg-[#FAF7F4] py-2 pl-9 pr-3 text-sm font-medium text-[#1E1926] focus:outline-none focus:ring-2 focus:ring-[#F6851B]"
            />
          </div>
        </div>

        {/* Outreach Audit Log View */}
        {activeTab === "logs" ? (
          <div className="rounded-2xl border-2 border-[#240747] bg-[#FFFFFF] p-6 shadow-[5px_5px_0_#240747]">
            <h2 className="font-display text-lg font-black text-[#240747] mb-4">
              Outreach Audit Log (outreach_logs)
            </h2>
            {logs.length === 0 ? (
              <p className="text-sm text-[#5C5266]">
                No prospect emails have been sent yet. Approve a draft to send via{" "}
                <code>rootedaiofficial@gmail.com</code>.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b-2 border-[#240747] text-xs uppercase tracking-wider text-[#5C5266]">
                      <th className="py-2 pr-4">Timestamp (IST)</th>
                      <th className="py-2 pr-4">Sender</th>
                      <th className="py-2 pr-4">Recipient</th>
                      <th className="py-2 pr-4">Subject</th>
                      <th className="py-2 pr-4">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#240747]/15">
                    {logs.map((log) => (
                      <tr key={log.id}>
                        <td className="py-3 pr-4 whitespace-nowrap text-xs text-[#5C5266]">
                          {formatIstDate(log.created_at)}
                        </td>
                        <td className="py-3 pr-4 text-xs font-semibold">
                          {log.sender_email}
                        </td>
                        <td className="py-3 pr-4 font-semibold text-[#240747]">
                          {log.recipient_email}
                        </td>
                        <td className="py-3 pr-4">{log.subject || "—"}</td>
                        <td className="py-3 pr-4">
                          <span
                            className={`inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                              log.status === "sent"
                                ? "border-emerald-500 bg-emerald-100 text-emerald-900"
                                : "border-red-400 bg-red-100 text-red-800"
                            }`}
                          >
                            {log.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : (
          /* Master-Detail Pipeline Workspace */
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Lead List */}
            <div className="lg:col-span-5 space-y-3">
              {filteredProspects.length === 0 ? (
                <div className="rounded-2xl border-2 border-[#240747] bg-[#FFFFFF] p-8 text-center shadow-[4px_4px_0_#240747]">
                  <Filter className="mx-auto h-8 w-8 text-[#5C5266] mb-2" />
                  <p className="font-display font-bold text-[#240747]">
                    No leads match this filter
                  </p>
                  <p className="text-xs text-[#5C5266] mt-1">
                    Try switching tabs or clicking &ldquo;Sync &amp; Analyze Leads&rdquo;.
                  </p>
                </div>
              ) : (
                filteredProspects.map((lead) => {
                  const active = lead.id === selectedLead?.id;
                  return (
                    <button
                      key={lead.id}
                      type="button"
                      onClick={() => applySelectedLead(lead)}
                      className={`w-full text-left rounded-2xl border-2 p-4 transition ${
                        active
                          ? "border-[#240747] bg-[#F9EFE9] shadow-[5px_5px_0_#F6851B]"
                          : "border-[#240747]/80 bg-[#FFFFFF] shadow-[3px_3px_0_#240747] hover:bg-[#FAF7F4]"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider ${
                            PRIORITY_STYLES[lead.analysis.priority] ||
                            PRIORITY_STYLES.low
                          }`}
                        >
                          {lead.analysis.priority} · {lead.analysis.category}
                        </span>
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                            STATUS_STYLES[lead.status]
                          }`}
                        >
                          {lead.status}
                        </span>
                      </div>

                      <div className="font-display text-base font-black text-[#240747]">
                        {getDisplayName(lead)}
                        {lead.company_name ? (
                          <span className="font-sans text-sm font-semibold text-[#5C5266]">
                            {" "}
                            · {lead.company_name}
                          </span>
                        ) : null}
                      </div>
                      <div className="text-xs font-medium text-[#5C5266] mt-0.5">
                        {lead.email} &middot; {formatIstDate(lead.created_at)}
                      </div>
                      <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[#1E1926]/85">
                        {lead.analysis.requirementSummary}
                      </p>
                    </button>
                  );
                })
              )}
            </div>

            {/* Lead Detail & Draft Approval Panel */}
            <div className="lg:col-span-7">
              {!selectedLead ? (
                <div className="rounded-2xl border-2 border-[#240747] bg-[#FFFFFF] p-10 text-center shadow-[4px_4px_0_#240747]">
                  <Sparkles className="mx-auto h-8 w-8 text-[#F6851B] mb-2" />
                  <p className="font-display font-bold text-[#240747]">
                    Select a lead to view analysis &amp; reply draft
                  </p>
                </div>
              ) : (
                <div className="sticky top-24 rounded-2xl border-2 border-[#240747] bg-[#FFFFFF] p-6 shadow-[6px_6px_0_#240747] space-y-5">
                  {/* Lead Header */}
                  <div className="flex flex-col gap-3 border-b-2 border-[#240747]/15 pb-4 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 mb-1.5">
                        <select
                          aria-label="Lead priority"
                          value={selectedLead.analysis.priority}
                          onChange={(e) =>
                            void handleSaveCorrections(
                              undefined,
                              e.target.value as LeadPriority
                            )
                          }
                          disabled={savingDraft}
                          className={`cursor-pointer rounded-full border px-2.5 py-0.5 text-[11px] font-black uppercase focus:outline-none ${
                            PRIORITY_STYLES[selectedLead.analysis.priority]
                          }`}
                        >
                          <option value="high">HIGH PRIORITY</option>
                          <option value="medium">MEDIUM PRIORITY</option>
                          <option value="low">LOW PRIORITY</option>
                          <option value="spam">SPAM</option>
                        </select>
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                            STATUS_STYLES[selectedLead.status]
                          }`}
                        >
                          {selectedLead.status}
                        </span>
                      </div>
                      <h2 className="font-display text-2xl font-black text-[#240747]">
                        {getDisplayName(selectedLead)}
                      </h2>
                      <p className="text-sm font-semibold text-[#5C5266]">
                        {selectedLead.company_name || "Independent / No Company"}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {selectedLead.status !== "replied" && (
                        <button
                          type="button"
                          onClick={() => void handleSaveCorrections("replied")}
                          disabled={savingDraft}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#240747] bg-purple-50 px-3 py-1.5 text-xs font-bold text-purple-900 hover:bg-purple-100"
                        >
                          <MessageSquare className="h-3.5 w-3.5" />
                          Mark Replied
                        </button>
                      )}
                      {selectedLead.status !== "opt_out" ? (
                        <button
                          type="button"
                          onClick={() => void handleSaveCorrections("opt_out")}
                          disabled={savingDraft}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#240747]/40 bg-stone-100 px-3 py-1.5 text-xs font-bold text-stone-700 hover:bg-stone-200"
                        >
                          <ShieldAlert className="h-3.5 w-3.5" />
                          Mark Spam / Skip
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handleSaveCorrections("drafted")}
                          disabled={savingDraft}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#240747] bg-[#F9EFE9] px-3 py-1.5 text-xs font-bold text-[#240747]"
                        >
                          Restore to Drafts
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleDeleteLead()}
                        disabled={savingDraft}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-red-400 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete
                      </button>
                    </div>
                  </div>

                  {/* Contact Metadata */}
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 text-xs">
                    <div className="flex items-center gap-2 rounded-xl bg-[#FAF7F4] px-3 py-2 border border-[#240747]/15">
                      <Mail className="h-4 w-4 text-[#F6851B]" />
                      <span className="font-semibold text-[#1E1926] break-all">
                        {selectedLead.email}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 rounded-xl bg-[#FAF7F4] px-3 py-2 border border-[#240747]/15">
                      <Phone className="h-4 w-4 text-[#F6851B]" />
                      <span className="font-semibold text-[#1E1926]">
                        {selectedLead.analysis.phone || "No phone provided"}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 rounded-xl bg-[#FAF7F4] px-3 py-2 border border-[#240747]/15">
                      <Clock className="h-4 w-4 text-[#240747]" />
                      <span>
                        Received:{" "}
                        <strong>
                          {selectedLead.analysis.ageLabel ||
                            formatIstDate(selectedLead.created_at)}
                        </strong>
                      </span>
                    </div>
                    <div className="flex items-center gap-2 rounded-xl bg-[#FAF7F4] px-3 py-2 border border-[#240747]/15">
                      <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                      <span>
                        Sent:{" "}
                        <strong>
                          {selectedLead.sent_at
                            ? formatIstDate(selectedLead.sent_at)
                            : "Not sent yet"}
                        </strong>
                      </span>
                    </div>
                  </div>

                  {/* Requirement Analysis */}
                  <div className="rounded-xl border-2 border-[#240747] bg-[#F9EFE9] p-4 space-y-2">
                    <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-[#240747]">
                      <Sparkles className="h-4 w-4 text-[#F6851B]" />
                      AI Prospect &amp; Requirement Analysis
                    </div>
                    <p className="text-sm font-semibold text-[#1E1926]">
                      {selectedLead.analysis.requirementSummary}
                    </p>
                    <p className="text-xs text-[#5C5266]">
                      <strong>Recommended Next Step:</strong>{" "}
                      {selectedLead.analysis.recommendedAction}
                    </p>
                    {selectedLead.analysis.relevantUrl && (
                      <p className="text-xs text-[#240747]">
                        <strong>Attached Service Link:</strong>{" "}
                        <a
                          href={selectedLead.analysis.relevantUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="font-bold underline hover:text-[#F6851B]"
                        >
                          {selectedLead.analysis.relevantUrl}
                        </a>
                      </p>
                    )}
                    {selectedLead.pain_point && (
                      <details className="pt-1">
                        <summary className="cursor-pointer text-xs font-bold text-[#240747] underline">
                          View Raw Inquiry / Submission Text
                        </summary>
                        <pre className="mt-2 whitespace-pre-wrap rounded-lg border border-[#240747]/20 bg-[#FFFFFF] p-3 font-sans text-xs text-[#1E1926]">
                          {selectedLead.pain_point}
                        </pre>
                      </details>
                    )}
                  </div>

                  {/* Draft & Corrections Editor */}
                  {!selectedLead.analysis.isActionable &&
                  selectedLead.status === "opt_out" ? (
                    <div className="flex items-start gap-3 rounded-xl border border-amber-400 bg-amber-50 p-4 text-xs text-amber-950">
                      <ShieldAlert className="h-5 w-5 shrink-0 text-amber-700" />
                      <div>
                        <strong>Filtered Entry:</strong> Classified as{" "}
                        {selectedLead.analysis.category}. Click &ldquo;Restore to
                        Drafts&rdquo; above if you want to compose a manual reply.
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-black uppercase tracking-wider text-[#240747]">
                          Reply Draft (From rootedaiofficial@gmail.com)
                        </label>
                        {selectedLead.status === "sent" && (
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Sent to prospect
                          </span>
                        )}
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold uppercase text-[#5C5266] mb-1">
                          Email Subject
                        </label>
                        <input
                          type="text"
                          value={draftSubject}
                          onChange={(e) => setDraftSubject(e.target.value)}
                          placeholder="Reply subject..."
                          className="w-full rounded-xl border-2 border-[#240747] bg-[#FAF7F4] px-3.5 py-2 text-sm font-semibold text-[#1E1926] focus:outline-none focus:ring-2 focus:ring-[#F6851B]"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold uppercase text-[#5C5266] mb-1">
                          Reply Body (Edit / Correct directly before sending)
                        </label>
                        <textarea
                          rows={11}
                          value={draftBody}
                          onChange={(e) => setDraftBody(e.target.value)}
                          placeholder="Write or refine the reply to this prospect..."
                          className="w-full rounded-xl border-2 border-[#240747] bg-[#FAF7F4] p-3.5 text-sm leading-relaxed text-[#1E1926] focus:outline-none focus:ring-2 focus:ring-[#F6851B]"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold uppercase text-[#5C5266] mb-1">
                          Correction Instructions (for AI Rewrite) or Internal Notes
                        </label>
                        <input
                          type="text"
                          value={correctionNotes}
                          onChange={(e) => setCorrectionNotes(e.target.value)}
                          placeholder="e.g., Make it shorter, mention Coimbatore visit, ask for sample gear images..."
                          className="w-full rounded-xl border border-[#240747]/40 bg-[#FFFFFF] px-3 py-2 text-xs text-[#1E1926] focus:outline-none focus:ring-2 focus:ring-[#F6851B]"
                        />
                        <p className="mt-1 text-[11px] text-[#5C5266]">
                          Edit Subject/Body directly and click <strong>Save Manual Edits</strong>, or type instructions above and click <strong>Apply Corrections with AI</strong>.
                        </p>
                      </div>

                      {selectedLead.status === "failed" && (
                        <div className="flex items-center gap-2 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-800">
                          <AlertCircle className="h-4 w-4 shrink-0" />
                          Previous send failed. Ensure GMAIL_EMAIL &amp; GMAIL_APP_PASSWORD are set in Vercel Environment Variables, then retry.
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-3 pt-2">
                        <button
                          type="button"
                          onClick={() => void handleRewriteWithCorrections()}
                          disabled={rewritingDraft || savingDraft || sendingEmail}
                          className="inline-flex items-center gap-2 rounded-xl border-2 border-[#240747] bg-[#F9EFE9] px-4 py-2.5 text-xs font-black uppercase tracking-wider text-[#240747] shadow-[3px_3px_0_#240747] transition hover:bg-[#F0DCC8] disabled:opacity-60"
                        >
                          {rewritingDraft ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Sparkles className="h-4 w-4 text-[#F6851B]" />
                          )}
                          Apply Corrections with AI
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleSaveCorrections()}
                          disabled={savingDraft || rewritingDraft || sendingEmail}
                          className="inline-flex items-center gap-2 rounded-xl border-2 border-[#240747] bg-[#FFFFFF] px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-[#240747] shadow-[3px_3px_0_#240747] transition hover:bg-[#F9EFE9] disabled:opacity-60"
                        >
                          {savingDraft ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Save className="h-4 w-4" />
                          )}
                          Save Manual Edits
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleApproveAndSend()}
                          disabled={sendingEmail || savingDraft || rewritingDraft}
                          className="inline-flex items-center gap-2 rounded-xl border-2 border-[#240747] bg-[#F6851B] px-5 py-2.5 text-xs font-black uppercase tracking-wider text-[#1E1926] shadow-[3px_3px_0_#240747] transition hover:translate-y-[-1px] disabled:opacity-60"
                        >
                          {sendingEmail ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Send className="h-4 w-4" />
                          )}
                          {selectedLead.status === "sent"
                            ? "Resend Approved Email"
                            : "Approve & Send Now"}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Award,
  BarChart3,
  Calendar,
  CheckCircle2,
  Clock,
  Filter,
  Inbox,
  KanbanSquare,
  Loader2,
  Lock,
  Mail,
  MessageSquare,
  Phone,
  Plus,
  RefreshCw,
  Save,
  Search,
  Send,
  ShieldAlert,
  Sparkles,
  Table2,
  Trash2,
  Workflow,
} from "lucide-react";
import ErrorBoundary from "@/components/ErrorBoundary";
import { CrmAutomationFlowTab } from "@/components/admin/leads/CrmAutomationFlowTab";
import { CrmOutboundApprovalsTab } from "@/components/admin/leads/CrmOutboundApprovalsTab";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { LillyLogo } from "@/components/ui/LillyLogo";
import { AddLeadDialog } from "@/components/admin/leads/AddLeadDialog";
import { BulkEmailDialog } from "@/components/admin/leads/BulkEmailDialog";
import { CrmCalendarTab } from "@/components/admin/leads/CrmCalendarTab";
import { CrmConvertedTab } from "@/components/admin/leads/CrmConvertedTab";
import { CrmDossierDrawer } from "@/components/admin/leads/CrmDossierDrawer";
import { CrmKanbanTab } from "@/components/admin/leads/CrmKanbanTab";
import { CrmOverviewTab } from "@/components/admin/leads/CrmOverviewTab";
import { CrmTableTab } from "@/components/admin/leads/CrmTableTab";
import { CsvImportDialog } from "@/components/admin/leads/CsvImportDialog";
import { DuplicateLeadsDialog } from "@/components/admin/leads/DuplicateLeadsDialog";
import { HiringAgentCopilot } from "@/components/admin/dashboard/HiringAgentCopilot";
import type { CrmUiCommand } from "@/lib/hiring/agent";
import {
  computeCrmMetrics,
  CRM_STAGE_META,
  CRM_STAGES,
  findDuplicateLeadClusters,
  formatLeadEmailDisplay,
  isSyntheticLeadEmail,
  LEAD_TYPE_META,
  LEAD_TYPES,
  type CrmStage,
  type DealCurrency,
  type LeadType,
  type ScheduledEventType,
} from "@/lib/leads/crm";
import type {
  EnrichedProspect,
  LeadPriority,
  OutreachLogRow,
  ProspectStatus,
} from "@/lib/leads/pipeline";

type CrmTab =
  | "overview"
  | "board"
  | "table"
  | "calendar"
  | "workbench"
  | "approvals"
  | "flows"
  | "converted"
  | "logs";

type WorkbenchFilter = "actionable" | "drafted" | "sent" | "replied" | "all";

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
      .trim() ||
    formatLeadEmailDisplay(lead.email) ||
    lead.company_name ||
    lead.analysis.phone ||
    "Unnamed Lead"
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
  const urlTab = searchParams.get("tab");

  const [prospects, setProspects] = useState<EnrichedProspect[]>([]);
  const [logs, setLogs] = useState<OutreachLogRow[]>([]);

  const [loading, setLoading] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(false);
  const [loginEmail, setLoginEmail] = useState("info@rootedai.co.in");
  const [loginPassword, setLoginPassword] = useState("");
  const [authSubmitting, setAuthSubmitting] = useState(false);

  const initialTab: CrmTab =
    urlTab === "approvals" ||
    urlTab === "flows" ||
    urlTab === "workbench" ||
    urlTab === "board" ||
    urlTab === "table" ||
    urlTab === "calendar" ||
    urlTab === "converted" ||
    urlTab === "logs" ||
    urlTab === "overview"
      ? urlTab
      : urlLeadId
      ? "workbench"
      : "overview";

  const [activeCrmTab, setActiveCrmTab] = useState<CrmTab>(initialTab);
  const [workbenchFilter, setWorkbenchFilter] =
    useState<WorkbenchFilter>("actionable");
  const [workbenchLeadType, setWorkbenchLeadType] = useState<"all" | LeadType>(
    "all"
  );
  const [tableLeadTypeFilter, setTableLeadTypeFilter] = useState<
    "all" | LeadType
  >("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(urlLeadId);

  const [dossierLeadId, setDossierLeadId] = useState<string | null>(null);
  const [isDossierOpen, setIsDossierOpen] = useState(false);
  const [isAddLeadOpen, setIsAddLeadOpen] = useState(false);
  const [isCsvImportOpen, setIsCsvImportOpen] = useState(false);
  const [isDuplicatesOpen, setIsDuplicatesOpen] = useState(false);
  const [bulkEmailLeads, setBulkEmailLeads] = useState<EnrichedProspect[] | null>(null);
  const [isLillyOpen, setIsLillyOpen] = useState(false);

  const [draftSubject, setDraftSubject] = useState("");
  const [draftBody, setDraftBody] = useState("");
  const [correctionNotes, setCorrectionNotes] = useState("");

  const [syncing, setSyncing] = useState(false);
  const [syncingInbox, setSyncingInbox] = useState(false);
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

  const resolveAuthHeaders = useCallback(async (): Promise<
    Record<string, string>
  > => {
    if (!accessTokenRef.current) {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      accessTokenRef.current = session?.access_token || null;
    }
    return buildAuthHeaders();
  }, [buildAuthHeaders]);

  const fetchPipeline = useCallback(
    async (showInitialSpinner = false) => {
      if (showInitialSpinner) {
        setLoading(true);
      }
      try {
        let headers = await resolveAuthHeaders();

        // Avoid a noisy 401 in browser console on initial unauthenticated visit
        if (!urlToken && !accessTokenRef.current) {
          const authCheck = await fetch("/api/leads/auth", {
            method: "GET",
            credentials: "same-origin",
            cache: "no-store",
          });
          if (authCheck.ok) {
            const authJson = (await authCheck.json().catch(() => ({}))) as {
              authenticated?: boolean;
            };
            if (!authJson.authenticated) {
              setNeedsAuth(true);
              return;
            }
          }
        }

        let res = await fetch(`/api/leads?t=${Date.now()}`, {
          method: "GET",
          headers,
          credentials: "same-origin",
          cache: "no-store",
        });

        if (res.status === 401) {
          // Try refreshing Supabase Auth JWT once before forcing re-login
          const { data: refreshed } = await supabase.auth.refreshSession();
          if (refreshed.session?.access_token) {
            accessTokenRef.current = refreshed.session.access_token;
            headers = buildAuthHeaders();
            res = await fetch(`/api/leads?t=${Date.now()}`, {
              method: "GET",
              headers,
              credentials: "same-origin",
              cache: "no-store",
            });
          }
        }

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
        };

        setNeedsAuth(false);
        setProspects(data.prospects);
        setLogs(data.logs);

        if (!initialSelectedAppliedRef.current) {
          initialSelectedAppliedRef.current = true;
          if (urlLeadId) {
            const target =
              data.prospects.find((p) => p.id === urlLeadId) || null;
            if (target) {
              if (target.status === "opt_out") {
                setWorkbenchFilter("all");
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
          title: "Error Loading CRM",
          description: message,
          variant: "destructive",
        });
      } finally {
        if (showInitialSpinner) {
          setLoading(false);
        }
      }
    },
    [applySelectedLead, buildAuthHeaders, resolveAuthHeaders, toast, urlLeadId, urlToken]
  );

  useEffect(() => {
    void fetchPipeline(true);
  }, [fetchPipeline]);

  const metrics = useMemo(
    () => computeCrmMetrics(prospects, logs),
    [prospects, logs]
  );

  const duplicateCount = useMemo(
    () => findDuplicateLeadClusters(prospects).length,
    [prospects]
  );

  const selectedLead = useMemo(
    () => prospects.find((p) => p.id === selectedId) || null,
    [prospects, selectedId]
  );

  const dossierLead = useMemo(
    () => prospects.find((p) => p.id === dossierLeadId) || null,
    [prospects, dossierLeadId]
  );

  const filteredWorkbenchProspects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return prospects.filter((p) => {
      if (
        workbenchLeadType !== "all" &&
        p.crm.leadType !== workbenchLeadType
      ) {
        return false;
      }
      if (workbenchFilter === "actionable" && !p.analysis.isActionable)
        return false;
      if (
        workbenchFilter === "drafted" &&
        p.status !== "drafted" &&
        p.status !== "pending"
      )
        return false;
      if (workbenchFilter === "sent" && p.status !== "sent") return false;
      if (workbenchFilter === "replied" && p.status !== "replied") return false;

      if (!q) return true;
      const haystack = [
        p.first_name,
        p.last_name || "",
        formatLeadEmailDisplay(p.email),
        p.analysis.phone || "",
        p.company_name || "",
        p.crm.address || p.analysis.address || "",
        p.crm.designation || p.analysis.designation || "",
        p.pain_point || "",
        p.analysis.category,
        p.analysis.requirementSummary,
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [prospects, searchQuery, workbenchFilter, workbenchLeadType]);

  const spamLeads = useMemo(
    () =>
      prospects.filter(
        (p) => p.crm.crmStage === "spam" || p.status === "opt_out"
      ),
    [prospects]
  );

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
        description: "RootedAI Lead CRM unlocked.",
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
        inboundSummary?: {
          matchedRepliesCount: number;
          createdInboundLeadsCount: number;
          filteredOutCount?: number;
        } | null;
        digest?: { sentTo: string; draftedCount: number } | null;
      };
      if (!res.ok) throw new Error(data.error || "Sync failed");

      const inboundNote = data.inboundSummary
        ? ` · Inbox: ${data.inboundSummary.matchedRepliesCount} replies, ${data.inboundSummary.createdInboundLeadsCount} legit inquiries, ${data.inboundSummary.filteredOutCount ?? 0} filtered`
        : "";
      toast({
        title: sendDigest ? "Approval Digest Sent" : "Pipeline Synced",
        description: sendDigest
          ? `Sent ${data.digest?.draftedCount || 0} drafts to ${
              data.digest?.sentTo || "ganeshkhovalan2203@gmail.com"
            }.`
          : `Backfilled ${data.backfilledCount || 0} leads, analyzed ${
              data.analyzedCount || 0
            } leads${inboundNote}.`,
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

  const handleSyncInboundMail = async () => {
    setSyncingInbox(true);
    try {
      const headers = buildAuthHeaders();
      const res = await fetch("/api/leads/imap-sync", {
        method: "POST",
        headers,
        body: JSON.stringify({ daysBack: 14, maxMessagesPerBox: 35 }),
      });
      const data = (await res.json()) as {
        error?: string;
        checkedMessages?: number;
        matchedRepliesCount?: number;
        createdInboundLeadsCount?: number;
        filteredOutCount?: number;
        mailboxReports?: Array<{ mailbox: string; ok: boolean; error?: string }>;
      };
      if (!res.ok) throw new Error(data.error || "Inbound mail sync failed");

      const failedBoxes = (data.mailboxReports || []).filter((m) => !m.ok);
      toast({
        title: "Inbound Mail Synced",
        description: `Checked ${data.checkedMessages || 0} emails · ${
          data.matchedRepliesCount || 0
        } client replies matched · ${
          data.createdInboundLeadsCount || 0
        } legitimate inquiries added · ${
          data.filteredOutCount || 0
        } filtered (jobs/marketing/scams).${
          failedBoxes.length > 0
            ? ` (${failedBoxes[0].mailbox}: ${failedBoxes[0].error || "error"})`
            : ""
        }`,
      });
      await fetchPipeline(false);
    } catch (err) {
      toast({
        title: "Inbound Mail Sync Failed",
        description: err instanceof Error ? err.message : "IMAP sync error",
        variant: "destructive",
      });
    } finally {
      setSyncingInbox(false);
    }
  };

  const handleEnrichWebsite = async (leadId: string) => {
    try {
      const headers = buildAuthHeaders();
      const res = await fetch(`/api/leads/${leadId}/enrich`, {
        method: "POST",
        headers,
      });
      const data = (await res.json()) as {
        error?: string;
        prospect?: EnrichedProspect;
      };
      if (!res.ok || !data.prospect) {
        throw new Error(data.error || "Website enrichment failed");
      }
      setProspects((curr) =>
        curr.map((p) => (p.id === data.prospect!.id ? data.prospect! : p))
      );
      toast({
        title: "Website Enriched",
        description: "Extracted company summary and RootedAI fit into Lead Dossier.",
      });
    } catch (err) {
      toast({
        title: "Enrichment Failed",
        description: err instanceof Error ? err.message : "Could not enrich",
        variant: "destructive",
      });
    }
  };

  const patchLead = useCallback(
    async (
      leadId: string,
      payload: Record<string, unknown>,
      successTitle: string
    ) => {
      const prevProspects = prospects;
      setSavingDraft(true);
      try {
        const headers = buildAuthHeaders();
        const res = await fetch(`/api/leads/${leadId}`, {
          method: "PATCH",
          headers,
          body: JSON.stringify(payload),
        });
        const data = (await res.json()) as {
          error?: string;
          prospect?: EnrichedProspect;
        };
        if (!res.ok || !data.prospect) {
          throw new Error(data.error || "Failed to update lead");
        }
        const saved = data.prospect;
        setProspects((curr) =>
          curr.map((p) => (p.id === saved.id ? saved : p))
        );
        if (selectedId === saved.id) {
          setDraftSubject(saved.humanized_subject || "");
          setDraftBody(saved.humanized_body || "");
          setCorrectionNotes(saved.analysis.correctionNotes || "");
        }
        toast({
          title: successTitle,
          description: "Changes saved to Supabase.",
        });
      } catch (err) {
        setProspects(prevProspects);
        toast({
          title: "Update Failed",
          description: err instanceof Error ? err.message : "Could not save",
          variant: "destructive",
        });
      } finally {
        setSavingDraft(false);
      }
    },
    [buildAuthHeaders, prospects, selectedId, toast]
  );

  const handleChangeStage = async (leadId: string, nextStage: CrmStage) => {
    const prev = prospects;
    setProspects((curr) =>
      curr.map((p) =>
        p.id === leadId
          ? {
              ...p,
              analysis: {
                ...p.analysis,
                isActionable: nextStage !== "spam",
              },
              crm: {
                ...p.crm,
                crmStage: nextStage,
                convertedAt:
                  nextStage === "converted"
                    ? p.crm.convertedAt || new Date().toISOString()
                    : p.crm.convertedAt,
              },
            }
          : p
      )
    );
    try {
      await patchLead(
        leadId,
        { crmStage: nextStage },
        `Stage: ${CRM_STAGE_META[nextStage].label}`
      );
    } catch {
      setProspects(prev);
    }
  };

  const handleChangePriority = async (
    leadId: string,
    nextPriority: LeadPriority
  ) => {
    setProspects((curr) =>
      curr.map((p) =>
        p.id === leadId
          ? { ...p, analysis: { ...p.analysis, priority: nextPriority } }
          : p
      )
    );
    await patchLead(
      leadId,
      { priority: nextPriority },
      `Priority: ${nextPriority.toUpperCase()}`
    );
  };

  const handleChangeLeadType = async (
    leadId: string,
    nextLeadType: LeadType
  ) => {
    setProspects((curr) =>
      curr.map((p) =>
        p.id === leadId
          ? { ...p, crm: { ...p.crm, leadType: nextLeadType } }
          : p
      )
    );
    await patchLead(
      leadId,
      { leadType: nextLeadType },
      `Lead Type: ${LEAD_TYPE_META[nextLeadType].shortLabel}`
    );
  };

  const handleSaveManualWorkbench = async (
    newStatus?: ProspectStatus,
    newPriority?: LeadPriority
  ) => {
    if (!selectedLead) return;
    await patchLead(
      selectedLead.id,
      {
        status: newStatus,
        priority: newPriority,
        humanized_subject: draftSubject,
        humanized_body: draftBody,
        correctionNotes,
      },
      newPriority
        ? `Priority: ${newPriority.toUpperCase()}`
        : newStatus
        ? `Updated Status: ${newStatus}`
        : "Manual Edits Saved"
    );
  };

  const handleRewriteWithCorrections = async () => {
    if (!selectedLead) return;
    const instructions = correctionNotes.trim();
    if (!instructions) {
      toast({
        title: "Add Correction Instructions",
        description:
          "Describe what you want changed, then click Apply Corrections with AI.",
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
      setProspects((curr) =>
        curr.map((p) => (p.id === updated.id ? updated : p))
      );
      toast({
        title: "Draft Rewritten & Saved",
        description: "Review the updated reply and click Approve & Send Now.",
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
      setProspects((prev) =>
        prev.map((p) => (p.id === updatedProspect.id ? updatedProspect : p))
      );
      setLogs((prev) => [
        {
          id: `local-${Date.now()}`,
          prospect_id: updatedProspect.id,
          sender_email: "info@rootedai.co.in",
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
        description: `Sent from info@rootedai.co.in to ${data.recipient}`,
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

  const handleDeleteLead = async (targetId: string) => {
    const prevProspects = prospects;
    const remaining = prospects.filter((p) => p.id !== targetId);
    setProspects(remaining);
    if (selectedId === targetId) {
      const nextLead =
        remaining.find((p) => p.analysis.isActionable) || remaining[0] || null;
      applySelectedLead(nextLead);
    }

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
      toast({
        title: "Delete Failed",
        description: err instanceof Error ? err.message : "Could not delete",
        variant: "destructive",
      });
    } finally {
      setSavingDraft(false);
    }
  };

  const handleBulkAction = async (
    leadIds: string[],
    operation: "mark_spam" | "set_stage" | "set_lead_type" | "delete",
    crmStage?: CrmStage,
    leadType?: LeadType
  ) => {
    try {
      const headers = buildAuthHeaders();
      const res = await fetch("/api/leads/bulk", {
        method: "POST",
        headers,
        body: JSON.stringify({ leadIds, operation, crmStage, leadType }),
      });
      const data = (await res.json()) as {
        error?: string;
        affectedCount?: number;
      };
      if (!res.ok) throw new Error(data.error || "Bulk action failed");

      toast({
        title: "Bulk Action Complete",
        description: `Updated ${data.affectedCount || leadIds.length} lead(s).`,
      });
      await fetchPipeline(false);
    } catch (err) {
      toast({
        title: "Bulk Action Failed",
        description: err instanceof Error ? err.message : "Request failed",
        variant: "destructive",
      });
    }
  };

  const handleCreateLead = async (payload: {
    firstName: string;
    lastName: string;
    email: string;
    companyName: string;
    phone: string;
    address: string;
    website: string;
    designation: string;
    requirement: string;
    dealValue: number;
    currency: DealCurrency;
    crmStage: CrmStage;
    leadType: LeadType;
    priority: LeadPriority;
    leadSource: string;
    nextFollowUpAt: string | null;
    initialEvent?: {
      title: string;
      dateTime: string;
      type: ScheduledEventType;
      location?: string | null;
      notes?: string | null;
    };
  }) => {
    const headers = buildAuthHeaders();
    const res = await fetch("/api/leads", {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as {
      error?: string;
      prospect?: EnrichedProspect;
    };
    if (!res.ok || !data.prospect) {
      toast({
        title: "Create Lead Failed",
        description: data.error || "Could not create lead",
        variant: "destructive",
      });
      throw new Error(data.error || "Failed to create lead");
    }
    setProspects((curr) => [
      data.prospect!,
      ...curr.filter((p) => p.id !== data.prospect!.id),
    ]);
    toast({
      title: "Lead Created",
      description: `${data.prospect.first_name} added to CRM.`,
    });
  };

  const openDossier = (lead: EnrichedProspect) => {
    setDossierLeadId(lead.id);
    setIsDossierOpen(true);
  };

  const openInWorkbench = (lead: EnrichedProspect) => {
    applySelectedLead(lead);
    if (!lead.analysis.isActionable) {
      setWorkbenchFilter("all");
    }
    setActiveCrmTab("workbench");
  };

  const pendingApprovalsCount = useMemo(
    () =>
      prospects.filter(
        (p) =>
          (p.crm.leadType === "outbound" ||
            Boolean(p.analysis.researchDossier)) &&
          p.analysis.isActionable &&
          p.crm.crmStage !== "spam" &&
          p.crm.crmStage !== "lost" &&
          (p.status === "queued" ||
            p.status === "drafted" ||
            p.status === "pending")
      ).length,
    [prospects]
  );

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAF7F4] pt-28 px-4 flex items-center justify-center">
        <div className="flex items-center gap-3 rounded-2xl border-2 border-[#240747] bg-[#F9EFE9] px-6 py-4 shadow-[4px_4px_0_#240747]">
          <Loader2 className="h-5 w-5 animate-spin text-[#F6851B]" />
          <span className="font-display text-sm font-bold uppercase tracking-wider text-[#240747]">
            Loading RootedAI Lead CRM...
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
                Lead CRM Access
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
              {authSubmitting ? "Verifying..." : "Unlock Lead CRM"}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const crmTabs: Array<{
    id: CrmTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    { id: "overview", label: "Overview & Stats", icon: BarChart3 },
    {
      id: "board",
      label: "Pipeline Board",
      icon: KanbanSquare,
      badge: metrics.activeLeads,
    },
    {
      id: "table",
      label: "Leads Table",
      icon: Table2,
      badge: metrics.totalStored,
    },
    { id: "calendar", label: "Calendar & Events", icon: Calendar },
    { id: "workbench", label: "Email Workbench", icon: Mail },
    {
      id: "approvals",
      label: "Outbound Approvals",
      icon: CheckCircle2,
      badge: pendingApprovalsCount,
    },
    { id: "flows", label: "Automation Flow", icon: Workflow },
    {
      id: "converted",
      label: "Converted & Won",
      icon: Award,
      badge: metrics.convertedCount,
    },
    {
      id: "logs",
      label: "Logs & Spam",
      icon: ShieldAlert,
      badge: logs.length + spamLeads.length,
    },
  ];

  return (
    <div className="min-h-screen bg-[#FAF7F4] pt-24 pb-16 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-[1440px] space-y-6">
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
                  Sender: info@rootedai.co.in
                </span>
                <span className="rounded-full border border-[#F0DCC8]/30 px-3 py-0.5 text-[11px] font-bold text-[#F0DCC8]">
                  Approvals &rarr; ganeshkhovalan2203@gmail.com
                </span>
              </div>
              <h1 className="font-display text-2xl sm:text-3xl font-black tracking-tight">
                RootedAI Lead Pipeline CRM
              </h1>
              <p className="mt-1 text-sm text-[#F0DCC8]/85">
                Track enquiries, pipeline stages, conversion metrics, follow-ups, and AI-assisted Gmail outreach in one workspace.
              </p>
            </div>

            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => setIsLillyOpen(true)}
                className="inline-flex items-center gap-2 rounded-xl border-2 border-[#F6851B] bg-[#340E63] px-3.5 py-2.5 text-xs font-black uppercase tracking-wider text-white shadow-[3px_3px_0_#F6851B] transition hover:translate-y-[-1px]"
              >
                <LillyLogo size={18} animated={false} variant="bare" />
                Ask Lilly
              </button>
              <button
                type="button"
                onClick={() => void handleSyncInboundMail()}
                disabled={syncingInbox || syncing || sendingDigest}
                className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#F9EFE9]/40 bg-[#FFFFFF] px-3.5 py-2.5 text-xs font-black uppercase tracking-wider text-[#240747] hover:bg-[#F0DCC8] disabled:opacity-60"
              >
                {syncingInbox ? (
                  <Loader2 className="h-4 w-4 animate-spin text-[#F6851B]" />
                ) : (
                  <Inbox className="h-4 w-4 text-[#F6851B]" />
                )}
                Sync Mail
              </button>
              <button
                type="button"
                onClick={() => setIsAddLeadOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#F9EFE9]/40 bg-[#F9EFE9] px-3.5 py-2.5 text-xs font-black uppercase tracking-wider text-[#240747] hover:bg-[#F0DCC8]"
              >
                <Plus className="h-4 w-4" />
                Add Lead
              </button>
              <button
                type="button"
                onClick={() => void handleSync(false)}
                disabled={syncing || sendingDigest || syncingInbox}
                className="ai-glossy-btn rounded-xl px-4 py-2.5 text-xs font-bold uppercase tracking-wider disabled:opacity-60"
              >
                {syncing ? (
                  <Loader2 className="h-4 w-4 animate-spin text-[#FFB347]" />
                ) : (
                  <RefreshCw className="h-4 w-4 text-[#FFB347]" />
                )}
                Sync &amp; Analyze
              </button>
              <button
                type="button"
                onClick={() => void handleSync(true)}
                disabled={syncing || sendingDigest || syncingInbox}
                className="inline-flex items-center gap-2 rounded-xl border-2 border-[#1E1926] bg-[#F6851B] px-4 py-2.5 text-xs font-black uppercase tracking-wider text-[#1E1926] shadow-[3px_3px_0_#FAF7F4] transition hover:translate-y-[-1px] disabled:opacity-60"
              >
                {sendingDigest ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Mail className="h-4 w-4" />
                )}
                Send Digest
              </button>
            </div>
          </div>
        </div>

        {/* CRM Primary Navigation Tabs */}
        <div className="flex flex-wrap gap-2 rounded-2xl border-2 border-[#240747] bg-[#FFFFFF] p-2.5 shadow-[4px_4px_0_#240747]">
          {crmTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeCrmTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveCrmTab(tab.id)}
                className={`inline-flex items-center gap-2 rounded-xl border-2 px-3.5 py-2 text-xs font-black uppercase tracking-wider transition ${
                  isActive
                    ? "border-[#240747] bg-[#240747] text-[#F9EFE9] shadow-[2px_2px_0_#F6851B]"
                    : "border-transparent bg-[#FAF7F4] text-[#240747] hover:border-[#240747]/40 hover:bg-[#F9EFE9]"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{tab.label}</span>
                {tab.badge !== undefined && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-black ${
                      isActive
                        ? "bg-[#F6851B] text-[#1E1926]"
                        : "bg-[#F0DCC8] text-[#240747]"
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Tab Views */}
        {activeCrmTab === "overview" && (
          <CrmOverviewTab
            metrics={metrics}
            onSelectLead={openDossier}
            onJumpToTab={(t, leadType) => {
              if (leadType && t === "table") {
                setTableLeadTypeFilter(leadType);
              }
              setActiveCrmTab(t);
            }}
          />
        )}

        {activeCrmTab === "board" && (
          <CrmKanbanTab
            prospects={prospects}
            onSelectLead={openDossier}
            onChangeStage={handleChangeStage}
            onOpenWorkbench={openInWorkbench}
          />
        )}

        {activeCrmTab === "table" && (
          <CrmTableTab
            prospects={prospects}
            leadTypeFilter={tableLeadTypeFilter}
            onLeadTypeFilterChange={setTableLeadTypeFilter}
            onSelectLead={openDossier}
            onOpenWorkbench={openInWorkbench}
            onOpenAddLead={() => setIsAddLeadOpen(true)}
            duplicateCount={duplicateCount}
            onOpenCsvImport={() => setIsCsvImportOpen(true)}
            onOpenDuplicates={() => setIsDuplicatesOpen(true)}
            onBulkEmail={(selected) => setBulkEmailLeads(selected)}
            onChangeStage={handleChangeStage}
            onChangeLeadType={handleChangeLeadType}
            onChangePriority={handleChangePriority}
            onDeleteLead={handleDeleteLead}
            onBulkAction={handleBulkAction}
          />
        )}

        {activeCrmTab === "calendar" && (
          <CrmCalendarTab
            prospects={prospects}
            logs={logs}
            onSelectLead={openDossier}
            onSaveEvent={patchLead}
          />
        )}

        {activeCrmTab === "converted" && (
          <CrmConvertedTab
            prospects={prospects}
            metrics={metrics}
            onSelectLead={openDossier}
          />
        )}

        {activeCrmTab === "approvals" && (
          <ErrorBoundary>
            <CrmOutboundApprovalsTab
              prospects={prospects}
              initialSelectedLeadId={urlLeadId}
              buildAuthHeaders={buildAuthHeaders}
              onSelectLeadDossier={openDossier}
              onRefreshPipeline={async () => {
                await fetchPipeline(false);
              }}
              onJumpToFlows={() => setActiveCrmTab("flows")}
            />
          </ErrorBoundary>
        )}

        {activeCrmTab === "flows" && (
          <ErrorBoundary>
            <CrmAutomationFlowTab
              prospects={prospects}
              buildAuthHeaders={buildAuthHeaders}
              onRefreshPipeline={async () => {
                await fetchPipeline(false);
              }}
              onSelectLead={openDossier}
            />
          </ErrorBoundary>
        )}

        {activeCrmTab === "logs" && (
          <div className="space-y-6">
            {/* Outreach Logs */}
            <div className="rounded-2xl border-2 border-[#240747] bg-[#FFFFFF] p-6 shadow-[5px_5px_0_#240747]">
              <h2 className="font-display text-lg font-black text-[#240747] mb-4">
                Outreach Email Audit Log ({logs.length})
              </h2>
              {logs.length === 0 ? (
                <p className="text-sm text-[#5C5266]">
                  No prospect emails have been sent yet. Approve a draft in Email Workbench to send via{" "}
                  <code>info@rootedai.co.in</code>.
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

            {/* Spam / Opt-Out Quarantine */}
            <div className="rounded-2xl border-2 border-[#240747] bg-[#F9EFE9] p-6 shadow-[5px_5px_0_#240747]">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <h2 className="font-display text-lg font-black text-[#240747]">
                  Spam &amp; Opt-Out Quarantine ({spamLeads.length})
                </h2>
                {spamLeads.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      void handleBulkAction(
                        spamLeads.map((s) => s.id),
                        "delete"
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl border border-red-500 bg-red-600 px-3 py-1.5 text-xs font-bold text-white"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete All Spam ({spamLeads.length})
                  </button>
                )}
              </div>
              {spamLeads.length === 0 ? (
                <p className="text-sm text-[#5C5266]">
                  No spam or opt-out records.
                </p>
              ) : (
                <div className="space-y-2">
                  {spamLeads.map((lead) => (
                    <div
                      key={lead.id}
                      className="flex flex-col gap-2 rounded-xl border border-[#240747]/30 bg-[#FFFFFF] p-3.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div>
                        <div className="font-bold text-sm text-[#240747]">
                          {getDisplayName(lead)} (
                          {formatLeadEmailDisplay(lead.email) || "No email"})
                        </div>
                        <div className="text-xs text-[#5C5266]">
                          {lead.analysis.category} &middot;{" "}
                          {lead.analysis.requirementSummary}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            void handleChangeStage(lead.id, "new_lead")
                          }
                          className="rounded-lg border border-[#240747] bg-[#F9EFE9] px-3 py-1.5 text-xs font-bold text-[#240747]"
                        >
                          Restore Lead
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteLead(lead.id)}
                          className="rounded-lg border border-red-400 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {activeCrmTab === "workbench" && (
          <div className="space-y-4">
            {/* Workbench Filter & Search */}
            <div className="space-y-3 rounded-2xl border-2 border-[#240747] bg-[#FFFFFF] p-4 shadow-[4px_4px_0_#240747]">
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      { id: "actionable", label: "Actionable Leads" },
                      { id: "drafted", label: "Awaiting Approval" },
                      { id: "sent", label: "Sent" },
                      { id: "replied", label: "Replied" },
                      { id: "all", label: "All Records" },
                    ] as Array<{ id: WorkbenchFilter; label: string }>
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setWorkbenchFilter(tab.id)}
                      className={`rounded-lg border-2 px-3 py-1.5 text-xs font-bold transition ${
                        workbenchFilter === tab.id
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

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#240747]/15">
                <span className="text-[11px] font-black uppercase tracking-wider text-[#5C5266]">
                  Lead Type:
                </span>
                <button
                  type="button"
                  onClick={() => setWorkbenchLeadType("all")}
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                    workbenchLeadType === "all"
                      ? "border-[#240747] bg-[#240747] text-[#F9EFE9]"
                      : "border-[#240747]/30 bg-[#FAF7F4] text-[#240747]"
                  }`}
                >
                  All
                </button>
                {LEAD_TYPES.map((lt) => (
                  <button
                    key={lt}
                    type="button"
                    onClick={() => setWorkbenchLeadType(lt)}
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                      workbenchLeadType === lt
                        ? "border-[#240747] bg-[#F6851B] text-[#1E1926]"
                        : "border-[#240747]/30 bg-[#FAF7F4] text-[#240747]"
                    }`}
                  >
                    {LEAD_TYPE_META[lt].shortLabel} (
                    {prospects.filter((p) => p.crm.leadType === lt).length})
                  </button>
                ))}
              </div>
            </div>

            {/* Master-Detail Email Workbench */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Lead List */}
              <div className="lg:col-span-5 space-y-3">
                {filteredWorkbenchProspects.length === 0 ? (
                  <div className="rounded-2xl border-2 border-[#240747] bg-[#FFFFFF] p-8 text-center shadow-[4px_4px_0_#240747]">
                    <Filter className="mx-auto h-8 w-8 text-[#5C5266] mb-2" />
                    <p className="font-display font-bold text-[#240747]">
                      No leads match this filter
                    </p>
                  </div>
                ) : (
                  filteredWorkbenchProspects.map((lead) => {
                    const active = lead.id === selectedLead?.id;
                    const stageMeta = CRM_STAGE_META[lead.crm.crmStage];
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
                            className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase ${stageMeta.badgeClass}`}
                          >
                            {stageMeta.shortLabel}
                          </span>
                        </div>
                        <div className="mb-1.5">
                          <span
                            className={`inline-block rounded-full border px-2 py-0.5 text-[9px] font-black uppercase ${
                              LEAD_TYPE_META[lead.crm.leadType].badgeClass
                            }`}
                          >
                            {LEAD_TYPE_META[lead.crm.leadType].shortLabel}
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
                          {formatLeadEmailDisplay(lead.email) ||
                            lead.analysis.phone ||
                            "No email"}{" "}
                          &middot;{" "}
                          {lead.analysis.ageLabel ||
                            formatIstDate(lead.created_at)}
                        </div>
                        <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[#1E1926]/85">
                          {lead.analysis.requirementSummary}
                        </p>
                      </button>
                    );
                  })
                )}
              </div>

              {/* Draft Approval & CRM Actions */}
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
                    <div className="flex flex-col gap-3 border-b-2 border-[#240747]/15 pb-4 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 mb-1.5">
                          <select
                            aria-label="Lead priority"
                            value={selectedLead.analysis.priority}
                            onChange={(e) =>
                              void handleSaveManualWorkbench(
                                undefined,
                                e.target.value as LeadPriority
                              )
                            }
                            disabled={savingDraft}
                            className={`cursor-pointer rounded-full border px-2.5 py-0.5 text-[11px] font-black uppercase ${
                              PRIORITY_STYLES[selectedLead.analysis.priority]
                            }`}
                          >
                            <option value="high">HIGH PRIORITY</option>
                            <option value="medium">MEDIUM PRIORITY</option>
                            <option value="low">LOW PRIORITY</option>
                            <option value="spam">SPAM</option>
                          </select>

                          <select
                            aria-label="CRM stage"
                            value={selectedLead.crm.crmStage}
                            onChange={(e) =>
                              void handleChangeStage(
                                selectedLead.id,
                                e.target.value as CrmStage
                              )
                            }
                            disabled={savingDraft}
                            className={`cursor-pointer rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                              CRM_STAGE_META[selectedLead.crm.crmStage]
                                .badgeClass
                            }`}
                          >
                            {CRM_STAGES.map((st) => (
                              <option key={st} value={st}>
                                {CRM_STAGE_META[st].label}
                              </option>
                            ))}
                          </select>

                          <select
                            aria-label="Lead type"
                            value={selectedLead.crm.leadType}
                            onChange={(e) =>
                              void handleChangeLeadType(
                                selectedLead.id,
                                e.target.value as LeadType
                              )
                            }
                            disabled={savingDraft}
                            className={`cursor-pointer rounded-full border px-2.5 py-0.5 text-[11px] font-black uppercase ${
                              LEAD_TYPE_META[selectedLead.crm.leadType]
                                .badgeClass
                            }`}
                          >
                            {LEAD_TYPES.map((lt) => (
                              <option key={lt} value={lt}>
                                {LEAD_TYPE_META[lt].shortLabel}
                              </option>
                            ))}
                          </select>

                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${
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
                          {selectedLead.company_name ||
                            "Independent / No Company"}
                        </p>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => openDossier(selectedLead)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#240747] bg-[#F9EFE9] px-3 py-1.5 text-xs font-bold text-[#240747] hover:bg-[#F0DCC8]"
                        >
                          <Sparkles className="h-3.5 w-3.5 text-[#F6851B]" />
                          CRM Dossier
                        </button>
                        {selectedLead.status !== "replied" && (
                          <button
                            type="button"
                            onClick={() =>
                              void handleSaveManualWorkbench("replied")
                            }
                            disabled={savingDraft}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#240747] bg-purple-50 px-3 py-1.5 text-xs font-bold text-purple-900 hover:bg-purple-100"
                          >
                            <MessageSquare className="h-3.5 w-3.5" />
                            Mark Replied
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleDeleteLead(selectedLead.id)}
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
                          {formatLeadEmailDisplay(selectedLead.email) ||
                            "No email on file (add in Dossier to send mail)"}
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
                    <div className="relative overflow-hidden rounded-2xl border border-[#240747]/15 bg-[#F9EFE9]/75 backdrop-blur-xl ring-1 ring-white/60 shadow-[0_14px_34px_-14px_rgba(36,7,71,0.16)] p-4 space-y-2">
                      <div className="pointer-events-none absolute -top-10 right-4 h-28 w-28 rounded-full bg-[#F6851B]/15 blur-2xl" />
                      <div className="relative z-10 flex items-center gap-2 text-xs font-black uppercase tracking-wider text-[#240747]">
                        <LillyLogo size={18} variant="bare" />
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

                    {/* Draft & AI Corrections Editor */}
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-black uppercase tracking-wider text-[#240747]">
                          Reply Draft (From info@rootedai.co.in + Calendly CTA)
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
                          rows={10}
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
                      </div>

                      {selectedLead.status === "failed" && (
                        <div className="flex items-center gap-2 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-800">
                          <AlertCircle className="h-4 w-4 shrink-0" />
                          Previous send failed. Ensure SMTP_USER / SMTP_PASS (or TITAN_EMAIL / TITAN_PASSWORD) are set in Vercel Environment Variables, then retry.
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-3 pt-2">
                        <button
                          type="button"
                          onClick={() => void handleRewriteWithCorrections()}
                          disabled={
                            rewritingDraft || savingDraft || sendingEmail
                          }
                          className="ai-glossy-btn rounded-xl px-4 py-2.5 text-xs font-black uppercase tracking-wider disabled:opacity-60"
                        >
                          {rewritingDraft ? (
                            <Loader2 className="h-4 w-4 animate-spin text-[#FFB347]" />
                          ) : (
                            <LillyLogo size={18} variant="bare" />
                          )}
                          Apply Corrections with AI
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleSaveManualWorkbench()}
                          disabled={
                            savingDraft || rewritingDraft || sendingEmail
                          }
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
                          disabled={
                            sendingEmail ||
                            savingDraft ||
                            rewritingDraft ||
                            isSyntheticLeadEmail(selectedLead.email)
                          }
                          title={
                            isSyntheticLeadEmail(selectedLead.email)
                              ? "Add a real email address in Lead Dossier before sending"
                              : undefined
                          }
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
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Shared CRM Dossier Modal & Add Lead Modal */}
      <CrmDossierDrawer
        lead={dossierLead}
        open={isDossierOpen}
        onOpenChange={setIsDossierOpen}
        onSaveCrm={async (leadId, payload) => {
          await patchLead(leadId, payload, "CRM Details Saved");
        }}
        onOpenWorkbench={openInWorkbench}
        onEnrichWebsite={handleEnrichWebsite}
        onDeleteLead={handleDeleteLead}
      />

      <AddLeadDialog
        open={isAddLeadOpen}
        onOpenChange={setIsAddLeadOpen}
        onCreateLead={handleCreateLead}
      />

      <CsvImportDialog
        open={isCsvImportOpen}
        onOpenChange={setIsCsvImportOpen}
        existingProspects={prospects}
        buildAuthHeaders={buildAuthHeaders}
        onImported={async () => {
          await fetchPipeline(false);
        }}
      />

      <DuplicateLeadsDialog
        open={isDuplicatesOpen}
        onOpenChange={setIsDuplicatesOpen}
        prospects={prospects}
        buildAuthHeaders={buildAuthHeaders}
        onMerged={async () => {
          await fetchPipeline(false);
        }}
      />

      <BulkEmailDialog
        open={Boolean(bulkEmailLeads && bulkEmailLeads.length > 0)}
        onOpenChange={(next) => {
          if (!next) setBulkEmailLeads(null);
        }}
        leads={bulkEmailLeads || []}
        buildAuthHeaders={buildAuthHeaders}
        onCompleted={async () => {
          await fetchPipeline(false);
        }}
      />

      <HiringAgentCopilot
        open={isLillyOpen}
        onOpenChange={setIsLillyOpen}
        defaultScope="leads"
        crmCount={prospects.length}
        onApplyCrmUiCommand={(cmd: CrmUiCommand) => {
          if (cmd.tab) setActiveCrmTab(cmd.tab);
          if (cmd.search !== undefined) setSearchQuery(cmd.search);
          if (cmd.leadTypeFilter) {
            setTableLeadTypeFilter(
              cmd.leadTypeFilter as "all" | LeadType
            );
          }
          if (cmd.openLeadId) {
            const match = prospects.find((p) => p.id === cmd.openLeadId);
            if (match) openDossier(match);
          }
          if (cmd.openWorkbenchLeadId) {
            const match = prospects.find(
              (p) => p.id === cmd.openWorkbenchLeadId
            );
            if (match) openInWorkbench(match);
          }
        }}
        onOpenLead={(leadId) => {
          const match = prospects.find((p) => p.id === leadId);
          if (match) openDossier(match);
        }}
        onRefresh={async () => {
          await fetchPipeline(false);
        }}
      />
    </div>
  );
}

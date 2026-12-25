"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Building2,
  CheckCircle2,
  Crosshair,
  Edit3,
  ExternalLink,
  Eye,
  Globe,
  Loader2,
  Mail,
  MapPin,
  Phone,
  Save,
  Send,
  ShieldCheck,
  Sparkles,
  Target,
  UserCheck,
  XCircle,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import {
  formatLeadEmailDisplay,
  isSyntheticLeadEmail,
} from "@/lib/leads/crm";
import type { EnrichedProspect } from "@/lib/leads/pipeline";

interface CrmOutboundApprovalsTabProps {
  prospects: EnrichedProspect[];
  initialSelectedLeadId?: string | null;
  buildAuthHeaders: () => Record<string, string>;
  onSelectLeadDossier: (lead: EnrichedProspect) => void;
  onRefreshPipeline: () => Promise<void>;
  onJumpToFlows: () => void;
}

type ApprovalFilter = "pending_approval" | "sent" | "all_outbound";

const CALENDLY_URL = "https://calendly.com/rootedaiofficial";

export function CrmOutboundApprovalsTab({
  prospects,
  initialSelectedLeadId,
  buildAuthHeaders,
  onSelectLeadDossier,
  onRefreshPipeline,
  onJumpToFlows,
}: CrmOutboundApprovalsTabProps) {
  const { toast } = useToast();

  const [filter, setFilter] = useState<ApprovalFilter>("pending_approval");
  const [selectedId, setSelectedId] = useState<string | null>(
    initialSelectedLeadId || null
  );
  const [previewMode, setPreviewMode] = useState<"inbox" | "edit">("inbox");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [correctionNotes, setCorrectionNotes] = useState("");
  const [busyAction, setBusyAction] = useState<
    "idle" | "send" | "save" | "rewrite" | "skip"
  >("idle");

  const outboundLeads = useMemo(
    () =>
      prospects.filter(
        (p) =>
          p.crm.leadType === "outbound" ||
          Boolean(p.analysis.researchDossier)
      ),
    [prospects]
  );

  const pendingApprovals = useMemo(
    () =>
      outboundLeads.filter(
        (p) =>
          p.analysis.isActionable &&
          p.crm.crmStage !== "spam" &&
          p.crm.crmStage !== "lost" &&
          (p.status === "queued" ||
            p.status === "drafted" ||
            p.status === "pending")
      ),
    [outboundLeads]
  );

  const visibleList = useMemo(() => {
    if (filter === "pending_approval") return pendingApprovals;
    if (filter === "sent") {
      return outboundLeads.filter(
        (p) => p.status === "sent" || p.status === "replied"
      );
    }
    return outboundLeads;
  }, [filter, outboundLeads, pendingApprovals]);

  useEffect(() => {
    if (initialSelectedLeadId) {
      const target = outboundLeads.find((p) => p.id === initialSelectedLeadId);
      if (target) {
        setSelectedId(target.id);
        return;
      }
    }
    if (!selectedId || !visibleList.some((p) => p.id === selectedId)) {
      setSelectedId(visibleList[0]?.id || null);
    }
  }, [initialSelectedLeadId, outboundLeads, selectedId, visibleList]);

  const selectedLead = useMemo(
    () => visibleList.find((p) => p.id === selectedId) || visibleList[0] || null,
    [selectedId, visibleList]
  );

  useEffect(() => {
    if (!selectedLead) return;
    setSubject(selectedLead.humanized_subject || "");
    setBody(selectedLead.humanized_body || "");
    setCorrectionNotes(selectedLead.analysis.correctionNotes || "");
  }, [selectedLead]);

  const handleSaveDraft = async () => {
    if (!selectedLead) return;
    setBusyAction("save");
    try {
      const res = await fetch(`/api/leads/${selectedLead.id}`, {
        method: "PATCH",
        headers: buildAuthHeaders(),
        body: JSON.stringify({
          humanized_subject: subject,
          humanized_body: body,
          correctionNotes,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Failed to save draft");
      toast({
        title: "Approval Draft Saved",
        description: `Updated outbound draft for ${
          selectedLead.company_name || selectedLead.first_name
        }.`,
      });
      await onRefreshPipeline();
    } catch (err) {
      toast({
        title: "Save Failed",
        description: err instanceof Error ? err.message : "Could not save",
        variant: "destructive",
      });
    } finally {
      setBusyAction("idle");
    }
  };

  const handleRewrite = async () => {
    if (!selectedLead) return;
    if (!correctionNotes.trim()) {
      toast({
        title: "Add Instructions First",
        description:
          "Describe how you want the outbound pitch adjusted, then click AI Rewrite.",
        variant: "destructive",
      });
      return;
    }
    setBusyAction("rewrite");
    try {
      const res = await fetch(`/api/leads/${selectedLead.id}/rewrite`, {
        method: "POST",
        headers: buildAuthHeaders(),
        body: JSON.stringify({
          instructions: correctionNotes.trim(),
          currentSubject: subject,
          currentBody: body,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        prospect?: EnrichedProspect;
      };
      if (!res.ok || !data.prospect) {
        throw new Error(data.error || "AI rewrite failed");
      }
      setSubject(data.prospect.humanized_subject || "");
      setBody(data.prospect.humanized_body || "");
      toast({
        title: "Pitch Rewritten",
        description: "Review the updated preview before approving.",
      });
      await onRefreshPipeline();
    } catch (err) {
      toast({
        title: "Rewrite Failed",
        description: err instanceof Error ? err.message : "Rewrite error",
        variant: "destructive",
      });
    } finally {
      setBusyAction("idle");
    }
  };

  const handleApproveAndSend = async () => {
    if (!selectedLead) return;
    if (
      selectedLead.analysis.hasEmail === false ||
      isSyntheticLeadEmail(selectedLead.email)
    ) {
      toast({
        title: "Missing Business Email",
        description:
          "Add a real email in the Lead Dossier before approving outbound send.",
        variant: "destructive",
      });
      return;
    }
    setBusyAction("send");
    try {
      const res = await fetch("/api/leads/send", {
        method: "POST",
        headers: buildAuthHeaders(),
        body: JSON.stringify({
          leadId: selectedLead.id,
          subject,
          body,
          correctionNotes,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        recipient?: string;
        bcc?: string[];
      };
      if (!res.ok) throw new Error(data.error || "Failed to send email");
      toast({
        title: "Approved & Sent",
        description: `Sent to ${data.recipient} (BCC: ${
          data.bcc?.join(", ") || "rootedaiofficial@gmail.com"
        }).`,
      });
      await onRefreshPipeline();
    } catch (err) {
      toast({
        title: "Send Failed",
        description: err instanceof Error ? err.message : "Could not send",
        variant: "destructive",
      });
    } finally {
      setBusyAction("idle");
    }
  };

  const handleSkip = async () => {
    if (!selectedLead) return;
    setBusyAction("skip");
    try {
      const res = await fetch(`/api/leads/${selectedLead.id}`, {
        method: "PATCH",
        headers: buildAuthHeaders(),
        body: JSON.stringify({
          status: "opt_out",
          crmStage: "lost",
          isActionable: false,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Failed to skip lead");
      toast({
        title: "Marked Skipped / Not Applicable",
        description: `${
          selectedLead.company_name || selectedLead.first_name
        } removed from outbound approval queue.`,
      });
      await onRefreshPipeline();
    } catch (err) {
      toast({
        title: "Skip Failed",
        description: err instanceof Error ? err.message : "Could not skip",
        variant: "destructive",
      });
    } finally {
      setBusyAction("idle");
    }
  };

  const dossier = selectedLead?.analysis.researchDossier || null;
  const displayEmail = selectedLead
    ? formatLeadEmailDisplay(selectedLead.email)
    : "";

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="rounded-2xl border-2 border-[#240747] bg-[#FFFFFF] p-5 shadow-[5px_5px_0_#240747] flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-[#F6851B] px-3 py-0.5 text-[10px] font-black uppercase tracking-wider text-[#1E1926]">
              Outbound Approval Queue
            </span>
            <span className="rounded-full border border-[#240747]/30 bg-[#F9EFE9] px-3 py-0.5 text-[10px] font-black text-[#240747]">
              Auto-BCC: rootedaiofficial@gmail.com
            </span>
          </div>
          <h2 className="mt-1.5 font-display text-xl font-black text-[#240747]">
            Research Dossiers &amp; Exact Outbound Email Previews
          </h2>
          <p className="text-xs text-[#5C5266]">
            Inspect all researched company contacts, acquisition angles, and the exact email layout before approving dispatch.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              {
                id: "pending_approval",
                label: `Pending Approval (${pendingApprovals.length})`,
              },
              { id: "sent", label: "Sent / Replied" },
              {
                id: "all_outbound",
                label: `All Outbound (${outboundLeads.length})`,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`rounded-xl border-2 px-3 py-2 text-xs font-black uppercase tracking-wider transition ${
                filter === tab.id
                  ? "border-[#240747] bg-[#240747] text-[#F9EFE9]"
                  : "border-[#240747]/25 bg-[#FAF7F4] text-[#240747] hover:border-[#240747]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {visibleList.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-[#240747]/35 bg-[#FFFFFF] p-10 text-center space-y-3">
          <p className="font-display text-base font-black text-[#240747]">
            No Outbound Prospects in This Queue
          </p>
          <p className="mx-auto max-w-md text-xs text-[#5C5266]">
            Run your South India Outbound flow in the <strong>Automation Flow</strong> tab to discover applicable companies across Hosur, Bangalore, Coimbatore, and Chennai and queue them here for approval.
          </p>
          <button
            type="button"
            onClick={onJumpToFlows}
            className="inline-flex items-center gap-2 rounded-xl border-2 border-[#240747] bg-[#F6851B] px-4 py-2.5 text-xs font-black uppercase tracking-wider text-[#1E1926] shadow-[3px_3px_0_#240747]"
          >
            Go to Automation Flow Tab
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Queue List */}
          <div className="lg:col-span-4 rounded-2xl border-2 border-[#240747] bg-[#F9EFE9] p-4 shadow-[5px_5px_0_#240747] space-y-2.5 max-h-[820px] overflow-y-auto">
            <h3 className="font-display text-xs font-black uppercase tracking-wider text-[#240747] pb-1">
              Researched Companies ({visibleList.length})
            </h3>
            {visibleList.map((lead) => {
              const isSelected = lead.id === selectedLead?.id;
              const d = lead.analysis.researchDossier;
              const icpTag = lead.tools.find((t) => t.startsWith("ICP:"));
              const scoreLabel =
                d?.icpScore !== undefined && d?.icpScore !== null
                  ? `ICP ${d.icpScore}`
                  : icpTag || lead.analysis.priority.toUpperCase();

              return (
                <button
                  key={lead.id}
                  type="button"
                  onClick={() => setSelectedId(lead.id)}
                  className={`w-full text-left rounded-xl border-2 p-3.5 transition ${
                    isSelected
                      ? "border-[#240747] bg-[#FFFFFF] shadow-[4px_4px_0_#F6851B]"
                      : "border-[#240747]/30 bg-[#FFFFFF]/85 hover:border-[#240747]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full bg-[#240747] px-2 py-0.5 text-[10px] font-black text-[#F9EFE9]">
                      {scoreLabel}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-black uppercase ${
                        lead.status === "sent" || lead.status === "replied"
                          ? "bg-emerald-100 text-emerald-900"
                          : "bg-amber-100 text-amber-950"
                      }`}
                    >
                      {lead.status === "queued" ? "Awaiting Approval" : lead.status}
                    </span>
                  </div>
                  <p className="mt-1.5 font-display text-sm font-black text-[#240747] truncate">
                    {lead.company_name || lead.first_name}
                  </p>
                  <p className="text-[11px] font-semibold text-[#5C5266] truncate">
                    {lead.analysis.businessType || lead.analysis.address || "South India"} ·{" "}
                    {lead.analysis.projectType || lead.analysis.category}
                  </p>
                  <p className="mt-1 text-[11px] font-bold text-[#1E1926] truncate">
                    {formatLeadEmailDisplay(lead.email) || "No email"}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Right Split: Research Dossier + Exact Email Preview */}
          {selectedLead && (
            <div className="lg:col-span-8 space-y-5">
              {/* 1. Recorded Research & Acquisition Intelligence */}
              <div className="rounded-2xl border-2 border-[#240747] bg-[#FFFFFF] p-5 shadow-[5px_5px_0_#240747] space-y-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between border-b-2 border-[#240747]/15 pb-3.5">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#F6851B] px-2.5 py-0.5 text-[10px] font-black uppercase text-[#1E1926]">
                        <Target className="h-3 w-3" />
                        {dossier?.applicableOffering || selectedLead.analysis.category}
                      </span>
                      {dossier?.icpScore !== undefined && dossier?.icpScore !== null && (
                        <span className="rounded-full bg-[#240747] px-2.5 py-0.5 text-[10px] font-black text-[#F9EFE9]">
                          ICP Score: {dossier.icpScore}/100
                        </span>
                      )}
                      {dossier?.mxVerified && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-black text-emerald-900">
                          <ShieldCheck className="h-3 w-3" />
                          MX Verified
                        </span>
                      )}
                      {dossier?.discoverySource && (
                        <span className="rounded-full border border-[#240747]/25 bg-[#FAF7F4] px-2.5 py-0.5 text-[10px] font-bold text-[#5C5266]">
                          Source: {dossier.discoverySource}
                        </span>
                      )}
                    </div>
                    <h3 className="mt-2 font-display text-xl font-black text-[#240747]">
                      {selectedLead.company_name || selectedLead.first_name}
                    </h3>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {selectedLead.website && (
                      <a
                        href={selectedLead.website}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#240747] bg-[#FAF7F4] px-3 py-1.5 text-xs font-black text-[#240747] hover:bg-[#F9EFE9]"
                      >
                        <Globe className="h-3.5 w-3.5 text-[#F6851B]" />
                        Website
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => onSelectLeadDossier(selectedLead)}
                      className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#240747] bg-[#F9EFE9] px-3 py-1.5 text-xs font-black text-[#240747] hover:bg-[#F0DCC8]"
                    >
                      Full CRM Dossier
                    </button>
                  </div>
                </div>

                {/* Extracted Contact Details Grid */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-[#240747]/20 bg-[#FAF7F4] p-3 text-xs space-y-1.5">
                    <div className="flex items-center gap-1.5 font-black uppercase text-[10px] text-[#5C5266]">
                      <UserCheck className="h-3.5 w-3.5 text-[#F6851B]" />
                      Contact &amp; Target Decision Maker
                    </div>
                    <p className="font-bold text-[#240747]">
                      {[selectedLead.first_name, selectedLead.last_name]
                        .filter(Boolean)
                        .join(" ") || "Operations Team"}
                      {selectedLead.analysis.designation
                        ? ` · ${selectedLead.analysis.designation}`
                        : ""}
                    </p>
                    {dossier?.targetDecisionMaker && (
                      <p className="text-[11px] text-[#433A4D]">
                        <strong>Target Role:</strong> {dossier.targetDecisionMaker}
                      </p>
                    )}
                    <p className="flex items-center gap-1.5 text-[#1E1926]">
                      <Mail className="h-3.5 w-3.5 text-[#F6851B]" />
                      <span>{displayEmail || "No email extracted"}</span>
                    </p>
                    {dossier?.allEmailsFound && dossier.allEmailsFound.length > 1 && (
                      <p className="text-[11px] text-[#5C5266]">
                        Other emails: {dossier.allEmailsFound.join(", ")}
                      </p>
                    )}
                  </div>

                  <div className="rounded-xl border border-[#240747]/20 bg-[#FAF7F4] p-3 text-xs space-y-1.5">
                    <div className="flex items-center gap-1.5 font-black uppercase text-[10px] text-[#5C5266]">
                      <Building2 className="h-3.5 w-3.5 text-[#F6851B]" />
                      Location, Cluster &amp; Phone
                    </div>
                    <p className="flex items-start gap-1.5 text-[#1E1926]">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-[#F6851B] mt-0.5" />
                      <span>
                        {selectedLead.analysis.address ||
                          selectedLead.crm.address ||
                          dossier?.industrialCluster ||
                          "India"}
                      </span>
                    </p>
                    <p className="flex items-center gap-1.5 text-[#1E1926]">
                      <Phone className="h-3.5 w-3.5 text-[#F6851B]" />
                      <span>{selectedLead.analysis.phone || "No phone extracted"}</span>
                    </p>
                    {dossier?.allPhonesFound && dossier.allPhonesFound.length > 1 && (
                      <p className="text-[11px] text-[#5C5266]">
                        Other phones: {dossier.allPhonesFound.join(", ")}
                      </p>
                    )}
                  </div>
                </div>

                {/* Research Findings & Acquisition Strategy */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border-2 border-[#240747]/20 bg-[#F9EFE9]/60 p-3.5 text-xs space-y-1">
                    <p className="font-black uppercase text-[10px] tracking-wider text-[#240747]">
                      What We Found During Research
                    </p>
                    <p className="leading-relaxed text-[#1E1926]">
                      {dossier?.websiteSummary ||
                        selectedLead.crm.websiteSummary ||
                        selectedLead.analysis.requirementSummary}
                    </p>
                  </div>

                  <div className="rounded-xl border-2 border-[#F6851B] bg-[#FFF8F0] p-3.5 text-xs space-y-1">
                    <p className="flex items-center gap-1 font-black uppercase text-[10px] tracking-wider text-[#240747]">
                      <Crosshair className="h-3.5 w-3.5 text-[#F6851B]" />
                      What to Target to Acquire Them
                    </p>
                    <p className="leading-relaxed font-semibold text-[#1E1926]">
                      {dossier?.acquisitionAngle ||
                        selectedLead.analysis.recommendedAction}
                    </p>
                  </div>
                </div>
              </div>

              {/* 2. Exact Email Preview & Approval Actions */}
              <div className="rounded-2xl border-2 border-[#240747] bg-[#FFFFFF] p-5 shadow-[5px_5px_0_#240747] space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#240747]/15 pb-3">
                  <div>
                    <h4 className="font-display text-base font-black text-[#240747]">
                      Exact Outbound Email Preview
                    </h4>
                    <p className="text-[11px] text-[#5C5266]">
                      Rendered exactly as it will arrive in the prospect&apos;s inbox (including Calendly CTA &amp; BCC).
                    </p>
                  </div>

                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPreviewMode("inbox")}
                      className={`inline-flex items-center gap-1.5 rounded-xl border-2 px-3 py-1.5 text-xs font-black uppercase ${
                        previewMode === "inbox"
                          ? "border-[#240747] bg-[#240747] text-[#F9EFE9]"
                          : "border-[#240747]/25 bg-[#FAF7F4] text-[#240747]"
                      }`}
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Exact Mail Look
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewMode("edit")}
                      className={`inline-flex items-center gap-1.5 rounded-xl border-2 px-3 py-1.5 text-xs font-black uppercase ${
                        previewMode === "edit"
                          ? "border-[#240747] bg-[#240747] text-[#F9EFE9]"
                          : "border-[#240747]/25 bg-[#FAF7F4] text-[#240747]"
                      }`}
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Edit / Rewrite
                    </button>
                  </div>
                </div>

                {/* Envelope Headers */}
                <div className="rounded-xl border border-[#240747]/20 bg-[#FAF7F4] p-3 text-xs space-y-1">
                  <div>
                    <strong className="text-[#5C5266]">From:</strong>{" "}
                    <span className="font-bold text-[#240747]">
                      Ganesh K | RootedAI Solutions &lt;info@rootedai.co.in&gt;
                    </span>
                  </div>
                  <div>
                    <strong className="text-[#5C5266]">To:</strong>{" "}
                    <span className="font-bold text-[#240747]">
                      {displayEmail || "(missing email)"}
                    </span>
                  </div>
                  <div>
                    <strong className="text-[#5C5266]">BCC:</strong>{" "}
                    <span className="font-bold text-emerald-800">
                      ganeshkhovalan2203@gmail.com, rootedaiofficial@gmail.com
                    </span>
                  </div>
                  <div>
                    <strong className="text-[#5C5266]">Subject:</strong>{" "}
                    <span className="font-black text-[#240747]">{subject}</span>
                  </div>
                </div>

                {previewMode === "inbox" ? (
                  <div className="rounded-xl border-2 border-[#240747]/25 bg-[#FFFFFF] p-5 space-y-4">
                    <div
                      style={{
                        fontFamily: "'Segoe UI', Arial, sans-serif",
                        fontSize: "15px",
                        lineHeight: 1.6,
                        color: "#1E1926",
                        maxWidth: "640px",
                      }}
                      className="whitespace-pre-wrap"
                    >
                      {body}
                    </div>
                    <div className="max-w-[640px] rounded-xl border-2 border-[#240747] bg-[#F9EFE9] p-4">
                      <p className="text-[13px] font-bold text-[#240747] mb-2.5">
                        Ready to discuss your project? Pick a convenient slot directly on my calendar:
                      </p>
                      <a
                        href={CALENDLY_URL}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-block rounded-lg border-2 border-[#240747] bg-[#F6851B] px-4 py-2 text-[13px] font-extrabold text-[#1E1926]"
                      >
                        Schedule a Meeting on Calendly &rarr;
                      </a>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div>
                      <label className="block text-[10px] font-black uppercase tracking-wider text-[#5C5266] mb-1">
                        Subject Line
                      </label>
                      <input
                        type="text"
                        value={subject}
                        onChange={(e) => setSubject(e.target.value)}
                        className="w-full rounded-xl border-2 border-[#240747] bg-[#FAF7F4] px-3 py-2 text-xs font-bold text-[#1E1926]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-black uppercase tracking-wider text-[#5C5266] mb-1">
                        Email Body
                      </label>
                      <textarea
                        rows={10}
                        value={body}
                        onChange={(e) => setBody(e.target.value)}
                        className="w-full rounded-xl border-2 border-[#240747] bg-[#FAF7F4] p-3 text-xs leading-relaxed text-[#1E1926]"
                      />
                    </div>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <input
                        type="text"
                        value={correctionNotes}
                        onChange={(e) => setCorrectionNotes(e.target.value)}
                        placeholder="Optional AI rewrite instructions (e.g. emphasize surface burr inspection in Hosur)..."
                        className="flex-1 rounded-xl border-2 border-[#240747]/40 bg-[#FAF7F4] px-3 py-2 text-xs text-[#1E1926]"
                      />
                      <button
                        type="button"
                        onClick={() => void handleRewrite()}
                        disabled={busyAction !== "idle"}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border-2 border-[#240747] bg-[#F9EFE9] px-3.5 py-2 text-xs font-black uppercase text-[#240747] hover:bg-[#F0DCC8] disabled:opacity-60"
                      >
                        {busyAction === "rewrite" ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="h-3.5 w-3.5 text-[#F6851B]" />
                        )}
                        AI Rewrite
                      </button>
                    </div>
                  </div>
                )}

                {/* Approval Action Bar */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-t-2 border-[#240747]/15 pt-3">
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void handleSaveDraft()}
                      disabled={busyAction !== "idle"}
                      className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#240747] bg-[#FFFFFF] px-3.5 py-2 text-xs font-black uppercase text-[#240747] hover:bg-[#F9EFE9] disabled:opacity-60"
                    >
                      {busyAction === "save" ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Save className="h-3.5 w-3.5" />
                      )}
                      Save Draft
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleSkip()}
                      disabled={busyAction !== "idle"}
                      className="inline-flex items-center gap-1.5 rounded-xl border-2 border-red-300 bg-red-50 px-3.5 py-2 text-xs font-black uppercase text-red-800 hover:bg-red-100 disabled:opacity-60"
                    >
                      {busyAction === "skip" ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <XCircle className="h-3.5 w-3.5" />
                      )}
                      Skip / Not Applicable
                    </button>
                  </div>

                  {selectedLead.status === "sent" || selectedLead.status === "replied" ? (
                    <span className="inline-flex items-center gap-1.5 rounded-xl border-2 border-emerald-600 bg-emerald-50 px-4 py-2 text-xs font-black uppercase text-emerald-800">
                      <CheckCircle2 className="h-4 w-4" />
                      Already {selectedLead.status}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleApproveAndSend()}
                      disabled={busyAction !== "idle"}
                      className="inline-flex items-center gap-2 rounded-xl border-2 border-[#240747] bg-[#F6851B] px-5 py-2.5 text-xs font-black uppercase tracking-wider text-[#1E1926] shadow-[3px_3px_0_#240747] hover:translate-y-[-1px] disabled:opacity-60"
                    >
                      {busyAction === "send" ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Send className="h-4 w-4" />
                      )}
                      Approve &amp; Send Now (BCC RootedAI)
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

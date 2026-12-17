"use client";

import React, { useEffect, useState } from "react";
import {
  Calendar,
  Loader2,
  Mail,
  MessageSquarePlus,
  Save,
  Trash2,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  CRM_STAGE_META,
  CRM_STAGES,
  LEAD_TYPE_META,
  LEAD_TYPES,
  type CrmStage,
  type DealCurrency,
  type LeadType,
} from "@/lib/leads/crm";
import type { EnrichedProspect, LeadPriority } from "@/lib/leads/pipeline";

interface CrmDossierDrawerProps {
  lead: EnrichedProspect | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaveCrm: (
    leadId: string,
    payload: {
      crmStage: CrmStage;
      leadType: LeadType;
      priority: LeadPriority;
      dealValue: number;
      currency: DealCurrency;
      owner: string;
      leadSource: string;
      nextFollowUpAt: string | null;
      activityNote?: string;
      activityType?: "note" | "call";
    }
  ) => Promise<void>;
  onOpenWorkbench: (lead: EnrichedProspect) => void;
  onDeleteLead: (leadId: string) => Promise<void>;
}

export function CrmDossierDrawer({
  lead,
  open,
  onOpenChange,
  onSaveCrm,
  onOpenWorkbench,
  onDeleteLead,
}: CrmDossierDrawerProps) {
  const [crmStage, setCrmStage] = useState<CrmStage>("new_lead");
  const [leadType, setLeadType] = useState<LeadType>("inbound");
  const [priority, setPriority] = useState<LeadPriority>("medium");
  const [dealValue, setDealValue] = useState<string>("0");
  const [currency, setCurrency] = useState<DealCurrency>("INR");
  const [owner, setOwner] = useState("Ganesh K");
  const [leadSource, setLeadSource] = useState("Website Enquiry");
  const [followUpDate, setFollowUpDate] = useState("");
  const [activityNote, setActivityNote] = useState("");
  const [activityType, setActivityType] = useState<"note" | "call">("note");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!lead) return;
    setCrmStage(lead.crm.crmStage);
    setLeadType(lead.crm.leadType);
    setPriority(lead.analysis.priority);
    setDealValue(String(lead.crm.dealValue || 0));
    setCurrency(lead.crm.currency || "INR");
    setOwner(lead.crm.owner || "Ganesh K");
    setLeadSource(lead.crm.leadSource || "Website Enquiry");
    setFollowUpDate(
      lead.crm.nextFollowUpAt ? lead.crm.nextFollowUpAt.slice(0, 10) : ""
    );
    setActivityNote("");
  }, [lead]);

  if (!lead) return null;

  const displayName =
    [lead.first_name, lead.last_name].filter(Boolean).join(" ").trim() ||
    lead.email;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSaveCrm(lead.id, {
        crmStage,
        leadType,
        priority,
        dealValue: Number(dealValue) || 0,
        currency,
        owner,
        leadSource,
        nextFollowUpAt: followUpDate ? `${followUpDate}T09:00:00.000Z` : null,
        activityNote: activityNote.trim() || undefined,
        activityType,
      });
      setActivityNote("");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto border-2 border-[#240747] bg-[#FAF7F4] shadow-[8px_8px_0_#240747]">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl font-black text-[#240747]">
            {displayName}
            {lead.company_name ? ` — ${lead.company_name}` : ""}
          </DialogTitle>
          <DialogDescription className="text-xs font-semibold text-[#5C5266]">
            {lead.email}
            {lead.analysis.phone ? ` · ${lead.analysis.phone}` : ""} · Received:{" "}
            {lead.analysis.ageLabel || lead.created_at}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="rounded-xl border-2 border-[#240747] bg-[#F9EFE9] p-3.5 text-xs space-y-1.5">
            <div className="font-black uppercase text-[#240747]">
              Requirement Summary ({lead.analysis.category})
            </div>
            <p className="text-sm font-semibold text-[#1E1926]">
              {lead.analysis.requirementSummary}
            </p>
            {lead.pain_point && (
              <details>
                <summary className="cursor-pointer font-bold underline text-[#240747]">
                  View Raw Enquiry
                </summary>
                <pre className="mt-2 whitespace-pre-wrap rounded-lg border border-[#240747]/20 bg-[#FFFFFF] p-2.5 font-sans text-xs">
                  {lead.pain_point}
                </pre>
              </details>
            )}
          </div>

          <form onSubmit={handleSave} className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-[11px] font-bold uppercase text-[#5C5266] mb-1">
                  CRM Stage
                </label>
                <select
                  value={crmStage}
                  onChange={(e) => setCrmStage(e.target.value as CrmStage)}
                  className="w-full rounded-xl border-2 border-[#240747] bg-[#FFFFFF] px-3 py-2 text-xs font-bold text-[#240747]"
                >
                  {CRM_STAGES.map((st) => (
                    <option key={st} value={st}>
                      {CRM_STAGE_META[st].label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-[#5C5266] mb-1">
                  Lead Type (Inbound / Outbound)
                </label>
                <select
                  value={leadType}
                  onChange={(e) => setLeadType(e.target.value as LeadType)}
                  className="w-full rounded-xl border-2 border-[#240747] bg-[#FFFFFF] px-3 py-2 text-xs font-bold text-[#240747]"
                >
                  {LEAD_TYPES.map((lt) => (
                    <option key={lt} value={lt}>
                      {LEAD_TYPE_META[lt].label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-[#5C5266] mb-1">
                  Priority
                </label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as LeadPriority)}
                  className="w-full rounded-xl border-2 border-[#240747] bg-[#FFFFFF] px-3 py-2 text-xs font-bold text-[#240747]"
                >
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                  <option value="spam">Spam</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-[#5C5266] mb-1">
                  Estimated Deal Value
                </label>
                <div className="flex gap-2">
                  <select
                    aria-label="Currency"
                    value={currency}
                    onChange={(e) =>
                      setCurrency(e.target.value as DealCurrency)
                    }
                    className="rounded-xl border-2 border-[#240747] bg-[#FFFFFF] px-2.5 py-2 text-xs font-bold text-[#240747]"
                  >
                    <option value="INR">INR (₹)</option>
                    <option value="USD">USD ($)</option>
                  </select>
                  <input
                    type="number"
                    min={0}
                    value={dealValue}
                    onChange={(e) => setDealValue(e.target.value)}
                    className="w-full rounded-xl border-2 border-[#240747] bg-[#FFFFFF] px-3 py-2 text-xs font-bold text-[#1E1926]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-[#5C5266] mb-1">
                  Next Follow-Up Date
                </label>
                <div className="relative">
                  <Calendar className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#5C5266]" />
                  <input
                    type="date"
                    value={followUpDate}
                    onChange={(e) => setFollowUpDate(e.target.value)}
                    className="w-full rounded-xl border-2 border-[#240747] bg-[#FFFFFF] py-2 pl-9 pr-3 text-xs font-bold text-[#1E1926]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-[#5C5266] mb-1">
                  Owner
                </label>
                <input
                  type="text"
                  value={owner}
                  onChange={(e) => setOwner(e.target.value)}
                  className="w-full rounded-xl border-2 border-[#240747] bg-[#FFFFFF] px-3 py-2 text-xs font-semibold text-[#1E1926]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-[#5C5266] mb-1">
                  Lead Source
                </label>
                <input
                  type="text"
                  value={leadSource}
                  onChange={(e) => setLeadSource(e.target.value)}
                  className="w-full rounded-xl border-2 border-[#240747] bg-[#FFFFFF] px-3 py-2 text-xs font-semibold text-[#1E1926]"
                />
              </div>
            </div>

            <div className="rounded-xl border border-[#240747]/30 bg-[#FFFFFF] p-3 space-y-2">
              <div className="flex items-center justify-between">
                <label className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase text-[#240747]">
                  <MessageSquarePlus className="h-3.5 w-3.5 text-[#F6851B]" />
                  Log Call / Meeting / Note
                </label>
                <select
                  aria-label="Activity type"
                  value={activityType}
                  onChange={(e) =>
                    setActivityType(e.target.value as "note" | "call")
                  }
                  className="rounded-lg border border-[#240747]/30 bg-[#FAF7F4] px-2 py-0.5 text-[11px] font-bold"
                >
                  <option value="note">Note</option>
                  <option value="call">Call Logged</option>
                </select>
              </div>
              <textarea
                rows={2}
                value={activityNote}
                onChange={(e) => setActivityNote(e.target.value)}
                placeholder="e.g., Spoke with client on call, requested sample gear images..."
                className="w-full rounded-lg border border-[#240747]/30 bg-[#FAF7F4] p-2 text-xs text-[#1E1926]"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap gap-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#240747] bg-[#F6851B] px-4 py-2 text-xs font-black uppercase text-[#1E1926] shadow-[3px_3px_0_#240747] disabled:opacity-60"
                >
                  {saving ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Save className="h-3.5 w-3.5" />
                  )}
                  Save CRM Details
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onOpenChange(false);
                    onOpenWorkbench(lead);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#240747] bg-[#240747] px-4 py-2 text-xs font-bold uppercase text-[#F9EFE9]"
                >
                  <Mail className="h-3.5 w-3.5" />
                  Open Email Workbench
                </button>
              </div>

              <button
                type="button"
                onClick={async () => {
                  await onDeleteLead(lead.id);
                  onOpenChange(false);
                }}
                className="inline-flex items-center gap-1 rounded-xl border border-red-400 bg-red-50 px-3 py-2 text-xs font-bold text-red-700 hover:bg-red-100"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </button>
            </div>
          </form>

          {/* Activity Timeline */}
          <div className="space-y-2 pt-2 border-t border-[#240747]/15">
            <div className="text-xs font-black uppercase text-[#240747]">
              Activity Timeline ({lead.crm.activities.length})
            </div>
            {lead.crm.activities.length === 0 ? (
              <p className="text-xs text-[#5C5266]">
                No logged CRM activities yet.
              </p>
            ) : (
              <div className="space-y-1.5 max-h-44 overflow-y-auto">
                {lead.crm.activities.map((act) => (
                  <div
                    key={act.id}
                    className="rounded-lg border border-[#240747]/15 bg-[#FFFFFF] px-3 py-2 text-xs"
                  >
                    <div className="flex justify-between text-[10px] font-bold uppercase text-[#5C5266]">
                      <span>{act.type.replace("_", " ")}</span>
                      <span>
                        {new Date(act.timestamp).toLocaleString("en-IN", {
                          timeZone: "Asia/Kolkata",
                          day: "2-digit",
                          month: "short",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[#1E1926]">{act.summary}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

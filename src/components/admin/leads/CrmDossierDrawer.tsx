"use client";

import React, { useEffect, useState } from "react";
import {
  Calendar,
  CalendarPlus,
  CheckCircle2,
  Globe,
  Loader2,
  Mail,
  MessageSquarePlus,
  Save,
  Trash2,
  XCircle,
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
  formatLeadEmailDisplay,
  isSyntheticLeadEmail,
  LEAD_TYPE_META,
  LEAD_TYPES,
  SCHEDULED_EVENT_TYPES,
  type CrmStage,
  type DealCurrency,
  type LeadType,
  type ScheduledEventStatus,
  type ScheduledEventType,
} from "@/lib/leads/crm";
import type { EnrichedProspect, LeadPriority } from "@/lib/leads/pipeline";

interface CrmDossierDrawerProps {
  lead: EnrichedProspect | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaveCrm: (
    leadId: string,
    payload: {
      firstName?: string;
      lastName?: string;
      email?: string;
      phone?: string;
      companyName?: string;
      address?: string;
      website?: string;
      designation?: string;
      crmStage?: CrmStage;
      leadType?: LeadType;
      priority?: LeadPriority;
      dealValue?: number;
      currency?: DealCurrency;
      owner?: string;
      leadSource?: string;
      nextFollowUpAt?: string | null;
      activityNote?: string;
      activityType?: "note" | "call" | "meeting";
      addScheduledEvent?: {
        title: string;
        dateTime: string;
        type: ScheduledEventType;
        location?: string | null;
        notes?: string | null;
      };
      updateScheduledEvent?: {
        id: string;
        status?: ScheduledEventStatus;
        dateTime?: string;
      };
      deleteScheduledEventId?: string;
    }
  ) => Promise<void>;
  onOpenWorkbench: (lead: EnrichedProspect) => void;
  onEnrichWebsite?: (leadId: string) => Promise<void>;
  onDeleteLead: (leadId: string) => Promise<void>;
}

export function CrmDossierDrawer({
  lead,
  open,
  onOpenChange,
  onSaveCrm,
  onOpenWorkbench,
  onEnrichWebsite,
  onDeleteLead,
}: CrmDossierDrawerProps) {
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [address, setAddress] = useState("");
  const [website, setWebsite] = useState("");
  const [designation, setDesignation] = useState("");

  const [crmStage, setCrmStage] = useState<CrmStage>("new_lead");
  const [leadType, setLeadType] = useState<LeadType>("inbound");
  const [priority, setPriority] = useState<LeadPriority>("medium");
  const [dealValue, setDealValue] = useState<string>("0");
  const [currency, setCurrency] = useState<DealCurrency>("INR");
  const [owner, setOwner] = useState("Ganesh K");
  const [leadSource, setLeadSource] = useState("Website Enquiry");
  const [followUpDate, setFollowUpDate] = useState("");
  const [activityNote, setActivityNote] = useState("");
  const [activityType, setActivityType] = useState<"note" | "call" | "meeting">(
    "note"
  );
  const [newEventTitle, setNewEventTitle] = useState("");
  const [newEventDateTime, setNewEventDateTime] = useState("");
  const [newEventType, setNewEventType] =
    useState<ScheduledEventType>("meeting");
  const [newEventLocation, setNewEventLocation] = useState("");
  const [schedulingEvent, setSchedulingEvent] = useState(false);
  const [saving, setSaving] = useState(false);
  const [enriching, setEnriching] = useState(false);

  useEffect(() => {
    if (!lead) return;
    setFirstName(lead.first_name === "Unnamed Lead" ? "" : lead.first_name);
    setLastName(lead.last_name || "");
    setEmail(formatLeadEmailDisplay(lead.email));
    setPhone(lead.analysis.phone || "");
    setCompanyName(lead.company_name || "");
    setAddress(lead.crm.address || lead.analysis.address || "");
    setWebsite(lead.website || "");
    setDesignation(lead.crm.designation || lead.analysis.designation || "");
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
    setNewEventTitle("");
    setNewEventDateTime("");
    setNewEventLocation("");
  }, [lead]);

  if (!lead) return null;

  const visibleEmail = formatLeadEmailDisplay(lead.email);
  const displayName =
    [lead.first_name, lead.last_name].filter(Boolean).join(" ").trim() ||
    visibleEmail ||
    lead.company_name ||
    lead.analysis.phone ||
    "Unnamed Lead";

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSaveCrm(lead.id, {
        firstName,
        lastName,
        email,
        phone,
        companyName,
        address,
        website,
        designation,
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

  const handleAddEvent = async () => {
    if (!newEventTitle.trim() || !newEventDateTime) return;
    setSchedulingEvent(true);
    try {
      await onSaveCrm(lead.id, {
        addScheduledEvent: {
          title: newEventTitle.trim(),
          dateTime: new Date(newEventDateTime).toISOString(),
          type: newEventType,
          location: newEventLocation.trim() || null,
        },
      });
      setNewEventTitle("");
      setNewEventDateTime("");
      setNewEventLocation("");
    } finally {
      setSchedulingEvent(false);
    }
  };

  const scheduledEvents = lead.crm.scheduledEvents ?? [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto border-2 border-[#240747] bg-[#FAF7F4] shadow-[8px_8px_0_#240747]">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl font-black text-[#240747]">
            {displayName}
            {lead.company_name ? ` — ${lead.company_name}` : ""}
          </DialogTitle>
          <DialogDescription className="text-xs font-semibold text-[#5C5266]">
            {visibleEmail || "No email on file"}
            {lead.analysis.phone ? ` · ${lead.analysis.phone}` : ""}
            {lead.crm.address || lead.analysis.address
              ? ` · ${lead.crm.address || lead.analysis.address}`
              : ""}{" "}
            · Received: {lead.analysis.ageLabel || lead.created_at}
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
            <div className="rounded-xl border border-[#240747]/30 bg-[#FFFFFF] p-3 space-y-2.5">
              <div className="text-[11px] font-black uppercase text-[#240747]">
                Contact &amp; Company Details (All Optional)
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-[#5C5266] mb-1">
                    First Name
                  </label>
                  <input
                    type="text"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    className="w-full rounded-lg border border-[#240747]/40 bg-[#FAF7F4] px-2.5 py-1.5 text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-[#5C5266] mb-1">
                    Last Name
                  </label>
                  <input
                    type="text"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    className="w-full rounded-lg border border-[#240747]/40 bg-[#FAF7F4] px-2.5 py-1.5 text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-[#5C5266] mb-1">
                    Email
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Optional"
                    className="w-full rounded-lg border border-[#240747]/40 bg-[#FAF7F4] px-2.5 py-1.5 text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-[#5C5266] mb-1">
                    Phone Number
                  </label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 ..."
                    className="w-full rounded-lg border border-[#240747]/40 bg-[#FAF7F4] px-2.5 py-1.5 text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-[#5C5266] mb-1">
                    Company Name
                  </label>
                  <input
                    type="text"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    className="w-full rounded-lg border border-[#240747]/40 bg-[#FAF7F4] px-2.5 py-1.5 text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-[#5C5266] mb-1">
                    Designation / Role
                  </label>
                  <input
                    type="text"
                    value={designation}
                    onChange={(e) => setDesignation(e.target.value)}
                    className="w-full rounded-lg border border-[#240747]/40 bg-[#FAF7F4] px-2.5 py-1.5 text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-[#5C5266] mb-1">
                    Address / Location
                  </label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="w-full rounded-lg border border-[#240747]/40 bg-[#FAF7F4] px-2.5 py-1.5 text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-[#5C5266] mb-1">
                    Website / LinkedIn
                  </label>
                  <input
                    type="text"
                    value={website}
                    onChange={(e) => setWebsite(e.target.value)}
                    className="w-full rounded-lg border border-[#240747]/40 bg-[#FAF7F4] px-2.5 py-1.5 text-xs font-semibold"
                  />
                </div>
              </div>
            </div>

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
                    setActivityType(
                      e.target.value as "note" | "call" | "meeting"
                    )
                  }
                  className="rounded-lg border border-[#240747]/30 bg-[#FAF7F4] px-2 py-0.5 text-[11px] font-bold"
                >
                  <option value="note">Note</option>
                  <option value="call">Call Logged</option>
                  <option value="meeting">Past Meeting</option>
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
                  disabled={isSyntheticLeadEmail(lead.email)}
                  title={
                    isSyntheticLeadEmail(lead.email)
                      ? "Add an email address above to use Email Workbench"
                      : "Open Email Workbench"
                  }
                  onClick={() => {
                    onOpenChange(false);
                    onOpenWorkbench(lead);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#240747] bg-[#240747] px-4 py-2 text-xs font-bold uppercase text-[#F9EFE9] disabled:opacity-45"
                >
                  <Mail className="h-3.5 w-3.5" />
                  {isSyntheticLeadEmail(lead.email)
                    ? "No Email Set"
                    : "Open Email Workbench"}
                </button>
                {onEnrichWebsite && (
                  <button
                    type="button"
                    disabled={enriching || (!website.trim() && isSyntheticLeadEmail(lead.email))}
                    onClick={async () => {
                      setEnriching(true);
                      try {
                        await onEnrichWebsite(lead.id);
                      } finally {
                        setEnriching(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#240747] bg-[#F9EFE9] px-3.5 py-2 text-xs font-bold uppercase text-[#240747] hover:bg-[#F0DCC8] disabled:opacity-45"
                  >
                    {enriching ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Globe className="h-3.5 w-3.5 text-[#F6851B]" />
                    )}
                    Enrich Website
                  </button>
                )}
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

          {/* Scheduled Calendar Events */}
          <div className="space-y-2.5 pt-2 border-t border-[#240747]/15">
            <div className="flex items-center justify-between">
              <div className="inline-flex items-center gap-1.5 text-xs font-black uppercase text-[#240747]">
                <CalendarPlus className="h-3.5 w-3.5 text-[#F6851B]" />
                Scheduled Events &amp; Meetings ({scheduledEvents.length})
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 rounded-xl border border-[#240747]/25 bg-[#FFFFFF] p-2.5 sm:grid-cols-4">
              <input
                type="text"
                value={newEventTitle}
                onChange={(e) => setNewEventTitle(e.target.value)}
                placeholder="Event title (e.g. Demo Call)"
                className="rounded-lg border border-[#240747]/30 bg-[#FAF7F4] px-2.5 py-1.5 text-xs font-semibold sm:col-span-2"
              />
              <input
                type="datetime-local"
                value={newEventDateTime}
                onChange={(e) => setNewEventDateTime(e.target.value)}
                className="rounded-lg border border-[#240747]/30 bg-[#FAF7F4] px-2 py-1.5 text-xs font-semibold"
              />
              <select
                aria-label="New event type"
                value={newEventType}
                onChange={(e) =>
                  setNewEventType(e.target.value as ScheduledEventType)
                }
                className="rounded-lg border border-[#240747]/30 bg-[#FAF7F4] px-2 py-1.5 text-xs font-bold text-[#240747]"
              >
                {SCHEDULED_EVENT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t.replace("_", " ").toUpperCase()}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={newEventLocation}
                onChange={(e) => setNewEventLocation(e.target.value)}
                placeholder="Location / Meet link (optional)"
                className="rounded-lg border border-[#240747]/30 bg-[#FAF7F4] px-2.5 py-1.5 text-xs sm:col-span-3"
              />
              <button
                type="button"
                disabled={
                  schedulingEvent || !newEventTitle.trim() || !newEventDateTime
                }
                onClick={() => void handleAddEvent()}
                className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#240747] bg-[#F6851B] px-3 py-1.5 text-xs font-black text-[#1E1926] disabled:opacity-50"
              >
                {schedulingEvent ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <CalendarPlus className="h-3.5 w-3.5" />
                )}
                Schedule
              </button>
            </div>

            {scheduledEvents.length > 0 && (
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {scheduledEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#240747]/20 bg-[#FFFFFF] px-3 py-2 text-xs"
                  >
                    <div>
                      <div className="font-bold text-[#240747]">
                        {ev.title}{" "}
                        <span className="ml-1 rounded-full bg-[#F9EFE9] px-2 py-0.5 text-[10px] font-black uppercase text-[#5C5266]">
                          {ev.type.replace("_", " ")} · {ev.status}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#5C5266]">
                        {new Date(ev.dateTime).toLocaleString("en-IN", {
                          timeZone: "Asia/Kolkata",
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                        {ev.location ? ` · ${ev.location}` : ""}
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      {ev.status === "scheduled" && (
                        <>
                          <button
                            type="button"
                            title="Mark completed"
                            onClick={() =>
                              void onSaveCrm(lead.id, {
                                updateScheduledEvent: {
                                  id: ev.id,
                                  status: "completed",
                                },
                              })
                            }
                            className="rounded border border-emerald-600 bg-emerald-50 p-1 text-emerald-700 hover:bg-emerald-100"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Cancel event"
                            onClick={() =>
                              void onSaveCrm(lead.id, {
                                updateScheduledEvent: {
                                  id: ev.id,
                                  status: "cancelled",
                                },
                              })
                            }
                            className="rounded border border-amber-500 bg-amber-50 p-1 text-amber-700 hover:bg-amber-100"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        title="Remove event"
                        onClick={() =>
                          void onSaveCrm(lead.id, {
                            deleteScheduledEventId: ev.id,
                          })
                        }
                        className="rounded border border-red-400 bg-red-50 p-1 text-red-700 hover:bg-red-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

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
                {lead.crm.activities.map((act) => {
                  const isReply = act.type === "email_reply";
                  return (
                    <div
                      key={act.id}
                      className={`rounded-lg border px-3 py-2 text-xs ${
                        isReply
                          ? "border-emerald-500 bg-emerald-50/80"
                          : "border-[#240747]/15 bg-[#FFFFFF]"
                      }`}
                    >
                      <div className="flex justify-between text-[10px] font-bold uppercase text-[#5C5266]">
                        <span className={isReply ? "text-emerald-800" : undefined}>
                          {isReply ? "CLIENT EMAIL REPLY" : act.type.replace("_", " ")}
                        </span>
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
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

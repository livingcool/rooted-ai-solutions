"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Calendar as CalendarIcon,
  CalendarPlus,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  History,
  Loader2,
  Mail,
  MapPin,
  Phone,
  Search,
  Sparkles,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import {
  CRM_STAGE_META,
  formatLeadEmailDisplay,
  SCHEDULED_EVENT_TYPES,
  type ScheduledEventStatus,
  type ScheduledEventType,
} from "@/lib/leads/crm";
import type { EnrichedProspect, OutreachLogRow } from "@/lib/leads/pipeline";

type CalendarScopeFilter =
  | "all"
  | "upcoming"
  | "past"
  | "overdue"
  | "completed";

type UnifiedEventBucket = "future" | "past" | "overdue" | "completed";

interface UnifiedCalendarEvent {
  id: string;
  dateKey: string; // YYYY-MM-DD in Asia/Kolkata
  timestampMs: number;
  iso: string;
  bucket: UnifiedEventBucket;
  categoryLabel: string;
  title: string;
  description: string;
  location?: string | null;
  lead: EnrichedProspect;
  scheduledEventId?: string;
  scheduledStatus?: ScheduledEventStatus;
}

interface CrmCalendarTabProps {
  prospects: EnrichedProspect[];
  logs: OutreachLogRow[];
  onSelectLead: (lead: EnrichedProspect) => void;
  onSaveEvent: (
    leadId: string,
    payload: {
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
    },
    successTitle: string
  ) => Promise<void>;
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

function toIstDateKey(isoOrMs: string | number): string {
  const d = new Date(isoOrMs);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

function formatIstDateTime(iso: string): string {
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

function getLeadLabel(lead: EnrichedProspect): string {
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

const BUCKET_BADGE: Record<UnifiedEventBucket, string> = {
  future: "border-[#F6851B] bg-[#F6851B]/15 text-[#240747]",
  overdue: "border-red-500 bg-red-100 text-red-900",
  completed: "border-emerald-600 bg-emerald-100 text-emerald-900",
  past: "border-[#240747]/30 bg-[#F9EFE9] text-[#240747]",
};

const BUCKET_LABEL: Record<UnifiedEventBucket, string> = {
  future: "Scheduled (Future)",
  overdue: "Overdue Scheduled",
  completed: "Completed",
  past: "Past Activity",
};

export function CrmCalendarTab({
  prospects,
  logs,
  onSelectLead,
  onSaveEvent,
}: CrmCalendarTabProps) {
  const nowIstKey = toIstDateKey(Date.now());
  const [cursorYear, setCursorYear] = useState<number>(() =>
    Number(nowIstKey.slice(0, 4))
  );
  const [cursorMonth, setCursorMonth] = useState<number>(
    () => Number(nowIstKey.slice(5, 7)) - 1
  );
  const [selectedDayKey, setSelectedDayKey] = useState<string | null>(null);
  const [scopeFilter, setScopeFilter] = useState<CalendarScopeFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");

  // Schedule new event form state
  const [showScheduleForm, setShowScheduleForm] = useState(false);
  const [scheduleLeadId, setScheduleLeadId] = useState<string>(
    () => prospects[0]?.id || ""
  );
  const [scheduleTitle, setScheduleTitle] = useState("");
  const [scheduleDateTime, setScheduleDateTime] = useState("");
  const [scheduleType, setScheduleType] =
    useState<ScheduledEventType>("meeting");
  const [scheduleLocation, setScheduleLocation] = useState("");
  const [scheduleNotes, setScheduleNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const prospectById = useMemo(() => {
    const map = new Map<string, EnrichedProspect>();
    for (const p of prospects) {
      map.set(p.id, p);
    }
    return map;
  }, [prospects]);

  const allEvents = useMemo<UnifiedCalendarEvent[]>(() => {
    const events: UnifiedCalendarEvent[] = [];
    const nowMs = Date.now();

    for (const lead of prospects) {
      const leadLabel = getLeadLabel(lead);

      // 1. Scheduled events (Future or Overdue or Completed/Cancelled)
      const scheduledList = lead.crm.scheduledEvents ?? [];
      for (const ev of scheduledList) {
        const ms = new Date(ev.dateTime).getTime();
        const dateKey = toIstDateKey(ev.dateTime);
        if (!Number.isFinite(ms) || !dateKey) continue;

        let bucket: UnifiedEventBucket = "future";
        if (ev.status === "completed") {
          bucket = "completed";
        } else if (ev.status === "cancelled") {
          bucket = "past";
        } else if (ms < nowMs) {
          bucket = "overdue";
        }

        events.push({
          id: `sched-${lead.id}-${ev.id}`,
          dateKey,
          timestampMs: ms,
          iso: ev.dateTime,
          bucket,
          categoryLabel: ev.type.replace("_", " ").toUpperCase(),
          title: ev.title,
          description: ev.notes || `${leadLabel} · ${CRM_STAGE_META[lead.crm.crmStage].label}`,
          location: ev.location,
          lead,
          scheduledEventId: ev.id,
          scheduledStatus: ev.status,
        });
      }

      // 2. Legacy nextFollowUpAt if not covered by any scheduledEvent on the same day
      if (lead.crm.nextFollowUpAt) {
        const fMs = new Date(lead.crm.nextFollowUpAt).getTime();
        const fKey = toIstDateKey(lead.crm.nextFollowUpAt);
        const alreadyCovered = scheduledList.some(
          (ev) => toIstDateKey(ev.dateTime) === fKey
        );
        if (Number.isFinite(fMs) && fKey && !alreadyCovered) {
          events.push({
            id: `followup-${lead.id}`,
            dateKey: fKey,
            timestampMs: fMs,
            iso: lead.crm.nextFollowUpAt,
            bucket: fMs < nowMs ? "overdue" : "future",
            categoryLabel: "FOLLOW UP",
            title: `Follow-up: ${leadLabel}`,
            description: lead.analysis.requirementSummary,
            lead,
          });
        }
      }

      // 3. Past event: Enquiry / Lead created
      const createdMs = new Date(lead.created_at).getTime();
      const createdKey = toIstDateKey(lead.created_at);
      if (Number.isFinite(createdMs) && createdKey) {
        events.push({
          id: `created-${lead.id}`,
          dateKey: createdKey,
          timestampMs: createdMs,
          iso: lead.created_at,
          bucket: "past",
          categoryLabel: "LEAD ENQUIRY",
          title: `Lead received: ${leadLabel}`,
          description: `${lead.analysis.category} · ${lead.analysis.requirementSummary}`,
          lead,
        });
      }

      // 4. Past event: Deal Converted
      if (lead.crm.convertedAt) {
        const convMs = new Date(lead.crm.convertedAt).getTime();
        const convKey = toIstDateKey(lead.crm.convertedAt);
        if (Number.isFinite(convMs) && convKey) {
          events.push({
            id: `conv-${lead.id}`,
            dateKey: convKey,
            timestampMs: convMs,
            iso: lead.crm.convertedAt,
            bucket: "completed",
            categoryLabel: "CONVERTED",
            title: `Deal Won: ${leadLabel}`,
            description:
              lead.crm.dealValue > 0
                ? `${lead.crm.currency} ${lead.crm.dealValue.toLocaleString("en-IN")}`
                : "Marked as Converted / Won",
            lead,
          });
        }
      }

      // 5. Past event: CRM Activities (calls, notes, stage changes, past meetings)
      for (const act of lead.crm.activities) {
        if (act.type === "created") continue; // already shown via created_at
        const actMs = new Date(act.timestamp).getTime();
        const actKey = toIstDateKey(act.timestamp);
        if (!Number.isFinite(actMs) || !actKey) continue;

        events.push({
          id: `act-${lead.id}-${act.id}`,
          dateKey: actKey,
          timestampMs: actMs,
          iso: act.timestamp,
          bucket: "past",
          categoryLabel: act.type.replace("_", " ").toUpperCase(),
          title: act.summary,
          description: `${leadLabel}${lead.company_name ? ` (${lead.company_name})` : ""}`,
          lead,
        });
      }
    }

    // 6. Outreach email logs sent in the past
    for (const log of logs) {
      if (!log.prospect_id) continue;
      const lead = prospectById.get(log.prospect_id);
      if (!lead) continue;
      const logMs = new Date(log.created_at).getTime();
      const logKey = toIstDateKey(log.created_at);
      if (!Number.isFinite(logMs) || !logKey) continue;

      // Avoid duplicating if CRM activities already has an email_sent entry within 2 minutes
      const hasCloseActivity = lead.crm.activities.some(
        (act) =>
          act.type === "email_sent" &&
          Math.abs(new Date(act.timestamp).getTime() - logMs) < 120000
      );
      if (hasCloseActivity) continue;

      events.push({
        id: `log-${log.id}`,
        dateKey: logKey,
        timestampMs: logMs,
        iso: log.created_at,
        bucket: "past",
        categoryLabel: log.status === "sent" ? "EMAIL SENT" : "EMAIL LOG",
        title: log.subject || `Outreach email (${log.status})`,
        description: `To ${log.recipient_email}`,
        lead,
      });
    }

    return events;
  }, [logs, prospectById, prospects]);

  const counts = useMemo(() => {
    let future = 0;
    let overdue = 0;
    let today = 0;
    let past = 0;
    for (const ev of allEvents) {
      if (ev.dateKey === nowIstKey) today++;
      if (ev.bucket === "future") future++;
      else if (ev.bucket === "overdue") overdue++;
      else past++;
    }
    return { future, overdue, today, past };
  }, [allEvents, nowIstKey]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, UnifiedCalendarEvent[]>();
    for (const ev of allEvents) {
      const arr = map.get(ev.dateKey) ?? [];
      arr.push(ev);
      map.set(ev.dateKey, arr);
    }
    return map;
  }, [allEvents]);

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = allEvents.filter((ev) => {
      if (selectedDayKey && ev.dateKey !== selectedDayKey) return false;
      if (scopeFilter === "upcoming" && ev.bucket !== "future") return false;
      if (
        scopeFilter === "past" &&
        ev.bucket !== "past" &&
        ev.bucket !== "completed"
      ) {
        return false;
      }
      if (scopeFilter === "overdue" && ev.bucket !== "overdue") return false;
      if (scopeFilter === "completed" && ev.bucket !== "completed") return false;

      if (!q) return true;
      const hay = [
        ev.title,
        ev.description,
        ev.categoryLabel,
        ev.location || "",
        getLeadLabel(ev.lead),
        ev.lead.company_name || "",
        ev.lead.analysis.phone || "",
        ev.lead.crm.address || ev.lead.analysis.address || "",
        formatLeadEmailDisplay(ev.lead.email),
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });

    // Future / Overdue sorted soonest first; Past / Completed sorted newest first
    return list.sort((a, b) => {
      const aIsUpcoming = a.bucket === "future" || a.bucket === "overdue";
      const bIsUpcoming = b.bucket === "future" || b.bucket === "overdue";
      if (aIsUpcoming !== bIsUpcoming) return aIsUpcoming ? -1 : 1;
      if (aIsUpcoming) return a.timestampMs - b.timestampMs;
      return b.timestampMs - a.timestampMs;
    });
  }, [allEvents, scopeFilter, searchQuery, selectedDayKey]);

  const calendarCells = useMemo(() => {
    const firstDay = new Date(Date.UTC(cursorYear, cursorMonth, 1));
    const startWeekday = firstDay.getUTCDay();
    const daysInMonth = new Date(
      Date.UTC(cursorYear, cursorMonth + 1, 0)
    ).getUTCDate();

    const cells: Array<{
      dateKey: string | null;
      dayNum: number | null;
    }> = [];

    for (let i = 0; i < startWeekday; i++) {
      cells.push({ dateKey: null, dayNum: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const mm = String(cursorMonth + 1).padStart(2, "0");
      const dd = String(d).padStart(2, "0");
      cells.push({
        dateKey: `${cursorYear}-${mm}-${dd}`,
        dayNum: d,
      });
    }
    while (cells.length % 7 !== 0) {
      cells.push({ dateKey: null, dayNum: null });
    }
    return cells;
  }, [cursorMonth, cursorYear]);

  const monthLabel = useMemo(() => {
    return new Date(Date.UTC(cursorYear, cursorMonth, 1)).toLocaleString(
      "en-IN",
      {
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      }
    );
  }, [cursorMonth, cursorYear]);

  const goPrevMonth = () => {
    if (cursorMonth === 0) {
      setCursorYear((y) => y - 1);
      setCursorMonth(11);
    } else {
      setCursorMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (cursorMonth === 11) {
      setCursorYear((y) => y + 1);
      setCursorMonth(0);
    } else {
      setCursorMonth((m) => m + 1);
    }
  };

  const goToday = () => {
    setCursorYear(Number(nowIstKey.slice(0, 4)));
    setCursorMonth(Number(nowIstKey.slice(5, 7)) - 1);
    setSelectedDayKey(nowIstKey);
  };

  const handleScheduleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetLeadId = scheduleLeadId || prospects[0]?.id;
    if (!targetLeadId || !scheduleTitle.trim() || !scheduleDateTime) return;

    setSubmitting(true);
    try {
      await onSaveEvent(
        targetLeadId,
        {
          addScheduledEvent: {
            title: scheduleTitle.trim(),
            dateTime: new Date(scheduleDateTime).toISOString(),
            type: scheduleType,
            location: scheduleLocation.trim() || null,
            notes: scheduleNotes.trim() || null,
          },
        },
        "Calendar Event Scheduled"
      );
      setScheduleTitle("");
      setScheduleDateTime("");
      setScheduleLocation("");
      setScheduleNotes("");
      setShowScheduleForm(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Top KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border-2 border-[#240747] bg-[#FFFFFF] p-4 shadow-[4px_4px_0_#240747]">
          <div className="flex items-center justify-between text-[11px] font-black uppercase text-[#5C5266]">
            <span>Future Scheduled</span>
            <CalendarIcon className="h-4 w-4 text-[#F6851B]" />
          </div>
          <div className="mt-1 font-display text-2xl font-black text-[#240747]">
            {counts.future}
          </div>
        </div>

        <div className="rounded-2xl border-2 border-[#240747] bg-[#FFFFFF] p-4 shadow-[4px_4px_0_#240747]">
          <div className="flex items-center justify-between text-[11px] font-black uppercase text-[#5C5266]">
            <span>Today&apos;s Events</span>
            <Clock className="h-4 w-4 text-[#240747]" />
          </div>
          <div className="mt-1 font-display text-2xl font-black text-[#240747]">
            {counts.today}
          </div>
        </div>

        <div className="rounded-2xl border-2 border-[#240747] bg-[#FFFFFF] p-4 shadow-[4px_4px_0_#240747]">
          <div className="flex items-center justify-between text-[11px] font-black uppercase text-[#5C5266]">
            <span>Overdue Follow-Ups</span>
            <AlertTriangle className="h-4 w-4 text-red-600" />
          </div>
          <div className="mt-1 font-display text-2xl font-black text-red-700">
            {counts.overdue}
          </div>
        </div>

        <div className="rounded-2xl border-2 border-[#240747] bg-[#FFFFFF] p-4 shadow-[4px_4px_0_#240747]">
          <div className="flex items-center justify-between text-[11px] font-black uppercase text-[#5C5266]">
            <span>Past Events Logged</span>
            <History className="h-4 w-4 text-emerald-700" />
          </div>
          <div className="mt-1 font-display text-2xl font-black text-[#240747]">
            {counts.past}
          </div>
        </div>
      </div>

      {/* Controls & Schedule Trigger */}
      <div className="flex flex-col gap-3 rounded-2xl border-2 border-[#240747] bg-[#FFFFFF] p-4 shadow-[5px_5px_0_#240747]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: "all", label: `All (${allEvents.length})` },
                { id: "upcoming", label: `Future Scheduled (${counts.future})` },
                { id: "past", label: `Past History (${counts.past})` },
                { id: "overdue", label: `Overdue (${counts.overdue})` },
                { id: "completed", label: "Completed" },
              ] as const
            ).map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => setScopeFilter(chip.id)}
                className={`rounded-full border px-3 py-1 text-xs font-bold transition ${
                  scopeFilter === chip.id
                    ? "border-[#240747] bg-[#240747] text-[#F9EFE9]"
                    : "border-[#240747]/30 bg-[#FAF7F4] text-[#240747] hover:bg-[#F9EFE9]"
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#5C5266]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search event, lead, phone..."
                className="rounded-xl border-2 border-[#240747] bg-[#FAF7F4] py-1.5 pl-8 pr-3 text-xs font-semibold text-[#1E1926]"
              />
            </div>

            <button
              type="button"
              disabled={prospects.length === 0}
              onClick={() => {
                if (!scheduleLeadId && prospects[0]) {
                  setScheduleLeadId(prospects[0].id);
                }
                setShowScheduleForm((v) => !v);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#240747] bg-[#F6851B] px-4 py-1.5 text-xs font-black uppercase text-[#1E1926] shadow-[2px_2px_0_#240747] disabled:opacity-50"
            >
              <CalendarPlus className="h-3.5 w-3.5" />
              Schedule Future Event
            </button>
          </div>
        </div>

        {/* Inline Schedule Event Form */}
        {showScheduleForm && (
          <form
            onSubmit={handleScheduleSubmit}
            className="mt-2 grid grid-cols-1 gap-3 rounded-xl border-2 border-[#240747] bg-[#FAF7F4] p-4 sm:grid-cols-3"
          >
            <div className="sm:col-span-3 flex items-center justify-between">
              <div className="text-xs font-black uppercase text-[#240747]">
                New Scheduled Event / Meeting
              </div>
              <button
                type="button"
                onClick={() => setShowScheduleForm(false)}
                className="rounded p-1 text-[#5C5266] hover:bg-[#FFFFFF]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase text-[#5C5266] mb-1">
                Lead / Prospect
              </label>
              <select
                required
                value={scheduleLeadId}
                onChange={(e) => setScheduleLeadId(e.target.value)}
                className="w-full rounded-lg border border-[#240747] bg-[#FFFFFF] px-2.5 py-2 text-xs font-bold text-[#240747]"
              >
                {prospects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {getLeadLabel(p)}
                    {p.company_name ? ` — ${p.company_name}` : ""}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase text-[#5C5266] mb-1">
                Event Title
              </label>
              <input
                type="text"
                required
                value={scheduleTitle}
                onChange={(e) => setScheduleTitle(e.target.value)}
                placeholder="e.g., Discovery Call / Product Demo"
                className="w-full rounded-lg border border-[#240747] bg-[#FFFFFF] px-2.5 py-2 text-xs font-semibold"
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase text-[#5C5266] mb-1">
                Date &amp; Time
              </label>
              <input
                type="datetime-local"
                required
                value={scheduleDateTime}
                onChange={(e) => setScheduleDateTime(e.target.value)}
                className="w-full rounded-lg border border-[#240747] bg-[#FFFFFF] px-2.5 py-2 text-xs font-semibold"
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase text-[#5C5266] mb-1">
                Event Type
              </label>
              <select
                value={scheduleType}
                onChange={(e) =>
                  setScheduleType(e.target.value as ScheduledEventType)
                }
                className="w-full rounded-lg border border-[#240747] bg-[#FFFFFF] px-2.5 py-2 text-xs font-bold text-[#240747]"
              >
                {SCHEDULED_EVENT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t.replace("_", " ").toUpperCase()}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase text-[#5C5266] mb-1">
                Location / Meeting Link
              </label>
              <input
                type="text"
                value={scheduleLocation}
                onChange={(e) => setScheduleLocation(e.target.value)}
                placeholder="Optional (Google Meet / Office / City)"
                className="w-full rounded-lg border border-[#240747] bg-[#FFFFFF] px-2.5 py-2 text-xs font-semibold"
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase text-[#5C5266] mb-1">
                Agenda / Notes
              </label>
              <input
                type="text"
                value={scheduleNotes}
                onChange={(e) => setScheduleNotes(e.target.value)}
                placeholder="Optional notes"
                className="w-full rounded-lg border border-[#240747] bg-[#FFFFFF] px-2.5 py-2 text-xs font-semibold"
              />
            </div>

            <div className="sm:col-span-3 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowScheduleForm(false)}
                className="rounded-xl border border-[#240747] bg-[#FFFFFF] px-4 py-1.5 text-xs font-bold text-[#240747]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#240747] bg-[#240747] px-4 py-1.5 text-xs font-black uppercase text-[#F9EFE9] disabled:opacity-50"
              >
                {submitting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <CalendarPlus className="h-3.5 w-3.5 text-[#F6851B]" />
                )}
                Save Event
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Main Split: Month Calendar Grid + Events Timeline */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Month Grid */}
        <div className="xl:col-span-7 rounded-2xl border-2 border-[#240747] bg-[#FFFFFF] p-4 shadow-[5px_5px_0_#240747]">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-lg font-black uppercase text-[#240747]">
              {monthLabel}
            </h2>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={goPrevMonth}
                aria-label="Previous month"
                className="rounded-lg border border-[#240747] bg-[#FAF7F4] p-1.5 text-[#240747] hover:bg-[#F9EFE9]"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={goToday}
                className="rounded-lg border border-[#240747] bg-[#F9EFE9] px-3 py-1 text-xs font-black uppercase text-[#240747] hover:bg-[#F6851B]"
              >
                Today
              </button>
              <button
                type="button"
                onClick={goNextMonth}
                aria-label="Next month"
                className="rounded-lg border border-[#240747] bg-[#FAF7F4] p-1.5 text-[#240747] hover:bg-[#F9EFE9]"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-black uppercase text-[#5C5266] mb-1.5">
            {WEEKDAYS.map((day) => (
              <div key={day} className="py-1">
                {day}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {calendarCells.map((cell, idx) => {
              if (!cell.dateKey || cell.dayNum === null) {
                return (
                  <div
                    key={`empty-${idx}`}
                    className="min-h-[76px] rounded-lg bg-[#FAF7F4]/50"
                  />
                );
              }
              const dayEvents = eventsByDate.get(cell.dateKey) ?? [];
              const futureCount = dayEvents.filter(
                (e) => e.bucket === "future"
              ).length;
              const overdueCount = dayEvents.filter(
                (e) => e.bucket === "overdue"
              ).length;
              const pastCount = dayEvents.filter(
                (e) => e.bucket === "past" || e.bucket === "completed"
              ).length;

              const isToday = cell.dateKey === nowIstKey;
              const isSelected = cell.dateKey === selectedDayKey;

              return (
                <button
                  key={cell.dateKey}
                  type="button"
                  onClick={() =>
                    setSelectedDayKey((prev) =>
                      prev === cell.dateKey ? null : cell.dateKey
                    )
                  }
                  className={`min-h-[76px] rounded-xl border p-1.5 text-left transition flex flex-col justify-between ${
                    isSelected
                      ? "border-2 border-[#240747] bg-[#F9EFE9] ring-2 ring-[#F6851B]"
                      : isToday
                      ? "border-2 border-[#F6851B] bg-[#FFF8F2]"
                      : "border-[#240747]/15 bg-[#FFFFFF] hover:bg-[#FAF7F4]"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`text-xs font-black ${
                        isToday ? "text-[#F6851B]" : "text-[#240747]"
                      }`}
                    >
                      {cell.dayNum}
                    </span>
                    {dayEvents.length > 0 && (
                      <span className="rounded-full bg-[#240747] px-1.5 py-0.2 text-[9px] font-black text-[#F9EFE9]">
                        {dayEvents.length}
                      </span>
                    )}
                  </div>

                  <div className="space-y-0.5 mt-1">
                    {overdueCount > 0 && (
                      <div className="truncate rounded bg-red-100 px-1 py-0.5 text-[9px] font-bold text-red-800">
                        {overdueCount} overdue
                      </div>
                    )}
                    {futureCount > 0 && (
                      <div className="truncate rounded bg-[#F6851B]/25 px-1 py-0.5 text-[9px] font-bold text-[#240747]">
                        {futureCount} sched
                      </div>
                    )}
                    {pastCount > 0 && (
                      <div className="truncate rounded bg-emerald-100 px-1 py-0.5 text-[9px] font-bold text-emerald-900">
                        {pastCount} past
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Chronological Event Feed */}
        <div className="xl:col-span-5 rounded-2xl border-2 border-[#240747] bg-[#FFFFFF] p-4 shadow-[5px_5px_0_#240747] flex flex-col max-h-[680px]">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#240747]/15 pb-3">
            <div>
              <h3 className="font-display text-base font-black uppercase text-[#240747]">
                {selectedDayKey
                  ? `Events on ${selectedDayKey}`
                  : "All Past & Future Events"}
              </h3>
              <p className="text-[11px] font-semibold text-[#5C5266]">
                Showing {filteredEvents.length} event
                {filteredEvents.length === 1 ? "" : "s"}
              </p>
            </div>
            {selectedDayKey && (
              <button
                type="button"
                onClick={() => setSelectedDayKey(null)}
                className="inline-flex items-center gap-1 rounded-lg border border-[#240747] bg-[#FAF7F4] px-2.5 py-1 text-[11px] font-bold text-[#240747]"
              >
                <X className="h-3 w-3" />
                Clear Day
              </button>
            )}
          </div>

          {filteredEvents.length === 0 ? (
            <div className="py-12 text-center text-xs font-semibold text-[#5C5266]">
              No past or scheduled events match this view.
            </div>
          ) : (
            <div className="space-y-2.5 overflow-y-auto pr-1">
              {filteredEvents.map((ev) => {
                const displayEmail = formatLeadEmailDisplay(ev.lead.email);
                const leadAddress =
                  ev.lead.crm.address || ev.lead.analysis.address;

                return (
                  <div
                    key={ev.id}
                    className="rounded-xl border border-[#240747]/25 bg-[#FAF7F4] p-3 space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-black uppercase ${BUCKET_BADGE[ev.bucket]}`}
                        >
                          {BUCKET_LABEL[ev.bucket]}
                        </span>
                        <span className="rounded-full border border-[#240747]/20 bg-[#FFFFFF] px-2 py-0.5 text-[10px] font-bold uppercase text-[#5C5266]">
                          {ev.categoryLabel}
                        </span>
                      </div>
                      <span className="text-[11px] font-bold text-[#240747]">
                        {formatIstDateTime(ev.iso)}
                      </span>
                    </div>

                    <div className="text-sm font-black text-[#240747]">
                      {ev.title}
                    </div>
                    <div className="text-xs text-[#1E1926]/85">
                      {ev.description}
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-[#5C5266]">
                      <span>{getLeadLabel(ev.lead)}</span>
                      {ev.lead.company_name && (
                        <span>· {ev.lead.company_name}</span>
                      )}
                      {ev.lead.analysis.phone && (
                        <span className="inline-flex items-center gap-1">
                          <Phone className="h-3 w-3 text-[#F6851B]" />
                          {ev.lead.analysis.phone}
                        </span>
                      )}
                      {displayEmail && (
                        <span className="inline-flex items-center gap-1">
                          <Mail className="h-3 w-3 text-[#240747]" />
                          {displayEmail}
                        </span>
                      )}
                      {(ev.location || leadAddress) && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3 w-3 text-[#F6851B]" />
                          {ev.location || leadAddress}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => onSelectLead(ev.lead)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#240747] bg-[#FFFFFF] px-2.5 py-1 text-[11px] font-bold text-[#240747] hover:bg-[#F9EFE9]"
                      >
                        <Sparkles className="h-3 w-3 text-[#F6851B]" />
                        Open Lead Dossier
                        <ExternalLink className="h-3 w-3" />
                      </button>

                      {ev.scheduledEventId && (
                        <div className="flex items-center gap-1">
                          {ev.scheduledStatus === "scheduled" && (
                            <>
                              <button
                                type="button"
                                title="Mark completed"
                                onClick={() =>
                                  void onSaveEvent(
                                    ev.lead.id,
                                    {
                                      updateScheduledEvent: {
                                        id: ev.scheduledEventId!,
                                        status: "completed",
                                      },
                                    },
                                    "Event Marked Completed"
                                  )
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-emerald-600 bg-emerald-50 px-2 py-1 text-[10px] font-bold text-emerald-800 hover:bg-emerald-100"
                              >
                                <CheckCircle2 className="h-3 w-3" />
                                Done
                              </button>
                              <button
                                type="button"
                                title="Cancel event"
                                onClick={() =>
                                  void onSaveEvent(
                                    ev.lead.id,
                                    {
                                      updateScheduledEvent: {
                                        id: ev.scheduledEventId!,
                                        status: "cancelled",
                                      },
                                    },
                                    "Event Cancelled"
                                  )
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-amber-500 bg-amber-50 px-2 py-1 text-[10px] font-bold text-amber-800 hover:bg-amber-100"
                              >
                                <XCircle className="h-3 w-3" />
                                Cancel
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            title="Delete scheduled event"
                            onClick={() =>
                              void onSaveEvent(
                                ev.lead.id,
                                {
                                  deleteScheduledEventId: ev.scheduledEventId!,
                                },
                                "Event Removed"
                              )
                            }
                            className="rounded-lg border border-red-400 bg-red-50 p-1 text-red-700 hover:bg-red-100"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

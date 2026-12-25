import type {
  EnrichedProspect,
  OutreachLogRow,
  ProspectStatus,
} from "@/lib/leads/pipeline";

export const CRM_STAGES = [
  "new_lead",
  "contacted",
  "replied",
  "meeting_booked",
  "proposal_sent",
  "converted",
  "lost",
  "spam",
] as const;

export type CrmStage = (typeof CRM_STAGES)[number];

export type DealCurrency = "INR" | "USD";

export type CrmActivityType =
  | "note"
  | "stage_change"
  | "email_sent"
  | "email_reply"
  | "call"
  | "meeting"
  | "created";

export const SCHEDULED_EVENT_TYPES = [
  "meeting",
  "demo",
  "call",
  "site_visit",
  "follow_up",
  "proposal_review",
  "other",
] as const;

export type ScheduledEventType = (typeof SCHEDULED_EVENT_TYPES)[number];

export const SCHEDULED_EVENT_STATUSES = [
  "scheduled",
  "completed",
  "cancelled",
] as const;

export type ScheduledEventStatus = (typeof SCHEDULED_EVENT_STATUSES)[number];

export interface ScheduledLeadEvent {
  id: string;
  title: string;
  dateTime: string;
  type: ScheduledEventType;
  status: ScheduledEventStatus;
  location?: string | null;
  notes?: string | null;
}

export const SYNTHETIC_LEAD_EMAIL_DOMAIN = "@lead.rootedai.local";

export function isSyntheticLeadEmail(email?: string | null): boolean {
  if (!email) return true;
  return email.trim().toLowerCase().endsWith(SYNTHETIC_LEAD_EMAIL_DOMAIN);
}

export function formatLeadEmailDisplay(email?: string | null): string {
  if (!email || isSyntheticLeadEmail(email)) return "";
  return email;
}

export interface DuplicateLeadCluster {
  reason: string;
  leads: EnrichedProspect[];
}

export function findDuplicateLeadClusters(
  prospects: EnrichedProspect[]
): DuplicateLeadCluster[] {
  const emailGroups = new Map<string, EnrichedProspect[]>();
  const phoneGroups = new Map<string, EnrichedProspect[]>();
  const companyGroups = new Map<string, EnrichedProspect[]>();

  for (const p of prospects) {
    if (!isSyntheticLeadEmail(p.email)) {
      const em = p.email.trim().toLowerCase();
      emailGroups.set(em, [...(emailGroups.get(em) || []), p]);
    }
    const digits = String(p.analysis.phone || "").replace(/\D+/g, "");
    if (digits.length >= 10) {
      const tail = digits.slice(-10);
      phoneGroups.set(tail, [...(phoneGroups.get(tail) || []), p]);
    }
    const company = (p.company_name || "")
      .trim()
      .toLowerCase()
      .replace(/\b(pvt|ltd|inc|llc|solutions|technologies)\b/g, "")
      .replace(/[^a-z0-9]/g, "");
    if (company.length >= 4) {
      companyGroups.set(company, [...(companyGroups.get(company) || []), p]);
    }
  }

  const seenPairs = new Set<string>();
  const clusters: DuplicateLeadCluster[] = [];

  const pushGroup = (reason: string, list: EnrichedProspect[]) => {
    if (list.length < 2) return;
    const key = list
      .map((l) => l.id)
      .sort()
      .join("|");
    if (seenPairs.has(key)) return;
    seenPairs.add(key);
    clusters.push({ reason, leads: list });
  };

  Array.from(emailGroups.entries()).forEach(([em, list]) =>
    pushGroup(`Same Email (${em})`, list)
  );
  Array.from(phoneGroups.entries()).forEach(([ph, list]) =>
    pushGroup(`Same Phone (${ph})`, list)
  );
  Array.from(companyGroups.entries()).forEach(([co, list]) =>
    pushGroup(`Matching Company (${co})`, list)
  );

  return clusters;
}

export interface CrmActivity {
  id: string;
  timestamp: string;
  type: CrmActivityType;
  summary: string;
}

export const LEAD_TYPES = [
  "inbound",
  "outbound",
  "referral",
  "partner_vendor",
  "internal_test",
] as const;

export type LeadType = (typeof LEAD_TYPES)[number];

export interface LeadTypeMeta {
  id: LeadType;
  label: string;
  shortLabel: string;
  badgeClass: string;
  barColor: string;
}

export const LEAD_TYPE_META: Record<LeadType, LeadTypeMeta> = {
  inbound: {
    id: "inbound",
    label: "Inbound Enquiry",
    shortLabel: "Inbound",
    badgeClass: "bg-sky-100 text-sky-900 border-sky-400",
    barColor: "#0284C7",
  },
  outbound: {
    id: "outbound",
    label: "Outbound Prospect",
    shortLabel: "Outbound",
    badgeClass: "bg-amber-100 text-amber-950 border-amber-500",
    barColor: "#F6851B",
  },
  referral: {
    id: "referral",
    label: "Referral / Warm Intro",
    shortLabel: "Referral",
    badgeClass: "bg-emerald-100 text-emerald-900 border-emerald-500",
    barColor: "#10B981",
  },
  partner_vendor: {
    id: "partner_vendor",
    label: "Vendor / Media Pitch",
    shortLabel: "Partner/Vendor",
    badgeClass: "bg-stone-200 text-stone-800 border-stone-400",
    barColor: "#78716C",
  },
  internal_test: {
    id: "internal_test",
    label: "Internal / Test",
    shortLabel: "Test",
    badgeClass: "bg-rose-100 text-rose-800 border-rose-300",
    barColor: "#EF4444",
  },
};

export interface LeadCrmData {
  crmStage: CrmStage;
  leadType: LeadType;
  dealValue: number;
  currency: DealCurrency;
  owner: string;
  leadSource: string;
  nextFollowUpAt: string | null;
  convertedAt: string | null;
  designation?: string | null;
  address?: string | null;
  scheduledEvents?: ScheduledLeadEvent[];
  inboundMessageIds?: string[];
  websiteEnrichedAt?: string | null;
  websiteSummary?: string | null;
  activities: CrmActivity[];
}

export function deriveNextFollowUpFromEvents(
  events?: ScheduledLeadEvent[],
  currentFallback?: string | null
): string | null {
  const scheduled = (events ?? [])
    .filter((ev) => ev.status === "scheduled" && Boolean(ev.dateTime))
    .map((ev) => ({
      dateTime: ev.dateTime,
      ms: new Date(ev.dateTime).getTime(),
    }))
    .filter((ev) => Number.isFinite(ev.ms))
    .sort((a, b) => a.ms - b.ms);

  if (scheduled.length > 0) {
    return scheduled[0].dateTime;
  }
  return currentFallback ?? null;
}

export interface CrmStageMeta {
  id: CrmStage;
  label: string;
  shortLabel: string;
  badgeClass: string;
  barColor: string;
}

export const CRM_STAGE_META: Record<CrmStage, CrmStageMeta> = {
  new_lead: {
    id: "new_lead",
    label: "New / Drafted",
    shortLabel: "New",
    badgeClass: "bg-blue-100 text-blue-900 border-blue-400",
    barColor: "#3B82F6",
  },
  contacted: {
    id: "contacted",
    label: "Contacted",
    shortLabel: "Contacted",
    badgeClass: "bg-amber-100 text-amber-900 border-amber-400",
    barColor: "#F59E0B",
  },
  replied: {
    id: "replied",
    label: "Replied",
    shortLabel: "Replied",
    badgeClass: "bg-purple-100 text-purple-900 border-purple-400",
    barColor: "#8B5CF6",
  },
  meeting_booked: {
    id: "meeting_booked",
    label: "Meeting Booked",
    shortLabel: "Meeting",
    badgeClass: "bg-orange-100 text-orange-950 border-[#F6851B]",
    barColor: "#F6851B",
  },
  proposal_sent: {
    id: "proposal_sent",
    label: "Proposal Sent",
    shortLabel: "Proposal",
    badgeClass: "bg-indigo-100 text-indigo-900 border-indigo-400",
    barColor: "#6366F1",
  },
  converted: {
    id: "converted",
    label: "Converted / Won",
    shortLabel: "Converted",
    badgeClass: "bg-emerald-100 text-emerald-900 border-emerald-500",
    barColor: "#10B981",
  },
  lost: {
    id: "lost",
    label: "Lost / Closed",
    shortLabel: "Lost",
    badgeClass: "bg-rose-100 text-rose-900 border-rose-400",
    barColor: "#EF4444",
  },
  spam: {
    id: "spam",
    label: "Spam / Opt-Out",
    shortLabel: "Spam",
    badgeClass: "bg-stone-200 text-stone-700 border-stone-400",
    barColor: "#78716C",
  },
};

export function inferCrmStageFromStatus(
  status: ProspectStatus,
  isActionable: boolean
): CrmStage {
  if (status === "opt_out" || !isActionable) return "spam";
  if (status === "replied") return "replied";
  if (status === "sent") return "contacted";
  return "new_lead";
}

export function inferLeadType(options: {
  source?: string | null;
  category?: string | null;
  leadSource?: string | null;
}): LeadType {
  const cat = (options.category || "").toLowerCase();
  const ls = (options.leadSource || "").toLowerCase();
  const src = (options.source || "").toLowerCase();

  if (cat.includes("internal test") || cat.includes("junk")) {
    return "internal_test";
  }
  if (cat.includes("paid media") || cat.includes("solicitation")) {
    return "partner_vendor";
  }
  if (ls.includes("referral") || ls.includes("partner intro")) {
    return "referral";
  }
  if (
    ls.includes("outbound") ||
    ls.includes("cold") ||
    ls.includes("n8n") ||
    ls.includes("scraper") ||
    src === "outbound"
  ) {
    return "outbound";
  }
  return "inbound";
}

export function deriveDefaultCrmData(
  status: ProspectStatus,
  isActionable: boolean,
  source?: string | null,
  category?: string | null
): LeadCrmData {
  const leadSource =
    source === "contact_submissions"
      ? "Website Enquiry"
      : source === "manual"
      ? "Manual Entry"
      : "Website Enquiry";

  return {
    crmStage: inferCrmStageFromStatus(status, isActionable),
    leadType: inferLeadType({ source, category, leadSource }),
    dealValue: 0,
    currency: "INR",
    owner: "Ganesh K",
    leadSource,
    nextFollowUpAt: null,
    convertedAt: null,
    activities: [],
  };
}

export function formatDealValue(
  amount: number,
  currency: DealCurrency = "INR"
): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  if (currency === "USD") {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      maximumFractionDigits: 0,
    }).format(safe);
  }
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(safe);
}

export function formatCompactInr(amountInr: number): string {
  if (!Number.isFinite(amountInr) || amountInr <= 0) return "₹0";
  if (amountInr >= 10000000) {
    return `₹${(amountInr / 10000000).toFixed(2)}Cr`;
  }
  if (amountInr >= 100000) {
    return `₹${(amountInr / 100000).toFixed(1)}L`;
  }
  if (amountInr >= 1000) {
    return `₹${(amountInr / 1000).toFixed(1)}k`;
  }
  return `₹${Math.round(amountInr)}`;
}

// Normalize deal value to INR for unified aggregate stats (1 USD ≈ 85 INR)
export function toInrEquivalent(
  amount: number,
  currency: DealCurrency
): number {
  const val = Number.isFinite(amount) ? amount : 0;
  return currency === "USD" ? val * 85 : val;
}

export interface CrmMetricsSummary {
  totalStored: number;
  activeLeads: number;
  convertedCount: number;
  conversionRatePercent: number;
  contactedCount: number;
  engagedCount: number;
  spamOrLostCount: number;
  highPriorityCount: number;
  pipelineValueInr: number;
  wonRevenueInr: number;
  followUpsDueCount: number;
  emailsSentCount: number;
  avgDaysToConvert: number | null;
  stageFunnel: Array<{
    stage: CrmStage;
    label: string;
    count: number;
    valueInr: number;
    fill: string;
  }>;
  timelineSeries: Array<{
    month: string;
    inbound: number;
    contacted: number;
    converted: number;
  }>;
  categoryBreakdown: Array<{
    category: string;
    count: number;
    converted: number;
  }>;
  leadTypeBreakdown: Array<{
    type: LeadType;
    label: string;
    total: number;
    active: number;
    converted: number;
    valueInr: number;
    fill: string;
  }>;
  recentActivities: Array<{
    id: string;
    leadId: string;
    leadName: string;
    timestamp: string;
    type: CrmActivityType;
    summary: string;
  }>;
  dueFollowUps: EnrichedProspect[];
}

export function computeCrmMetrics(
  prospects: EnrichedProspect[],
  logs: OutreachLogRow[]
): CrmMetricsSummary {
  const nonSpam = prospects.filter(
    (p) => p.crm.crmStage !== "spam" && p.crm.crmStage !== "lost"
  );
  const converted = prospects.filter((p) => p.crm.crmStage === "converted");
  const activeLeads = nonSpam.filter(
    (p) => p.crm.crmStage !== "converted"
  ).length;

  const totalActionablePool = prospects.filter(
    (p) => p.crm.crmStage !== "spam"
  ).length;
  const conversionRatePercent =
    totalActionablePool > 0
      ? Math.round((converted.length / totalActionablePool) * 100)
      : 0;

  const contactedCount = prospects.filter((p) =>
    ["contacted", "replied", "meeting_booked", "proposal_sent", "converted"].includes(
      p.crm.crmStage
    )
  ).length;

  const engagedCount = prospects.filter((p) =>
    ["replied", "meeting_booked", "proposal_sent", "converted"].includes(
      p.crm.crmStage
    )
  ).length;

  const spamOrLostCount = prospects.filter(
    (p) => p.crm.crmStage === "spam" || p.crm.crmStage === "lost"
  ).length;

  const highPriorityCount = prospects.filter(
    (p) =>
      p.analysis.priority === "high" &&
      p.crm.crmStage !== "spam" &&
      p.crm.crmStage !== "lost"
  ).length;

  const pipelineValueInr = nonSpam
    .filter((p) => p.crm.crmStage !== "converted")
    .reduce((sum, p) => sum + toInrEquivalent(p.crm.dealValue, p.crm.currency), 0);

  const wonRevenueInr = converted.reduce(
    (sum, p) => sum + toInrEquivalent(p.crm.dealValue, p.crm.currency),
    0
  );

  const endOfTodayMs = new Date().setHours(23, 59, 59, 999);
  const dueFollowUps = nonSpam
    .filter((p) => {
      if (!p.crm.nextFollowUpAt || p.crm.crmStage === "converted") return false;
      const ms = new Date(p.crm.nextFollowUpAt).getTime();
      return !Number.isNaN(ms) && ms <= endOfTodayMs;
    })
    .sort(
      (a, b) =>
        new Date(a.crm.nextFollowUpAt!).getTime() -
        new Date(b.crm.nextFollowUpAt!).getTime()
    );

  const conversionDays = converted
    .map((p) => {
      if (!p.crm.convertedAt) return null;
      const start = new Date(p.created_at).getTime();
      const end = new Date(p.crm.convertedAt).getTime();
      if (Number.isNaN(start) || Number.isNaN(end) || end < start) return null;
      return Math.round((end - start) / (1000 * 60 * 60 * 24));
    })
    .filter((v): v is number => v !== null);

  const avgDaysToConvert =
    conversionDays.length > 0
      ? Math.round(
          conversionDays.reduce((a, b) => a + b, 0) / conversionDays.length
        )
      : null;

  const stageOrder: CrmStage[] = [
    "new_lead",
    "contacted",
    "replied",
    "meeting_booked",
    "proposal_sent",
    "converted",
  ];
  const stageFunnel = stageOrder.map((st) => {
    const matches = prospects.filter((p) => p.crm.crmStage === st);
    return {
      stage: st,
      label: CRM_STAGE_META[st].shortLabel,
      count: matches.length,
      valueInr: matches.reduce(
        (sum, p) => sum + toInrEquivalent(p.crm.dealValue, p.crm.currency),
        0
      ),
      fill: CRM_STAGE_META[st].barColor,
    };
  });

  // Monthly inbound vs contacted vs converted timeline (excluding spam)
  const monthBuckets = new Map<
    string,
    { sortKey: string; month: string; inbound: number; contacted: number; converted: number }
  >();
  for (const p of prospects) {
    if (p.crm.crmStage === "spam") continue;
    const d = new Date(p.created_at);
    if (Number.isNaN(d.getTime())) continue;
    const sortKey = `${d.getUTCFullYear()}-${String(
      d.getUTCMonth() + 1
    ).padStart(2, "0")}`;
    const label = d.toLocaleDateString("en-IN", {
      timeZone: "Asia/Kolkata",
      month: "short",
      year: "2-digit",
    });
    const bucket = monthBuckets.get(sortKey) || {
      sortKey,
      month: label,
      inbound: 0,
      contacted: 0,
      converted: 0,
    };
    bucket.inbound += 1;
    if (
      ["contacted", "replied", "meeting_booked", "proposal_sent", "converted"].includes(
        p.crm.crmStage
      )
    ) {
      bucket.contacted += 1;
    }
    if (p.crm.crmStage === "converted") {
      bucket.converted += 1;
    }
    monthBuckets.set(sortKey, bucket);
  }
  const timelineSeries = Array.from(monthBuckets.values())
    .sort((a, b) => a.sortKey.localeCompare(b.sortKey))
    .map(({ month, inbound, contacted, converted: conv }) => ({
      month,
      inbound,
      contacted,
      converted: conv,
    }));

  // Category breakdown (active/non-spam)
  const catMap = new Map<string, { count: number; converted: number }>();
  for (const p of prospects) {
    if (p.crm.crmStage === "spam") continue;
    const cat = p.analysis.category || "Exploratory Inquiry";
    const entry = catMap.get(cat) || { count: 0, converted: 0 };
    entry.count += 1;
    if (p.crm.crmStage === "converted") entry.converted += 1;
    catMap.set(cat, entry);
  }
  const categoryBreakdown = Array.from(catMap.entries())
    .map(([category, vals]) => ({
      category: category.replace("Industrial Vision / ", ""),
      count: vals.count,
      converted: vals.converted,
    }))
    .sort((a, b) => b.count - a.count);

  const leadTypeBreakdown = LEAD_TYPES.map((lt) => {
    const matches = prospects.filter((p) => p.crm.leadType === lt);
    const active = matches.filter(
      (p) =>
        p.crm.crmStage !== "spam" &&
        p.crm.crmStage !== "lost" &&
        p.crm.crmStage !== "converted"
    ).length;
    const conv = matches.filter((p) => p.crm.crmStage === "converted").length;
    const valueInr = matches.reduce(
      (sum, p) => sum + toInrEquivalent(p.crm.dealValue, p.crm.currency),
      0
    );
    return {
      type: lt,
      label: LEAD_TYPE_META[lt].shortLabel,
      total: matches.length,
      active,
      converted: conv,
      valueInr,
      fill: LEAD_TYPE_META[lt].barColor,
    };
  });

  // Recent CRM activities across all prospects
  const activityFeed: CrmMetricsSummary["recentActivities"] = [];
  for (const p of prospects) {
    const leadName =
      [p.first_name, p.last_name].filter(Boolean).join(" ").trim() || p.email;
    for (const act of p.crm.activities) {
      activityFeed.push({
        id: act.id,
        leadId: p.id,
        leadName,
        timestamp: act.timestamp,
        type: act.type,
        summary: act.summary,
      });
    }
  }
  activityFeed.sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  );

  const emailsSentCount = logs.filter((l) => l.status === "sent").length;

  return {
    totalStored: prospects.length,
    activeLeads,
    convertedCount: converted.length,
    conversionRatePercent,
    contactedCount,
    engagedCount,
    spamOrLostCount,
    highPriorityCount,
    pipelineValueInr,
    wonRevenueInr,
    followUpsDueCount: dueFollowUps.length,
    emailsSentCount,
    avgDaysToConvert,
    stageFunnel,
    timelineSeries,
    categoryBreakdown,
    leadTypeBreakdown,
    recentActivities: activityFeed.slice(0, 12),
    dueFollowUps,
  };
}

import { z } from "zod";

export const TARGET_CITIES = [
  "Hosur",
  "Bangalore",
  "Coimbatore",
  "Chennai",
] as const;

export type TargetCity = (typeof TARGET_CITIES)[number];

export const ROOTED_THEMES = [
  "Rooted Inspect",
  "ML Training",
  "Edge AI Optimization",
] as const;

export type RootedTheme = (typeof ROOTED_THEMES)[number];

export const TARGET_INSPECTION_NICHES = [
  "Automotive & EV Components",
  "Precision Machining & CNC",
  "Foundry, Pumps & Castings",
  "Electronics & PCB/EMS",
  "Pharma, Medical & Packaging",
  "Aerospace & Heavy Engineering",
  "Robotics, IoT & Embedded Hardware",
  "Industrial AI & Sensor Systems",
] as const;

export type InspectionNiche = (typeof TARGET_INSPECTION_NICHES)[number];

export interface DiscoveredCompanyCandidate {
  companyName: string;
  website: string;
  city: string;
  industrialCluster?: string | null;
  niche: string;
  source: "overpass_osm" | "wikidata" | "duckduckgo_web" | "seed_url";
  rawEmails: string[];
  rawPhones: string[];
  address?: string | null;
  contactName?: string | null;
  designation?: string | null;
  primaryEmail?: string | null;
  primaryPhone?: string | null;
  mxVerified?: boolean;
  icpScore?: number;
  isApplicable?: boolean;
  matchedTheme?: RootedTheme | "Not Applicable" | null;
  secondaryTheme?: RootedTheme | null;
  applicableOffering?: string | null;
  nonApplicableReason?: string | null;
  acquisitionAngle?: string | null;
  targetDecisionMaker?: string | null;
  inspectionFitSummary?: string | null;
  websiteSummary?: string | null;
  extractedTags?: string[];
  alreadyExtracted?: boolean;
}

export const FLOW_FUNCTION_KEYS = [
  "discover_leads",
  "extract_contacts",
  "deduplicate_and_store",
  "score_icp",
  "draft_inspection_email",
  "outreach_send_or_gate",
  "sync_replies_and_crm",
] as const;

export type FlowFunctionKey = (typeof FLOW_FUNCTION_KEYS)[number];

export const FlowNodeSchema = z.object({
  id: z.string().min(1).max(80),
  functionKey: z.enum(FLOW_FUNCTION_KEYS),
  label: z.string().min(1).max(120),
  enabled: z.boolean().default(true),
  config: z.record(z.unknown()).default({}),
});

export type FlowNode = z.infer<typeof FlowNodeSchema>;

export const LeadAutomationFlowInputSchema = z.object({
  name: z.string().trim().min(2).max(140),
  description: z.string().max(500).optional().default(""),
  is_active: z.boolean().optional().default(false),
  trigger_type: z.enum(["manual", "schedule", "new_lead"]).optional().default("manual"),
  schedule_cron: z.string().max(500).optional().default("0 10 * * 1,2,3,4,5"),
  daily_send_limit: z.number().int().min(1).max(100).optional().default(10),
  nodes_json: z.array(FlowNodeSchema).min(1).max(20),
});

export type LeadAutomationFlowInput = z.infer<typeof LeadAutomationFlowInputSchema>;

export interface LeadAutomationFlowRow extends LeadAutomationFlowInput {
  id: string;
  last_run_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface FlowStepProcessedItem {
  id: string;
  companyName: string;
  website?: string | null;
  city?: string | null;
  niche?: string | null;
  email?: string | null;
  phone?: string | null;
  mxVerified?: boolean;
  icpScore?: number | null;
  matchedTheme?: string | null;
  acquisitionAngle?: string | null;
  outcome:
    | "processing"
    | "matched"
    | "rejected"
    | "duplicate"
    | "stored"
    | "drafted"
    | "sent"
    | "queued"
    | "skipped";
  reason: string;
}

export interface FlowStepLog {
  nodeId: string;
  functionKey: FlowFunctionKey;
  label: string;
  status: "running" | "completed" | "skipped" | "failed";
  durationMs: number;
  inputCount: number;
  outputCount: number;
  summary: string;
  processedItems?: FlowStepProcessedItem[];
  error?: string;
}

export type FlowProgressEvent =
  | { type: "run_started"; runId: string; totalSteps: number; startedAt: string }
  | { type: "step_started"; runId: string; nodeId: string; stepIndex: number; label: string }
  | { type: "step_item"; runId: string; nodeId: string; item: FlowStepProcessedItem; liveSummary?: string }
  | { type: "step_finished"; runId: string; stepLog: FlowStepLog }
  | { type: "run_finished"; run: LeadAutomationRunRow }
  | { type: "run_error"; message: string };

export interface FlowScheduleConfig {
  timeIst: string; // "HH:MM" in 24h Asia/Kolkata
  activeDays: number[]; // 0 = Sun ... 6 = Sat
  omitDates: string[]; // "YYYY-MM-DD" in Asia/Kolkata
}

export const WEEKDAY_OPTIONS: ReadonlyArray<{
  day: number;
  short: string;
  label: string;
}> = [
  { day: 1, short: "Mon", label: "Monday" },
  { day: 2, short: "Tue", label: "Tuesday" },
  { day: 3, short: "Wed", label: "Wednesday" },
  { day: 4, short: "Thu", label: "Thursday" },
  { day: 5, short: "Fri", label: "Friday" },
  { day: 6, short: "Sat", label: "Saturday" },
  { day: 0, short: "Sun", label: "Sunday" },
];

function expandCronDays(rawDays: string): number[] {
  const token = rawDays.trim();
  if (!token || token === "*") return [0, 1, 2, 3, 4, 5, 6];
  const out = new Set<number>();
  for (const part of token.split(",")) {
    const rangeMatch = part.trim().match(/^(\d)-(\d)$/);
    if (rangeMatch) {
      const start = Number(rangeMatch[1]);
      const end = Number(rangeMatch[2]);
      for (let d = start; d <= end; d++) {
        if (d >= 0 && d <= 6) out.add(d);
      }
      continue;
    }
    const single = Number(part.trim());
    if (Number.isInteger(single) && single >= 0 && single <= 6) {
      out.add(single);
    }
  }
  return out.size > 0 ? Array.from(out) : [1, 2, 3, 4, 5];
}

export function parseFlowSchedule(scheduleCron?: string | null): FlowScheduleConfig {
  const raw = (scheduleCron || "0 10 * * 1,2,3,4,5").trim();
  const [cronPart, ...metaParts] = raw.split(";");
  const fields = cronPart.trim().split(/\s+/);
  const minuteNum = Math.max(0, Math.min(59, Number(fields[0] ?? 0) || 0));
  const hourNum = Math.max(0, Math.min(23, Number(fields[1] ?? 10) || 10));
  const activeDays = expandCronDays(fields[4] ?? "1-5");

  const omitDates: string[] = [];
  for (const meta of metaParts) {
    if (meta.startsWith("omit=")) {
      const dates = meta
        .slice(5)
        .split(",")
        .map((d) => d.trim())
        .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d));
      omitDates.push(...dates);
    }
  }

  return {
    timeIst: `${String(hourNum).padStart(2, "0")}:${String(minuteNum).padStart(2, "0")}`,
    activeDays,
    omitDates: Array.from(new Set(omitDates)).sort(),
  };
}

export function serializeFlowSchedule(cfg: FlowScheduleConfig): string {
  const [hRaw, mRaw] = cfg.timeIst.split(":");
  const hour = Math.max(0, Math.min(23, Number(hRaw) || 0));
  const minute = Math.max(0, Math.min(59, Number(mRaw) || 0));
  const days = Array.from(
    new Set(cfg.activeDays.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))
  ).sort((a, b) => a - b);
  const daysToken = days.length > 0 ? days.join(",") : "1,2,3,4,5";
  const base = `${minute} ${hour} * * ${daysToken}`;
  const cleanOmits = Array.from(
    new Set(cfg.omitDates.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)))
  ).sort();
  return cleanOmits.length > 0 ? `${base};omit=${cleanOmits.join(",")}` : base;
}

export function getIstDateAndTimeParts(date = new Date()): {
  dateStr: string;
  timeStr: string;
  dayOfWeek: number;
} {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    weekday: "short",
  });
  const parts = fmt.formatToParts(date);
  const map = new Map(parts.map((p) => [p.type, p.value]));
  const dateStr = `${map.get("year")}-${map.get("month")}-${map.get("day")}`;
  const hour = map.get("hour") === "24" ? "00" : map.get("hour") || "00";
  const minute = map.get("minute") || "00";
  const wk = (map.get("weekday") || "").toLowerCase();
  const weekdayMap: Record<string, number> = {
    sun: 0,
    mon: 1,
    tue: 2,
    wed: 3,
    thu: 4,
    fri: 5,
    sat: 6,
  };
  return {
    dateStr,
    timeStr: `${hour}:${minute}`,
    dayOfWeek: weekdayMap[wk.slice(0, 3)] ?? 1,
  };
}

export function shouldRunFlowNow(
  flow: { schedule_cron?: string | null; last_run_at?: string | null },
  now = new Date()
): { shouldRun: boolean; reason: string } {
  const schedule = parseFlowSchedule(flow.schedule_cron);
  const istNow = getIstDateAndTimeParts(now);

  if (schedule.omitDates.includes(istNow.dateStr)) {
    return {
      shouldRun: false,
      reason: `Omitted date (${istNow.dateStr} IST)`,
    };
  }

  if (!schedule.activeDays.includes(istNow.dayOfWeek)) {
    return {
      shouldRun: false,
      reason: `Omitted weekday (IST weekday=${istNow.dayOfWeek})`,
    };
  }

  if (istNow.timeStr < schedule.timeIst) {
    return {
      shouldRun: false,
      reason: `Scheduled for ${schedule.timeIst} IST (current ${istNow.timeStr} IST)`,
    };
  }

  if (flow.last_run_at) {
    const lastRunDate = new Date(flow.last_run_at);
    if (!Number.isNaN(lastRunDate.getTime())) {
      const lastIst = getIstDateAndTimeParts(lastRunDate);
      if (lastIst.dateStr === istNow.dateStr) {
        return {
          shouldRun: false,
          reason: `Already ran today (${istNow.dateStr} IST)`,
        };
      }
    }
  }

  return {
    shouldRun: true,
    reason: `Due at ${schedule.timeIst} IST on ${istNow.dateStr}`,
  };
}

export interface FlowRunSummaryMetrics {
  discoveredCount: number;
  contactsExtractedCount: number;
  rejectedCount?: number;
  searchRounds?: number;
  storedLeadCount: number;
  qualifiedCount: number;
  draftedCount: number;
  sentCount: number;
  digestQueuedCount: number;
  repliesSyncedCount: number;
  affectedLeadIds: string[];
  candidatePreview: DiscoveredCompanyCandidate[];
}

export interface LeadAutomationRunRow {
  id: string;
  flow_id: string;
  status: "running" | "completed" | "partial" | "failed";
  dry_run: boolean;
  trigger_source: string;
  started_at: string;
  finished_at: string | null;
  step_logs_json: FlowStepLog[];
  summary_metrics_json: FlowRunSummaryMetrics;
}

export interface FlowFunctionMeta {
  key: FlowFunctionKey;
  category: "Discovery" | "Enrichment" | "Storage" | "Qualification" | "Outreach" | "CRM Sync";
  title: string;
  description: string;
  defaultConfig: Record<string, unknown>;
}

export const FLOW_FUNCTION_CATALOG: FlowFunctionMeta[] = [
  {
    key: "discover_leads",
    category: "Discovery",
    title: "Free Lead Discovery",
    description:
      "Sources industrial companies across Hosur, Bangalore, Coimbatore, and Chennai using OSM Overpass, Wikidata, DuckDuckGo web search, and optional seed URLs.",
    defaultConfig: {
      cities: [...TARGET_CITIES],
      niches: [...TARGET_INSPECTION_NICHES],
      maxResults: 12,
      useOverpass: true,
      useWikidata: true,
      useDuckDuckGo: true,
      seedUrls: [],
    },
  },
  {
    key: "extract_contacts",
    category: "Enrichment",
    title: "Website Crawl & Theme Research",
    description:
      "Crawls company pages, extracts emails & phones, runs DNS MX verification, and matches Rooted Inspect, ML Training, or Edge AI Optimization fit.",
    defaultConfig: {
      requireMxVerification: true,
      maxConcurrency: 3,
    },
  },
  {
    key: "deduplicate_and_store",
    category: "Storage",
    title: "Deduplicate & Store in Pipeline",
    description:
      "Deduplicates against existing CRM prospects by email, phone, and company name, then stores new leads as Outbound prospects.",
    defaultConfig: {
      leadType: "outbound",
      crmStage: "new_lead",
      leadSource: "Automated Free Outbound",
      requireEmailToStore: true,
    },
  },
  {
    key: "score_icp",
    category: "Qualification",
    title: "RootedAI ICP & Theme Filter",
    description:
      "Filters prospects by minimum ICP fit score across Rooted Inspect, ML Training, and Edge AI Optimization plus verified contact reachability.",
    defaultConfig: {
      minIcpScore: 55,
      requireVerifiedEmail: true,
      includeExistingUncontactedOutbound: true,
    },
  },
  {
    key: "draft_inspection_email",
    category: "Outreach",
    title: "Draft Theme-Matched Outreach Mail",
    description:
      "Constructs personalized outreach tailored to the matched RootedAI theme (Rooted Inspect, ML Training, or Edge AI Optimization) for solid desired output.",
    defaultConfig: {
      productFocus: "Auto-Match (Rooted Inspect / ML Training / Edge AI)",
      overwriteExistingDraft: false,
      senderSignature: "Ganesh K | RootedAI Solutions",
    },
  },
  {
    key: "outreach_send_or_gate",
    category: "Outreach",
    title: "Send Outreach / Approval Gate",
    description:
      "Reaches out to qualified companies (capped at 5–10 per run) via auto-send or queues them for owner approval digest.",
    defaultConfig: {
      mode: "approval_gate",
      maxEmailsPerRun: 8,
      delayBetweenSendsMs: 1200,
    },
  },
  {
    key: "sync_replies_and_crm",
    category: "CRM Sync",
    title: "Sync Inbound Replies & Update CRM",
    description:
      "Polls configured mailboxes via IMAP to capture prospect replies and automatically advance CRM stages.",
    defaultConfig: {
      daysBack: 14,
    },
  },
];

export const DEFAULT_SOUTH_INDIA_INSPECT_FLOW: LeadAutomationFlowInput = {
  name: "South India Rooted Inspect Outbound (Hosur · BLR · CBE · MAA)",
  description:
    "Zero-cost automated outbound pipeline discovering manufacturing prospects across Hosur, Bangalore, Coimbatore, and Chennai, extracting verified contacts, storing in CRM, and sending tailored Rooted Inspect outreach.",
  is_active: false,
  trigger_type: "manual",
  schedule_cron: "0 10 * * 1-5",
  daily_send_limit: 10,
  nodes_json: [
    {
      id: "step-discover",
      functionKey: "discover_leads",
      label: "1. Free Discovery (Hosur, BLR, CBE, Chennai)",
      enabled: true,
      config: {
        cities: ["Hosur", "Bangalore", "Coimbatore", "Chennai"],
        niches: [
          "Automotive & EV Components",
          "Precision Machining & CNC",
          "Foundry, Pumps & Castings",
          "Electronics & PCB/EMS",
          "Pharma, Medical & Packaging",
        ],
        maxResults: 12,
        useOverpass: true,
        useWikidata: true,
        useDuckDuckGo: true,
        seedUrls: [],
      },
    },
    {
      id: "step-extract",
      functionKey: "extract_contacts",
      label: "2. Extract Emails, Phones & Inspect Fit",
      enabled: true,
      config: {
        requireMxVerification: true,
        maxConcurrency: 3,
      },
    },
    {
      id: "step-store",
      functionKey: "deduplicate_and_store",
      label: "3. Deduplicate & Store Outbound Leads",
      enabled: true,
      config: {
        leadType: "outbound",
        crmStage: "new_lead",
        leadSource: "Automated Free Outbound",
        requireEmailToStore: true,
      },
    },
    {
      id: "step-score",
      functionKey: "score_icp",
      label: "4. Qualify ICP (Score >= 55)",
      enabled: true,
      config: {
        minIcpScore: 55,
        requireVerifiedEmail: true,
        includeExistingUncontactedOutbound: true,
      },
    },
    {
      id: "step-draft",
      functionKey: "draft_inspection_email",
      label: "5. Draft Niche-Specific Rooted Inspect Mail",
      enabled: true,
      config: {
        productFocus: "Rooted Inspect",
        overwriteExistingDraft: false,
        senderSignature: "Ganesh K | RootedAI Solutions",
      },
    },
    {
      id: "step-send",
      functionKey: "outreach_send_or_gate",
      label: "6. Outreach Dispatch (5–10 Companies)",
      enabled: true,
      config: {
        mode: "approval_gate",
        maxEmailsPerRun: 8,
        delayBetweenSendsMs: 1200,
      },
    },
    {
      id: "step-sync",
      functionKey: "sync_replies_and_crm",
      label: "7. Sync Inbound Replies & CRM Stage",
      enabled: true,
      config: {
        daysBack: 14,
      },
    },
  ],
};

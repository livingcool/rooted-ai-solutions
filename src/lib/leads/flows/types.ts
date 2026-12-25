import { z } from "zod";

export const TARGET_CITIES = [
  "Hosur",
  "Bangalore",
  "Coimbatore",
  "Chennai",
] as const;

export type TargetCity = (typeof TARGET_CITIES)[number];

export const TARGET_INSPECTION_NICHES = [
  "Automotive & EV Components",
  "Precision Machining & CNC",
  "Foundry, Pumps & Castings",
  "Electronics & PCB/EMS",
  "Pharma, Medical & Packaging",
  "Aerospace & Heavy Engineering",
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
  inspectionFitSummary?: string | null;
  websiteSummary?: string | null;
  extractedTags?: string[];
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
  schedule_cron: z.string().max(80).optional().default("0 10 * * 1-5"),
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

export interface FlowStepLog {
  nodeId: string;
  functionKey: FlowFunctionKey;
  label: string;
  status: "completed" | "skipped" | "failed";
  durationMs: number;
  inputCount: number;
  outputCount: number;
  summary: string;
  error?: string;
}

export interface FlowRunSummaryMetrics {
  discoveredCount: number;
  contactsExtractedCount: number;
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
    title: "Website Crawl & Contact Extraction",
    description:
      "Crawls company home/contact/about pages, extracts emails & phones, runs DNS MX verification, and summarizes Rooted Inspect defect-fit using Groq.",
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
    title: "Rooted Inspect ICP Filter",
    description:
      "Filters discovered or existing outbound leads by minimum ICP fit score and verified contact reachability before outreach.",
    defaultConfig: {
      minIcpScore: 55,
      requireVerifiedEmail: true,
      includeExistingUncontactedOutbound: true,
    },
  },
  {
    key: "draft_inspection_email",
    category: "Outreach",
    title: "Draft Tailored Rooted Inspect Mail",
    description:
      "Generates niche- and city-specific Rooted Inspect outreach drafts referencing the prospect's manufacturing processes.",
    defaultConfig: {
      productFocus: "Rooted Inspect",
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

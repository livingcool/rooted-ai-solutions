import crypto from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { syncInboundEmailsToCrm } from "@/lib/email/imap-sync";
import { normalizeEmailRecipients } from "@/lib/email/gmail";
import {
  computeCrmMetrics,
  CRM_STAGE_META,
  CRM_STAGES,
  deriveNextFollowUpFromEvents,
  formatLeadEmailDisplay,
  isSyntheticLeadEmail,
  LEAD_TYPES,
  SCHEDULED_EVENT_TYPES,
  SYNTHETIC_LEAD_EMAIL_DOMAIN,
  type CrmStage,
  type LeadCrmData,
} from "@/lib/leads/crm";
import { executeAutomationFlow } from "@/lib/leads/flows/runner";
import {
  FLOW_FUNCTION_CATALOG,
  parseFlowSchedule,
  serializeFlowSchedule,
  type LeadAutomationFlowRow,
  type LeadAutomationRunRow,
} from "@/lib/leads/flows/types";
import {
  approveAndSendLeadEmail,
  deterministicAnalyzeAndDraft,
  enrichLeadFromWebsite,
  enrichProspect,
  packDetectedTools,
  sendApprovalDigestEmail,
  syncAndAnalyzeLeads,
  type EnrichedProspect,
  type ProspectRow,
  type ProspectStatus,
} from "@/lib/leads/pipeline";

export interface CrmUiCommand {
  tab?:
    | "overview"
    | "board"
    | "table"
    | "calendar"
    | "workbench"
    | "approvals"
    | "flows"
    | "converted"
    | "logs";
  search?: string;
  crmStageFilter?: string;
  leadTypeFilter?: string;
  openLeadId?: string;
  openWorkbenchLeadId?: string;
}

export const LeadPreviewSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  company: z.string().nullable().optional().default(null),
  email: z.string(),
  crmStage: z.string(),
  leadType: z.string(),
  priority: z.string(),
  dealValue: z.number().default(0),
  currency: z.string().default("INR"),
});

export type LeadPreview = z.infer<typeof LeadPreviewSchema>;

export const CrmProposalSchemas = [
  z.object({
    id: z.string(),
    actionType: z.literal("crm_bulk_stage_update"),
    title: z.string(),
    description: z.string(),
    riskLevel: z.enum(["low", "medium", "high"]).default("low"),
    targetStage: z.enum(CRM_STAGES),
    leadIds: z.array(z.string().uuid()).min(1).max(100),
    leadsPreview: z.array(LeadPreviewSchema).default([]),
  }),
  z.object({
    id: z.string(),
    actionType: z.literal("crm_bulk_email"),
    title: z.string(),
    description: z.string(),
    riskLevel: z.enum(["low", "medium", "high"]).default("medium"),
    leadIds: z.array(z.string().uuid()).min(1).max(50),
    subjectTemplate: z.string().trim().min(1).max(300),
    bodyTemplate: z.string().trim().min(10).max(15000),
    cc: z.array(z.string().trim().email()).max(20).optional().default([]),
    replyTo: z.string().trim().email().optional().or(z.literal("")),
    leadsPreview: z.array(LeadPreviewSchema).default([]),
  }),
  z.object({
    id: z.string(),
    actionType: z.literal("crm_schedule_event"),
    title: z.string(),
    description: z.string(),
    riskLevel: z.enum(["low", "medium", "high"]).default("low"),
    leadIds: z.array(z.string().uuid()).min(1).max(30),
    eventTitle: z.string().trim().min(2).max(180),
    dateTimeIso: z.string().min(1),
    eventType: z.enum(SCHEDULED_EVENT_TYPES).default("meeting"),
    location: z.string().max(240).optional(),
    notes: z.string().max(1000).optional(),
    leadsPreview: z.array(LeadPreviewSchema).default([]),
  }),
  z.object({
    id: z.string(),
    actionType: z.literal("crm_enrich_websites"),
    title: z.string(),
    description: z.string(),
    riskLevel: z.enum(["low", "medium", "high"]).default("low"),
    leadIds: z.array(z.string().uuid()).min(1).max(25),
    leadsPreview: z.array(LeadPreviewSchema).default([]),
  }),
  z.object({
    id: z.string(),
    actionType: z.literal("crm_sync_inbound_mail"),
    title: z.string(),
    description: z.string(),
    riskLevel: z.enum(["low", "medium", "high"]).default("low"),
    daysBack: z.number().int().min(1).max(60).optional().default(14),
  }),
  z.object({
    id: z.string(),
    actionType: z.literal("crm_delete_leads"),
    title: z.string(),
    description: z.string(),
    riskLevel: z.enum(["low", "medium", "high"]).default("high"),
    leadIds: z.array(z.string().uuid()).min(1).max(100),
    leadsPreview: z.array(LeadPreviewSchema).default([]),
  }),
  z.object({
    id: z.string(),
    actionType: z.literal("crm_run_automation_flow"),
    title: z.string(),
    description: z.string(),
    riskLevel: z.enum(["low", "medium", "high"]).default("medium"),
    flowId: z.string().uuid(),
    flowName: z.string().optional().default(""),
    dryRun: z.boolean().optional().default(false),
  }),
  z.object({
    id: z.string(),
    actionType: z.literal("crm_update_automation_flow"),
    title: z.string(),
    description: z.string(),
    riskLevel: z.enum(["low", "medium", "high"]).default("low"),
    flowId: z.string().uuid(),
    flowName: z.string().optional().default(""),
    isActive: z.boolean().optional(),
    triggerType: z.enum(["manual", "schedule", "new_lead"]).optional(),
    timeIst: z.string().max(10).optional(),
    activeDays: z.array(z.number().int().min(0).max(6)).optional(),
    omitDates: z.array(z.string().max(20)).optional(),
    dailySendLimit: z.number().int().min(1).max(100).optional(),
    cities: z.array(z.string().max(60)).optional(),
    niches: z.array(z.string().max(120)).optional(),
    maxResults: z.number().int().min(1).max(40).optional(),
    seedUrls: z.array(z.string().max(300)).optional(),
    dispatchMode: z.enum(["approval_gate", "auto_send"]).optional(),
    maxEmailsPerRun: z.number().int().min(1).max(25).optional(),
  }),
  z.object({
    id: z.string(),
    actionType: z.literal("crm_create_lead"),
    title: z.string(),
    description: z.string(),
    riskLevel: z.enum(["low", "medium", "high"]).default("low"),
    firstName: z.string().trim().min(1).max(120),
    lastName: z.string().max(120).nullable().optional(),
    email: z.string().trim().max(254).nullable().optional(),
    phone: z.string().max(40).nullable().optional(),
    companyName: z.string().max(180).nullable().optional(),
    website: z.string().max(300).nullable().optional(),
    address: z.string().max(300).nullable().optional(),
    designation: z.string().max(120).nullable().optional(),
    requirement: z.string().max(3000).optional().default("Outbound / CRM prospect"),
    crmStage: z.enum(CRM_STAGES).optional().default("new_lead"),
    leadType: z.enum(LEAD_TYPES).optional().default("outbound"),
    priority: z.enum(["high", "medium", "low", "spam"]).optional().default("medium"),
  }),
  z.object({
    id: z.string(),
    actionType: z.literal("crm_sync_and_digest"),
    title: z.string(),
    description: z.string(),
    riskLevel: z.enum(["low", "medium", "high"]).default("low"),
    sendDigest: z.boolean().optional().default(false),
    refreshDrafts: z.boolean().optional().default(false),
  }),
] as const;

export const CRM_PROPOSAL_ACTION_TYPES = new Set<string>([
  "crm_bulk_stage_update",
  "crm_bulk_email",
  "crm_schedule_event",
  "crm_enrich_websites",
  "crm_sync_inbound_mail",
  "crm_delete_leads",
  "crm_run_automation_flow",
  "crm_update_automation_flow",
  "crm_create_lead",
  "crm_sync_and_digest",
]);

function getLeadDisplayName(p: EnrichedProspect): string {
  return (
    [p.first_name, p.last_name].filter(Boolean).join(" ").trim() ||
    p.company_name ||
    formatLeadEmailDisplay(p.email) ||
    "Unnamed Lead"
  );
}

export function buildLeadsPreview(
  ids: string[],
  prospectMap: Map<string, EnrichedProspect>
): LeadPreview[] {
  const out: LeadPreview[] = [];
  for (const id of ids) {
    const p = prospectMap.get(id);
    if (!p) continue;
    out.push({
      id: p.id,
      name: getLeadDisplayName(p),
      company: p.company_name,
      email: formatLeadEmailDisplay(p.email) || "(phone-only)",
      crmStage: p.crm.crmStage,
      leadType: p.crm.leadType,
      priority: p.analysis.priority,
      dealValue: p.crm.dealValue,
      currency: p.crm.currency,
    });
  }
  return out;
}

export async function fetchCompactCrmContext(
  supabase: SupabaseClient,
  prompt: string,
  history: Array<{ role?: string; content?: string }>,
  maxRoster = 30
) {
  const [prospectsRes, logsRes, flowsRes, runsRes] = await Promise.all([
    supabase
      .from("prospects")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(400),
    supabase
      .from("outreach_logs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100),
    supabase
      .from("lead_automation_flows")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(20),
    supabase
      .from("lead_automation_runs")
      .select("*")
      .order("started_at", { ascending: false })
      .limit(10),
  ]);

  if (prospectsRes.error) {
    throw new Error(`Failed to fetch leads: ${prospectsRes.error.message}`);
  }
  if (flowsRes.error) {
    console.warn("Lilly flow context fetch skipped:", flowsRes.error.message);
  }
  if (runsRes.error) {
    console.warn("Lilly flow runs fetch skipped:", runsRes.error.message);
  }

  const prospects = ((prospectsRes.data || []) as ProspectRow[]).map(
    enrichProspect
  );
  const logs = (logsRes.data || []) as Array<{
    id: string;
    prospect_id: string | null;
    sender_email: string;
    recipient_email: string;
    subject: string | null;
    status: "sent" | "failed";
    error_message: string | null;
    created_at: string;
  }>;

  const prospectMap = new Map<string, EnrichedProspect>();
  for (const p of prospects) {
    prospectMap.set(p.id, p);
  }

  const crmMetrics = computeCrmMetrics(prospects, logs);
  const combinedQuery = `${prompt} ${history
    .slice(-4)
    .map((h) => h.content)
    .join(" ")}`.toLowerCase();
  const tokens = combinedQuery
    .split(/[^a-z0-9@._+-]+/)
    .filter((t) => t.length >= 2);

  const nowMs = Date.now();
  const ranked = prospects.map((p) => {
    const name = getLeadDisplayName(p).toLowerCase();
    const company = (p.company_name || "").toLowerCase();
    const em = formatLeadEmailDisplay(p.email).toLowerCase();
    const req = (p.analysis.requirementSummary || p.pain_point || "").toLowerCase();
    const stage = p.crm.crmStage;

    let relevance = 0;
    if (name && combinedQuery.includes(name)) relevance += 120;
    if (company && combinedQuery.includes(company)) relevance += 110;
    if (em && combinedQuery.includes(em)) relevance += 130;

    for (const tok of tokens) {
      if (name.includes(tok) || company.includes(tok) || req.includes(tok)) {
        relevance += 15;
      }
      if (stage.replace(/_/g, " ").includes(tok)) relevance += 10;
    }

    if (p.crm.crmStage === "replied") relevance += 8;
    if (p.analysis.priority === "high") relevance += 6;
    if (p.crm.dealValue > 0) relevance += 4;
    if (p.crm.crmStage === "spam" || p.analysis.priority === "spam") {
      relevance -= 20;
    }

    const daysSinceTouch = Math.floor(
      (nowMs - new Date(p.sent_at || p.updated_at || p.created_at).getTime()) /
        (24 * 60 * 60 * 1000)
    );

    return { p, relevance, daysSinceTouch };
  });

  ranked.sort((a, b) => {
    if (b.relevance !== a.relevance) return b.relevance - a.relevance;
    return (b.p.crm.dealValue || 0) - (a.p.crm.dealValue || 0);
  });

  const staleContactedCount = prospects.filter(
    (p) =>
      p.crm.crmStage === "contacted" &&
      p.sent_at &&
      nowMs - new Date(p.sent_at).getTime() > 4 * 24 * 60 * 60 * 1000
  ).length;

  const flowRows = (
    flowsRes.error ? [] : flowsRes.data || []
  ) as LeadAutomationFlowRow[];
  const runRows = (
    runsRes.error ? [] : runsRes.data || []
  ) as LeadAutomationRunRow[];

  const flowMap = new Map<string, LeadAutomationFlowRow>();
  for (const f of flowRows) {
    flowMap.set(f.id, f);
  }

  const startOfDay = new Date();
  startOfDay.setUTCHours(0, 0, 0, 0);
  const sentTodayCount = logs.filter(
    (l) => l.status === "sent" && new Date(l.created_at) >= startOfDay
  ).length;

  const upcomingScheduledEvents = prospects
    .flatMap((p) =>
      (p.crm.scheduledEvents || [])
        .filter((ev) => ev.status === "scheduled")
        .map((ev) => ({
          leadId: p.id,
          leadName: getLeadDisplayName(p),
          company: p.company_name,
          eventId: ev.id,
          title: ev.title,
          dateTime: ev.dateTime,
          type: ev.type,
          location: ev.location || null,
        }))
    )
    .sort((a, b) => new Date(a.dateTime).getTime() - new Date(b.dateTime).getTime())
    .slice(0, 15);

  const crmSummary = {
    totalStored: crmMetrics.totalStored,
    activeLeads: crmMetrics.activeLeads,
    highPriority: crmMetrics.highPriorityCount,
    contacted: crmMetrics.contactedCount,
    replied: prospects.filter((p) => p.crm.crmStage === "replied").length,
    meetingsBooked: prospects.filter((p) => p.crm.crmStage === "meeting_booked").length,
    engaged: crmMetrics.engagedCount,
    converted: crmMetrics.convertedCount,
    dueFollowUps: crmMetrics.dueFollowUps.length,
    staleContactedGt4d: staleContactedCount,
    pipelineValueInr: Math.round(crmMetrics.pipelineValueInr),
    sentTodayCount,
    totalFlowsCount: flowRows.length,
    activeFlowsCount: flowRows.filter((f) => f.is_active).length,
    upcomingEventsCount: upcomingScheduledEvents.length,
    leadTypeBreakdown: crmMetrics.leadTypeBreakdown,
    stageBreakdown: crmMetrics.stageFunnel.map((s) => ({
      stage: s.stage,
      count: s.count,
    })),
  };

  const focusLeads = ranked.slice(0, 8).map(({ p, daysSinceTouch }) => {
    const latestReply = p.crm.activities.find((a) => a.type === "email_reply");
    return {
      id: p.id,
      name: getLeadDisplayName(p),
      company: p.company_name,
      email: formatLeadEmailDisplay(p.email) || null,
      phone: p.analysis.phone || null,
      website: p.website || null,
      address: p.analysis.address || p.crm.address || null,
      designation: p.analysis.designation || p.crm.designation || null,
      stage: p.crm.crmStage,
      type: p.crm.leadType,
      priority: p.analysis.priority,
      dealValue: p.crm.dealValue,
      currency: p.crm.currency,
      daysSinceTouch,
      nextFollowUpAt: p.crm.nextFollowUpAt,
      sentAt: p.sent_at,
      tags: p.tools.slice(0, 5),
      websiteSummary: p.crm.websiteSummary?.slice(0, 220) || null,
      researchDossier: p.analysis.researchDossier || null,
      requirement: p.analysis.requirementSummary.slice(0, 220),
      latestReply: latestReply ? latestReply.summary.slice(0, 200) : null,
      scheduledEventsCount: (p.crm.scheduledEvents || []).length,
    };
  });

  const compactLeadRoster = ranked
    .slice(0, maxRoster)
    .map(({ p, daysSinceTouch }) => ({
      id: p.id,
      name: getLeadDisplayName(p),
      company: p.company_name || null,
      email: formatLeadEmailDisplay(p.email) || null,
      phone: p.analysis.phone || null,
      cityOrAddress: p.analysis.address || p.crm.address || null,
      niche: p.analysis.projectType || null,
      stage: p.crm.crmStage,
      type: p.crm.leadType,
      priority: p.analysis.priority,
      deal: p.crm.dealValue > 0 ? `${p.crm.dealValue} ${p.crm.currency}` : null,
      days: daysSinceTouch,
    }));

  const automationFlows = flowRows.map((f) => ({
    id: f.id,
    name: f.name,
    isActive: f.is_active,
    triggerType: f.trigger_type,
    scheduleIst: parseFlowSchedule(f.schedule_cron),
    dailySendLimit: f.daily_send_limit,
    lastRunAt: f.last_run_at,
    steps: f.nodes_json.map((n) => ({
      id: n.id,
      functionKey: n.functionKey,
      label: n.label,
      enabled: n.enabled,
      config: n.config,
    })),
  }));

  const recentFlowRuns = runRows.slice(0, 8).map((r) => ({
    id: r.id,
    flowId: r.flow_id,
    status: r.status,
    dryRun: r.dry_run,
    triggerSource: r.trigger_source,
    startedAt: r.started_at,
    finishedAt: r.finished_at,
    metrics: {
      discoveredCount: r.summary_metrics_json?.discoveredCount ?? 0,
      contactsExtractedCount: r.summary_metrics_json?.contactsExtractedCount ?? 0,
      storedLeadCount: r.summary_metrics_json?.storedLeadCount ?? 0,
      qualifiedCount: r.summary_metrics_json?.qualifiedCount ?? 0,
      draftedCount: r.summary_metrics_json?.draftedCount ?? 0,
      sentCount: r.summary_metrics_json?.sentCount ?? 0,
      digestQueuedCount: r.summary_metrics_json?.digestQueuedCount ?? 0,
      repliesSyncedCount: r.summary_metrics_json?.repliesSyncedCount ?? 0,
    },
    stepLogs: (r.step_logs_json || []).map((s) => ({
      label: s.label,
      status: s.status,
      durationMs: s.durationMs,
      summary: s.summary,
    })),
    discoveredCompaniesPreview: (
      r.summary_metrics_json?.candidatePreview || []
    )
      .slice(0, 10)
      .map((c) => ({
        companyName: c.companyName,
        city: c.city,
        niche: c.niche,
        email: c.primaryEmail || null,
        mxVerified: Boolean(c.mxVerified),
        phone: c.primaryPhone || null,
        icpScore: c.icpScore ?? null,
        website: c.website,
      })),
  }));

  const recentOutreachLogs = logs.slice(0, 20).map((l) => ({
    id: l.id,
    prospectId: l.prospect_id,
    sender: l.sender_email,
    recipient: l.recipient_email,
    subject: l.subject,
    status: l.status,
    errorMessage: l.error_message,
    sentAt: l.created_at,
  }));

  const pendingOutboundApprovals = prospects
    .filter(
      (p) =>
        (p.crm.leadType === "outbound" || Boolean(p.analysis.researchDossier)) &&
        p.analysis.isActionable &&
        p.crm.crmStage !== "spam" &&
        p.crm.crmStage !== "lost" &&
        (p.status === "queued" || p.status === "drafted" || p.status === "pending")
    )
    .slice(0, 20)
    .map((p) => ({
      id: p.id,
      company: p.company_name || p.first_name,
      email: formatLeadEmailDisplay(p.email) || null,
      phone: p.analysis.phone || null,
      address: p.analysis.address || p.crm.address || null,
      website: p.website || null,
      icpScore: p.analysis.researchDossier?.icpScore ?? null,
      applicableOffering:
        p.analysis.researchDossier?.applicableOffering || p.analysis.category,
      acquisitionAngle:
        p.analysis.researchDossier?.acquisitionAngle || p.analysis.recommendedAction,
      websiteSummary:
        p.analysis.researchDossier?.websiteSummary || p.crm.websiteSummary || null,
      subject: p.humanized_subject || null,
      status: p.status,
    }));

  return {
    prospects,
    prospectMap,
    flowMap,
    crmSummary,
    focusLeads,
    compactLeadRoster,
    pendingOutboundApprovals,
    automationFlows,
    recentFlowRuns,
    recentOutreachLogs,
    upcomingScheduledEvents,
    flowFunctionCatalog: FLOW_FUNCTION_CATALOG.map((c) => ({
      key: c.key,
      category: c.category,
      title: c.title,
    })),
  };
}

export function sanitizeCrmUiCommand(
  raw: unknown,
  prospectMap: Map<string, EnrichedProspect>
): CrmUiCommand | null {
  if (!raw || typeof raw !== "object") return null;
  const u = raw as Record<string, unknown>;
  const out: CrmUiCommand = {};
  if (
    u.tab === "overview" ||
    u.tab === "board" ||
    u.tab === "table" ||
    u.tab === "calendar" ||
    u.tab === "workbench" ||
    u.tab === "approvals" ||
    u.tab === "flows" ||
    u.tab === "converted" ||
    u.tab === "logs"
  ) {
    out.tab = u.tab;
  }
  if (typeof u.search === "string" && u.search.trim()) {
    out.search = u.search.trim();
  }
  if (
    typeof u.crmStageFilter === "string" &&
    (u.crmStageFilter === "all" ||
      CRM_STAGES.includes(u.crmStageFilter as CrmStage))
  ) {
    out.crmStageFilter = u.crmStageFilter;
  }
  if (
    typeof u.leadTypeFilter === "string" &&
    (u.leadTypeFilter === "all" ||
      LEAD_TYPES.includes(u.leadTypeFilter as (typeof LEAD_TYPES)[number]))
  ) {
    out.leadTypeFilter = u.leadTypeFilter;
  }
  if (typeof u.openLeadId === "string" && prospectMap.has(u.openLeadId)) {
    out.openLeadId = u.openLeadId;
  }
  if (
    typeof u.openWorkbenchLeadId === "string" &&
    prospectMap.has(u.openWorkbenchLeadId)
  ) {
    out.openWorkbenchLeadId = u.openWorkbenchLeadId;
  }
  return Object.keys(out).length > 0 ? out : null;
}

export function normalizeCrmProposalFields(
  p: Record<string, unknown>,
  prospectMap: Map<string, EnrichedProspect>,
  flowMap?: Map<string, LeadAutomationFlowRow>
): string | null {
  if ("leadIds" in p && Array.isArray(p.leadIds)) {
    const validIds = Array.from(
      new Set(
        p.leadIds.filter(
          (id): id is string => typeof id === "string" && prospectMap.has(id)
        )
      )
    );
    if (validIds.length === 0) {
      return `Skipped "${String(p.title || p.actionType)}" because no matching CRM leads were found.`;
    }
    p.leadIds = validIds;
    p.leadsPreview = buildLeadsPreview(validIds, prospectMap);
  }

  if (
    (p.actionType === "crm_run_automation_flow" ||
      p.actionType === "crm_update_automation_flow") &&
    flowMap
  ) {
    const rawFlowId = typeof p.flowId === "string" ? p.flowId.trim() : "";
    let matchedFlow = rawFlowId ? flowMap.get(rawFlowId) : undefined;
    if (!matchedFlow && typeof p.flowName === "string" && p.flowName.trim()) {
      const targetName = p.flowName.trim().toLowerCase();
      matchedFlow = Array.from(flowMap.values()).find((f) =>
        f.name.toLowerCase().includes(targetName)
      );
    }
    if (!matchedFlow && flowMap.size === 1) {
      matchedFlow = Array.from(flowMap.values())[0];
    }
    if (!matchedFlow) {
      return `Skipped "${String(p.title || p.actionType)}" because no matching automation flow was found.`;
    }
    p.flowId = matchedFlow.id;
    p.flowName = matchedFlow.name;
  }

  if (p.actionType === "crm_bulk_email") {
    p.cc = normalizeEmailRecipients(p.cc as string | string[] | null | undefined);
    if (p.replyTo === null || p.replyTo === undefined) {
      delete p.replyTo;
    } else if (typeof p.replyTo === "string") {
      const m = p.replyTo.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/)?.[0];
      if (m) p.replyTo = m;
      else delete p.replyTo;
    }
  }
  return null;
}

function crmStageToProspectStatus(
  stage: CrmStage,
  curr: ProspectStatus
): ProspectStatus {
  if (stage === "spam" || stage === "lost") return "opt_out";
  if (
    stage === "replied" ||
    stage === "meeting_booked" ||
    stage === "proposal_sent" ||
    stage === "converted"
  ) {
    return "replied";
  }
  if (stage === "contacted") return "sent";
  return curr === "opt_out" ? "drafted" : curr;
}

function interpolateLeadTemplate(
  template: string,
  lead: EnrichedProspect
): string {
  const fullName = getLeadDisplayName(lead);
  const vars: Record<string, string> = {
    firstName: lead.first_name || fullName,
    name: fullName,
    company: lead.company_name || "your team",
    requirement: lead.analysis.requirementSummary || "your requirements",
  };
  let out = template;
  for (const [k, v] of Object.entries(vars)) {
    out = out.replace(new RegExp(`\\{\\{\\s*${k}\\s*\\}\\}`, "gi"), v);
  }
  return out;
}

export async function executeCrmProposal(
  supabase: SupabaseClient,
  proposal: {
    id: string;
    actionType: string;
    title: string;
    [key: string]: unknown;
  }
): Promise<{
  proposalId: string;
  actionType: string;
  title: string;
  status: "success" | "partial" | "failed";
  summary: string;
  details: string[];
}> {
  if (proposal.actionType === "crm_sync_inbound_mail") {
    const daysBack =
      typeof proposal.daysBack === "number" ? proposal.daysBack : 14;
    const summary = await syncInboundEmailsToCrm(supabase, { daysBack });
    return {
      proposalId: proposal.id,
      actionType: proposal.actionType,
      title: proposal.title,
      status: summary.mailboxReports.some((m) => m.ok) ? "success" : "partial",
      summary: `Synced ${summary.checkedMessages} inbox message(s): ${summary.matchedRepliesCount} matched replies, ${summary.createdInboundLeadsCount} legitimate new inquiries, ${summary.filteredOutCount} filtered (jobs/marketing/scams).`,
      details: summary.details.slice(0, 15),
    };
  }

  if (proposal.actionType === "crm_bulk_stage_update") {
    const leadIds = proposal.leadIds as string[];
    const targetStage = proposal.targetStage as CrmStage;
    const { data: rows, error: fetchErr } = await supabase
      .from("prospects")
      .select("*")
      .in("id", leadIds);
    if (fetchErr) throw new Error(fetchErr.message);

    const nowIso = new Date().toISOString();
    const details: string[] = [];
    let updated = 0;

    for (const row of (rows || []) as ProspectRow[]) {
      const enriched = enrichProspect(row);
      const nextStatus = crmStageToProspectStatus(targetStage, enriched.status);
      const nextCrm: LeadCrmData = {
        ...enriched.crm,
        crmStage: targetStage,
        convertedAt:
          targetStage === "converted"
            ? enriched.crm.convertedAt || nowIso
            : enriched.crm.convertedAt,
        activities: [
          {
            id: `crm-st-${Date.now()}`,
            timestamp: nowIso,
            type: "stage_change" as const,
            summary: `Lilly moved stage from ${CRM_STAGE_META[enriched.crm.crmStage].label} to ${CRM_STAGE_META[targetStage].label}`,
          },
          ...enriched.crm.activities,
        ].slice(0, 50),
      };
      const { error: updErr } = await supabase
        .from("prospects")
        .update({
          status: nextStatus,
          detected_tools: packDetectedTools(
            enriched.tools,
            enriched.analysis,
            nextCrm
          ),
          updated_at: nowIso,
        })
        .eq("id", enriched.id);
      if (updErr) {
        details.push(`${getLeadDisplayName(enriched)}: FAILED — ${updErr.message}`);
      } else {
        updated += 1;
        details.push(
          `${getLeadDisplayName(enriched)}: ${CRM_STAGE_META[enriched.crm.crmStage].shortLabel} -> ${CRM_STAGE_META[targetStage].shortLabel}`
        );
      }
    }

    return {
      proposalId: proposal.id,
      actionType: proposal.actionType,
      title: proposal.title,
      status:
        updated === (rows || []).length
          ? "success"
          : updated > 0
          ? "partial"
          : "failed",
      summary: `Moved ${updated}/${(rows || []).length} lead(s) to ${CRM_STAGE_META[targetStage].label}.`,
      details,
    };
  }

  if (proposal.actionType === "crm_bulk_email") {
    const leadIds = proposal.leadIds as string[];
    const subjectTemplate = String(proposal.subjectTemplate || "");
    const bodyTemplate = String(proposal.bodyTemplate || "");
    const cc = Array.isArray(proposal.cc) ? (proposal.cc as string[]) : [];
    const replyTo =
      typeof proposal.replyTo === "string" ? proposal.replyTo : undefined;

    const { data: rows, error: fetchErr } = await supabase
      .from("prospects")
      .select("*")
      .in("id", leadIds);
    if (fetchErr) throw new Error(fetchErr.message);

    let sent = 0;
    let skipped = 0;
    const details: string[] = [];

    for (const row of (rows || []) as ProspectRow[]) {
      const lead = enrichProspect(row);
      const displayName = getLeadDisplayName(lead);
      if (isSyntheticLeadEmail(lead.email)) {
        skipped += 1;
        details.push(`${displayName}: skipped (no email address on file)`);
        continue;
      }

      try {
        const subject = interpolateLeadTemplate(subjectTemplate, lead);
        const body = interpolateLeadTemplate(bodyTemplate, lead);
        await approveAndSendLeadEmail(supabase, lead.id, {
          subject,
          body,
          cc,
          replyTo,
        });
        sent += 1;
        details.push(`${displayName} (${lead.email}): sent`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Email failed";
        details.push(`${displayName} (${lead.email}): FAILED — ${msg}`);
      }
    }

    const total = (rows || []).length;
    const failed = total - sent - skipped;
    return {
      proposalId: proposal.id,
      actionType: proposal.actionType,
      title: proposal.title,
      status: failed === 0 ? "success" : sent > 0 ? "partial" : "failed",
      summary: `Sent ${sent} lead email(s)${skipped ? `, skipped ${skipped}` : ""}${failed ? `, failed ${failed}` : ""}.`,
      details,
    };
  }

  if (proposal.actionType === "crm_schedule_event") {
    const leadIds = proposal.leadIds as string[];
    const eventTitle = String(proposal.eventTitle || "Discovery Call");
    const dateTimeIso = String(proposal.dateTimeIso);
    const eventType = String(proposal.eventType || "meeting") as
      | "meeting"
      | "demo"
      | "call"
      | "site_visit"
      | "follow_up"
      | "proposal_review"
      | "other";
    const location =
      typeof proposal.location === "string" ? proposal.location : null;
    const notes = typeof proposal.notes === "string" ? proposal.notes : null;

    const { data: rows, error: fetchErr } = await supabase
      .from("prospects")
      .select("*")
      .in("id", leadIds);
    if (fetchErr) throw new Error(fetchErr.message);

    const nowIso = new Date().toISOString();
    let done = 0;
    const details: string[] = [];

    for (const row of (rows || []) as ProspectRow[]) {
      const lead = enrichProspect(row);
      const nextEvents = [
        {
          id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          title: eventTitle,
          dateTime: dateTimeIso,
          type: eventType,
          status: "scheduled" as const,
          location,
          notes,
        },
        ...(lead.crm.scheduledEvents || []),
      ];

      const nextStage =
        lead.crm.crmStage === "new_lead" ||
        lead.crm.crmStage === "contacted" ||
        lead.crm.crmStage === "replied"
          ? "meeting_booked"
          : lead.crm.crmStage;

      const nextCrm: LeadCrmData = {
        ...lead.crm,
        crmStage: nextStage,
        scheduledEvents: nextEvents,
        nextFollowUpAt: deriveNextFollowUpFromEvents(
          nextEvents,
          dateTimeIso
        ),
        activities: [
          {
            id: `evt-act-${Date.now()}`,
            timestamp: nowIso,
            type: "meeting" as const,
            summary: `Scheduled "${eventTitle}" for ${new Date(
              dateTimeIso
            ).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST`,
          },
          ...lead.crm.activities,
        ].slice(0, 50),
      };

      const { error: updErr } = await supabase
        .from("prospects")
        .update({
          status: crmStageToProspectStatus(nextStage, lead.status),
          detected_tools: packDetectedTools(
            lead.tools,
            lead.analysis,
            nextCrm
          ),
          updated_at: nowIso,
        })
        .eq("id", lead.id);

      if (updErr) {
        details.push(`${getLeadDisplayName(lead)}: FAILED — ${updErr.message}`);
      } else {
        done += 1;
        details.push(`${getLeadDisplayName(lead)}: scheduled "${eventTitle}"`);
      }
    }

    return {
      proposalId: proposal.id,
      actionType: proposal.actionType,
      title: proposal.title,
      status:
        done === (rows || []).length
          ? "success"
          : done > 0
          ? "partial"
          : "failed",
      summary: `Scheduled "${eventTitle}" for ${done}/${(rows || []).length} lead(s).`,
      details,
    };
  }

  if (proposal.actionType === "crm_enrich_websites") {
    const leadIds = proposal.leadIds as string[];
    let enrichedCount = 0;
    const details: string[] = [];

    for (const id of leadIds) {
      try {
        const enriched = await enrichLeadFromWebsite(supabase, id);
        enrichedCount += 1;
        details.push(
          `${getLeadDisplayName(enriched)}: ${
            enriched.crm.websiteSummary?.slice(0, 90) || "Enriched"
          }`
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Enrich failed";
        details.push(`${id}: FAILED — ${msg}`);
      }
    }

    return {
      proposalId: proposal.id,
      actionType: proposal.actionType,
      title: proposal.title,
      status:
        enrichedCount === leadIds.length
          ? "success"
          : enrichedCount > 0
          ? "partial"
          : "failed",
      summary: `Enriched ${enrichedCount}/${leadIds.length} lead website(s).`,
      details,
    };
  }

  if (proposal.actionType === "crm_delete_leads") {
    const leadIds = proposal.leadIds as string[];
    const { error: delErr } = await supabase
      .from("prospects")
      .delete()
      .in("id", leadIds);
    if (delErr) throw new Error(delErr.message);

    return {
      proposalId: proposal.id,
      actionType: proposal.actionType,
      title: proposal.title,
      status: "success",
      summary: `Deleted ${leadIds.length} lead record(s) from CRM.`,
      details: [],
    };
  }

  if (proposal.actionType === "crm_run_automation_flow") {
    const flowId = String(proposal.flowId || "");
    const dryRun = proposal.dryRun === true;
    const { data: flow, error: flowErr } = await supabase
      .from("lead_automation_flows")
      .select("*")
      .eq("id", flowId)
      .single();
    if (flowErr || !flow) {
      throw new Error(`Automation flow not found (${flowId})`);
    }
    const run = await executeAutomationFlow(
      supabase,
      flow as LeadAutomationFlowRow,
      {
        dryRun,
        triggerSource: dryRun ? "lilly_dry_run" : "lilly_ai",
      }
    );
    const m = run.summary_metrics_json;
    return {
      proposalId: proposal.id,
      actionType: proposal.actionType,
      title: proposal.title,
      status: run.status === "failed" ? "failed" : run.status === "partial" ? "partial" : "success",
      summary: `${dryRun ? "[Dry Run] " : ""}Flow "${flow.name}" ${run.status}: discovered ${
        m?.discoveredCount ?? 0
      }, stored ${m?.storedLeadCount ?? 0}, sent ${m?.sentCount ?? 0}, queued ${
        m?.digestQueuedCount ?? 0
      }.`,
      details: (run.step_logs_json || []).map(
        (s) => `${s.label}: [${s.status}] ${s.summary}`
      ),
    };
  }

  if (proposal.actionType === "crm_update_automation_flow") {
    const flowId = String(proposal.flowId || "");
    const { data: existing, error: fetchErr } = await supabase
      .from("lead_automation_flows")
      .select("*")
      .eq("id", flowId)
      .single();
    if (fetchErr || !existing) {
      throw new Error(`Automation flow not found (${flowId})`);
    }
    const flow = existing as LeadAutomationFlowRow;
    const currSchedule = parseFlowSchedule(flow.schedule_cron);
    const nextSchedule = serializeFlowSchedule({
      timeIst:
        typeof proposal.timeIst === "string" && proposal.timeIst.trim()
          ? proposal.timeIst.trim()
          : currSchedule.timeIst,
      activeDays: Array.isArray(proposal.activeDays)
        ? (proposal.activeDays as number[])
        : currSchedule.activeDays,
      omitDates: Array.isArray(proposal.omitDates)
        ? (proposal.omitDates as string[])
        : currSchedule.omitDates,
    });

    const nextNodes = flow.nodes_json.map((node) => {
      if (node.functionKey === "discover_leads") {
        return {
          ...node,
          config: {
            ...node.config,
            ...(Array.isArray(proposal.cities) ? { cities: proposal.cities } : {}),
            ...(Array.isArray(proposal.niches) ? { niches: proposal.niches } : {}),
            ...(typeof proposal.maxResults === "number"
              ? { maxResults: proposal.maxResults }
              : {}),
            ...(Array.isArray(proposal.seedUrls)
              ? { seedUrls: proposal.seedUrls }
              : {}),
          },
        };
      }
      if (node.functionKey === "outreach_send_or_gate") {
        return {
          ...node,
          config: {
            ...node.config,
            ...(proposal.dispatchMode === "auto_send" ||
            proposal.dispatchMode === "approval_gate"
              ? { mode: proposal.dispatchMode }
              : {}),
            ...(typeof proposal.maxEmailsPerRun === "number"
              ? { maxEmailsPerRun: proposal.maxEmailsPerRun }
              : {}),
          },
        };
      }
      return node;
    });

    const updatePayload: Record<string, unknown> = {
      schedule_cron: nextSchedule,
      nodes_json: nextNodes,
    };
    if (typeof proposal.isActive === "boolean") {
      updatePayload.is_active = proposal.isActive;
    }
    if (typeof proposal.triggerType === "string") {
      updatePayload.trigger_type = proposal.triggerType;
    }
    if (typeof proposal.dailySendLimit === "number") {
      updatePayload.daily_send_limit = proposal.dailySendLimit;
    }

    const { error: updErr } = await supabase
      .from("lead_automation_flows")
      .update(updatePayload)
      .eq("id", flowId);
    if (updErr) throw new Error(updErr.message);

    return {
      proposalId: proposal.id,
      actionType: proposal.actionType,
      title: proposal.title,
      status: "success",
      summary: `Updated flow "${flow.name}" (schedule: ${nextSchedule}).`,
      details: [
        `Active: ${typeof proposal.isActive === "boolean" ? proposal.isActive : flow.is_active}`,
        `Schedule: ${nextSchedule}`,
      ],
    };
  }

  if (proposal.actionType === "crm_create_lead") {
    const nowIso = new Date().toISOString();
    const rawEmail =
      typeof proposal.email === "string" ? proposal.email.trim().toLowerCase() : "";
    const validEmail =
      rawEmail && z.string().email().safeParse(rawEmail).success ? rawEmail : "";
    const storedEmail =
      validEmail ||
      `lead-${crypto.randomUUID().slice(0, 8)}${SYNTHETIC_LEAD_EMAIL_DOMAIN}`;

    if (validEmail) {
      const { data: dupCheck } = await supabase
        .from("prospects")
        .select("id")
        .ilike("email", validEmail)
        .limit(1);
      if (dupCheck && dupCheck.length > 0) {
        return {
          proposalId: proposal.id,
          actionType: proposal.actionType,
          title: proposal.title,
          status: "partial",
          summary: `Lead with email ${validEmail} already exists in CRM.`,
          details: [`Existing lead ID: ${dupCheck[0].id}`],
        };
      }
    }

    const firstName = String(proposal.firstName || "Prospect").trim();
    const lastName =
      typeof proposal.lastName === "string" && proposal.lastName.trim()
        ? proposal.lastName.trim()
        : null;
    const companyName =
      typeof proposal.companyName === "string" && proposal.companyName.trim()
        ? proposal.companyName.trim()
        : null;
    const phone =
      typeof proposal.phone === "string" && proposal.phone.trim()
        ? proposal.phone.trim()
        : null;
    const address =
      typeof proposal.address === "string" && proposal.address.trim()
        ? proposal.address.trim()
        : null;
    const designation =
      typeof proposal.designation === "string" && proposal.designation.trim()
        ? proposal.designation.trim()
        : null;
    const website =
      typeof proposal.website === "string" && proposal.website.trim()
        ? proposal.website.trim()
        : null;
    const requirement = String(
      proposal.requirement || "Outbound / CRM prospect"
    ).trim();
    const crmStage = (proposal.crmStage as CrmStage) || "new_lead";
    const leadType =
      (proposal.leadType as (typeof LEAD_TYPES)[number]) || "outbound";

    const baseRow: ProspectRow = {
      id: crypto.randomUUID(),
      first_name: firstName,
      last_name: lastName,
      email: storedEmail,
      company_name: companyName,
      website,
      detected_tools: [],
      pain_point: requirement,
      status: "drafted",
      humanized_subject: null,
      humanized_body: null,
      sent_at: null,
      created_at: nowIso,
      updated_at: nowIso,
    };

    const drafted = deterministicAnalyzeAndDraft(baseRow, {
      name: `${firstName} ${lastName || ""}`.trim(),
      email: storedEmail,
      company: companyName,
      phone,
      message: requirement,
      created_at: nowIso,
    });

    const crmData: LeadCrmData = {
      crmStage,
      leadType,
      dealValue: 0,
      currency: "INR",
      owner: "Ganesh K",
      leadSource: "Lilly AI Entry",
      nextFollowUpAt: null,
      convertedAt: crmStage === "converted" ? nowIso : null,
      designation,
      address,
      activities: [
        {
          id: `lilly-create-${Date.now()}`,
          timestamp: nowIso,
          type: "created",
          summary: `Created via Lilly AI (${leadType} / ${crmStage})`,
        },
      ],
    };

    const { data: inserted, error: insErr } = await supabase
      .from("prospects")
      .insert([
        {
          first_name: firstName,
          last_name: lastName,
          email: storedEmail,
          company_name: companyName,
          website,
          pain_point: requirement,
          status: crmStageToProspectStatus(crmStage, "drafted"),
          humanized_subject: drafted.subject,
          humanized_body: drafted.body,
          detected_tools: packDetectedTools(
            drafted.tools,
            {
              ...drafted.analysis,
              priority:
                (proposal.priority as "high" | "medium" | "low" | "spam") ||
                drafted.analysis.priority,
              phone,
              address,
              designation,
              hasEmail: Boolean(validEmail),
              source: "lilly_ai",
            },
            crmData
          ),
        },
      ])
      .select("id")
      .single();

    if (insErr || !inserted) {
      throw new Error(`Failed creating lead: ${insErr?.message || "unknown"}`);
    }

    return {
      proposalId: proposal.id,
      actionType: proposal.actionType,
      title: proposal.title,
      status: "success",
      summary: `Created lead ${firstName}${companyName ? ` (${companyName})` : ""} in ${crmStage}.`,
      details: [`Lead ID: ${inserted.id}`, `Email: ${validEmail || "none"}`],
    };
  }

  if (proposal.actionType === "crm_sync_and_digest") {
    const res = await syncAndAnalyzeLeads(supabase);
    let digestNote = "";
    if (proposal.sendDigest === true) {
      const digest = await sendApprovalDigestEmail(supabase, res.prospects);
      digestNote = ` — approval digest emailed to ${digest.sentTo} (${digest.draftedCount} drafts, BCC: rootedaiofficial@gmail.com)`;
    }
    const actionableCount = res.prospects.filter(
      (p) => p.analysis.isActionable
    ).length;
    return {
      proposalId: proposal.id,
      actionType: proposal.actionType,
      title: proposal.title,
      status: "success",
      summary: `Synced website enquiries: ${res.backfilledCount} new lead(s), ${res.analyzedCount} analyzed, ${actionableCount} actionable${digestNote}.`,
      details: [],
    };
  }

  throw new Error(`Unsupported CRM proposal type: ${proposal.actionType}`);
}

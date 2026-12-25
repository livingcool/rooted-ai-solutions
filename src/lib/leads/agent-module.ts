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
  type CrmStage,
  type LeadCrmData,
} from "@/lib/leads/crm";
import {
  approveAndSendLeadEmail,
  enrichLeadFromWebsite,
  enrichProspect,
  packDetectedTools,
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
] as const;

export const CRM_PROPOSAL_ACTION_TYPES = new Set<string>([
  "crm_bulk_stage_update",
  "crm_bulk_email",
  "crm_schedule_event",
  "crm_enrich_websites",
  "crm_sync_inbound_mail",
  "crm_delete_leads",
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
  const [prospectsRes, logsRes] = await Promise.all([
    supabase
      .from("prospects")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(300),
    supabase
      .from("outreach_logs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100),
  ]);

  if (prospectsRes.error) {
    throw new Error(`Failed to fetch leads: ${prospectsRes.error.message}`);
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
    stageBreakdown: crmMetrics.stageFunnel.map((s) => ({
      stage: s.stage,
      count: s.count,
    })),
  };

  const focusLeads = ranked.slice(0, 6).map(({ p, daysSinceTouch }) => {
    const latestReply = p.crm.activities.find((a) => a.type === "email_reply");
    return {
      id: p.id,
      name: getLeadDisplayName(p),
      company: p.company_name,
      email: formatLeadEmailDisplay(p.email) || null,
      phone: p.analysis.phone || null,
      website: p.website || null,
      stage: p.crm.crmStage,
      type: p.crm.leadType,
      priority: p.analysis.priority,
      dealValue: p.crm.dealValue,
      currency: p.crm.currency,
      daysSinceTouch,
      nextFollowUpAt: p.crm.nextFollowUpAt,
      requirement: p.analysis.requirementSummary.slice(0, 220),
      latestReply: latestReply ? latestReply.summary.slice(0, 200) : null,
    };
  });

  const compactLeadRoster = ranked
    .slice(0, maxRoster)
    .map(({ p, daysSinceTouch }) => ({
      id: p.id,
      name: getLeadDisplayName(p),
      company: p.company_name || null,
      email: formatLeadEmailDisplay(p.email) || null,
      stage: p.crm.crmStage,
      type: p.crm.leadType,
      priority: p.analysis.priority,
      deal: p.crm.dealValue > 0 ? `${p.crm.dealValue} ${p.crm.currency}` : null,
      days: daysSinceTouch,
    }));

  return {
    prospects,
    prospectMap,
    crmSummary,
    focusLeads,
    compactLeadRoster,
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
  prospectMap: Map<string, EnrichedProspect>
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

  throw new Error(`Unsupported CRM proposal type: ${proposal.actionType}`);
}

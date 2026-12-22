import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { z } from "zod";
import { authorizeLeadRequest } from "@/lib/leads/auth";
import {
  computeCrmMetrics,
  CRM_STAGES,
  deriveNextFollowUpFromEvents,
  LEAD_TYPES,
  SCHEDULED_EVENT_TYPES,
  SYNTHETIC_LEAD_EMAIL_DOMAIN,
  type CrmStage,
  type LeadCrmData,
  type ScheduledLeadEvent,
} from "@/lib/leads/crm";
import {
  analyzeAndDraftWithOptionalLLM,
  enrichProspect,
  getSupabaseAdmin,
  OutreachLogRow,
  packDetectedTools,
  ProspectRow,
  ProspectStatus,
} from "@/lib/leads/pipeline";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

const OptionalEmailSchema = z
  .string()
  .trim()
  .max(254)
  .refine(
    (val) => val === "" || z.string().email().safeParse(val).success,
    "Please enter a valid email address or leave blank"
  )
  .optional()
  .default("");

const CreateLeadSchema = z.object({
  firstName: z.string().max(120).optional().default(""),
  lastName: z.string().max(120).optional().default(""),
  email: OptionalEmailSchema,
  companyName: z.string().max(180).optional().default(""),
  phone: z.string().max(40).optional().default(""),
  address: z.string().max(300).optional().default(""),
  website: z.string().max(300).optional().default(""),
  designation: z.string().max(120).optional().default(""),
  requirement: z.string().max(5000).optional().default(""),
  dealValue: z.number().min(0).max(1000000000).optional().default(0),
  currency: z.enum(["INR", "USD"]).optional().default("INR"),
  crmStage: z.enum(CRM_STAGES).optional().default("new_lead"),
  leadType: z.enum(LEAD_TYPES).optional().default("inbound"),
  priority: z.enum(["high", "medium", "low", "spam"]).optional(),
  leadSource: z.string().max(80).optional().default("Manual Entry"),
  nextFollowUpAt: z.string().nullable().optional(),
  initialEvent: z
    .object({
      title: z.string().min(1).max(180),
      dateTime: z.string().min(1).max(80),
      type: z.enum(SCHEDULED_EVENT_TYPES).optional().default("meeting"),
      location: z.string().max(240).nullable().optional(),
      notes: z.string().max(1000).nullable().optional(),
    })
    .optional(),
});

function stageToProspectStatus(stage: CrmStage): ProspectStatus {
  if (stage === "spam" || stage === "lost") return "opt_out";
  if (stage === "contacted") return "sent";
  if (
    stage === "replied" ||
    stage === "meeting_booked" ||
    stage === "proposal_sent" ||
    stage === "converted"
  ) {
    return "replied";
  }
  return "drafted";
}

export async function GET(request: NextRequest) {
  try {
    const auth = await authorizeLeadRequest(request);
    if (!auth.authorized) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const supabase = getSupabaseAdmin();
    const [prospectsRes, logsRes] = await Promise.all([
      supabase
        .from("prospects")
        .select("*")
        .order("created_at", { ascending: false }),
      supabase
        .from("outreach_logs")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(100),
    ]);

    if (prospectsRes.error) {
      throw new Error(
        `Failed to fetch prospects: ${prospectsRes.error.message}`
      );
    }

    if (logsRes.error) {
      throw new Error(
        `Failed to fetch outreach logs: ${logsRes.error.message}`
      );
    }

    const prospects = ((prospectsRes.data || []) as ProspectRow[]).map(
      enrichProspect
    );
    const logs = (logsRes.data || []) as OutreachLogRow[];
    const analytics = computeCrmMetrics(prospects, logs);

    const counts = {
      total: prospects.length,
      pending: prospects.filter((p) => p.status === "pending").length,
      drafted: prospects.filter((p) => p.status === "drafted").length,
      queued: prospects.filter((p) => p.status === "queued").length,
      sent: prospects.filter((p) => p.status === "sent").length,
      replied: prospects.filter((p) => p.status === "replied").length,
      optOut: prospects.filter((p) => p.status === "opt_out").length,
      highPriority: analytics.highPriorityCount,
    };

    return NextResponse.json(
      { prospects, logs, counts, analytics },
      {
        headers: {
          "Cache-Control":
            "no-store, no-cache, must-revalidate, proxy-revalidate",
          Pragma: "no-cache",
        },
      }
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to load lead pipeline";
    console.error("GET /api/leads error:", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await authorizeLeadRequest(request);
    if (!auth.authorized) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const rawBody: unknown = await request.json();
    const parsed = CreateLeadSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const input = parsed.data;
    const nowIso = new Date().toISOString();
    const rawEmail = input.email.toLowerCase().trim();
    const hasEmail = rawEmail.length > 0;
    const normalizedEmail = hasEmail
      ? rawEmail
      : `no-email-${crypto.randomUUID()}${SYNTHETIC_LEAD_EMAIL_DOMAIN}`;

    const trimmedFirst = input.firstName.trim();
    const trimmedLast = input.lastName.trim();
    const trimmedCompany = input.companyName.trim();
    const trimmedPhone = input.phone.trim();
    const trimmedAddress = input.address.trim();
    const trimmedWebsite = input.website.trim();
    const trimmedDesignation = input.designation.trim();
    const trimmedRequirement = input.requirement.trim();

    const fallbackFirstName =
      trimmedFirst ||
      trimmedCompany ||
      trimmedPhone ||
      trimmedAddress ||
      (hasEmail ? rawEmail.split("@")[0] : "") ||
      "Unnamed Lead";

    const effectivePainPoint =
      trimmedRequirement || "General lead entry (details pending)";

    const tempRow: ProspectRow = {
      id: "00000000-0000-0000-0000-000000000000",
      first_name: fallbackFirstName,
      last_name: trimmedLast || null,
      email: normalizedEmail,
      company_name: trimmedCompany || null,
      website: trimmedWebsite || null,
      detected_tools: [],
      pain_point: effectivePainPoint,
      status: stageToProspectStatus(input.crmStage),
      humanized_subject: null,
      humanized_body: null,
      sent_at: null,
      created_at: nowIso,
      updated_at: nowIso,
    };

    const analyzed = await analyzeAndDraftWithOptionalLLM(tempRow, {
      phone: trimmedPhone || null,
      company: trimmedCompany || null,
      message: effectivePainPoint,
      created_at: nowIso,
    });

    const finalAnalysis = {
      ...analyzed.analysis,
      priority: input.priority || analyzed.analysis.priority,
      isActionable: input.crmStage !== "spam",
      source: "manual",
      phone: trimmedPhone || null,
      address: trimmedAddress || null,
      designation: trimmedDesignation || null,
      hasEmail,
    };

    const scheduledEvents: ScheduledLeadEvent[] = [];
    if (input.initialEvent) {
      scheduledEvents.push({
        id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: input.initialEvent.title.trim(),
        dateTime: input.initialEvent.dateTime,
        type: input.initialEvent.type,
        status: "scheduled",
        location: input.initialEvent.location?.trim() || null,
        notes: input.initialEvent.notes?.trim() || null,
      });
    } else if (input.nextFollowUpAt) {
      scheduledEvents.push({
        id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: `Follow-up with ${fallbackFirstName}`,
        dateTime: input.nextFollowUpAt,
        type: "follow_up",
        status: "scheduled",
        location: null,
        notes: null,
      });
    }

    const crmData: LeadCrmData = {
      crmStage: input.crmStage,
      leadType: input.leadType,
      dealValue: input.dealValue,
      currency: input.currency,
      owner: "Ganesh K",
      leadSource: input.leadSource,
      nextFollowUpAt: deriveNextFollowUpFromEvents(
        scheduledEvents,
        input.nextFollowUpAt || null
      ),
      convertedAt: input.crmStage === "converted" ? nowIso : null,
      designation: trimmedDesignation || null,
      address: trimmedAddress || null,
      scheduledEvents,
      activities: [
        {
          id: `act-${Date.now()}`,
          timestamp: nowIso,
          type: "created",
          summary: `Lead created manually (${input.leadSource}) in stage ${input.crmStage}`,
        },
        ...(scheduledEvents.length > 0
          ? [
              {
                id: `act-${Date.now() + 1}`,
                timestamp: nowIso,
                type: "meeting" as const,
                summary: `Scheduled ${scheduledEvents[0].type.replace("_", " ")}: ${scheduledEvents[0].title}`,
              },
            ]
          : []),
      ],
    };

    const supabase = getSupabaseAdmin();
    const { data: inserted, error: insErr } = await supabase
      .from("prospects")
      .upsert(
        {
          first_name: tempRow.first_name,
          last_name: tempRow.last_name,
          email: normalizedEmail,
          company_name: tempRow.company_name,
          website: tempRow.website,
          detected_tools: packDetectedTools(
            analyzed.tools,
            finalAnalysis,
            crmData
          ),
          pain_point: tempRow.pain_point,
          status: stageToProspectStatus(input.crmStage),
          humanized_subject: analyzed.subject,
          humanized_body: analyzed.body,
          created_at: nowIso,
          updated_at: nowIso,
        },
        { onConflict: "email" }
      )
      .select()
      .single();

    if (insErr || !inserted) {
      throw new Error(
        `Failed to save new lead: ${insErr?.message || "unknown"}`
      );
    }

    return NextResponse.json(
      {
        success: true,
        prospect: enrichProspect(inserted as ProspectRow),
      },
      { status: 201 }
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to create lead";
    console.error("POST /api/leads error:", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

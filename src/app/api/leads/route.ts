import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authorizeLeadRequest } from "@/lib/leads/auth";
import {
  computeCrmMetrics,
  CRM_STAGES,
  LEAD_TYPES,
  type CrmStage,
  type LeadCrmData,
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

const CreateLeadSchema = z.object({
  firstName: z.string().min(1, "First name is required").max(120),
  lastName: z.string().max(120).optional().default(""),
  email: z.string().email("Valid email is required"),
  companyName: z.string().max(180).optional().default(""),
  phone: z.string().max(40).optional().default(""),
  requirement: z.string().min(3, "Requirement summary is required").max(5000),
  dealValue: z.number().min(0).max(1000000000).optional().default(0),
  currency: z.enum(["INR", "USD"]).optional().default("INR"),
  crmStage: z.enum(CRM_STAGES).optional().default("new_lead"),
  leadType: z.enum(LEAD_TYPES).optional().default("inbound"),
  priority: z.enum(["high", "medium", "low", "spam"]).optional(),
  leadSource: z.string().max(80).optional().default("Manual Entry"),
  nextFollowUpAt: z.string().nullable().optional(),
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
    const normalizedEmail = input.email.toLowerCase().trim();

    const tempRow: ProspectRow = {
      id: "00000000-0000-0000-0000-000000000000",
      first_name: input.firstName.trim(),
      last_name: input.lastName.trim() || null,
      email: normalizedEmail,
      company_name: input.companyName.trim() || null,
      website: null,
      detected_tools: [],
      pain_point: input.requirement.trim(),
      status: stageToProspectStatus(input.crmStage),
      humanized_subject: null,
      humanized_body: null,
      sent_at: null,
      created_at: nowIso,
      updated_at: nowIso,
    };

    const analyzed = await analyzeAndDraftWithOptionalLLM(tempRow, {
      phone: input.phone.trim() || null,
      company: input.companyName.trim() || null,
      message: input.requirement.trim(),
      created_at: nowIso,
    });

    const finalAnalysis = {
      ...analyzed.analysis,
      priority: input.priority || analyzed.analysis.priority,
      isActionable: input.crmStage !== "spam",
      source: "manual",
      phone: input.phone.trim() || null,
    };

    const crmData: LeadCrmData = {
      crmStage: input.crmStage,
      leadType: input.leadType,
      dealValue: input.dealValue,
      currency: input.currency,
      owner: "Ganesh K",
      leadSource: input.leadSource,
      nextFollowUpAt: input.nextFollowUpAt || null,
      convertedAt: input.crmStage === "converted" ? nowIso : null,
      activities: [
        {
          id: `act-${Date.now()}`,
          timestamp: nowIso,
          type: "created",
          summary: `Lead created manually (${input.leadSource}) in stage ${input.crmStage}`,
        },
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

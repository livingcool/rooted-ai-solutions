import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authorizeLeadRequest } from "@/lib/leads/auth";
import {
  CRM_STAGE_META,
  CRM_STAGES,
  LEAD_TYPES,
  type CrmStage,
  type LeadCrmData,
} from "@/lib/leads/crm";
import {
  enrichProspect,
  getSupabaseAdmin,
  packDetectedTools,
  PROSPECT_STATUSES,
  ProspectRow,
  ProspectStatus,
} from "@/lib/leads/pipeline";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

const UpdateLeadSchema = z.object({
  status: z.enum(PROSPECT_STATUSES).optional(),
  priority: z.enum(["high", "medium", "low", "spam"]).optional(),
  humanized_subject: z.string().max(300).optional(),
  humanized_body: z.string().max(15000).optional(),
  correctionNotes: z.string().max(1000).optional(),
  requirementSummary: z.string().max(2000).optional(),
  crmStage: z.enum(CRM_STAGES).optional(),
  leadType: z.enum(LEAD_TYPES).optional(),
  dealValue: z.number().min(0).max(1000000000).optional(),
  currency: z.enum(["INR", "USD"]).optional(),
  owner: z.string().max(120).optional(),
  leadSource: z.string().max(80).optional(),
  nextFollowUpAt: z.string().nullable().optional(),
  activityNote: z.string().max(1000).optional(),
  activityType: z.enum(["note", "call", "stage_change"]).optional(),
});

function syncStatusFromCrmStage(
  stage: CrmStage,
  currentStatus: ProspectStatus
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
  if (stage === "new_lead" && currentStatus === "opt_out") return "drafted";
  return currentStatus;
}

export async function PATCH(
  request: NextRequest,
  context: { params: { id: string } }
) {
  try {
    const leadId = context.params.id;
    if (!z.string().uuid().safeParse(leadId).success) {
      return NextResponse.json({ error: "Invalid lead ID" }, { status: 400 });
    }

    const auth = await authorizeLeadRequest(request, leadId);
    if (!auth.authorized) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const rawBody: unknown = await request.json();
    const parsed = UpdateLeadSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    const { data: existing, error: fetchErr } = await supabase
      .from("prospects")
      .select("*")
      .eq("id", leadId)
      .single();

    if (fetchErr || !existing) {
      return NextResponse.json({ error: "Lead not found" }, { status: 404 });
    }

    const enriched = enrichProspect(existing as ProspectRow);
    const nowIso = new Date().toISOString();

    const nextAnalysis = {
      ...enriched.analysis,
      ...(parsed.data.correctionNotes !== undefined
        ? { correctionNotes: parsed.data.correctionNotes }
        : {}),
      ...(parsed.data.requirementSummary !== undefined
        ? { requirementSummary: parsed.data.requirementSummary }
        : {}),
      ...(parsed.data.priority !== undefined
        ? { priority: parsed.data.priority }
        : {}),
    };

    const nextCrm: LeadCrmData = {
      ...enriched.crm,
      ...(parsed.data.leadType !== undefined
        ? { leadType: parsed.data.leadType }
        : {}),
      ...(parsed.data.dealValue !== undefined
        ? { dealValue: parsed.data.dealValue }
        : {}),
      ...(parsed.data.currency !== undefined
        ? { currency: parsed.data.currency }
        : {}),
      ...(parsed.data.owner !== undefined ? { owner: parsed.data.owner } : {}),
      ...(parsed.data.leadSource !== undefined
        ? { leadSource: parsed.data.leadSource }
        : {}),
      ...(parsed.data.nextFollowUpAt !== undefined
        ? { nextFollowUpAt: parsed.data.nextFollowUpAt }
        : {}),
      activities: [...enriched.crm.activities],
    };

    let nextStatus: ProspectStatus | undefined = parsed.data.status;

    if (parsed.data.crmStage !== undefined) {
      const prevStage = enriched.crm.crmStage;
      const newStage = parsed.data.crmStage;
      nextCrm.crmStage = newStage;
      if (newStage === "converted" && !nextCrm.convertedAt) {
        nextCrm.convertedAt = nowIso;
      } else if (newStage !== "converted" && prevStage === "converted") {
        nextCrm.convertedAt = null;
      }
      if (prevStage !== newStage) {
        nextCrm.activities = [
          {
            id: `act-${Date.now()}`,
            timestamp: nowIso,
            type: "stage_change" as const,
            summary: `Stage changed: ${CRM_STAGE_META[prevStage].label} → ${CRM_STAGE_META[newStage].label}`,
          },
          ...nextCrm.activities,
        ].slice(0, 50);
      }
      if (nextStatus === undefined) {
        nextStatus = syncStatusFromCrmStage(newStage, enriched.status);
      }
      if (newStage === "spam") {
        nextAnalysis.isActionable = false;
        if (parsed.data.priority === undefined) nextAnalysis.priority = "spam";
      } else {
        nextAnalysis.isActionable = true;
        if (
          nextAnalysis.priority === "spam" &&
          parsed.data.priority === undefined
        ) {
          nextAnalysis.priority = "medium";
        }
      }
    } else if (parsed.data.status !== undefined) {
      if (parsed.data.status === "opt_out") {
        nextAnalysis.isActionable = false;
        nextCrm.crmStage = "spam";
        if (parsed.data.priority === undefined) nextAnalysis.priority = "spam";
      } else {
        nextAnalysis.isActionable = true;
        if (nextCrm.crmStage === "spam") {
          nextCrm.crmStage =
            parsed.data.status === "replied"
              ? "replied"
              : parsed.data.status === "sent"
              ? "contacted"
              : "new_lead";
        }
        if (
          nextAnalysis.priority === "spam" &&
          parsed.data.priority === undefined
        ) {
          nextAnalysis.priority = "medium";
        }
      }
    }

    if (parsed.data.activityNote && parsed.data.activityNote.trim()) {
      nextCrm.activities = [
        {
          id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          timestamp: nowIso,
          type: parsed.data.activityType || "note",
          summary: parsed.data.activityNote.trim(),
        },
        ...nextCrm.activities,
      ].slice(0, 50);
    }

    const updatePayload: Record<string, unknown> = {
      detected_tools: packDetectedTools(enriched.tools, nextAnalysis, nextCrm),
      updated_at: nowIso,
    };
    if (nextStatus !== undefined) {
      updatePayload.status = nextStatus;
    }
    if (parsed.data.humanized_subject !== undefined) {
      updatePayload.humanized_subject = parsed.data.humanized_subject;
    }
    if (parsed.data.humanized_body !== undefined) {
      updatePayload.humanized_body = parsed.data.humanized_body;
    }

    const { data: updated, error: updErr } = await supabase
      .from("prospects")
      .update(updatePayload)
      .eq("id", leadId)
      .select()
      .single();

    if (updErr || !updated) {
      throw new Error(`Failed to update lead: ${updErr?.message || "unknown"}`);
    }

    return NextResponse.json({
      success: true,
      prospect: enrichProspect(updated as ProspectRow),
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to update lead";
    console.error("PATCH /api/leads/[id] error:", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: { id: string } }
) {
  try {
    const leadId = context.params.id;
    if (!z.string().uuid().safeParse(leadId).success) {
      return NextResponse.json({ error: "Invalid lead ID" }, { status: 400 });
    }

    const auth = await authorizeLeadRequest(request, leadId);
    if (!auth.authorized) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const supabase = getSupabaseAdmin();
    const { error: delErr } = await supabase
      .from("prospects")
      .delete()
      .eq("id", leadId);

    if (delErr) {
      throw new Error(`Failed to delete lead: ${delErr.message}`);
    }

    return NextResponse.json({ success: true, deletedId: leadId });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to delete lead";
    console.error("DELETE /api/leads/[id] error:", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

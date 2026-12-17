import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authorizeLeadRequest } from "@/lib/leads/auth";
import {
  CRM_STAGE_META,
  CRM_STAGES,
  LEAD_TYPE_META,
  LEAD_TYPES,
  type CrmStage,
} from "@/lib/leads/crm";
import {
  enrichProspect,
  getSupabaseAdmin,
  packDetectedTools,
  ProspectRow,
  ProspectStatus,
} from "@/lib/leads/pipeline";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

const BulkActionSchema = z.object({
  leadIds: z.array(z.string().uuid()).min(1).max(100),
  operation: z.enum(["mark_spam", "set_stage", "set_lead_type", "delete"]),
  crmStage: z.enum(CRM_STAGES).optional(),
  leadType: z.enum(LEAD_TYPES).optional(),
});

function stageToStatus(stage: CrmStage): ProspectStatus {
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

export async function POST(request: NextRequest) {
  try {
    const auth = await authorizeLeadRequest(request);
    if (!auth.authorized) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const rawBody: unknown = await request.json();
    const parsed = BulkActionSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { leadIds, operation } = parsed.data;
    const supabase = getSupabaseAdmin();

    if (operation === "delete") {
      const { error: delErr } = await supabase
        .from("prospects")
        .delete()
        .in("id", leadIds);
      if (delErr) {
        throw new Error(`Bulk delete failed: ${delErr.message}`);
      }
      return NextResponse.json({
        success: true,
        operation,
        affectedCount: leadIds.length,
      });
    }

    if (operation === "set_lead_type") {
      const nextLeadType = parsed.data.leadType || "inbound";
      const { data: rows, error: fetchErr } = await supabase
        .from("prospects")
        .select("*")
        .in("id", leadIds);
      if (fetchErr) {
        throw new Error(`Bulk fetch failed: ${fetchErr.message}`);
      }
      const nowIso = new Date().toISOString();
      const updatedProspects = [];
      for (const row of (rows || []) as ProspectRow[]) {
        const enriched = enrichProspect(row);
        const nextCrm = {
          ...enriched.crm,
          leadType: nextLeadType,
          activities: [
            {
              id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              timestamp: nowIso,
              type: "note" as const,
              summary: `Lead type set to ${LEAD_TYPE_META[nextLeadType].label}`,
            },
            ...enriched.crm.activities,
          ].slice(0, 50),
        };
        const { data: upd, error: updErr } = await supabase
          .from("prospects")
          .update({
            detected_tools: packDetectedTools(
              enriched.tools,
              enriched.analysis,
              nextCrm
            ),
            updated_at: nowIso,
          })
          .eq("id", row.id)
          .select()
          .single();
        if (!updErr && upd) {
          updatedProspects.push(enrichProspect(upd as ProspectRow));
        }
      }
      return NextResponse.json({
        success: true,
        operation,
        affectedCount: updatedProspects.length,
        prospects: updatedProspects,
      });
    }

    const targetStage: CrmStage =
      operation === "mark_spam"
        ? "spam"
        : parsed.data.crmStage || "new_lead";

    const { data: rows, error: fetchErr } = await supabase
      .from("prospects")
      .select("*")
      .in("id", leadIds);

    if (fetchErr) {
      throw new Error(`Bulk fetch failed: ${fetchErr.message}`);
    }

    const nowIso = new Date().toISOString();
    const updatedProspects = [];

    for (const row of (rows || []) as ProspectRow[]) {
      const enriched = enrichProspect(row);
      const nextAnalysis = {
        ...enriched.analysis,
        isActionable: targetStage !== "spam",
        priority:
          targetStage === "spam"
            ? ("spam" as const)
            : enriched.analysis.priority === "spam"
            ? ("medium" as const)
            : enriched.analysis.priority,
      };
      const nextCrm = {
        ...enriched.crm,
        crmStage: targetStage,
        convertedAt:
          targetStage === "converted"
            ? enriched.crm.convertedAt || nowIso
            : enriched.crm.convertedAt,
        activities: [
          {
            id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            timestamp: nowIso,
            type: "stage_change" as const,
            summary: `Bulk update → ${CRM_STAGE_META[targetStage].label}`,
          },
          ...enriched.crm.activities,
        ].slice(0, 50),
      };

      const { data: upd, error: updErr } = await supabase
        .from("prospects")
        .update({
          status: stageToStatus(targetStage),
          detected_tools: packDetectedTools(
            enriched.tools,
            nextAnalysis,
            nextCrm
          ),
          updated_at: nowIso,
        })
        .eq("id", row.id)
        .select()
        .single();

      if (!updErr && upd) {
        updatedProspects.push(enrichProspect(upd as ProspectRow));
      }
    }

    return NextResponse.json({
      success: true,
      operation,
      affectedCount: updatedProspects.length,
      prospects: updatedProspects,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Bulk operation failed";
    console.error("POST /api/leads/bulk error:", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

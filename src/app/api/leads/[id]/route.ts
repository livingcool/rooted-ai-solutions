import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authorizeLeadRequest } from "@/lib/leads/auth";
import {
  enrichProspect,
  getSupabaseAdmin,
  packDetectedTools,
  PROSPECT_STATUSES,
  ProspectRow,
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
});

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

    if (parsed.data.status === "opt_out") {
      nextAnalysis.isActionable = false;
      if (parsed.data.priority === undefined) {
        nextAnalysis.priority = "spam";
      }
    } else if (
      parsed.data.status === "drafted" ||
      parsed.data.status === "pending" ||
      parsed.data.status === "queued" ||
      parsed.data.status === "sent" ||
      parsed.data.status === "replied"
    ) {
      nextAnalysis.isActionable = true;
      if (nextAnalysis.priority === "spam" && parsed.data.priority === undefined) {
        nextAnalysis.priority = "medium";
      }
    }

    const updatePayload: Record<string, unknown> = {
      detected_tools: packDetectedTools(enriched.tools, nextAnalysis),
      updated_at: new Date().toISOString(),
    };
    if (parsed.data.status !== undefined) {
      updatePayload.status = parsed.data.status;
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

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authorizeLeadRequest } from "@/lib/leads/auth";
import { getSupabaseAdmin } from "@/lib/leads/pipeline";
import {
  LeadAutomationFlowInputSchema,
  type LeadAutomationFlowRow,
} from "@/lib/leads/flows/types";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

const PatchFlowSchema = LeadAutomationFlowInputSchema.partial();

export async function PATCH(
  request: NextRequest,
  context: { params: { id: string } }
) {
  try {
    const flowId = context.params.id;
    if (!z.string().uuid().safeParse(flowId).success) {
      return NextResponse.json({ error: "Invalid flow ID" }, { status: 400 });
    }

    const auth = await authorizeLeadRequest(request);
    if (!auth.authorized) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const rawBody: unknown = await request.json();
    const parsed = PatchFlowSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("lead_automation_flows")
      .update(parsed.data)
      .eq("id", flowId)
      .select("*")
      .single();

    if (error || !data) {
      throw new Error(
        `Failed to update flow (${flowId}): ${error?.message || "not found"}`
      );
    }

    return NextResponse.json({
      success: true,
      flow: data as LeadAutomationFlowRow,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to update automation flow";
    console.error("PATCH /api/leads/flows/[id] error:", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: { id: string } }
) {
  try {
    const flowId = context.params.id;
    if (!z.string().uuid().safeParse(flowId).success) {
      return NextResponse.json({ error: "Invalid flow ID" }, { status: 400 });
    }

    const auth = await authorizeLeadRequest(request);
    if (!auth.authorized) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const supabase = getSupabaseAdmin();
    const { error } = await supabase
      .from("lead_automation_flows")
      .delete()
      .eq("id", flowId);

    if (error) {
      throw new Error(`Failed to delete flow (${flowId}): ${error.message}`);
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to delete automation flow";
    console.error("DELETE /api/leads/flows/[id] error:", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

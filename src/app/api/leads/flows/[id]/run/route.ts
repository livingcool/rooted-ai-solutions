import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authorizeLeadRequest } from "@/lib/leads/auth";
import { getSupabaseAdmin } from "@/lib/leads/pipeline";
import { executeAutomationFlow } from "@/lib/leads/flows/runner";
import type { LeadAutomationFlowRow } from "@/lib/leads/flows/types";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
export const revalidate = 0;
export const fetchCache = "force-no-store";

const RunFlowSchema = z
  .object({
    dryRun: z.boolean().optional().default(false),
  })
  .optional()
  .default({ dryRun: false });

export async function POST(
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

    let rawBody: unknown = {};
    try {
      rawBody = await request.json();
    } catch {
      rawBody = {};
    }

    const parsed = RunFlowSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    const { data: flow, error: flowErr } = await supabase
      .from("lead_automation_flows")
      .select("*")
      .eq("id", flowId)
      .single();

    if (flowErr || !flow) {
      return NextResponse.json(
        { error: `Automation flow not found (${flowId})` },
        { status: 404 }
      );
    }

    const run = await executeAutomationFlow(
      supabase,
      flow as LeadAutomationFlowRow,
      {
        dryRun: parsed.data.dryRun,
        triggerSource: parsed.data.dryRun ? "manual_dry_run" : "manual",
      }
    );

    return NextResponse.json({
      success: true,
      run,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to run automation flow";
    console.error("POST /api/leads/flows/[id]/run error:", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

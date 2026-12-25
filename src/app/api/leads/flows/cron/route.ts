import { NextRequest, NextResponse } from "next/server";
import { authorizeLeadRequest } from "@/lib/leads/auth";
import { getSupabaseAdmin } from "@/lib/leads/pipeline";
import { executeAutomationFlow } from "@/lib/leads/flows/runner";
import {
  shouldRunFlowNow,
  type LeadAutomationFlowRow,
} from "@/lib/leads/flows/types";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
export const revalidate = 0;
export const fetchCache = "force-no-store";

async function handleCronRun(request: NextRequest) {
  try {
    const cronSecret = process.env.CRON_SECRET?.trim();
    const authHeader = request.headers.get("authorization");
    const isCronAuthorized =
      Boolean(cronSecret) && authHeader === `Bearer ${cronSecret}`;

    if (!isCronAuthorized) {
      const adminAuth = await authorizeLeadRequest(request);
      if (!adminAuth.authorized) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
    }

    const forceRun = request.nextUrl.searchParams.get("force") === "1";

    const supabase = getSupabaseAdmin();
    const { data: activeFlows, error } = await supabase
      .from("lead_automation_flows")
      .select("*")
      .eq("is_active", true)
      .eq("trigger_type", "schedule")
      .order("last_run_at", { ascending: true, nullsFirst: true });

    if (error) {
      throw new Error(`Failed to fetch scheduled flows: ${error.message}`);
    }

    const flows = (activeFlows || []) as LeadAutomationFlowRow[];
    const results: Array<Record<string, unknown>> = [];
    const skipped: Array<{ flowId: string; flowName: string; reason: string }> = [];

    for (const flow of flows) {
      const scheduleCheck = shouldRunFlowNow(flow);
      if (!forceRun && !scheduleCheck.shouldRun) {
        skipped.push({
          flowId: flow.id,
          flowName: flow.name,
          reason: scheduleCheck.reason,
        });
        continue;
      }

      if (results.length >= 3) break;

      const run = await executeAutomationFlow(supabase, flow, {
        dryRun: false,
        triggerSource: "cron",
      });
      results.push({
        flowId: flow.id,
        flowName: flow.name,
        runId: run.id,
        status: run.status,
        reason: scheduleCheck.reason,
        metrics: run.summary_metrics_json,
      });
    }

    return NextResponse.json({
      success: true,
      executedFlowsCount: results.length,
      skippedCount: skipped.length,
      results,
      skipped,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed executing scheduled flows";
    console.error("/api/leads/flows/cron error:", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  return handleCronRun(request);
}

export async function POST(request: NextRequest) {
  return handleCronRun(request);
}

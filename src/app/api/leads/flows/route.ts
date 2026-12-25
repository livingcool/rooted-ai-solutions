import { NextRequest, NextResponse } from "next/server";
import { authorizeLeadRequest } from "@/lib/leads/auth";
import { getSupabaseAdmin } from "@/lib/leads/pipeline";
import {
  DEFAULT_SOUTH_INDIA_INSPECT_FLOW,
  FLOW_FUNCTION_CATALOG,
  LeadAutomationFlowInputSchema,
  type LeadAutomationFlowRow,
  type LeadAutomationRunRow,
} from "@/lib/leads/flows/types";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

function isMissingFlowTableError(errMsg: string): boolean {
  return (
    errMsg.includes("lead_automation_flows") &&
    (errMsg.includes("does not exist") ||
      errMsg.includes("schema cache") ||
      errMsg.includes("Could not find the table"))
  );
}

export async function GET(request: NextRequest) {
  try {
    const auth = await authorizeLeadRequest(request);
    if (!auth.authorized) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const supabase = getSupabaseAdmin();
    const { data: flows, error: flowsErr } = await supabase
      .from("lead_automation_flows")
      .select("*")
      .order("created_at", { ascending: false });

    if (flowsErr) {
      if (isMissingFlowTableError(flowsErr.message)) {
        return NextResponse.json({
          setupRequired: true,
          migrationFile:
            "supabase/migrations/20261225000000_create_lead_automation_flows.sql",
          flows: [],
          runs: [],
          catalog: FLOW_FUNCTION_CATALOG,
          defaultTemplate: DEFAULT_SOUTH_INDIA_INSPECT_FLOW,
        });
      }
      throw new Error(`Failed to fetch automation flows: ${flowsErr.message}`);
    }

    let flowList = (flows || []) as LeadAutomationFlowRow[];

    // Seed the default South India Rooted Inspect Outbound flow on first load
    if (flowList.length === 0) {
      const { data: seeded, error: seedErr } = await supabase
        .from("lead_automation_flows")
        .insert([DEFAULT_SOUTH_INDIA_INSPECT_FLOW])
        .select("*")
        .single();
      if (seedErr) {
        console.warn("Could not auto-seed default flow:", seedErr.message);
      } else if (seeded) {
        flowList = [seeded as LeadAutomationFlowRow];
      }
    }

    const { data: runs, error: runsErr } = await supabase
      .from("lead_automation_runs")
      .select("*")
      .order("started_at", { ascending: false })
      .limit(25);

    if (runsErr) {
      throw new Error(`Failed to fetch flow runs: ${runsErr.message}`);
    }

    return NextResponse.json({
      setupRequired: false,
      flows: flowList,
      runs: (runs || []) as LeadAutomationRunRow[],
      catalog: FLOW_FUNCTION_CATALOG,
      defaultTemplate: DEFAULT_SOUTH_INDIA_INSPECT_FLOW,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to load automation flows";
    console.error("GET /api/leads/flows error:", message);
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
    const parsed = LeadAutomationFlowInputSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("lead_automation_flows")
      .insert([parsed.data])
      .select("*")
      .single();

    if (error) {
      throw new Error(`Failed to create automation flow: ${error.message}`);
    }

    return NextResponse.json(
      {
        success: true,
        flow: data as LeadAutomationFlowRow,
      },
      { status: 201 }
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to create automation flow";
    console.error("POST /api/leads/flows error:", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

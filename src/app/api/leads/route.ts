import { NextRequest, NextResponse } from "next/server";
import { authorizeLeadRequest } from "@/lib/leads/auth";
import {
  enrichProspect,
  getSupabaseAdmin,
  OutreachLogRow,
  ProspectRow,
} from "@/lib/leads/pipeline";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const auth = await authorizeLeadRequest(request);
    if (!auth.authorized) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const supabase = getSupabaseAdmin();
    const { data: prospectsData, error: pErr } = await supabase
      .from("prospects")
      .select("*")
      .order("created_at", { ascending: false });

    if (pErr) {
      throw new Error(`Failed to fetch prospects: ${pErr.message}`);
    }

    const { data: logsData, error: lErr } = await supabase
      .from("outreach_logs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100);

    if (lErr) {
      throw new Error(`Failed to fetch outreach logs: ${lErr.message}`);
    }

    const prospects = ((prospectsData || []) as ProspectRow[]).map(
      enrichProspect
    );
    const logs = (logsData || []) as OutreachLogRow[];

    const counts = {
      total: prospects.length,
      pending: prospects.filter((p) => p.status === "pending").length,
      drafted: prospects.filter((p) => p.status === "drafted").length,
      queued: prospects.filter((p) => p.status === "queued").length,
      sent: prospects.filter((p) => p.status === "sent").length,
      replied: prospects.filter((p) => p.status === "replied").length,
      optOut: prospects.filter((p) => p.status === "opt_out").length,
      highPriority: prospects.filter(
        (p) => p.analysis.priority === "high" && p.status !== "opt_out"
      ).length,
    };

    return NextResponse.json({ prospects, logs, counts });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to load lead pipeline";
    console.error("GET /api/leads error:", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

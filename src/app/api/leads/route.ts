import { NextRequest, NextResponse } from "next/server";
import { authorizeLeadRequest } from "@/lib/leads/auth";
import {
  enrichProspect,
  getSupabaseAdmin,
  OutreachLogRow,
  ProspectRow,
} from "@/lib/leads/pipeline";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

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

    const counts = {
      total: prospects.length,
      pending: prospects.filter((p) => p.status === "pending").length,
      drafted: prospects.filter((p) => p.status === "drafted").length,
      queued: prospects.filter((p) => p.status === "queued").length,
      sent: prospects.filter((p) => p.status === "sent").length,
      replied: prospects.filter((p) => p.status === "replied").length,
      optOut: prospects.filter((p) => p.status === "opt_out").length,
      highPriority: prospects.filter(
        (p) =>
          p.analysis.priority === "high" &&
          p.analysis.isActionable &&
          p.status !== "opt_out"
      ).length,
    };

    return NextResponse.json(
      { prospects, logs, counts },
      {
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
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

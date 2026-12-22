import { NextRequest, NextResponse } from "next/server";
import { authorizeLeadRequest } from "@/lib/leads/auth";
import {
  generateMissionReport,
  MissionReportRequestSchema,
} from "@/lib/hiring/mission-report";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

export async function POST(request: NextRequest) {
  try {
    const auth = await authorizeLeadRequest(request);
    if (!auth.authorized) {
      return NextResponse.json(
        { error: "Unauthorized. Please sign in again." },
        { status: 401 }
      );
    }

    let rawBody: unknown = {};
    try {
      rawBody = await request.json();
    } catch {
      rawBody = {};
    }

    const parsed = MissionReportRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Validation failed",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const report = await generateMissionReport(parsed.data.jobId);
    return NextResponse.json({ success: true, report });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to generate mission report.";
    console.error("POST /api/admin/hiring/mission-report error:", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

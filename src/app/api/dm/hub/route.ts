import { NextResponse } from "next/server";
import { resolveOptionalUserId } from "@/lib/supabase/server";
import {
  buildAnalyticsSummary,
  buildCaseletSummaries,
  fetchLatestAttemptsMap,
  fetchOrBackfillDmProfile,
  getCachedDmCatalog,
} from "@/lib/dm/server-queries";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const userId = await resolveOptionalUserId(request);
    if (!userId) {
      return NextResponse.json(
        { error: "Authentication required" },
        { status: 401 }
      );
    }

    const [profile, catalog, latestAttempts] = await Promise.all([
      fetchOrBackfillDmProfile(userId),
      getCachedDmCatalog(),
      fetchLatestAttemptsMap(userId, null),
    ]);

    if (!profile) {
      return NextResponse.json(
        { error: "User account not found" },
        { status: 404 }
      );
    }

    const analytics = buildAnalyticsSummary(
      catalog.caselets,
      catalog.questions,
      latestAttempts
    );
    const caselets = buildCaseletSummaries(
      catalog.caselets,
      catalog.questions,
      latestAttempts
    );

    return NextResponse.json({
      profile,
      caselets,
      analytics,
    });
  } catch (err) {
    console.error("GET /api/dm/hub error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Internal server error" },
      { status: 500 }
    );
  }
}

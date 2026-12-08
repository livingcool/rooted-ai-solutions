import { NextResponse } from "next/server";
import { z } from "zod";
import { resolveOptionalUserId } from "@/lib/supabase/server";
import {
  buildAnalyticsSummary,
  fetchLatestAttemptsMap,
  getCachedDmCatalog,
} from "@/lib/dm/server-queries";

export const dynamic = "force-dynamic";

const QuerySchema = z.object({
  guestId: z.string().min(4).max(128).optional(),
});

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const parsed = QuerySchema.safeParse({
      guestId: url.searchParams.get("guestId") || undefined,
    });

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid query parameters", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const userId = await resolveOptionalUserId(request);

    const [catalog, latestAttempts] = await Promise.all([
      getCachedDmCatalog(),
      fetchLatestAttemptsMap(userId, parsed.data.guestId ?? null),
    ]);

    const analytics = buildAnalyticsSummary(
      catalog.caselets,
      catalog.questions,
      latestAttempts
    );

    return NextResponse.json(analytics);
  } catch (err) {
    console.error("GET /api/dm/analytics error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Internal server error" },
      { status: 500 }
    );
  }
}

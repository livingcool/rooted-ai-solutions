import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin, resolveOptionalUserId } from "@/lib/supabase/server";
import {
  buildAnalyticsSummary,
  fetchLatestAttemptsMap,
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
    const supabase = getSupabaseAdmin();

    const [caseletsRes, questionsRes, latestAttempts] = await Promise.all([
      supabase.from("dm_caselets").select("caselet_id, year"),
      supabase.from("dm_questions").select("id, caselet_id, question_type"),
      fetchLatestAttemptsMap(userId, parsed.data.guestId ?? null),
    ]);

    if (caseletsRes.error) {
      throw new Error(`Failed to fetch dm_caselets: ${caseletsRes.error.message}`);
    }
    if (questionsRes.error) {
      throw new Error(`Failed to fetch dm_questions: ${questionsRes.error.message}`);
    }

    const analytics = buildAnalyticsSummary(
      (caseletsRes.data ?? []) as Array<{ caselet_id: string; year: number }>,
      (questionsRes.data ?? []) as Array<{
        id: string;
        caselet_id: string;
        question_type: string;
      }>,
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

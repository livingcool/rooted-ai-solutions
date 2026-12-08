import { NextResponse } from "next/server";
import { z } from "zod";
import { resolveOptionalUserId } from "@/lib/supabase/server";
import {
  buildAnalyticsSummary,
  buildCaseletSummaries,
  fetchLatestAttemptsMap,
  getCachedDmCatalog,
} from "@/lib/dm/server-queries";
import { DM_QUESTION_TYPES } from "@/types/decision-making";

export const dynamic = "force-dynamic";

const QuerySchema = z.object({
  year: z.coerce.number().int().min(2018).max(2030).optional(),
  questionType: z.enum(DM_QUESTION_TYPES).optional(),
  status: z.enum(["all", "unattempted", "completed", "needs_review"]).optional(),
  contentLabel: z.string().min(1).max(64).optional(),
  guestId: z.string().min(4).max(128).optional(),
});

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const parsed = QuerySchema.safeParse({
      year: url.searchParams.get("year") || undefined,
      questionType: url.searchParams.get("questionType") || undefined,
      status: url.searchParams.get("status") || undefined,
      contentLabel: url.searchParams.get("contentLabel") || undefined,
      guestId: url.searchParams.get("guestId") || undefined,
    });

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid filter parameters", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { year, questionType, status, contentLabel, guestId } = parsed.data;
    const userId = await resolveOptionalUserId(request);

    const [catalog, latestAttempts] = await Promise.all([
      getCachedDmCatalog(),
      fetchLatestAttemptsMap(userId, guestId ?? null),
    ]);

    const analytics = buildAnalyticsSummary(
      catalog.caselets,
      catalog.questions,
      latestAttempts
    );
    let summaries = buildCaseletSummaries(
      catalog.caselets,
      catalog.questions,
      latestAttempts
    );

    if (year !== undefined) {
      summaries = summaries.filter((c) => c.year === year);
    }
    if (questionType !== undefined) {
      summaries = summaries.filter((c) => c.questionTypes.includes(questionType));
    }
    if (status !== undefined && status !== "all") {
      summaries = summaries.filter((c) => c.status === status);
    }
    if (contentLabel !== undefined) {
      summaries = summaries.filter((c) => c.contentLabel === contentLabel);
    }

    return NextResponse.json({
      caselets: summaries,
      summary: {
        totalQuestions: analytics.totalQuestions,
        totalCaselets: analytics.totalCaselets,
        attemptedQuestions: analytics.attemptedQuestions,
        correctQuestions: analytics.correctQuestions,
        accuracyPercent: analytics.accuracyPercent,
      },
      byQuestionType: analytics.byQuestionType,
    });
  } catch (err) {
    console.error("GET /api/dm/caselets error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Internal server error" },
      { status: 500 }
    );
  }
}

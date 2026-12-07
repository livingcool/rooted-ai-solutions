import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin, resolveOptionalUserId } from "@/lib/supabase/server";
import {
  buildAnalyticsSummary,
  buildCaseletSummaries,
  fetchLatestAttemptsMap,
  type DbCaseletRow,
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
    const supabase = getSupabaseAdmin();

    const [caseletsRes, questionsRes, latestAttempts] = await Promise.all([
      supabase
        .from("dm_caselets")
        .select("id, caselet_id, year, content_label, context_of_the_situation, structured_data, created_at"),
      supabase
        .from("dm_questions")
        .select("id, caselet_id, question_number, question_type"),
      fetchLatestAttemptsMap(userId, guestId ?? null),
    ]);

    if (caseletsRes.error) {
      throw new Error(`Failed to fetch dm_caselets: ${caseletsRes.error.message}`);
    }
    if (questionsRes.error) {
      throw new Error(`Failed to fetch dm_questions: ${questionsRes.error.message}`);
    }

    const allCaselets = (caseletsRes.data ?? []) as DbCaseletRow[];
    const allQuestions = (questionsRes.data ?? []) as Array<{
      id: string;
      caselet_id: string;
      question_number: number;
      question_type: string;
    }>;

    const analytics = buildAnalyticsSummary(allCaselets, allQuestions, latestAttempts);
    let summaries = buildCaseletSummaries(allCaselets, allQuestions, latestAttempts);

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

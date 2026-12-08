import { NextResponse } from "next/server";
import { z } from "zod";
import { resolveOptionalUserId } from "@/lib/supabase/server";
import {
  fetchLatestAttemptsMap,
  fetchOrBackfillDmProfile,
  getCachedCaseletWithQuestions,
  getCachedDmCatalog,
  mapGradedQuestion,
  normalizeStatements,
} from "@/lib/dm/server-queries";
import type {
  DmCaseletDetail,
  DmQuestionPublic,
  DmQuestionType,
  DmSubmissionResult,
} from "@/types/decision-making";

export const dynamic = "force-dynamic";

const ParamsSchema = z.object({
  caseletId: z
    .string()
    .regex(/^[A-Z0-9]+_(?:\d{4}_)?DM_C\d+$/i, "Invalid caseletId format"),
});

const QuerySchema = z.object({
  guestId: z.string().min(4).max(128).optional(),
  mockYear: z.coerce.number().int().min(2018).max(2030).optional(),
  includeProfile: z.enum(["0", "1"]).optional(),
});

export async function GET(
  request: Request,
  context: { params: { caseletId: string } }
) {
  try {
    const parsedParams = ParamsSchema.safeParse(context.params);
    if (!parsedParams.success) {
      return NextResponse.json(
        { error: "Invalid caseletId", details: parsedParams.error.flatten() },
        { status: 400 }
      );
    }

    const url = new URL(request.url);
    const parsedQuery = QuerySchema.safeParse({
      guestId: url.searchParams.get("guestId") || undefined,
      mockYear: url.searchParams.get("mockYear") || undefined,
      includeProfile: url.searchParams.get("includeProfile") || undefined,
    });
    if (!parsedQuery.success) {
      return NextResponse.json(
        { error: "Invalid query parameters", details: parsedQuery.error.flatten() },
        { status: 400 }
      );
    }

    const { caseletId } = parsedParams.data;
    const { guestId, mockYear, includeProfile } = parsedQuery.data;
    const userId = await resolveOptionalUserId(request);

    const [caseletBundle, catalog, latestAttempts, profile] = await Promise.all([
      getCachedCaseletWithQuestions(caseletId),
      getCachedDmCatalog(),
      fetchLatestAttemptsMap(userId, guestId ?? null, caseletId),
      includeProfile === "1" && userId
        ? fetchOrBackfillDmProfile(userId)
        : Promise.resolve(null),
    ]);

    if (!caseletBundle) {
      return NextResponse.json({ error: "Caselet not found" }, { status: 404 });
    }

    const { caselet, questions: rawQuestions } = caseletBundle;

    // Strict exam integrity: strip given_answer, answer_source, valid_reason from active questions
    const publicQuestions: DmQuestionPublic[] = rawQuestions.map((q) => ({
      id: q.id,
      caseletId: q.caselet_id,
      questionNumber: q.question_number,
      questionType: q.question_type as DmQuestionType,
      question: q.question,
      statements: normalizeStatements(q.statements),
      options: q.options,
      contentLabel: q.content_label ?? null,
    }));

    // Determine prev/next caselet IDs from pre-sorted cached navOrder (scoped to mockYear if in Full Year Mock mode)
    const navPool =
      mockYear !== undefined
        ? catalog.navOrder.filter((c) => c.year === mockYear)
        : catalog.navOrder;
    const currentIndex = navPool.findIndex((c) => c.caselet_id === caselet.caselet_id);
    const prevCaseletId =
      currentIndex > 0 ? navPool[currentIndex - 1].caselet_id : null;
    const nextCaseletId =
      currentIndex >= 0 && currentIndex < navPool.length - 1
        ? navPool[currentIndex + 1].caselet_id
        : null;

    // Only include existingDebrief if ALL questions in this caselet have already been attempted
    let existingDebrief: DmSubmissionResult | null = null;
    const hasAttemptedAll =
      rawQuestions.length > 0 && rawQuestions.every((q) => latestAttempts.has(q.id));

    if (hasAttemptedAll) {
      let score = 0;
      let totalTimeSeconds = 0;
      let latestTimestamp = "";

      const breakdown = rawQuestions.map((q) => {
        const attempt = latestAttempts.get(q.id)!;
        if (attempt.is_correct) score += 1;
        totalTimeSeconds += attempt.time_spent_seconds;
        if (attempt.attempted_at > latestTimestamp) {
          latestTimestamp = attempt.attempted_at;
        }
        return mapGradedQuestion(
          q,
          attempt.selected_option,
          attempt.is_correct,
          attempt.time_spent_seconds
        );
      });

      existingDebrief = {
        caseletId: caselet.caselet_id,
        score,
        total: rawQuestions.length,
        accuracyPercent: Math.round((score / rawQuestions.length) * 100),
        totalTimeSeconds,
        submittedAt: latestTimestamp || new Date().toISOString(),
        breakdown,
      };
    }

    const response: DmCaseletDetail & { profile?: typeof profile } = {
      id: caselet.id,
      caseletId: caselet.caselet_id,
      year: caselet.year,
      contentLabel: caselet.content_label ?? null,
      contextOfTheSituation: caselet.context_of_the_situation,
      structuredData: caselet.structured_data ?? null,
      questions: publicQuestions,
      prevCaseletId,
      nextCaseletId,
      existingDebrief,
      ...(profile ? { profile } : {}),
    };

    return NextResponse.json(response);
  } catch (err) {
    console.error("GET /api/dm/caselets/[caseletId] error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Internal server error" },
      { status: 500 }
    );
  }
}

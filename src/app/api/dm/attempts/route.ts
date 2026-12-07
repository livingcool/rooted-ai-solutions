import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin, resolveOptionalUserId } from "@/lib/supabase/server";
import {
  mapGradedQuestion,
  type DbQuestionRow,
} from "@/lib/dm/server-queries";
import type { DmSubmissionResult } from "@/types/decision-making";

export const dynamic = "force-dynamic";

const SubmitAttemptsSchema = z.object({
  caseletId: z
    .string()
    .regex(/^[A-Z0-9]+_(?:\d{4}_)?DM_C\d+$/i, "Invalid caseletId format"),
  guestId: z.string().min(4).max(128).optional(),
  answers: z
    .array(
      z.object({
        questionId: z.string().uuid("Invalid questionId UUID"),
        selectedOption: z.enum(["A", "B", "C", "D", "E"]),
        timeSpentSeconds: z.number().int().min(0).max(86400).default(0),
      })
    )
    .min(1, "At least one answer is required"),
});

export async function POST(request: Request) {
  try {
    const rawBody: unknown = await request.json();
    const parsed = SubmitAttemptsSchema.safeParse(rawBody);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid submission payload", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { caseletId, guestId, answers } = parsed.data;
    const userId = await resolveOptionalUserId(request);
    const supabase = getSupabaseAdmin();

    const { data: qData, error: qError } = await supabase
      .from("dm_questions")
      .select(
        "id, caselet_id, question_number, question_type, question, statements, options, given_answer, answer_source, valid_reason, data_quality_notes, content_label"
      )
      .eq("caselet_id", caseletId)
      .order("question_number", { ascending: true });

    if (qError) {
      throw new Error(`Failed to load questions for grading: ${qError.message}`);
    }

    const questions = (qData ?? []) as DbQuestionRow[];
    if (questions.length === 0) {
      return NextResponse.json(
        { error: `No questions found for caselet ${caseletId}` },
        { status: 404 }
      );
    }

    const questionById = new Map(questions.map((q) => [q.id, q]));
    const submittedByQId = new Map(answers.map((a) => [a.questionId, a]));

    // Validate submitted options exist and are non-null on each question
    const rowsToInsert: Array<{
      user_id: string | null;
      guest_id: string | null;
      caselet_id: string;
      question_id: string;
      selected_option: string;
      is_correct: boolean;
      time_spent_seconds: number;
    }> = [];

    for (const ans of answers) {
      const q = questionById.get(ans.questionId);
      if (!q) {
        return NextResponse.json(
          { error: `Question ${ans.questionId} does not belong to ${caseletId}` },
          { status: 400 }
        );
      }
      const optValue = q.options[ans.selectedOption];
      if (optValue === null || optValue === undefined) {
        return NextResponse.json(
          {
            error: `Option ${ans.selectedOption} is not available for question #${q.question_number}`,
          },
          { status: 400 }
        );
      }

      const isCorrect = ans.selectedOption === q.given_answer;
      rowsToInsert.push({
        user_id: userId,
        guest_id: userId ? null : guestId ?? null,
        caselet_id: caseletId,
        question_id: q.id,
        selected_option: ans.selectedOption,
        is_correct: isCorrect,
        time_spent_seconds: ans.timeSpentSeconds,
      });
    }

    const { error: insertErr } = await supabase
      .from("dm_user_attempts")
      .insert(rowsToInsert);

    if (insertErr) {
      throw new Error(`Failed to persist user attempts: ${insertErr.message}`);
    }

    let score = 0;
    let totalTimeSeconds = 0;
    const breakdown = questions.map((q) => {
      const submitted = submittedByQId.get(q.id);
      if (!submitted) {
        return mapGradedQuestion(q, null, false, 0);
      }
      const isCorrect = submitted.selectedOption === q.given_answer;
      if (isCorrect) score += 1;
      totalTimeSeconds += submitted.timeSpentSeconds;
      return mapGradedQuestion(
        q,
        submitted.selectedOption,
        isCorrect,
        submitted.timeSpentSeconds
      );
    });

    const total = submittedByQId.size;
    const result: DmSubmissionResult = {
      caseletId,
      score,
      total,
      accuracyPercent: total > 0 ? Math.round((score / total) * 100) : 0,
      totalTimeSeconds,
      submittedAt: new Date().toISOString(),
      breakdown,
    };

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    console.error("POST /api/dm/attempts error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Internal server error" },
      { status: 500 }
    );
  }
}

import {
  DM_QUESTION_TYPES,
  type AnswerSource,
  type CaseletCompletionStatus,
  type DmAnalyticsSummary,
  type DmCaseletSummary,
  type DmQuestionGraded,
  type DmQuestionType,
  type DmStructuredData,
  type DmTypeAccuracy,
  type DmYearAccuracy,
  type OptionKey,
  type QuestionOptions,
} from "@/types/decision-making";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export interface DbCaseletRow {
  id: string;
  caselet_id: string;
  year: number;
  content_label?: string | null;
  context_of_the_situation: string;
  structured_data: DmStructuredData;
  created_at: string;
}

export interface DbQuestionRow {
  id: string;
  caselet_id: string;
  question_number: number;
  question_type: string;
  question: string;
  statements: unknown;
  options: QuestionOptions;
  given_answer: OptionKey;
  answer_source: AnswerSource;
  valid_reason: string;
  data_quality_notes: string | null;
  content_label?: string | null;
}

export interface DbAttemptRow {
  id: string;
  user_id: string | null;
  guest_id: string | null;
  caselet_id: string;
  question_id: string;
  selected_option: OptionKey;
  is_correct: boolean;
  time_spent_seconds: number;
  attempted_at: string;
}

export function extractCaseletOrder(caseletId: string): number {
  const match = /_C(\d+)$/i.exec(caseletId);
  return match ? Number(match[1]) : 0;
}

export function sortCaseletsCanonically<T extends { year: number; caselet_id: string }>(
  rows: T[]
): T[] {
  return [...rows].sort((a, b) => {
    if (a.year !== b.year) return a.year - b.year;
    return extractCaseletOrder(a.caselet_id) - extractCaseletOrder(b.caselet_id);
  });
}

export function normalizeStatements(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((item): item is string => typeof item === "string");
}

export function getStructuredDataKind(
  data: DmStructuredData
): "timetable" | "pert" | null {
  if (!data || typeof data !== "object") return null;
  if ("trains_jamshedpur_to_howrah" in data) return "timetable";
  if ("network_diagram" in data) return "pert";
  return null;
}

/**
 * Fetches latest attempt per question strictly isolated per authenticated userId (or guestId when unauthenticated).
 * Never merges guest_id attempts into an authenticated user's progress to guarantee zero cross-user collisions.
 */
export async function fetchLatestAttemptsMap(
  userId: string | null,
  guestId: string | null
): Promise<Map<string, DbAttemptRow>> {
  const latestMap = new Map<string, DbAttemptRow>();
  if (!userId && !guestId) {
    return latestMap;
  }

  const supabase = getSupabaseAdmin();
  let query = supabase
    .from("dm_user_attempts")
    .select(
      "id, user_id, guest_id, caselet_id, question_id, selected_option, is_correct, time_spent_seconds, attempted_at"
    )
    .order("attempted_at", { ascending: false });

  if (userId) {
    query = query.eq("user_id", userId);
  } else if (guestId) {
    query = query.is("user_id", null).eq("guest_id", guestId);
  }

  const { data, error } = await query;
  if (error) {
    throw new Error(`Failed to fetch user attempts: ${error.message}`);
  }

  const rows = (data ?? []) as DbAttemptRow[];
  for (const row of rows) {
    if (!latestMap.has(row.question_id)) {
      latestMap.set(row.question_id, row);
    }
  }
  return latestMap;
}

export function computeCaseletStatus(
  totalQuestions: number,
  attemptedCount: number,
  correctCount: number
): CaseletCompletionStatus {
  if (attemptedCount === 0) return "unattempted";
  if (attemptedCount >= totalQuestions && correctCount === totalQuestions) {
    return "completed";
  }
  return "needs_review";
}

export function buildAnalyticsSummary(
  caselets: Array<{ caselet_id: string; year: number }>,
  questions: Array<{ id: string; caselet_id: string; question_type: string }>,
  latestAttempts: Map<string, DbAttemptRow>
): DmAnalyticsSummary {
  const caseletYearMap = new Map(caselets.map((c) => [c.caselet_id, c.year]));
  const typeTotals = new Map<
    DmQuestionType,
    { total: number; attempted: number; correct: number; totalTime: number }
  >();

  for (const t of DM_QUESTION_TYPES) {
    typeTotals.set(t, { total: 0, attempted: 0, correct: 0, totalTime: 0 });
  }

  const yearTotals = new Map<
    number,
    { total: number; attempted: number; correct: number }
  >();

  const caseletProgress = new Map<
    string,
    { total: number; attempted: number; correct: number }
  >();

  let attemptedQuestions = 0;
  let correctQuestions = 0;
  let totalTimeSeconds = 0;

  for (const q of questions) {
    const qType = q.question_type as DmQuestionType;
    const typeBucket = typeTotals.get(qType) ?? {
      total: 0,
      attempted: 0,
      correct: 0,
      totalTime: 0,
    };
    typeBucket.total += 1;

    const year = caseletYearMap.get(q.caselet_id) ?? 0;
    const yearBucket = yearTotals.get(year) ?? {
      total: 0,
      attempted: 0,
      correct: 0,
    };
    yearBucket.total += 1;

    const cBucket = caseletProgress.get(q.caselet_id) ?? {
      total: 0,
      attempted: 0,
      correct: 0,
    };
    cBucket.total += 1;

    const attempt = latestAttempts.get(q.id);
    if (attempt) {
      attemptedQuestions += 1;
      typeBucket.attempted += 1;
      typeBucket.totalTime += attempt.time_spent_seconds;
      yearBucket.attempted += 1;
      cBucket.attempted += 1;
      totalTimeSeconds += attempt.time_spent_seconds;

      if (attempt.is_correct) {
        correctQuestions += 1;
        typeBucket.correct += 1;
        yearBucket.correct += 1;
        cBucket.correct += 1;
      }
    }

    typeTotals.set(qType, typeBucket);
    if (year > 0) yearTotals.set(year, yearBucket);
    caseletProgress.set(q.caselet_id, cBucket);
  }

  let completedCaselets = 0;
  let needsReviewCaselets = 0;
  for (const prog of caseletProgress.values()) {
    const st = computeCaseletStatus(prog.total, prog.attempted, prog.correct);
    if (st === "completed") completedCaselets += 1;
    if (st === "needs_review") needsReviewCaselets += 1;
  }

  const byQuestionType: DmTypeAccuracy[] = DM_QUESTION_TYPES.map((t) => {
    const b = typeTotals.get(t)!;
    return {
      questionType: t,
      totalQuestions: b.total,
      attemptedCount: b.attempted,
      correctCount: b.correct,
      accuracyPercent:
        b.attempted > 0 ? Math.round((b.correct / b.attempted) * 100) : 0,
      avgTimeSeconds:
        b.attempted > 0 ? Math.round(b.totalTime / b.attempted) : 0,
    };
  });

  const byYear: DmYearAccuracy[] = Array.from(yearTotals.entries())
    .sort(([a], [b]) => a - b)
    .map(([year, b]) => ({
      year,
      totalQuestions: b.total,
      attemptedCount: b.attempted,
      correctCount: b.correct,
      accuracyPercent:
        b.attempted > 0 ? Math.round((b.correct / b.attempted) * 100) : 0,
    }));

  return {
    totalQuestions: questions.length,
    totalCaselets: caselets.length,
    attemptedQuestions,
    correctQuestions,
    accuracyPercent:
      attemptedQuestions > 0
        ? Math.round((correctQuestions / attemptedQuestions) * 100)
        : 0,
    completedCaselets,
    needsReviewCaselets,
    totalTimeSeconds,
    byQuestionType,
    byYear,
  };
}

export function buildCaseletSummaries(
  caselets: DbCaseletRow[],
  questions: Array<{
    id: string;
    caselet_id: string;
    question_number: number;
    question_type: string;
  }>,
  latestAttempts: Map<string, DbAttemptRow>
): DmCaseletSummary[] {
  const questionsByCaselet = new Map<
    string,
    Array<{ id: string; question_number: number; question_type: string }>
  >();

  for (const q of questions) {
    const list = questionsByCaselet.get(q.caselet_id) ?? [];
    list.push(q);
    questionsByCaselet.set(q.caselet_id, list);
  }

  return sortCaseletsCanonically(caselets).map((c) => {
    const cQuestions = questionsByCaselet.get(c.caselet_id) ?? [];
    const typeSet = new Set<DmQuestionType>();
    let attemptedCount = 0;
    let correctCount = 0;

    for (const q of cQuestions) {
      typeSet.add(q.question_type as DmQuestionType);
      const attempt = latestAttempts.get(q.id);
      if (attempt) {
        attemptedCount += 1;
        if (attempt.is_correct) correctCount += 1;
      }
    }

    const preview =
      c.context_of_the_situation.length > 180
        ? `${c.context_of_the_situation.slice(0, 177).trim()}...`
        : c.context_of_the_situation;

    return {
      id: c.id,
      caseletId: c.caselet_id,
      year: c.year,
      contentLabel: c.content_label ?? null,
      previewText: preview,
      hasStructuredData: c.structured_data !== null,
      structuredDataKind: getStructuredDataKind(c.structured_data),
      questionCount: cQuestions.length,
      questionTypes: Array.from(typeSet),
      attemptedCount,
      correctCount,
      status: computeCaseletStatus(
        cQuestions.length,
        attemptedCount,
        correctCount
      ),
    };
  });
}

export function mapGradedQuestion(
  q: DbQuestionRow,
  selectedOption: OptionKey | null,
  isCorrect: boolean,
  timeSpentSeconds: number
): DmQuestionGraded {
  return {
    id: q.id,
    caseletId: q.caselet_id,
    questionNumber: q.question_number,
    questionType: q.question_type as DmQuestionType,
    question: q.question,
    statements: normalizeStatements(q.statements),
    options: q.options,
    contentLabel: q.content_label ?? null,
    selectedOption,
    givenAnswer: q.given_answer,
    isCorrect,
    answerSource: q.answer_source,
    validReason: q.valid_reason,
    dataQualityNotes: q.data_quality_notes,
    timeSpentSeconds,
  };
}

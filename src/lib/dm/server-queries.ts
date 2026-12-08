import {
  DM_QUESTION_TYPES,
  type AnswerSource,
  type CaseletCompletionStatus,
  type DmAnalyticsSummary,
  type DmCaseletSummary,
  type DmProfile,
  type DmQuestionGraded,
  type DmQuestionType,
  type DmStructuredData,
  type DmTypeAccuracy,
  type DmYearAccuracy,
  type OptionKey,
  type QuestionOptions,
} from "@/types/decision-making";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export interface DbCaseletSummaryRow {
  id: string;
  caselet_id: string;
  year: number;
  content_label?: string | null;
  preview_text?: string;
  context_of_the_situation?: string;
  has_structured_data?: boolean;
  structured_data_kind?: "timetable" | "pert" | null;
  structured_data?: DmStructuredData;
}

export interface DbCaseletRow {
  id: string;
  caselet_id: string;
  year: number;
  content_label?: string | null;
  context_of_the_situation: string;
  structured_data: DmStructuredData;
  created_at: string;
}

export interface DbQuestionSummaryRow {
  id: string;
  caselet_id: string;
  question_number: number;
  question_type: string;
}

export interface DbProfileRow {
  id: string;
  full_name: string;
  email: string;
  xp: number;
  streak_days: number;
  last_practiced_date: string | null;
  created_at: string;
}

export function mapDbProfile(row: DbProfileRow): DmProfile {
  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    xp: row.xp,
    streakDays: row.streak_days,
    lastPracticedDate: row.last_practiced_date,
    createdAt: row.created_at,
  };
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

const CATALOG_TTL_MS = 5 * 60 * 1000;

export interface CachedDmCatalog {
  caselets: DbCaseletSummaryRow[];
  questions: DbQuestionSummaryRow[];
  navOrder: Array<{ caselet_id: string; year: number }>;
  expiresAt: number;
}

let cachedCatalog: CachedDmCatalog | null = null;
let pendingCatalogPromise: Promise<CachedDmCatalog> | null = null;

interface CachedCaseletEntry {
  caselet: DbCaseletRow;
  questions: DbQuestionRow[];
  expiresAt: number;
}

const cachedCaseletMap = new Map<string, CachedCaseletEntry>();

/**
 * Returns the static DM caselets & question-type catalog with a 5-minute in-memory TTL
 * and single-flight deduplication so hub/analytics/navigation requests avoid repeated scans.
 */
export async function getCachedDmCatalog(): Promise<CachedDmCatalog> {
  const now = Date.now();
  if (cachedCatalog && cachedCatalog.expiresAt > now) {
    return cachedCatalog;
  }
  if (pendingCatalogPromise) {
    return pendingCatalogPromise;
  }

  pendingCatalogPromise = (async () => {
    const supabase = getSupabaseAdmin();
    const [caseletsRes, questionsRes] = await Promise.all([
      supabase
        .from("dm_caselets")
        .select(
          "id, caselet_id, year, content_label, context_of_the_situation, structured_data"
        ),
      supabase
        .from("dm_questions")
        .select("id, caselet_id, question_number, question_type"),
    ]);

    if (caseletsRes.error) {
      throw new Error(`Failed to fetch dm_caselets: ${caseletsRes.error.message}`);
    }
    if (questionsRes.error) {
      throw new Error(`Failed to fetch dm_questions: ${questionsRes.error.message}`);
    }

    const rawCaselets = (caseletsRes.data ?? []) as Array<{
      id: string;
      caselet_id: string;
      year: number;
      content_label?: string | null;
      context_of_the_situation: string;
      structured_data: DmStructuredData;
    }>;

    const sortedCaselets = sortCaseletsCanonically(rawCaselets);
    const caselets: DbCaseletSummaryRow[] = sortedCaselets.map((c) => {
      const ctx = c.context_of_the_situation ?? "";
      return {
        id: c.id,
        caselet_id: c.caselet_id,
        year: c.year,
        content_label: c.content_label ?? null,
        preview_text: ctx.length > 180 ? `${ctx.slice(0, 177).trim()}...` : ctx,
        has_structured_data: c.structured_data !== null,
        structured_data_kind: getStructuredDataKind(c.structured_data),
      };
    });

    const questions = (questionsRes.data ?? []) as DbQuestionSummaryRow[];
    const navOrder = sortedCaselets.map((c) => ({
      caselet_id: c.caselet_id,
      year: c.year,
    }));

    const result: CachedDmCatalog = {
      caselets,
      questions,
      navOrder,
      expiresAt: Date.now() + CATALOG_TTL_MS,
    };
    cachedCatalog = result;
    return result;
  })().finally(() => {
    pendingCatalogPromise = null;
  });

  return pendingCatalogPromise;
}

/**
 * Fetches and caches a single caselet's passage, structured_data, and ordered questions for 5 minutes.
 */
export async function getCachedCaseletWithQuestions(
  caseletId: string
): Promise<{ caselet: DbCaseletRow; questions: DbQuestionRow[] } | null> {
  const now = Date.now();
  const cached = cachedCaseletMap.get(caseletId);
  if (cached && cached.expiresAt > now) {
    return { caselet: cached.caselet, questions: cached.questions };
  }

  const supabase = getSupabaseAdmin();
  const [caseletRes, questionsRes] = await Promise.all([
    supabase
      .from("dm_caselets")
      .select(
        "id, caselet_id, year, content_label, context_of_the_situation, structured_data, created_at"
      )
      .eq("caselet_id", caseletId)
      .maybeSingle(),
    supabase
      .from("dm_questions")
      .select(
        "id, caselet_id, question_number, question_type, question, statements, options, given_answer, answer_source, valid_reason, data_quality_notes, content_label"
      )
      .eq("caselet_id", caseletId)
      .order("question_number", { ascending: true }),
  ]);

  if (caseletRes.error) {
    throw new Error(`Failed to fetch caselet ${caseletId}: ${caseletRes.error.message}`);
  }
  if (!caseletRes.data) {
    return null;
  }
  if (questionsRes.error) {
    throw new Error(`Failed to fetch questions for ${caseletId}: ${questionsRes.error.message}`);
  }

  const entry: CachedCaseletEntry = {
    caselet: caseletRes.data as DbCaseletRow,
    questions: (questionsRes.data ?? []) as DbQuestionRow[],
    expiresAt: now + CATALOG_TTL_MS,
  };
  cachedCaseletMap.set(caseletId, entry);
  return { caselet: entry.caselet, questions: entry.questions };
}

/**
 * Fetches an authenticated user's dm_profiles row, backfilling from auth.users if needed.
 */
export async function fetchOrBackfillDmProfile(
  userId: string
): Promise<DmProfile | null> {
  const supabase = getSupabaseAdmin();
  const { data: existing, error } = await supabase
    .from("dm_profiles")
    .select("id, full_name, email, xp, streak_days, last_practiced_date, created_at")
    .eq("id", userId)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to fetch profile: ${error.message}`);
  }
  if (existing) {
    return mapDbProfile(existing as DbProfileRow);
  }

  const { data: authData, error: authErr } =
    await supabase.auth.admin.getUserById(userId);
  if (authErr || !authData.user) {
    return null;
  }

  const authUser = authData.user;
  const meta = (authUser.user_metadata ?? {}) as Record<string, unknown>;
  const inferredName =
    typeof meta.full_name === "string" && meta.full_name.trim().length > 0
      ? meta.full_name.trim()
      : (authUser.email ?? "Decision Maker").split("@")[0];

  const { data: inserted, error: insertErr } = await supabase
    .from("dm_profiles")
    .upsert(
      {
        id: userId,
        full_name: inferredName,
        email: (authUser.email ?? `${userId}@local.user`).toLowerCase(),
      },
      { onConflict: "id" }
    )
    .select("id, full_name, email, xp, streak_days, last_practiced_date, created_at")
    .single();

  if (insertErr) {
    throw new Error(`Failed to initialize user profile: ${insertErr.message}`);
  }

  return mapDbProfile(inserted as DbProfileRow);
}

/**
 * Fetches latest attempt per question strictly isolated per authenticated userId (or guestId when unauthenticated).
 * Never merges guest_id attempts into an authenticated user's progress to guarantee zero cross-user collisions.
 */
export async function fetchLatestAttemptsMap(
  userId: string | null,
  guestId: string | null,
  caseletId?: string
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

  if (caseletId) {
    query = query.eq("caselet_id", caseletId);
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
  caselets: Array<DbCaseletRow | DbCaseletSummaryRow>,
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

    const summaryRow = c as DbCaseletSummaryRow;
    const rawContext = summaryRow.context_of_the_situation ?? "";
    const preview =
      summaryRow.preview_text ??
      (rawContext.length > 180
        ? `${rawContext.slice(0, 177).trim()}...`
        : rawContext);

    const hasStructuredData =
      summaryRow.has_structured_data ?? summaryRow.structured_data !== null;
    const structuredDataKind =
      summaryRow.structured_data_kind !== undefined
        ? summaryRow.structured_data_kind
        : getStructuredDataKind(summaryRow.structured_data ?? null);

    return {
      id: c.id,
      caseletId: c.caselet_id,
      year: c.year,
      contentLabel: c.content_label ?? null,
      previewText: preview,
      hasStructuredData,
      structuredDataKind,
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

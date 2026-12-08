export type OptionKey = "A" | "B" | "C" | "D" | "E";

export const OPTION_KEYS: readonly OptionKey[] = ["A", "B", "C", "D", "E"] as const;

export const DM_QUESTION_TYPES = [
  "Course of Action",
  "Information Evaluation",
  "Multi-Statement Combination",
  "Ranking / Sequence",
  "Negation / Exception",
  "Policy / Precedent Design",
  "Root-Cause / Motive Diagnosis",
  "Quantitative / Analytical DM",
] as const;

export type DmQuestionType = (typeof DM_QUESTION_TYPES)[number];

export type AnswerSource = "official_key" | "model_derived";

export type QuestionOptions = Record<OptionKey, string | null>;

export interface TrainScheduleRow {
  train: string;
  "Jamshedpur Station": string;
  "Kharagpur Station": string;
  "Howrah Station": string;
}

export interface CourierStructuredData {
  travel_and_processing_rules: {
    station_to_office_minutes: number;
    office_to_station_minutes: number;
    delivery_paperwork_minutes: number;
    total_turnaround_at_intermediate_station_minutes: number;
    total_time_at_final_delivery_station_minutes: number;
  };
  trains_jamshedpur_to_howrah: TrainScheduleRow[];
  trains_howrah_to_jamshedpur: TrainScheduleRow[];
}

export interface PertActivityRow {
  activity: string;
  "optimistic_16.666pct": number;
  "pessimistic_16.666pct": number;
  "most_likely_66.666pct": number;
}

export interface PertStructuredData {
  network_diagram: {
    nodes: string[];
    edges: [string, string][];
    parallel_paths: string[][];
  };
  activity_times_minutes: PertActivityRow[];
}

export interface PertCrashingActivityRow {
  activity: string;
  normal_days: number;
  max_crash_days: number;
  crash_cost_per_day_lakhs: number | null;
}

export interface PertCrashingPathRow {
  path: string;
  normal_duration_days: number;
}

export interface PertCrashingStructuredData {
  network_diagram: {
    nodes: string[];
    edges: [string, string][];
    paths: PertCrashingPathRow[];
  };
  activities: PertCrashingActivityRow[];
  contract_terms: {
    target_deadline_days: number;
    delay_penalty_per_day_lakhs: number;
  };
}

export type DmStructuredData =
  | CourierStructuredData
  | PertStructuredData
  | PertCrashingStructuredData
  | Record<string, unknown>
  | null;

export interface DmQuestionPublic {
  id: string;
  caseletId: string;
  questionNumber: number;
  questionType: DmQuestionType;
  question: string;
  statements: string[];
  options: QuestionOptions;
  contentLabel: string | null;
}

export interface DmQuestionGraded extends DmQuestionPublic {
  selectedOption: OptionKey | null;
  givenAnswer: OptionKey;
  isCorrect: boolean;
  answerSource: AnswerSource;
  validReason: string;
  dataQualityNotes: string | null;
  timeSpentSeconds: number;
}

export interface DmCaseletDetail {
  id: string;
  caseletId: string;
  year: number;
  contentLabel: string | null;
  contextOfTheSituation: string;
  structuredData: DmStructuredData;
  questions: DmQuestionPublic[];
  prevCaseletId: string | null;
  nextCaseletId: string | null;
  existingDebrief: DmSubmissionResult | null;
}

export type CaseletCompletionStatus = "unattempted" | "completed" | "needs_review";

export interface DmCaseletSummary {
  id: string;
  caseletId: string;
  year: number;
  contentLabel: string | null;
  previewText: string;
  hasStructuredData: boolean;
  structuredDataKind: "timetable" | "pert" | null;
  questionCount: number;
  questionTypes: DmQuestionType[];
  attemptedCount: number;
  correctCount: number;
  status: CaseletCompletionStatus;
}

export interface DmTypeAccuracy {
  questionType: DmQuestionType;
  totalQuestions: number;
  attemptedCount: number;
  correctCount: number;
  accuracyPercent: number;
  avgTimeSeconds: number;
}

export interface DmYearAccuracy {
  year: number;
  totalQuestions: number;
  attemptedCount: number;
  correctCount: number;
  accuracyPercent: number;
}

export interface DmAnalyticsSummary {
  totalQuestions: number;
  totalCaselets: number;
  attemptedQuestions: number;
  correctQuestions: number;
  accuracyPercent: number;
  completedCaselets: number;
  needsReviewCaselets: number;
  totalTimeSeconds: number;
  byQuestionType: DmTypeAccuracy[];
  byYear: DmYearAccuracy[];
}

export interface DmCaseletsListResponse {
  caselets: DmCaseletSummary[];
  summary: {
    totalQuestions: number;
    totalCaselets: number;
    attemptedQuestions: number;
    correctQuestions: number;
    accuracyPercent: number;
  };
  byQuestionType: DmTypeAccuracy[];
}

export interface DmSubmissionResult {
  caseletId: string;
  score: number;
  total: number;
  accuracyPercent: number;
  totalTimeSeconds: number;
  submittedAt: string;
  breakdown: DmQuestionGraded[];
  profileUpdate?: {
    earnedXp: number;
    xp: number;
    streakDays: number;
  };
}

export interface DmProfile {
  id: string;
  fullName: string;
  email: string;
  xp: number;
  streakDays: number;
  lastPracticedDate: string | null;
  createdAt: string;
}

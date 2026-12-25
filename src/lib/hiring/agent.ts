import crypto from "node:crypto";
import { z } from "zod";
import { normalizeEmailRecipients, sendGmail } from "@/lib/email/gmail";
import {
  buildBrandedHiringEmailHtml,
  callGroqJson,
  GROQ_AGENT_MODELS,
} from "@/lib/hiring/resume-analyzer";
import { CALENDLY_URL, getSupabaseAdmin } from "@/lib/leads/pipeline";
import { extractCandidateLocation } from "@/types/hiring";

export const APPLICATION_STATUSES = [
  "Applied",
  "AI Assessed",
  "Communication Round",
  "Communication Round Completed",
  "Technical Round",
  "Technical Round Completed",
  "Final Interview",
  "Offer Sent",
  "Hired",
  "Rejected",
] as const;

export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

export const SCORE_PRESETS = [
  "all",
  "lt40",
  "lt50",
  "lt60",
  "lt70",
  "gte70",
  "gte80",
  "no_score",
] as const;

export const AgentPlanRequestSchema = z.object({
  prompt: z.string().trim().min(1, "Command cannot be empty").max(4000),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().max(6000),
      })
    )
    .max(16)
    .optional()
    .default([]),
  activeJobId: z.string().uuid().optional().or(z.literal("")),
});

export type AgentPlanRequest = z.infer<typeof AgentPlanRequestSchema>;

export const CandidatePreviewSchema = z.object({
  id: z.string().uuid(),
  fullName: z.string(),
  email: z.string(),
  location: z.string().nullable().optional().default(null),
  currentStatus: z.string(),
  aiScore: z.number().nullable(),
  jobTitle: z.string(),
});

export type CandidatePreview = z.infer<typeof CandidatePreviewSchema>;

export const AgentProposalSchema = z.discriminatedUnion("actionType", [
  z.object({
    id: z.string(),
    actionType: z.literal("bulk_status_update"),
    title: z.string(),
    description: z.string(),
    riskLevel: z.enum(["low", "medium", "high"]).default("low"),
    targetStatus: z.enum(APPLICATION_STATUSES),
    applicationIds: z.array(z.string().uuid()).min(1).max(100),
    candidatesPreview: z.array(CandidatePreviewSchema).default([]),
  }),
  z.object({
    id: z.string(),
    actionType: z.literal("bulk_email"),
    title: z.string(),
    description: z.string(),
    riskLevel: z.enum(["low", "medium", "high"]).default("medium"),
    applicationIds: z.array(z.string().uuid()).min(1).max(100),
    subjectTemplate: z.string().trim().min(1).max(300),
    bodyTemplate: z.string().trim().min(10).max(15000),
    alsoUpdateStatus: z.enum(APPLICATION_STATUSES).nullable().optional(),
    replyTo: z.string().trim().email().optional().or(z.literal("")),
    cc: z.array(z.string().trim().email()).max(20).optional().default([]),
    candidatesPreview: z.array(CandidatePreviewSchema).default([]),
  }),
  z.object({
    id: z.string(),
    actionType: z.literal("bulk_reject"),
    title: z.string(),
    description: z.string(),
    riskLevel: z.enum(["low", "medium", "high"]).default("high"),
    applicationIds: z.array(z.string().uuid()).min(1).max(100),
    subjectTemplate: z.string().trim().min(1).max(300),
    bodyTemplate: z.string().trim().min(10).max(15000),
    reason: z.string().trim().max(1000).optional(),
    skipAlreadyRejected: z.boolean().default(true),
    replyTo: z.string().trim().email().optional().or(z.literal("")),
    cc: z.array(z.string().trim().email()).max(20).optional().default([]),
    candidatesPreview: z.array(CandidatePreviewSchema).default([]),
  }),
  z.object({
    id: z.string(),
    actionType: z.literal("schedule_final_interview"),
    title: z.string(),
    description: z.string(),
    riskLevel: z.enum(["low", "medium", "high"]).default("medium"),
    applicationIds: z.array(z.string().uuid()).min(1).max(30),
    scheduledAtIso: z.string().min(1),
    subjectTemplate: z.string().trim().min(1).max(300),
    bodyTemplate: z.string().trim().min(10).max(15000),
    cc: z.array(z.string().trim().email()).max(20).optional().default([]),
    candidatesPreview: z.array(CandidatePreviewSchema).default([]),
  }),
  z.object({
    id: z.string(),
    actionType: z.literal("assign_technical_assessment"),
    title: z.string(),
    description: z.string(),
    riskLevel: z.enum(["low", "medium", "high"]).default("medium"),
    applicationIds: z.array(z.string().uuid()).min(1).max(50),
    projectDescription: z.string().trim().min(10).max(8000),
    deadlineIso: z.string().min(1),
    subjectTemplate: z.string().trim().min(1).max(300),
    bodyTemplate: z.string().trim().min(10).max(15000),
    candidatesPreview: z.array(CandidatePreviewSchema).default([]),
  }),
  z.object({
    id: z.string(),
    actionType: z.literal("create_job"),
    title: z.string(),
    description: z.string(),
    riskLevel: z.enum(["low", "medium", "high"]).default("low"),
    job: z.object({
      title: z.string().trim().min(2).max(180),
      description: z.string().trim().min(10).max(10000),
      requirements: z.array(z.string().trim().min(1)).max(30).default([]),
      type: z
        .enum(["Full-time", "Part-time", "Contract", "Internship"])
        .default("Full-time"),
      location: z.enum(["Remote", "Hybrid", "On-site"]).default("Remote"),
      salaryRange: z.string().trim().max(120).optional().default(""),
      department: z.string().trim().max(120).optional().default("Engineering"),
      isActive: z.boolean().default(true),
    }),
  }),
  z.object({
    id: z.string(),
    actionType: z.literal("update_job"),
    title: z.string(),
    description: z.string(),
    riskLevel: z.enum(["low", "medium", "high"]).default("medium"),
    jobId: z.string().uuid(),
    jobTitle: z.string().optional(),
    updates: z.object({
      title: z.string().trim().min(2).max(180).optional(),
      description: z.string().trim().min(10).max(10000).optional(),
      requirements: z.array(z.string().trim().min(1)).max(30).optional(),
      type: z
        .enum(["Full-time", "Part-time", "Contract", "Internship"])
        .optional(),
      location: z.enum(["Remote", "Hybrid", "On-site"]).optional(),
      salaryRange: z.string().trim().max(120).optional(),
      department: z.string().trim().max(120).optional(),
      isActive: z.boolean().optional(),
    }),
  }),
  z.object({
    id: z.string(),
    actionType: z.literal("delete_applications"),
    title: z.string(),
    description: z.string(),
    riskLevel: z.enum(["low", "medium", "high"]).default("high"),
    applicationIds: z.array(z.string().uuid()).min(1).max(100),
    candidatesPreview: z.array(CandidatePreviewSchema).default([]),
  }),
]);

export type AgentProposal = z.infer<typeof AgentProposalSchema>;

export const AgentExecuteRequestSchema = z.object({
  proposals: z.array(AgentProposalSchema).min(1).max(10).optional(),
  rollbackStatusUpdates: z
    .array(
      z.object({
        applicationId: z.string().uuid(),
        previousStatus: z.enum(APPLICATION_STATUSES),
      })
    )
    .min(1)
    .max(200)
    .optional(),
});

export type AgentExecuteRequest = z.infer<typeof AgentExecuteRequestSchema>;

export interface UiCommand {
  tab?: "applications" | "screener" | "jobs" | "usage";
  search?: string;
  roleFilter?: string;
  statusFilter?: string;
  scorePreset?: (typeof SCORE_PRESETS)[number];
  openCandidateId?: string;
}

export interface ComparisonRow {
  applicationId: string;
  fullName: string;
  email: string;
  location: string | null;
  jobTitle: string;
  status: string;
  aiScore: number | null;
  strengths: string[];
  redFlags: string[];
  acceptableTradeoffs: string[];
  verdict: string;
}

export interface InterviewQuestionSet {
  candidateName: string;
  applicationId?: string;
  roleTitle: string;
  questions: Array<{
    question: string;
    whyAsk: string;
    whatToLookFor: string;
  }>;
}

export interface HiringAnalyticsSnapshot {
  totalApplications: number;
  activeJobsCount: number;
  avgScore: number | null;
  uncontactedHighScorers: number;
  stageBreakdown: Array<{ stage: string; count: number }>;
  locationBreakdown: Array<{ location: string; count: number }>;
  roleBreakdown: Array<{
    jobId: string;
    title: string;
    total: number;
    avgScore: number | null;
    isActive: boolean;
  }>;
  bottlenecks: string[];
}

export interface AgentPlanResponse {
  assistantMessage: string;
  summaryBullets: string[];
  uiCommand: UiCommand | null;
  comparison: ComparisonRow[];
  interviewQuestions: InterviewQuestionSet | null;
  analytics: HiringAnalyticsSnapshot | null;
  proposals: AgentProposal[];
  warnings: string[];
}

interface RawJobRow {
  id: string;
  title: string;
  description: string;
  requirements: string[] | null;
  type: string;
  location: string;
  salary_range: string | null;
  department: string | null;
  is_active: boolean;
  created_at: string;
}

interface RawApplicationRow {
  id: string;
  job_id: string;
  full_name: string;
  email: string;
  phone: string | null;
  cover_letter?: string | null;
  status: string;
  ai_score: number | null;
  ai_feedback: string | null;
  created_at: string;
  jobs: { id?: string; title?: string } | Array<{ id?: string; title?: string }> | null;
  interviews?: Array<{ ai_score?: number | null }>;
  technical_assessments?: Array<{ status?: string; ai_score?: number | null }>;
  final_interviews?: Array<{
    status?: string;
    ai_confidence_score?: number | null;
    ai_role_fit_score?: number | null;
    ai_recommendation?: string | null;
    ai_feedback?: string | null;
    scheduled_at?: string | null;
  }>;
}

function getJobTitle(app: RawApplicationRow): string {
  if (!app.jobs) return "Open Role";
  if (Array.isArray(app.jobs)) return app.jobs[0]?.title || "Open Role";
  return app.jobs.title || "Open Role";
}

function buildAnalyticsSnapshot(
  jobs: RawJobRow[],
  apps: RawApplicationRow[]
): HiringAnalyticsSnapshot {
  const stageMap = new Map<string, number>();
  const locationMap = new Map<string, number>();
  let scoreSum = 0;
  let scoreCount = 0;
  let uncontactedHighScorers = 0;

  for (const app of apps) {
    stageMap.set(app.status, (stageMap.get(app.status) ?? 0) + 1);
    const loc = extractCandidateLocation(app);
    if (loc) {
      locationMap.set(loc, (locationMap.get(loc) ?? 0) + 1);
    }
    if (typeof app.ai_score === "number") {
      scoreSum += app.ai_score;
      scoreCount += 1;
      if (
        app.ai_score >= 70 &&
        (app.status === "Applied" || app.status === "AI Assessed")
      ) {
        uncontactedHighScorers += 1;
      }
    }
  }

  const stageBreakdown = Array.from(stageMap.entries()).map(
    ([stage, count]) => ({ stage, count })
  );

  const locationBreakdown = Array.from(locationMap.entries())
    .map(([location, count]) => ({ location, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 12);

  const roleBreakdown = jobs.map((job) => {
    const roleApps = apps.filter((a) => a.job_id === job.id);
    const scored = roleApps.filter((a) => typeof a.ai_score === "number");
    const avg =
      scored.length > 0
        ? Math.round(
            scored.reduce((acc, cur) => acc + (cur.ai_score ?? 0), 0) /
              scored.length
          )
        : null;
    return {
      jobId: job.id,
      title: job.title,
      total: roleApps.length,
      avgScore: avg,
      isActive: Boolean(job.is_active),
    };
  });

  const bottlenecks: string[] = [];
  if (uncontactedHighScorers > 0) {
    bottlenecks.push(
      `${uncontactedHighScorers} high-scoring candidate(s) (>= 70) are still waiting in Applied / AI Assessed.`
    );
  }
  const staleApplied = apps.filter((a) => {
    const ageDays =
      (Date.now() - new Date(a.created_at).getTime()) / (1000 * 60 * 60 * 24);
    return (
      ageDays > 7 &&
      a.status !== "Rejected" &&
      a.status !== "Hired" &&
      a.status !== "Offer Sent"
    );
  }).length;
  if (staleApplied > 0) {
    bottlenecks.push(
      `${staleApplied} active candidate(s) have been in the pipeline for more than 7 days.`
    );
  }
  const rejectedCount = stageMap.get("Rejected") ?? 0;
  if (apps.length > 0 && rejectedCount / apps.length > 0.6) {
    bottlenecks.push(
      `Rejection rate is high (${Math.round(
        (rejectedCount / apps.length) * 100
      )}%). Consider tightening job descriptions or screening criteria.`
    );
  }

  return {
    totalApplications: apps.length,
    activeJobsCount: jobs.filter((j) => j.is_active).length,
    avgScore: scoreCount > 0 ? Math.round(scoreSum / scoreCount) : null,
    uncontactedHighScorers,
    stageBreakdown,
    locationBreakdown,
    roleBreakdown,
    bottlenecks,
  };
}

function summarizeFeedbackSnippet(raw: string | null, maxLen = 700): string {
  if (!raw) return "";
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (parsed && typeof parsed === "object") {
      const parts: string[] = [];
      if (parsed.executiveSummary) parts.push(`Summary: ${String(parsed.executiveSummary)}`);
      if (parsed.recommendation) parts.push(`Rec: ${String(parsed.recommendation)}`);
      if (Array.isArray(parsed.reasonsToSelect) && parsed.reasonsToSelect.length > 0) {
        parts.push(
          `Strengths: ${parsed.reasonsToSelect
            .slice(0, 3)
            .map((r: unknown) => {
              if (typeof r === "string") return r;
              const obj = (r && typeof r === "object" ? r : {}) as Record<string, unknown>;
              return `${String(obj.point || "")}${obj.proof ? ` (${String(obj.proof)})` : ""}`;
            })
            .join("; ")}`
        );
      }
      if (Array.isArray(parsed.reasonsToReject) && parsed.reasonsToReject.length > 0) {
        parts.push(
          `Risks: ${parsed.reasonsToReject
            .slice(0, 3)
            .map((r: unknown) => {
              if (typeof r === "string") return r;
              const obj = (r && typeof r === "object" ? r : {}) as Record<string, unknown>;
              return `${String(obj.point || "")}${obj.severity ? ` [${String(obj.severity)}]` : ""}`;
            })
            .join("; ")}`
        );
      }
      if (Array.isArray(parsed.reasoning_summary) && parsed.reasoning_summary.length > 0) {
        parts.push(`Notes: ${parsed.reasoning_summary.slice(0, 4).join("; ")}`);
      }
      const joined = parts.join(" | ").replace(/\s+/g, " ").trim();
      if (joined) return joined.slice(0, maxLen);
    }
  } catch {
    // Plain markdown or text feedback
  }
  const compact = raw
    .replace(/[#*_`>|]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return compact.slice(0, maxLen);
}

function appsCountBy(apps: RawApplicationRow[], pred: (a: RawApplicationRow) => boolean): number {
  let count = 0;
  for (const a of apps) if (pred(a)) count += 1;
  return count;
}

function buildSmartCandidateContext(params: {
  apps: RawApplicationRow[];
  jobs: RawJobRow[];
  prompt: string;
  history: Array<{ role?: "user" | "assistant"; content?: string }>;
  activeJobId?: string;
}) {
  const combinedText = `${params.prompt}\n${params.history.map((h) => h.content || "").join("\n")}`.toLowerCase();

  const mentionedJobIds = new Set<string>();
  if (params.activeJobId) mentionedJobIds.add(params.activeJobId);
  for (const job of params.jobs) {
    const titleWords = job.title.toLowerCase().split(/\s+/).filter((w) => w.length >= 4);
    if (
      combinedText.includes(job.id.toLowerCase()) ||
      combinedText.includes(job.title.toLowerCase()) ||
      (titleWords.length > 0 && titleWords.filter((w) => combinedText.includes(w)).length >= 2)
    ) {
      mentionedJobIds.add(job.id);
    }
  }

  const scoredApps = params.apps
    .filter((a) => typeof a.ai_score === "number")
    .slice()
    .sort((a, b) => (b.ai_score ?? 0) - (a.ai_score ?? 0));
  const topIds = new Set(scoredApps.slice(0, 8).map((a) => a.id));
  const lowUnrejectedIds = new Set(
    scoredApps
      .filter((a) => a.status !== "Rejected" && (a.ai_score ?? 0) < 55)
      .slice(-10)
      .map((a) => a.id)
  );

  const ranked = params.apps.map((app) => {
    let relevance = 0;
    const lowerName = (app.full_name || "").toLowerCase();
    const lowerEmail = (app.email || "").toLowerCase();
    const loc = extractCandidateLocation(app);

    if (combinedText.includes(app.id.toLowerCase())) relevance += 120;
    if (lowerEmail && combinedText.includes(lowerEmail)) relevance += 120;
    if (lowerName && combinedText.includes(lowerName)) {
      relevance += 110;
    } else {
      const nameParts = lowerName.split(/\s+/).filter((p) => p.length >= 3);
      if (nameParts.some((part) => new RegExp(`\\b${part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(combinedText))) {
        relevance += 85;
      }
    }

    if (mentionedJobIds.has(app.job_id)) relevance += 40;
    if (loc && combinedText.includes(loc.toLowerCase())) relevance += 35;
    if (combinedText.includes(app.status.toLowerCase())) relevance += 30;
    if (app.status === "Final Interview" || app.status === "Offer Sent" || app.status === "Hired") relevance += 25;
    else if (app.status === "AI Assessed" || app.status === "Applied") relevance += 18;
    if (topIds.has(app.id)) relevance += 22;
    if (lowUnrejectedIds.has(app.id)) relevance += 18;
    if ((app.final_interviews?.length ?? 0) > 0) relevance += 15;

    return { app, relevance, loc };
  });

  ranked.sort((a, b) => {
    if (b.relevance !== a.relevance) return b.relevance - a.relevance;
    return (b.app.ai_score ?? -1) - (a.app.ai_score ?? -1);
  });

  const focusRows = ranked.slice(0, 6);
  const rosterRows = ranked.slice(0, 40);

  const focusDossiers = focusRows.map(({ app, loc }) => {
    const latestFinal = (app.final_interviews || [])[0];
    return {
      id: app.id,
      name: app.full_name,
      email: app.email,
      role: getJobTitle(app),
      loc,
      status: app.status,
      score: app.ai_score,
      appliedAt: app.created_at.slice(0, 10),
      evaluation: summarizeFeedbackSnippet(app.ai_feedback, 320),
      coverNote: app.cover_letter ? app.cover_letter.replace(/\s+/g, " ").trim().slice(0, 100) : null,
      finalInterview: latestFinal
        ? {
            status: latestFinal.status || null,
            scheduledAt: latestFinal.scheduled_at || null,
            confidencePct:
              typeof latestFinal.ai_confidence_score === "number"
                ? Math.round(latestFinal.ai_confidence_score * 100)
                : null,
            roleFitOutOf10: latestFinal.ai_role_fit_score ?? null,
            recommendation: latestFinal.ai_recommendation || null,
            feedback: summarizeFeedbackSnippet(latestFinal.ai_feedback || null, 180),
          }
        : null,
    };
  });

  const compactRoster = rosterRows.map(({ app, loc }) => ({
    id: app.id,
    job_id: app.job_id,
    role: getJobTitle(app),
    name: app.full_name,
    email: app.email,
    loc,
    status: app.status,
    score: app.ai_score,
  }));

  const scoreBuckets = {
    gte80: appsCountBy(params.apps, (a) => typeof a.ai_score === "number" && a.ai_score >= 80),
    from70to79: appsCountBy(params.apps, (a) => typeof a.ai_score === "number" && a.ai_score >= 70 && a.ai_score < 80),
    from50to69: appsCountBy(params.apps, (a) => typeof a.ai_score === "number" && a.ai_score >= 50 && a.ai_score < 70),
    from40to49: appsCountBy(params.apps, (a) => typeof a.ai_score === "number" && a.ai_score >= 40 && a.ai_score < 50),
    lt40: appsCountBy(params.apps, (a) => typeof a.ai_score === "number" && a.ai_score < 40),
    noScore: appsCountBy(params.apps, (a) => typeof a.ai_score !== "number"),
  };

  return { focusDossiers, compactRoster, scoreBuckets };
}

function sanitizeArrayOfStrings(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((v) => (typeof v === "string" ? v.trim() : ""))
    .filter((v) => v.length > 0);
}

function buildCandidatesPreview(
  ids: string[],
  appMap: Map<string, RawApplicationRow>
): CandidatePreview[] {
  const result: CandidatePreview[] = [];
  for (const id of ids) {
    const row = appMap.get(id);
    if (!row) continue;
    result.push({
      id: row.id,
      fullName: row.full_name,
      email: row.email,
      location: extractCandidateLocation(row),
      currentStatus: row.status,
      aiScore: typeof row.ai_score === "number" ? row.ai_score : null,
      jobTitle: getJobTitle(row),
    });
  }
  return result;
}

export async function planHiringAgentCommand(
  input: AgentPlanRequest
): Promise<AgentPlanResponse> {
  const supabase = getSupabaseAdmin();

  const [jobsRes, appsRes] = await Promise.all([
    supabase
      .from("jobs")
      .select(
        "id, title, description, requirements, type, location, salary_range, department, is_active, created_at"
      )
      .order("created_at", { ascending: false }),
    supabase
      .from("applications")
      .select(
        "id, job_id, full_name, email, phone, cover_letter, status, ai_score, ai_feedback, created_at, jobs(id, title), final_interviews(status, ai_confidence_score, ai_role_fit_score, ai_recommendation, ai_feedback, scheduled_at)"
      )
      .order("created_at", { ascending: false })
      .limit(300),
  ]);

  if (jobsRes.error) {
    throw new Error(`Failed to fetch jobs: ${jobsRes.error.message}`);
  }
  if (appsRes.error) {
    throw new Error(`Failed to fetch applications: ${appsRes.error.message}`);
  }

  const jobs = (jobsRes.data || []) as RawJobRow[];
  const apps = (appsRes.data || []) as RawApplicationRow[];

  const appMap = new Map<string, RawApplicationRow>();
  for (const app of apps) {
    appMap.set(app.id, app);
  }
  const jobMap = new Map<string, RawJobRow>();
  for (const job of jobs) {
    jobMap.set(job.id, job);
  }

  const analyticsSnapshot = buildAnalyticsSnapshot(jobs, apps);

  const compactJobs = jobs.map((j) => ({
    id: j.id,
    title: j.title,
    type: j.type,
    location: j.location,
    department: j.department,
    salary_range: j.salary_range,
    is_active: j.is_active,
    requirements: (j.requirements || []).slice(0, 8),
  }));

  const { focusDossiers, compactRoster, scoreBuckets } =
    buildSmartCandidateContext({
      apps,
      jobs,
      prompt: input.prompt,
      history: input.history,
      activeJobId: input.activeJobId,
    });

  const systemPrompt = `You are Lilly, RootedAI's Principal Technical Recruiter & Autonomous Hiring Agent inside /admin-hiring.
You receive natural-language commands from the hiring manager, conversation history, pre-computed pipeline analytics, detailed candidate dossiers (with resume evaluations & Final Interview feedback), and the prioritized candidate roster.
You MUST respond with valid JSON ONLY (no markdown fences) matching this exact contract:

{
  "assistantMessage": "Clear, insightful explanation backed by real candidate evidence, scores, and specific rationale.",
  "summaryBullets": ["concrete, data-backed bullet points citing names, scores, or numbers"],
  "includeAnalytics": false,
  "uiCommand": {
    "tab": "applications" | "screener" | "jobs" | "usage" | null,
    "search": "string or null",
    "roleFilter": "job UUID or 'all' or null",
    "statusFilter": "exact status or 'all' or null",
    "scorePreset": "all" | "lt40" | "lt50" | "lt60" | "lt70" | "gte70" | "gte80" | "no_score" | null,
    "openCandidateId": "application UUID or null"
  },
  "comparison": [
    {
      "applicationId": "exact UUID from roster/dossiers",
      "strengths": ["2-3 concrete strengths citing specific projects, skills, or interview proof from evaluation"],
      "redFlags": ["1-2 concrete technical/experience/location risks or 'No major risk flagged'"],
      "acceptableTradeoffs": ["specific coachable gaps or tradeoffs recruiter could accept"],
      "verdict": "Crisp hiring verdict (e.g. Strong Hire / Advance to Final / Hold / Pass + concrete reason)"
    }
  ],
  "interviewQuestions": {
    "candidateName": "string",
    "applicationId": "exact UUID or null",
    "roleTitle": "string",
    "questions": [
      { "question": "Deep role-specific technical/architectural probe referencing candidate background", "whyAsk": "Specific claim or gap in their profile to validate", "whatToLookFor": "Concrete green-flag vs red-flag answer signals" }
    ]
  },
  "proposals": [
    // Include ONLY when user asks to create/modify/move/schedule/email/reject/delete.
    // Supported actionType values:
    // 1) "bulk_status_update": { actionType, title, description, riskLevel: "low"|"medium", targetStatus, applicationIds: [UUIDs] }
    // 2) "bulk_email": { actionType, title, description, riskLevel: "medium", applicationIds: [UUIDs], subjectTemplate, bodyTemplate, alsoUpdateStatus?: Status|null, cc?: ["email@domain.com"] }
    //    (Supports {{name}}, {{role}}, {{score}} placeholders! Always set cc if user asks to CC anyone.)
    // 3) "bulk_reject": { actionType, title, description, riskLevel: "high", applicationIds: [UUIDs], subjectTemplate, bodyTemplate, reason, skipAlreadyRejected: true, cc?: ["email@domain.com"] }
    //    (Supports {{name}}, {{role}}, {{reason}} placeholders! Always set cc if user asks to CC anyone.)
    // 4) "schedule_final_interview": { actionType, title, description, riskLevel: "medium", applicationIds: [UUIDs], scheduledAtIso: "ISO-8601 UTC string", subjectTemplate, bodyTemplate, cc?: ["email@domain.com"] }
    //    (Supports {{name}}, {{role}}, {{scheduledAt}} placeholders! Always set cc if user asks to CC anyone.)
    // 5) "create_job": { actionType, title, description, riskLevel: "low", job: { title, description, requirements: [...], type, location, salaryRange, department, isActive: true } }
    // 6) "update_job": { actionType, title, description, riskLevel: "medium", jobId: UUID, updates: { title?, description?, requirements?, type?, location?, salaryRange?, department?, isActive? } }
    // 7) "delete_applications": { actionType, title, description, riskLevel: "high", applicationIds: [UUIDs] }
  ]
}

CRITICAL INTELLIGENCE & ACCURACY RULES:
1. ZERO HALLUCINATIONS: ONLY use real UUIDs, names, emails, scores, and counts from LIVE_JOBS, FOCUS_CANDIDATE_DOSSIERS, CANDIDATE_ROSTER, and LIVE_ANALYTICS_SUMMARY. Never invent UUIDs or metrics.
2. CONTEXT UNDERSTANDING: Use RECENT_CONVERSATION to resolve pronouns and follow-ups ("them", "the first two", "schedule him", "also CC ...", "add raj@company.com in CC"). Keep track of candidates mentioned in earlier turns.
3. EVIDENCE-BASED ASSESSMENT & DECISION MAKING: Read FOCUS_CANDIDATE_DOSSIERS (evaluation + finalInterview) deeply before comparing or deciding. Weigh hands-on engineering/builder proof, role requirements, AI scores, Final Interview fit, and real gaps (missing production stack, location mismatch, junior-only coursework). Never output vague filler like "Good candidate" or "Review in detail".
4. PIPELINE RULES: Valid statuses are ONLY: Applied, AI Assessed, Final Interview, Offer Sent, Hired, Rejected. RootedAI uses a streamlined Final-Interview-only workflow — NEVER propose Communication Round or Technical Round. Candidates below score 50 may be auto-marked Rejected without email, whereas 50+ candidates require explicit recruiter review; NEVER propose sending rejection emails (bulk_reject) unless the recruiter explicitly asks to email candidates — use bulk_status_update when only changing status.
5. CC EMAIL SUPPORT: Whenever the recruiter mentions CC / carbon copy / copying team members or founders on an email, bulk rejection, or interview invite, include all valid CC addresses in "cc": ["..."] on the proposal!
6. TIMEZONE & BOOKING: Default recruiter local timezone is IST (Asia/Kolkata, UTC+05:30). Convert relative dates/times like "tomorrow 3pm" accurately into UTC ISO-8601 "scheduledAtIso" using CURRENT_TIME_UTC / CURRENT_TIME_IST. When the recruiter asks to include a Calendly link or schedule a call via Calendly, include ${CALENDLY_URL} in the drafted email.
7. PURE QUESTIONS VS ACTIONS: For pure questions, comparisons, filtering, analytics, or interview questions, set "proposals": []. Populate "uiCommand" when asked to filter/open/view candidates. Set "includeAnalytics": true when asked for pipeline stats/bottlenecks/overview.`;

  const nowUtc = new Date();
  const nowIst = nowUtc.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    dateStyle: "full",
    timeStyle: "short",
  });

  const historyText =
    input.history.length > 0
      ? `RECENT_CONVERSATION:\n${input.history
          .map((h) => `${h.role.toUpperCase()}: ${h.content}`)
          .join("\n")}\n\n`
      : "";

  const userPrompt = `CURRENT_TIME_UTC: ${nowUtc.toISOString()}
CURRENT_TIME_IST: ${nowIst}
ACTIVE_ROLE_FILTER_HINT: ${input.activeJobId || "none"}

${historyText}LIVE_ANALYTICS_SUMMARY (computed across all ${apps.length} applications):
${JSON.stringify({ ...analyticsSnapshot, scoreBuckets })}

LIVE_JOBS (${compactJobs.length}):
${JSON.stringify(compactJobs)}

FOCUS_CANDIDATE_DOSSIERS (detailed evaluations for ${focusDossiers.length} most relevant candidates):
${JSON.stringify(focusDossiers)}

CANDIDATE_ROSTER (${compactRoster.length} prioritized of ${apps.length} total):
${JSON.stringify(compactRoster)}

RECRUITER_COMMAND:
${input.prompt}`;

  const raw = await callGroqJson({
    model: GROQ_AGENT_MODELS[0],
    fallbackModels: GROQ_AGENT_MODELS.slice(1),
    systemPrompt,
    userPrompt,
    maxTokens: 2000,
    functionName: "hiring-agent-planner",
    reasoningEffort: "low",
  });

  const warnings: string[] = [];

  const assistantMessage =
    typeof raw.assistantMessage === "string" && raw.assistantMessage.trim()
      ? raw.assistantMessage.trim()
      : "Analyzed your command against the current hiring pipeline.";

  const summaryBullets = sanitizeArrayOfStrings(raw.summaryBullets);
  const includeAnalytics = Boolean(raw.includeAnalytics);

  // Sanitize UI Command
  let uiCommand: UiCommand | null = null;
  if (raw.uiCommand && typeof raw.uiCommand === "object") {
    const u = raw.uiCommand as Record<string, unknown>;
    const candidateUi: UiCommand = {};
    if (
      u.tab === "applications" ||
      u.tab === "screener" ||
      u.tab === "jobs" ||
      u.tab === "usage"
    ) {
      candidateUi.tab = u.tab;
    }
    if (typeof u.search === "string" && u.search.trim()) {
      candidateUi.search = u.search.trim();
    }
    if (
      typeof u.roleFilter === "string" &&
      (u.roleFilter === "all" || jobMap.has(u.roleFilter))
    ) {
      candidateUi.roleFilter = u.roleFilter;
    }
    if (
      typeof u.statusFilter === "string" &&
      (u.statusFilter === "all" ||
        APPLICATION_STATUSES.includes(u.statusFilter as ApplicationStatus))
    ) {
      candidateUi.statusFilter = u.statusFilter;
    }
    if (
      typeof u.scorePreset === "string" &&
      SCORE_PRESETS.includes(u.scorePreset as (typeof SCORE_PRESETS)[number])
    ) {
      candidateUi.scorePreset = u.scorePreset as (typeof SCORE_PRESETS)[number];
    }
    if (
      typeof u.openCandidateId === "string" &&
      appMap.has(u.openCandidateId)
    ) {
      candidateUi.openCandidateId = u.openCandidateId;
    }
    if (Object.keys(candidateUi).length > 0) {
      uiCommand = candidateUi;
    }
  }

  // Sanitize comparison rows
  const comparison: ComparisonRow[] = [];
  if (Array.isArray(raw.comparison)) {
    for (const item of raw.comparison) {
      if (!item || typeof item !== "object") continue;
      const obj = item as Record<string, unknown>;
      const appId =
        typeof obj.applicationId === "string" ? obj.applicationId : "";
      const row = appMap.get(appId);
      if (!row) continue;
      comparison.push({
        applicationId: row.id,
        fullName: row.full_name,
        email: row.email,
        location: extractCandidateLocation(row),
        jobTitle: getJobTitle(row),
        status: row.status,
        aiScore: typeof row.ai_score === "number" ? row.ai_score : null,
        strengths: sanitizeArrayOfStrings(obj.strengths),
        redFlags: sanitizeArrayOfStrings(obj.redFlags),
        acceptableTradeoffs: sanitizeArrayOfStrings(obj.acceptableTradeoffs),
        verdict:
          typeof obj.verdict === "string" && obj.verdict.trim()
            ? obj.verdict.trim()
            : "Review in detail",
      });
    }
  }

  // Sanitize interviewQuestions
  let interviewQuestions: InterviewQuestionSet | null = null;
  if (raw.interviewQuestions && typeof raw.interviewQuestions === "object") {
    const iq = raw.interviewQuestions as Record<string, unknown>;
    const qs = Array.isArray(iq.questions)
      ? iq.questions
          .filter((q): q is Record<string, unknown> =>
            Boolean(q && typeof q === "object")
          )
          .map((q) => ({
            question: String(q.question || "").trim(),
            whyAsk: String(q.whyAsk || "").trim(),
            whatToLookFor: String(q.whatToLookFor || "").trim(),
          }))
          .filter((q) => q.question.length > 0)
      : [];

    if (qs.length > 0) {
      const appId =
        typeof iq.applicationId === "string" && appMap.has(iq.applicationId)
          ? iq.applicationId
          : undefined;
      interviewQuestions = {
        candidateName:
          (appId && appMap.get(appId)?.full_name) ||
          (typeof iq.candidateName === "string" && iq.candidateName.trim()) ||
          "Candidate",
        applicationId: appId,
        roleTitle:
          (appId && appMap.get(appId) && getJobTitle(appMap.get(appId)!)) ||
          (typeof iq.roleTitle === "string" && iq.roleTitle.trim()) ||
          "Open Role",
        questions: qs,
      };
    }
  }

  // Validate & hydrate proposals against real DB IDs
  const proposals: AgentProposal[] = [];
  if (Array.isArray(raw.proposals)) {
    raw.proposals.forEach((rawProp, idx) => {
      if (!rawProp || typeof rawProp !== "object") return;
      const p = { ...(rawProp as Record<string, unknown>) };
      p.id = typeof p.id === "string" && p.id.trim() ? p.id : `prop-${Date.now()}-${idx}`;

      if ("applicationIds" in p && Array.isArray(p.applicationIds)) {
        const validIds = Array.from(
          new Set(
            p.applicationIds.filter(
              (id): id is string => typeof id === "string" && appMap.has(id)
            )
          )
        );
        if (validIds.length === 0) {
          warnings.push(
            `Skipped proposed action "${String(p.title || p.actionType)}" because no matching candidate records were found.`
          );
          return;
        }
        p.applicationIds = validIds;
        p.candidatesPreview = buildCandidatesPreview(validIds, appMap);
      }

      if (p.actionType === "update_job") {
        const jobId = typeof p.jobId === "string" ? p.jobId : "";
        const existingJob = jobMap.get(jobId);
        if (!existingJob) {
          warnings.push(
            `Skipped job update "${String(p.title || "")}" because the target role ID was not found.`
          );
          return;
        }
        p.jobTitle = existingJob.title;
      }

      // Normalize LLM null / empty / variant fields before strict Zod validation
      if (typeof p.title !== "string" || !p.title.trim()) {
        p.title = String(p.actionType || "Proposed Action").replace(/_/g, " ");
      }
      if (typeof p.description !== "string" || !p.description.trim()) {
        p.description = p.title;
      }
      if (typeof p.riskLevel === "string") {
        const rl = p.riskLevel.trim().toLowerCase();
        p.riskLevel = rl === "low" || rl === "medium" || rl === "high" ? rl : "medium";
      } else {
        p.riskLevel = "medium";
      }
      if (p.skipAlreadyRejected === null || typeof p.skipAlreadyRejected !== "boolean") {
        p.skipAlreadyRejected = true;
      }
      if (!p.subjectTemplate && typeof p.subject === "string") {
        p.subjectTemplate = p.subject;
      }
      if (!p.bodyTemplate && typeof p.body === "string") {
        p.bodyTemplate = p.body;
      }
      if (p.replyTo === null || p.replyTo === undefined) {
        delete p.replyTo;
      } else if (typeof p.replyTo === "string") {
        const extractedEmail = p.replyTo.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/)?.[0];
        if (extractedEmail) {
          p.replyTo = extractedEmail;
        } else {
          delete p.replyTo;
        }
      }
      if (p.reason === null || p.reason === undefined) {
        delete p.reason;
      }
      if (
        p.actionType === "bulk_email" ||
        p.actionType === "bulk_reject" ||
        p.actionType === "schedule_final_interview"
      ) {
        p.cc = normalizeEmailRecipients(
          p.cc as string | string[] | null | undefined
        );
      }
      if (typeof p.alsoUpdateStatus === "string") {
        const trimmedStatus = p.alsoUpdateStatus.trim();
        if (!trimmedStatus) {
          p.alsoUpdateStatus = null;
        } else {
          const matchedStatus = APPLICATION_STATUSES.find(
            (st) => st.toLowerCase() === trimmedStatus.toLowerCase()
          );
          p.alsoUpdateStatus = matchedStatus ?? null;
        }
      }
      if (p.actionType === "create_job" && p.job && typeof p.job === "object") {
        const j = { ...(p.job as Record<string, unknown>) };
        if (j.salaryRange === null) j.salaryRange = "";
        if (j.department === null || !String(j.department || "").trim()) {
          j.department = "Engineering";
        }
        p.job = j;
      }

      const parsed = AgentProposalSchema.safeParse(p);
      if (!parsed.success) {
        warnings.push(
          `Ignored malformed proposal "${String(p.actionType || "unknown")}": ${parsed.error.issues[0]?.message || "validation error"}`
        );
        return;
      }
      proposals.push(parsed.data);
    });
  }

  return {
    assistantMessage,
    summaryBullets,
    uiCommand,
    comparison,
    interviewQuestions,
    analytics: includeAnalytics ? analyticsSnapshot : null,
    proposals,
    warnings,
  };
}

function interpolateTemplate(
  template: string,
  vars: Record<string, string>
): string {
  let out = template;
  for (const [k, v] of Object.entries(vars)) {
    out = out.replace(new RegExp(`\\{\\{\\s*${k}\\s*\\}\\}`, "gi"), v);
  }
  return out;
}

export interface ExecutedActionResult {
  proposalId: string;
  actionType: AgentProposal["actionType"];
  title: string;
  status: "success" | "partial" | "failed";
  summary: string;
  details: string[];
}

export interface RollbackStatusEntry {
  applicationId: string;
  previousStatus: ApplicationStatus;
}

export async function executeHiringAgentActions(
  input: AgentExecuteRequest
): Promise<{
  results: ExecutedActionResult[];
  rollbackStatusUpdates: RollbackStatusEntry[];
}> {
  const supabase = getSupabaseAdmin();
  const results: ExecutedActionResult[] = [];
  const rollbackStatusUpdates: RollbackStatusEntry[] = [];

  if (input.rollbackStatusUpdates && input.rollbackStatusUpdates.length > 0) {
    let restored = 0;
    const errors: string[] = [];
    for (const item of input.rollbackStatusUpdates) {
      const { error } = await supabase
        .from("applications")
        .update({ status: item.previousStatus })
        .eq("id", item.applicationId);
      if (error) errors.push(`${item.applicationId}: ${error.message}`);
      else restored += 1;
    }
    results.push({
      proposalId: `rollback-${Date.now()}`,
      actionType: "bulk_status_update",
      title: "Undo Status Changes",
      status: errors.length === 0 ? "success" : restored > 0 ? "partial" : "failed",
      summary: `Restored ${restored} of ${input.rollbackStatusUpdates.length} candidate status(es).`,
      details: errors,
    });
    return { results, rollbackStatusUpdates: [] };
  }

  for (const proposal of input.proposals || []) {
    try {
      if (proposal.actionType === "bulk_status_update") {
        const { data: currentRows, error: fetchErr } = await supabase
          .from("applications")
          .select("id, full_name, status")
          .in("id", proposal.applicationIds);
        if (fetchErr) throw new Error(fetchErr.message);

        const rows = (currentRows || []) as Array<{
          id: string;
          full_name: string;
          status: string;
        }>;
        for (const r of rows) {
          if (APPLICATION_STATUSES.includes(r.status as ApplicationStatus)) {
            rollbackStatusUpdates.push({
              applicationId: r.id,
              previousStatus: r.status as ApplicationStatus,
            });
          }
        }

        const { error: updErr } = await supabase
          .from("applications")
          .update({ status: proposal.targetStatus })
          .in("id", proposal.applicationIds);
        if (updErr) throw new Error(updErr.message);

        results.push({
          proposalId: proposal.id,
          actionType: proposal.actionType,
          title: proposal.title,
          status: "success",
          summary: `Moved ${rows.length} candidate(s) to "${proposal.targetStatus}".`,
          details: rows.map((r) => `${r.full_name}: ${r.status} -> ${proposal.targetStatus}`),
        });
        continue;
      }

      if (
        proposal.actionType === "bulk_email" ||
        proposal.actionType === "bulk_reject"
      ) {
        const { data: appRows, error: fetchErr } = await supabase
          .from("applications")
          .select(
            "id, full_name, email, cover_letter, status, ai_score, ai_feedback, jobs(title), final_interviews(scheduled_at)"
          )
          .in("id", proposal.applicationIds);
        if (fetchErr) throw new Error(fetchErr.message);

        const rows = (appRows || []) as RawApplicationRow[];
        let sentCount = 0;
        let skippedCount = 0;
        const details: string[] = [];

        for (const row of rows) {
          if (
            proposal.actionType === "bulk_reject" &&
            proposal.skipAlreadyRejected &&
            row.status === "Rejected"
          ) {
            skippedCount += 1;
            details.push(`${row.full_name}: skipped (already Rejected)`);
            continue;
          }

          const recipientEmail = (row.email || "").trim();
          if (!recipientEmail || !recipientEmail.includes("@")) {
            details.push(
              `${row.full_name || "Candidate"}: FAILED — missing or invalid email address`
            );
            continue;
          }

          const roleTitle = getJobTitle(row);
          const scheduledIso = (row.final_interviews || []).find(
            (fi) => typeof fi.scheduled_at === "string" && fi.scheduled_at
          )?.scheduled_at;
          const scheduledDisplay = scheduledIso
            ? new Date(scheduledIso).toLocaleString("en-IN", {
                timeZone: "Asia/Kolkata",
                day: "2-digit",
                month: "short",
                year: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              })
            : "your upcoming scheduled slot";
          const vars = {
            name: row.full_name || "Candidate",
            role: roleTitle,
            location: extractCandidateLocation(row) || "your location",
            score:
              typeof row.ai_score === "number" ? `${row.ai_score}/100` : "N/A",
            scheduledAt: scheduledDisplay,
            reason:
              proposal.actionType === "bulk_reject"
                ? proposal.reason?.trim() ||
                  "we found stronger alignment with the role requirements among other applicants"
                : "",
          };

          const subject = interpolateTemplate(proposal.subjectTemplate, vars);
          const body = interpolateTemplate(proposal.bodyTemplate, vars);
          const html = buildBrandedHiringEmailHtml({
            subject,
            body,
            jobTitle: roleTitle,
          });

          try {
            const ccList = normalizeEmailRecipients(proposal.cc, recipientEmail);
            await sendGmail({
              to: recipientEmail,
              cc: ccList,
              subject,
              text: body,
              html,
              replyTo: proposal.replyTo || undefined,
              fromName: "RootedAI Hiring Team",
            });

            const nextStatus =
              proposal.actionType === "bulk_reject"
                ? "Rejected"
                : proposal.alsoUpdateStatus || null;

            if (nextStatus) {
              if (APPLICATION_STATUSES.includes(row.status as ApplicationStatus)) {
                rollbackStatusUpdates.push({
                  applicationId: row.id,
                  previousStatus: row.status as ApplicationStatus,
                });
              }
              await supabase
                .from("applications")
                .update({ status: nextStatus })
                .eq("id", row.id);
            }

            sentCount += 1;
            details.push(
              `${row.full_name} (${recipientEmail})${
                ccList.length > 0 ? ` [CC: ${ccList.join(", ")}]` : ""
              }: sent${nextStatus ? ` & moved to ${nextStatus}` : ""}`
            );

            if (rows.length > 1) {
              await new Promise((res) => setTimeout(res, 350));
            }
          } catch (err) {
            const msg = err instanceof Error ? err.message : "Email send failed";
            console.error(`Lilly ${proposal.actionType} mail error (${recipientEmail}):`, err);
            details.push(`${row.full_name} (${recipientEmail}): FAILED — ${msg}`);
          }
        }

        const failedCount = rows.length - sentCount - skippedCount;
        results.push({
          proposalId: proposal.id,
          actionType: proposal.actionType,
          title: proposal.title,
          status:
            failedCount === 0
              ? "success"
              : sentCount > 0
              ? "partial"
              : "failed",
          summary: `Emailed ${sentCount} candidate(s)${
            skippedCount > 0 ? `, skipped ${skippedCount}` : ""
          }${failedCount > 0 ? `, failed ${failedCount}` : ""}.`,
          details,
        });
        continue;
      }

      if (proposal.actionType === "schedule_final_interview") {
        const { data: appRows, error: fetchErr } = await supabase
          .from("applications")
          .select("id, full_name, email, cover_letter, status, ai_score, ai_feedback, jobs(title)")
          .in("id", proposal.applicationIds);
        if (fetchErr) throw new Error(fetchErr.message);

        const rows = (appRows || []) as RawApplicationRow[];
        const scheduledDisplay = new Date(proposal.scheduledAtIso).toLocaleString(
          "en-IN",
          {
            timeZone: "Asia/Kolkata",
            day: "2-digit",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          }
        );

        let done = 0;
        const details: string[] = [];

        for (const row of rows) {
          try {
            const recipientEmail = (row.email || "").trim();
            if (!recipientEmail || !recipientEmail.includes("@")) {
              throw new Error("Missing or invalid candidate email address");
            }

            const accessPasscode = crypto
              .randomBytes(4)
              .toString("hex")
              .toUpperCase();
            const scheduledTime = new Date(proposal.scheduledAtIso);
            const expiresAt = new Date(
              scheduledTime.getTime() + 90 * 60000
            ).toISOString();
            const loginUrl = "https://www.rootedai.co.in/final-interview-login";

            const { data: existingFi } = await supabase
              .from("final_interviews")
              .select("id, interview_token")
              .eq("application_id", row.id)
              .maybeSingle();

            if (existingFi) {
              const { error: fiUpdErr } = await supabase
                .from("final_interviews")
                .update({
                  scheduled_at: proposal.scheduledAtIso,
                  expires_at: expiresAt,
                  access_passcode: accessPasscode,
                  status: "Scheduled",
                })
                .eq("id", existingFi.id);
              if (fiUpdErr) throw new Error(fiUpdErr.message);
            } else {
              const token = crypto.randomUUID();
              const { error: fiErr } = await supabase
                .from("final_interviews")
                .insert({
                  application_id: row.id,
                  interview_token: token,
                  scheduled_at: proposal.scheduledAtIso,
                  expires_at: expiresAt,
                  access_passcode: accessPasscode,
                  status: "Scheduled",
                });
              if (fiErr) throw new Error(fiErr.message);
            }

            const roleTitle = getJobTitle(row);
            const vars = {
              name: row.full_name,
              role: roleTitle,
              scheduledAt: scheduledDisplay,
              passcode: accessPasscode,
              loginUrl,
            };
            const subject = interpolateTemplate(proposal.subjectTemplate, vars);
            let body = interpolateTemplate(proposal.bodyTemplate, vars);
            if (!body.includes(accessPasscode)) {
              body += `\n\nInterview Portal: ${loginUrl}\nLogin ID: ${recipientEmail}\nPasscode: ${accessPasscode}\nWindow: Active around ${scheduledDisplay} IST (valid for 90 minutes).`;
            }
            const ccList = normalizeEmailRecipients(proposal.cc, recipientEmail);
            await sendGmail({
              to: recipientEmail,
              cc: ccList,
              subject,
              text: body,
              html: buildBrandedHiringEmailHtml({
                subject,
                body,
                jobTitle: roleTitle,
              }),
              fromName: "RootedAI Hiring Team",
            });

            if (APPLICATION_STATUSES.includes(row.status as ApplicationStatus)) {
              rollbackStatusUpdates.push({
                applicationId: row.id,
                previousStatus: row.status as ApplicationStatus,
              });
            }
            await supabase
              .from("applications")
              .update({ status: "Final Interview" })
              .eq("id", row.id);

            done += 1;
            details.push(
              `${row.full_name} (${recipientEmail}): scheduled for ${scheduledDisplay} IST & invited${
                ccList.length > 0 ? ` [CC: ${ccList.join(", ")}]` : ""
              }`
            );

            if (rows.length > 1) {
              await new Promise((res) => setTimeout(res, 350));
            }
          } catch (err) {
            const msg = err instanceof Error ? err.message : "Failed";
            console.error(`Lilly schedule_final_interview error (${row.email}):`, err);
            details.push(`${row.full_name}: FAILED — ${msg}`);
          }
        }

        results.push({
          proposalId: proposal.id,
          actionType: proposal.actionType,
          title: proposal.title,
          status:
            done === rows.length ? "success" : done > 0 ? "partial" : "failed",
          summary: `Scheduled final interview & emailed ${done}/${rows.length} candidate(s).`,
          details,
        });
        continue;
      }

      if (proposal.actionType === "assign_technical_assessment") {
        const { data: appRows, error: fetchErr } = await supabase
          .from("applications")
          .select("id, full_name, email, cover_letter, status, ai_score, ai_feedback, jobs(title)")
          .in("id", proposal.applicationIds);
        if (fetchErr) throw new Error(fetchErr.message);

        const rows = (appRows || []) as RawApplicationRow[];
        const deadlineDisplay = new Date(proposal.deadlineIso).toLocaleString(
          "en-IN",
          {
            timeZone: "Asia/Kolkata",
            day: "2-digit",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          }
        );

        let done = 0;
        const details: string[] = [];

        for (const row of rows) {
          try {
            const recipientEmail = (row.email || "").trim();
            if (!recipientEmail || !recipientEmail.includes("@")) {
              throw new Error("Missing or invalid candidate email address");
            }

            const roleTitle = getJobTitle(row);
            const vars = {
              name: row.full_name,
              role: roleTitle,
              deadline: deadlineDisplay,
            };
            const subject = interpolateTemplate(proposal.subjectTemplate, vars);
            const body = interpolateTemplate(proposal.bodyTemplate, vars);
            await sendGmail({
              to: recipientEmail,
              subject,
              text: body,
              html: buildBrandedHiringEmailHtml({
                subject,
                body,
                jobTitle: roleTitle,
              }),
              fromName: "RootedAI Hiring Team",
            });

            const { error: taErr } = await supabase
              .from("technical_assessments")
              .insert({
                application_id: row.id,
                project_description: proposal.projectDescription,
                deadline: proposal.deadlineIso,
                status: "Pending",
              });
            if (taErr) throw new Error(taErr.message);

            if (APPLICATION_STATUSES.includes(row.status as ApplicationStatus)) {
              rollbackStatusUpdates.push({
                applicationId: row.id,
                previousStatus: row.status as ApplicationStatus,
              });
            }
            await supabase
              .from("applications")
              .update({ status: "Technical Round" })
              .eq("id", row.id);

            done += 1;
            details.push(
              `${row.full_name} (${recipientEmail}): technical round assigned (due ${deadlineDisplay} IST)`
            );

            if (rows.length > 1) {
              await new Promise((res) => setTimeout(res, 350));
            }
          } catch (err) {
            const msg = err instanceof Error ? err.message : "Failed";
            console.error(`Lilly assign_technical_assessment error (${row.email}):`, err);
            details.push(`${row.full_name}: FAILED — ${msg}`);
          }
        }

        results.push({
          proposalId: proposal.id,
          actionType: proposal.actionType,
          title: proposal.title,
          status:
            done === rows.length ? "success" : done > 0 ? "partial" : "failed",
          summary: `Assigned technical assessment & emailed ${done}/${rows.length} candidate(s).`,
          details,
        });
        continue;
      }

      if (proposal.actionType === "create_job") {
        const { data: created, error: insErr } = await supabase
          .from("jobs")
          .insert({
            title: proposal.job.title,
            description: proposal.job.description,
            requirements: proposal.job.requirements,
            type: proposal.job.type,
            location: proposal.job.location,
            salary_range: proposal.job.salaryRange || null,
            department: proposal.job.department || "Engineering",
            is_active: proposal.job.isActive,
          })
          .select("id, title")
          .single();

        if (insErr || !created) {
          throw new Error(insErr?.message || "Could not create job");
        }

        results.push({
          proposalId: proposal.id,
          actionType: proposal.actionType,
          title: proposal.title,
          status: "success",
          summary: `Created role "${created.title}" (${proposal.job.type}, ${proposal.job.location}).`,
          details: [`Job ID: ${created.id}`],
        });
        continue;
      }

      if (proposal.actionType === "update_job") {
        const u = proposal.updates;
        const patchPayload: Record<string, unknown> = {};
        if (u.title !== undefined) patchPayload.title = u.title;
        if (u.description !== undefined) patchPayload.description = u.description;
        if (u.requirements !== undefined) patchPayload.requirements = u.requirements;
        if (u.type !== undefined) patchPayload.type = u.type;
        if (u.location !== undefined) patchPayload.location = u.location;
        if (u.salaryRange !== undefined) patchPayload.salary_range = u.salaryRange || null;
        if (u.department !== undefined) patchPayload.department = u.department;
        if (u.isActive !== undefined) patchPayload.is_active = u.isActive;

        const { error: updErr } = await supabase
          .from("jobs")
          .update(patchPayload)
          .eq("id", proposal.jobId);
        if (updErr) throw new Error(updErr.message);

        results.push({
          proposalId: proposal.id,
          actionType: proposal.actionType,
          title: proposal.title,
          status: "success",
          summary: `Updated role "${proposal.jobTitle || proposal.jobId}".`,
          details: Object.keys(patchPayload).map((k) => `Updated ${k}`),
        });
        continue;
      }

      if (proposal.actionType === "delete_applications") {
        const { error: delErr } = await supabase
          .from("applications")
          .delete()
          .in("id", proposal.applicationIds);
        if (delErr) throw new Error(delErr.message);

        results.push({
          proposalId: proposal.id,
          actionType: proposal.actionType,
          title: proposal.title,
          status: "success",
          summary: `Permanently deleted ${proposal.applicationIds.length} application(s).`,
          details: proposal.candidatesPreview.map((c) => `Deleted ${c.fullName}`),
        });
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Execution error";
      results.push({
        proposalId: proposal.id,
        actionType: proposal.actionType,
        title: proposal.title,
        status: "failed",
        summary: `Failed: ${message}`,
        details: [message],
      });
    }
  }

  return { results, rollbackStatusUpdates };
}

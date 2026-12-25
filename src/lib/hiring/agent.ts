import crypto from "node:crypto";
import { z } from "zod";
import { normalizeEmailRecipients, sendGmail } from "@/lib/email/gmail";
import {
  analyzeResumeForRole,
  buildBrandedHiringEmailHtml,
  callGroqJson,
  extractResumeContent,
  formatInsightFeedback,
  GROQ_AGENT_MODELS,
  GroqRateLimitError,
  JobRecordSchema,
} from "@/lib/hiring/resume-analyzer";
import {
  CRM_PROPOSAL_ACTION_TYPES,
  CrmProposalSchemas,
  executeCrmProposal,
  fetchCompactCrmContext,
  normalizeCrmProposalFields,
  sanitizeCrmUiCommand,
  type CrmUiCommand,
} from "@/lib/leads/agent-module";
import type { EnrichedProspect } from "@/lib/leads/pipeline";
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
  workspaceScope: z
    .enum(["hiring", "leads", "both"])
    .optional()
    .default("hiring"),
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
    replyTo: z.string().trim().email().optional().or(z.literal("")),
    cc: z.array(z.string().trim().email()).max(20).optional().default([]),
    candidatesPreview: z.array(CandidatePreviewSchema).default([]),
  }),
  z.object({
    id: z.string(),
    actionType: z.literal("rerun_ai_round"),
    title: z.string(),
    description: z.string(),
    riskLevel: z.enum(["low", "medium", "high"]).default("low"),
    round: z.enum(["resume", "final_interview"]),
    scope: z
      .enum(["all", "applied", "ai_assessed", "final_interview", "rejected", "specific"])
      .optional(),
    applicationIds: z.array(z.string().uuid()).min(1).max(500),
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
      technicalProblemStatement: z.string().trim().max(6000).optional(),
      enhanceWithAi: z.boolean().optional().default(true),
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
      technicalProblemStatement: z.string().trim().max(6000).optional(),
      enhanceDescription: z.boolean().optional().default(false),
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
  ...CrmProposalSchemas,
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

export interface DeepInspectCandidate {
  applicationId: string;
  fullName: string;
  email: string;
  roleTitle: string;
  status: string;
  aiScore: number | null;
  location: string | null;
  portfolioUrl: string | null;
  coverLetter: string | null;
  resumeSignedUrl: string | null;
  resumeText: string | null;
  finalInterview: {
    status: string | null;
    scheduledAt: string | null;
    recommendation: string | null;
    roleFitScore: number | null;
    confidencePct: number | null;
    feedback: string | null;
    transcript: string | null;
  } | null;
}

export interface AgentMetricItem {
  label: string;
  value: string;
  subtext?: string;
  tone?: "default" | "accent" | "success" | "warning" | "danger";
}

export interface AgentDataTableColumn {
  key: string;
  label: string;
  align?: "left" | "center" | "right";
  kind?: "text" | "score" | "status" | "badge" | "date";
}

export type { CrmUiCommand };

export interface AgentDataTableRow {
  applicationId?: string;
  leadId?: string;
  cells: Record<string, string | number | null>;
}

export interface AgentDataTable {
  title: string;
  subtitle?: string;
  columns: AgentDataTableColumn[];
  rows: AgentDataTableRow[];
}

export interface AgentPlanResponse {
  assistantMessage: string;
  summaryBullets: string[];
  uiCommand: UiCommand | null;
  crmUiCommand?: CrmUiCommand | null;
  comparison: ComparisonRow[];
  interviewQuestions: InterviewQuestionSet | null;
  analytics: HiringAnalyticsSnapshot | null;
  metrics: AgentMetricItem[];
  tables: AgentDataTable[];
  deepInspect: DeepInspectCandidate[];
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
  technical_problem_statement?: string | null;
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
  resume_url?: string | null;
  resume_text?: string | null;
  portfolio_url?: string | null;
  status: string;
  ai_score: number | null;
  ai_feedback: string | null;
  created_at: string;
  jobs: { id?: string; title?: string } | Array<{ id?: string; title?: string }> | null;
  interviews?: Array<{ ai_score?: number | null }>;
  technical_assessments?: Array<{ status?: string; ai_score?: number | null }>;
  final_interviews?: Array<{
    id?: string;
    status?: string;
    ai_confidence_score?: number | null;
    ai_role_fit_score?: number | null;
    ai_recommendation?: string | null;
    ai_feedback?: string | null;
    scheduled_at?: string | null;
    transcript?: string | null;
    created_at?: string | null;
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

  const topMatch = ranked[0];
  return {
    focusDossiers,
    compactRoster,
    scoreBuckets,
    topFocusApp: topMatch?.app ?? null,
    topFocusRelevance: topMatch?.relevance ?? 0,
  };
}

function shouldIncludeDeepInspectContext(prompt: string): boolean {
  const lower = prompt.toLowerCase();
  return /\b(resume|cv|transcript|inspect|deep|portfolio|cover letter|github|linkedin|links|full text|read|download|open resume|interview transcript)\b/.test(
    lower
  );
}

function normalizeResumesStoragePath(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  const marker = "/resumes/";
  const idx = trimmed.indexOf(marker);
  if (idx >= 0) {
    return trimmed.slice(idx + marker.length).split("?")[0];
  }
  return trimmed.replace(/^resumes\//i, "");
}

async function resolveSignedResumeUrl(
  supabase: ReturnType<typeof getSupabaseAdmin>,
  resumeUrl?: string | null
): Promise<string | null> {
  if (!resumeUrl || !resumeUrl.trim()) return null;
  const trimmed = resumeUrl.trim();
  if (/^https?:\/\//i.test(trimmed) && !trimmed.includes("/storage/v1/object/")) {
    return trimmed;
  }
  try {
    const storagePath = normalizeResumesStoragePath(trimmed);
    const { data, error } = await supabase.storage
      .from("resumes")
      .createSignedUrl(storagePath, 3600);
    if (error || !data?.signedUrl) {
      return /^https?:\/\//i.test(trimmed) ? trimmed : null;
    }
    return data.signedUrl;
  } catch {
    return /^https?:\/\//i.test(trimmed) ? trimmed : null;
  }
}

async function hydrateDeepInspectCandidates(
  supabase: ReturnType<typeof getSupabaseAdmin>,
  ids: string[],
  appMap: Map<string, RawApplicationRow>
): Promise<DeepInspectCandidate[]> {
  const uniqueIds = Array.from(new Set(ids)).slice(0, 3);
  const resolved = await Promise.all(
    uniqueIds.map(async (id): Promise<DeepInspectCandidate | null> => {
      const row = appMap.get(id);
      if (!row) return null;
      const latestFinal = (row.final_interviews || [])[0];
      const resumeSignedUrl = await resolveSignedResumeUrl(supabase, row.resume_url);
      return {
        applicationId: row.id,
        fullName: row.full_name,
        email: row.email,
        roleTitle: getJobTitle(row),
        status: row.status,
        aiScore: typeof row.ai_score === "number" ? row.ai_score : null,
        location: extractCandidateLocation(row),
        portfolioUrl: row.portfolio_url?.trim() || null,
        coverLetter: row.cover_letter ? row.cover_letter.trim().slice(0, 4000) : null,
        resumeSignedUrl,
        resumeText: row.resume_text ? row.resume_text.trim().slice(0, 12000) : null,
        finalInterview: latestFinal
          ? {
              status: latestFinal.status || null,
              scheduledAt: latestFinal.scheduled_at || null,
              recommendation: latestFinal.ai_recommendation || null,
              roleFitScore: latestFinal.ai_role_fit_score ?? null,
              confidencePct:
                typeof latestFinal.ai_confidence_score === "number"
                  ? Math.round(latestFinal.ai_confidence_score * 100)
                  : null,
              feedback: latestFinal.ai_feedback || null,
              transcript: latestFinal.transcript
                ? latestFinal.transcript.trim().slice(0, 12000)
                : null,
            }
          : null,
      };
    })
  );
  return resolved.filter((item): item is DeepInspectCandidate => item !== null);
}

function sanitizeArrayOfStrings(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((v) => (typeof v === "string" ? v.trim() : ""))
    .filter((v) => v.length > 0);
}

function inferColumnKind(key: string, label: string): AgentDataTableColumn["kind"] {
  const joined = `${key} ${label}`.toLowerCase();
  if (/(score|fit|pct|percent|confidence)/.test(joined)) return "score";
  if (/(status|stage|recommendation|verdict)/.test(joined)) return "status";
  if (/(role|type|location|round)/.test(joined)) return "badge";
  if (/(date|applied|scheduled)/.test(joined)) return "date";
  return "text";
}

function matchCandidateByCellValues(
  cells: Record<string, string | number | null>,
  apps: RawApplicationRow[]
): string | undefined {
  const nameOrEmailValues = Object.entries(cells)
    .filter(([k]) => /(name|candidate|applicant|email)/i.test(k))
    .map(([, v]) => (typeof v === "string" ? v.trim().toLowerCase() : ""))
    .filter((v) => v.length >= 3);

  for (const needle of nameOrEmailValues) {
    const exact = apps.find(
      (a) =>
        a.full_name.trim().toLowerCase() === needle ||
        a.email.trim().toLowerCase() === needle
    );
    if (exact) return exact.id;
  }
  return undefined;
}

function extractFallbackMarkdownTables(
  text: string,
  apps: RawApplicationRow[]
): { cleanedText: string; extractedTables: AgentDataTable[] } {
  const lines = text.split(/\r?\n/);
  const extractedTables: AgentDataTable[] = [];
  const keptLines: string[] = [];

  let i = 0;
  while (i < lines.length) {
    const line = lines[i].trim();
    const nextLine = (lines[i + 1] || "").trim();
    const isHeaderRow = line.includes("|") && line.replace(/[^|]/g, "").length >= 2;
    const isSeparatorRow =
      nextLine.includes("|") && /^\|?[\s:-]+(\|[\s:-]+)+\|?$/.test(nextLine);

    if (isHeaderRow && isSeparatorRow) {
      const splitPipeRow = (rowStr: string): string[] =>
        rowStr
          .replace(/^\|/, "")
          .replace(/\|$/, "")
          .split("|")
          .map((c) => c.trim());

      const headers = splitPipeRow(line);
      const columns: AgentDataTableColumn[] = headers.map((label, idx) => {
        const key =
          label
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "_")
            .replace(/^_|_$/g, "") || `col_${idx + 1}`;
        const kind = inferColumnKind(key, label);
        return {
          key,
          label: label || `Column ${idx + 1}`,
          align: kind === "score" ? "right" : "left",
          kind,
        };
      });

      const rows: AgentDataTableRow[] = [];
      i += 2;
      while (i < lines.length && lines[i].trim().includes("|")) {
        const rawCells = splitPipeRow(lines[i].trim());
        const cells: Record<string, string | number | null> = {};
        columns.forEach((col, cIdx) => {
          const val = rawCells[cIdx] ?? "";
          cells[col.key] = val === "" ? null : val;
        });
        rows.push({
          applicationId: matchCandidateByCellValues(cells, apps),
          cells,
        });
        i += 1;
      }

      if (columns.length >= 2 && rows.length > 0) {
        extractedTables.push({
          title: "Structured Breakdown",
          columns,
          rows,
        });
      }
      continue;
    }

    keptLines.push(lines[i]);
    i += 1;
  }

  return {
    cleanedText: keptLines.join("\n").replace(/\n{3,}/g, "\n\n").trim(),
    extractedTables,
  };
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
  const scope = input.workspaceScope ?? "hiring";
  const includeHiring = scope === "hiring" || scope === "both";
  const includeLeads = scope === "leads" || scope === "both";

  const [jobsRes, appsRes, crmCtx] = await Promise.all([
    includeHiring
      ? supabase
          .from("jobs")
          .select(
            "id, title, description, requirements, type, location, salary_range, department, technical_problem_statement, is_active, created_at"
          )
          .order("created_at", { ascending: false })
      : Promise.resolve({ data: [], error: null }),
    includeHiring
      ? supabase
          .from("applications")
          .select(
            "id, job_id, full_name, email, phone, cover_letter, resume_url, resume_text, portfolio_url, status, ai_score, ai_feedback, created_at, jobs(id, title), final_interviews(id, status, ai_confidence_score, ai_role_fit_score, ai_recommendation, ai_feedback, scheduled_at, transcript)"
          )
          .order("created_at", { ascending: false })
          .limit(300)
      : Promise.resolve({ data: [], error: null }),
    includeLeads
      ? fetchCompactCrmContext(
          supabase,
          input.prompt,
          input.history,
          scope === "both" ? 20 : 35
        )
      : Promise.resolve(null),
  ]);

  if (jobsRes.error) {
    throw new Error(`Failed to fetch jobs: ${jobsRes.error.message}`);
  }
  if (appsRes.error) {
    throw new Error(`Failed to fetch applications: ${appsRes.error.message}`);
  }

  const jobs = (jobsRes.data || []) as RawJobRow[];
  const apps = (appsRes.data || []) as RawApplicationRow[];
  const prospectMap: Map<string, EnrichedProspect> =
    crmCtx?.prospectMap ?? new Map<string, EnrichedProspect>();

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

  const {
    focusDossiers,
    compactRoster,
    scoreBuckets,
    topFocusApp,
    topFocusRelevance,
  } = includeHiring
    ? buildSmartCandidateContext({
        apps,
        jobs,
        prompt: input.prompt,
        history: input.history,
        activeJobId: input.activeJobId,
      })
    : {
        focusDossiers: [],
        compactRoster: [],
        scoreBuckets: {
          gte80: 0,
          from70to79: 0,
          from50to69: 0,
          from40to49: 0,
          lt40: 0,
          noScore: 0,
        },
        topFocusApp: null,
        topFocusRelevance: 0,
      };

  const deepContextRequested =
    includeHiring && shouldIncludeDeepInspectContext(input.prompt);
  const focusedDeepContext =
    deepContextRequested && topFocusApp && topFocusRelevance >= 80
      ? {
          id: topFocusApp.id,
          name: topFocusApp.full_name,
          portfolioUrl: topFocusApp.portfolio_url || null,
          hasResumeFile: Boolean(topFocusApp.resume_url),
          resumeExcerpt: topFocusApp.resume_text
            ? topFocusApp.resume_text.replace(/\s+/g, " ").trim().slice(0, 1200)
            : null,
          finalInterviewTranscriptExcerpt: (topFocusApp.final_interviews || [])[0]
            ?.transcript
            ? (topFocusApp.final_interviews || [])[0]!.transcript!.replace(/\s+/g, " ")
                .trim()
                .slice(0, 1200)
            : null,
        }
      : null;

  const crmContractDocs = includeLeads
    ? `  "crmUiCommand": {
    "tab": "overview" | "board" | "table" | "calendar" | "workbench" | "approvals" | "flows" | "converted" | "logs" | null,
    "search": "string or null",
    "crmStageFilter": "new_lead|contacted|replied|meeting_booked|proposal_sent|converted|lost|spam|'all'|null",
    "leadTypeFilter": "inbound|outbound|referral|partner_vendor|internal_test|'all'|null",
    "openLeadId": "prospect UUID or null",
    "openWorkbenchLeadId": "prospect UUID or null"
  },`
    : "";

  const crmProposalsDocs = includeLeads
    ? `    // CRM & Automation Flow Actions:
    // - "crm_bulk_stage_update": { actionType, title, description, riskLevel: "low"|"medium", targetStage: "new_lead"|"contacted"|"replied"|"meeting_booked"|"proposal_sent"|"converted"|"lost"|"spam", leadIds: [UUIDs] }
    // - "crm_bulk_email": { actionType, title, description, riskLevel: "medium", leadIds: [UUIDs], subjectTemplate, bodyTemplate, cc?: ["email"], replyTo?: "email" } (supports {{firstName}}, {{name}}, {{company}}, {{requirement}}; all emails auto-BCC rootedaiofficial@gmail.com)
    // - "crm_schedule_event": { actionType, title, description, riskLevel: "low", leadIds: [UUIDs], eventTitle, dateTimeIso: "UTC ISO-8601", eventType: "meeting"|"demo"|"call"|"site_visit"|"follow_up"|"proposal_review"|"other", location?, notes? }
    // - "crm_enrich_websites": { actionType, title, description, riskLevel: "low", leadIds: [UUIDs] }
    // - "crm_sync_inbound_mail": { actionType, title, description, riskLevel: "low", daysBack: 14 }
    // - "crm_sync_and_digest": { actionType, title, description, riskLevel: "low", sendDigest: boolean, refreshDrafts: boolean }
    // - "crm_create_lead": { actionType, title, description, riskLevel: "low", firstName, lastName?, email?, phone?, companyName?, website?, address?, designation?, requirement, crmStage?: "new_lead"|..., leadType?: "outbound"|"inbound"|..., priority?: "high"|"medium"|"low" }
    // - "crm_run_automation_flow": { actionType, title, description, riskLevel: "low"|"medium", flowId: UUID, flowName?: string, dryRun: boolean }
    // - "crm_update_automation_flow": { actionType, title, description, riskLevel: "low", flowId: UUID, flowName?: string, isActive?: boolean, triggerType?: "manual"|"schedule"|"new_lead", timeIst?: "HH:MM", activeDays?: [0..6], omitDates?: ["YYYY-MM-DD"], dailySendLimit?: number, cities?: [string], niches?: [string], maxResults?: number, seedUrls?: [string], dispatchMode?: "approval_gate"|"auto_send", maxEmailsPerRun?: number }
    // - "crm_delete_leads": { actionType, title, description, riskLevel: "high", leadIds: [UUIDs] }`
    : "";

  const hiringProposalsDocs = includeHiring
    ? `    // Hiring Actions:
    // 1) "bulk_status_update": { actionType, title, description, riskLevel: "low"|"medium", targetStatus, applicationIds: [UUIDs] }
    // 2) "bulk_email": { actionType, title, description, riskLevel: "medium", applicationIds: [UUIDs], subjectTemplate, bodyTemplate, alsoUpdateStatus?: Status|null, replyTo?: "email", cc?: ["email"] } (supports {{name}}, {{role}}, {{score}})
    // 3) "bulk_reject": { actionType, title, description, riskLevel: "high", applicationIds: [UUIDs], subjectTemplate, bodyTemplate, reason, skipAlreadyRejected: true, replyTo?: "email", cc?: ["email"] } (supports {{name}}, {{role}}, {{reason}})
    // 4) "schedule_final_interview": { actionType, title, description, riskLevel: "medium", applicationIds: [UUIDs], scheduledAtIso: "ISO-8601 UTC string", subjectTemplate, bodyTemplate, replyTo?: "email", cc?: ["email"] } (supports {{name}}, {{role}}, {{scheduledAt}})
    // 5) "rerun_ai_round": { actionType, title, description, riskLevel: "low", round: "resume"|"final_interview", scope?: "all"|"applied"|"ai_assessed"|"final_interview"|"rejected"|"specific", applicationIds: [UUIDs or [] when scope is "all"/status] }
    // 6) "create_job": { actionType, title, description, riskLevel: "low", job: { title, description, requirements: [...], type, location, salaryRange, department, technicalProblemStatement?, enhanceWithAi: true, isActive: true } }
    // 7) "update_job": { actionType, title, description, riskLevel: "medium", jobId: UUID, updates: { title?, description?, requirements?, type?, location?, salaryRange?, department?, technicalProblemStatement?, enhanceDescription?, isActive? } }
    // 8) "delete_applications": { actionType, title, description, riskLevel: "high", applicationIds: [UUIDs] }`
    : "";

  const scopeTitle =
    scope === "both"
      ? "Hiring Pipeline (/admin-hiring) AND Lead Pipeline CRM (/lead-pipeline)"
      : scope === "leads"
      ? "Lead Pipeline CRM (/lead-pipeline)"
      : "Hiring Pipeline (/admin-hiring)";

  const systemPrompt = `You are Lilly, RootedAI's Unified Executive AI Operator for ${scopeTitle}.
You MUST respond with valid JSON ONLY (no markdown fences) matching this contract:

{
  "assistantMessage": "Clear, insightful explanation backed by real evidence, names, scores/deal values, and rationale.",
  "summaryBullets": ["concrete data-backed bullet points"],
  "includeAnalytics": false,
  "metrics": [
    { "label": "Short KPI label", "value": "Concise stat (e.g. 14 / 38)", "subtext": "optional context", "tone": "default" | "accent" | "success" | "warning" | "danger" }
  ],
  "tables": [
    {
      "title": "Table title",
      "subtitle": "optional brief note",
      "columns": [
        { "key": "col_key", "label": "Display Header", "align": "left" | "center" | "right", "kind": "text" | "score" | "status" | "badge" | "date" }
      ],
      "rows": [
        { "applicationId": "candidate UUID or null", "leadId": "CRM lead UUID or null", "cells": { "col_key": "value or number" } }
      ]
    }
  ],
${crmContractDocs}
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
      "strengths": ["2-3 concrete strengths"],
      "redFlags": ["1-2 concrete risks or 'No major risk flagged'"],
      "acceptableTradeoffs": ["specific coachable gaps"],
      "verdict": "Crisp hiring verdict"
    }
  ],
  "interviewQuestions": {
    "candidateName": "string",
    "applicationId": "exact UUID or null",
    "roleTitle": "string",
    "questions": [
      { "question": "Targeted probe", "whyAsk": "Reason", "whatToLookFor": "Signals" }
    ]
  },
  "deepInspectIds": ["optional array of up to 3 candidate UUIDs"],
  "proposals": [
${hiringProposalsDocs}
${crmProposalsDocs}
  ]
}

CRITICAL RULES:
1. ZERO HALLUCINATIONS: ONLY use real UUIDs, names, emails, scores, deal values, and counts from the live JSON context.
2. CONTEXT: Resolve follow-up pronouns ("them", "this lead", "CC ...") from RECENT_CONVERSATION.
3. HIRING RULES (when Hiring active): Statuses are ONLY Applied, AI Assessed, Final Interview, Offer Sent, Hired, Rejected. Below 50 auto-rejected without email; never send rejection emails unless asked.
4. LEAD CRM & AUTOMATION RULES (when Leads active): CRM stages are new_lead, contacted, replied, meeting_booked, proposal_sent, converted, lost, spam. Lead types: inbound, outbound, referral, partner_vendor, internal_test. Flag contacted leads with daysSinceTouch >= 4 as needing follow-up. Include ${CALENDLY_URL} in outreach drafts when booking calls. You have FULL read & trigger access to AUTOMATION_FLOWS (cities: Hosur, Bangalore, Coimbatore, Chennai; IST daily timer + omit weekdays/dates; dryRun vs live run), RECENT_FLOW_RUNS, UPCOMING_CRM_EVENTS, and RECENT_OUTREACH_LOGS. Every sent email automatically BCCs ganeshkhovalan2203@gmail.com and rootedaiofficial@gmail.com.
5. CC EMAIL SUPPORT: Whenever user mentions CC / carbon copy, populate "cc": ["..."].
6. TIMEZONE: Default local timezone is IST (Asia/Kolkata, UTC+05:30). Convert relative times into UTC ISO-8601.
7. PURE QUESTIONS VS ACTIONS: Set "proposals": [] for read-only analysis. Populate "uiCommand" / "crmUiCommand" when asked to filter/open/view records.
8. DATA-WISE TABLES & METRICS: Whenever listing 2+ candidates or leads, ranking, comparing cohorts, or breaking down stages, ALWAYS populate "tables" (with real applicationId or leadId) and 2-4 "metrics" tiles instead of markdown pipe tables.`;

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

  const hiringDataBlock = includeHiring
    ? `LIVE_ANALYTICS_SUMMARY (${apps.length} applications):
${JSON.stringify({ ...analyticsSnapshot, scoreBuckets })}

LIVE_JOBS (${compactJobs.length}):
${JSON.stringify(compactJobs)}

FOCUS_CANDIDATE_DOSSIERS (${focusDossiers.length}):
${JSON.stringify(
  scope === "both" ? focusDossiers.slice(0, 4) : focusDossiers
)}

CANDIDATE_ROSTER (${compactRoster.length} of ${apps.length}):
${JSON.stringify(scope === "both" ? compactRoster.slice(0, 22) : compactRoster)}
${focusedDeepContext ? `\nFOCUSED_DEEP_INSPECT:\n${JSON.stringify(focusedDeepContext)}\n` : ""}`
    : "";

  const crmDataBlock =
    includeLeads && crmCtx
      ? `LIVE_CRM_SUMMARY (${crmCtx.crmSummary.totalStored} total leads):
${JSON.stringify(crmCtx.crmSummary)}

FOCUS_CRM_LEADS (${crmCtx.focusLeads.length}):
${JSON.stringify(
  scope === "both" ? crmCtx.focusLeads.slice(0, 4) : crmCtx.focusLeads
)}

CRM_LEAD_ROSTER (${crmCtx.compactLeadRoster.length}):
${JSON.stringify(crmCtx.compactLeadRoster)}

PENDING_OUTBOUND_APPROVALS (${crmCtx.pendingOutboundApprovals.length}):
${JSON.stringify(crmCtx.pendingOutboundApprovals)}

AUTOMATION_FLOWS (${crmCtx.automationFlows.length}):
${JSON.stringify(crmCtx.automationFlows)}

RECENT_FLOW_RUNS (${crmCtx.recentFlowRuns.length}):
${JSON.stringify(crmCtx.recentFlowRuns.slice(0, scope === "both" ? 3 : 6))}

UPCOMING_CRM_EVENTS (${crmCtx.upcomingScheduledEvents.length}):
${JSON.stringify(crmCtx.upcomingScheduledEvents)}

RECENT_OUTREACH_LOGS (${crmCtx.recentOutreachLogs.length}):
${JSON.stringify(crmCtx.recentOutreachLogs.slice(0, scope === "both" ? 8 : 15))}

FLOW_FUNCTION_CATALOG:
${JSON.stringify(crmCtx.flowFunctionCatalog)}`
      : "";

  const userPrompt = `CURRENT_TIME_UTC: ${nowUtc.toISOString()}
CURRENT_TIME_IST: ${nowIst}
WORKSPACE_SCOPE: ${scope}
ACTIVE_ROLE_FILTER_HINT: ${input.activeJobId || "none"}

${historyText}${hiringDataBlock}
${crmDataBlock}

USER_COMMAND:
${input.prompt}`;

  let raw: Record<string, unknown>;
  try {
    raw = await callGroqJson({
      model: GROQ_AGENT_MODELS[0],
      fallbackModels: GROQ_AGENT_MODELS.slice(1),
      systemPrompt,
      userPrompt,
      maxTokens: 1800,
      functionName: "hiring-agent-planner",
      reasoningEffort: "low",
    });
  } catch (err) {
    // If prompt size pushed TPM limits over 8,000, retry with an ultra-compact context
    if (err instanceof GroqRateLimitError) {
      const compactUserPrompt = `CURRENT_TIME_UTC: ${nowUtc.toISOString()}
CURRENT_TIME_IST: ${nowIst}
WORKSPACE_SCOPE: ${scope}
${
  includeHiring
    ? `HIRING_SUMMARY: ${JSON.stringify({ ...analyticsSnapshot, scoreBuckets })}
ROSTER_TOP: ${JSON.stringify(compactRoster.slice(0, 15))}`
    : ""
}
${
  includeLeads && crmCtx
    ? `CRM_SUMMARY: ${JSON.stringify(crmCtx.crmSummary)}
CRM_ROSTER_TOP: ${JSON.stringify(crmCtx.compactLeadRoster.slice(0, 15))}
AUTOMATION_FLOWS: ${JSON.stringify(
        crmCtx.automationFlows.map((f) => ({
          id: f.id,
          name: f.name,
          isActive: f.isActive,
          triggerType: f.triggerType,
          scheduleIst: f.scheduleIst,
        }))
      )}`
    : ""
}
USER_COMMAND: ${input.prompt}`;

      raw = await callGroqJson({
        model: GROQ_AGENT_MODELS[1] || GROQ_AGENT_MODELS[0],
        fallbackModels: GROQ_AGENT_MODELS,
        systemPrompt,
        userPrompt: compactUserPrompt,
        maxTokens: 1200,
        functionName: "hiring-agent-planner-compact",
        reasoningEffort: "low",
      });
    } else {
      throw err;
    }
  }

  const warnings: string[] = [];

  const rawAssistantText =
    typeof raw.assistantMessage === "string" && raw.assistantMessage.trim()
      ? raw.assistantMessage.trim()
      : "Analyzed your command against the current hiring pipeline.";

  const { cleanedText, extractedTables } = extractFallbackMarkdownTables(
    rawAssistantText,
    apps
  );
  const assistantMessage =
    cleanedText || "Structured data summary prepared below.";

  const metrics: AgentMetricItem[] = [];
  if (Array.isArray(raw.metrics)) {
    for (const item of raw.metrics.slice(0, 6)) {
      if (!item || typeof item !== "object") continue;
      const m = item as Record<string, unknown>;
      const label = typeof m.label === "string" ? m.label.trim() : "";
      const value =
        typeof m.value === "string" || typeof m.value === "number"
          ? String(m.value).trim()
          : "";
      if (!label || !value) continue;
      const rawTone = typeof m.tone === "string" ? m.tone.trim().toLowerCase() : "";
      const tone: AgentMetricItem["tone"] =
        rawTone === "accent" ||
        rawTone === "success" ||
        rawTone === "warning" ||
        rawTone === "danger"
          ? rawTone
          : "default";
      metrics.push({
        label,
        value,
        subtext:
          typeof m.subtext === "string" && m.subtext.trim()
            ? m.subtext.trim()
            : undefined,
        tone,
      });
    }
  }

  const tables: AgentDataTable[] = [];
  if (Array.isArray(raw.tables)) {
    for (const rawTbl of raw.tables.slice(0, 3)) {
      if (!rawTbl || typeof rawTbl !== "object") continue;
      const t = rawTbl as Record<string, unknown>;
      const title =
        typeof t.title === "string" && t.title.trim()
          ? t.title.trim()
          : "Hiring Data Table";
      const subtitle =
        typeof t.subtitle === "string" && t.subtitle.trim()
          ? t.subtitle.trim()
          : undefined;

      const columns: AgentDataTableColumn[] = [];
      if (Array.isArray(t.columns)) {
        for (const rawCol of t.columns.slice(0, 8)) {
          if (typeof rawCol === "string" && rawCol.trim()) {
            const key = rawCol.trim();
            columns.push({
              key,
              label: key,
              kind: inferColumnKind(key, key),
            });
          } else if (rawCol && typeof rawCol === "object") {
            const c = rawCol as Record<string, unknown>;
            const key = typeof c.key === "string" ? c.key.trim() : "";
            const label =
              typeof c.label === "string" && c.label.trim()
                ? c.label.trim()
                : key;
            if (!key) continue;
            const kindRaw = typeof c.kind === "string" ? c.kind.trim().toLowerCase() : "";
            const kind: AgentDataTableColumn["kind"] =
              kindRaw === "text" ||
              kindRaw === "score" ||
              kindRaw === "status" ||
              kindRaw === "badge" ||
              kindRaw === "date"
                ? kindRaw
                : inferColumnKind(key, label);
            const alignRaw = typeof c.align === "string" ? c.align.trim().toLowerCase() : "";
            const align: AgentDataTableColumn["align"] =
              alignRaw === "left" || alignRaw === "center" || alignRaw === "right"
                ? alignRaw
                : kind === "score"
                ? "right"
                : "left";
            columns.push({ key, label, align, kind });
          }
        }
      }

      const rows: AgentDataTableRow[] = [];
      if (Array.isArray(t.rows)) {
        for (const rawRow of t.rows.slice(0, 50)) {
          if (!rawRow || typeof rawRow !== "object") continue;
          const rObj = rawRow as Record<string, unknown>;
          const rawCells =
            rObj.cells && typeof rObj.cells === "object"
              ? (rObj.cells as Record<string, unknown>)
              : rObj;
          const cells: Record<string, string | number | null> = {};
          for (const col of columns) {
            const val = rawCells[col.key];
            if (typeof val === "number" || typeof val === "string") {
              cells[col.key] = val;
            } else if (typeof val === "boolean") {
              cells[col.key] = val ? "Yes" : "No";
            } else {
              cells[col.key] = null;
            }
          }
          const explicitAppId =
            typeof rObj.applicationId === "string" && appMap.has(rObj.applicationId)
              ? rObj.applicationId
              : typeof rawCells.applicationId === "string" &&
                appMap.has(rawCells.applicationId)
              ? rawCells.applicationId
              : includeHiring
              ? matchCandidateByCellValues(cells, apps)
              : undefined;

          const explicitLeadId =
            typeof rObj.leadId === "string" && prospectMap.has(rObj.leadId)
              ? rObj.leadId
              : typeof rawCells.leadId === "string" &&
                prospectMap.has(rawCells.leadId)
              ? rawCells.leadId
              : undefined;

          rows.push({
            applicationId: explicitAppId,
            leadId: explicitLeadId,
            cells,
          });
        }
      }

      if (columns.length > 0 && rows.length > 0) {
        tables.push({ title, subtitle, columns, rows });
      }
    }
  }

  if (tables.length === 0 && extractedTables.length > 0) {
    tables.push(...extractedTables);
  }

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

      if (CRM_PROPOSAL_ACTION_TYPES.has(String(p.actionType || ""))) {
        const crmWarning = normalizeCrmProposalFields(
          p,
          prospectMap,
          crmCtx?.flowMap
        );
        if (crmWarning) {
          warnings.push(crmWarning);
          return;
        }
      }

      if (p.actionType === "rerun_ai_round") {
        const rawRound = String(p.round || "").trim().toLowerCase();
        p.round =
          rawRound.includes("final") || rawRound.includes("interview")
            ? "final_interview"
            : "resume";

        const rawScope = String(p.scope || "").trim().toLowerCase();
        const promptLower = input.prompt.toLowerCase();
        const wantsAllByPrompt =
          /\b(all candidates|all applications|every candidate|everyone|entire pipeline|whole pipeline|all applicants|rerun all|re-run all)\b/i.test(
            promptLower
          );
        const isValidScope = [
          "all",
          "applied",
          "ai_assessed",
          "final_interview",
          "rejected",
          "specific",
        ].includes(rawScope);

        let scopedIds: string[] = [];
        if (rawScope === "all" || (!isValidScope && wantsAllByPrompt)) {
          scopedIds = apps.map((a) => a.id);
          p.scope = "all";
        } else if (rawScope === "applied") {
          scopedIds = apps.filter((a) => a.status === "Applied").map((a) => a.id);
          p.scope = "applied";
        } else if (rawScope === "ai_assessed") {
          scopedIds = apps.filter((a) => a.status === "AI Assessed").map((a) => a.id);
          p.scope = "ai_assessed";
        } else if (rawScope === "final_interview") {
          scopedIds = apps
            .filter((a) => a.status === "Final Interview" || (a.final_interviews || []).length > 0)
            .map((a) => a.id);
          p.scope = "final_interview";
        } else if (rawScope === "rejected") {
          scopedIds = apps.filter((a) => a.status === "Rejected").map((a) => a.id);
          p.scope = "rejected";
        } else if (isValidScope) {
          p.scope = rawScope;
        } else {
          delete p.scope;
        }

        if (scopedIds.length > 0) {
          p.applicationIds = scopedIds;
        }
      }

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
      if (p.actionType === "rerun_ai_round") {
        const rawRound = String(p.round || "").trim().toLowerCase();
        if (rawRound.includes("final") || rawRound.includes("interview")) {
          p.round = "final_interview";
        } else {
          p.round = "resume";
        }
      }
      if (p.actionType === "create_job" && p.job && typeof p.job === "object") {
        const j = { ...(p.job as Record<string, unknown>) };
        if (j.salaryRange === null) j.salaryRange = "";
        if (j.department === null || !String(j.department || "").trim()) {
          j.department = "Engineering";
        }
        if (j.technicalProblemStatement === null) {
          delete j.technicalProblemStatement;
        }
        if (typeof j.enhanceWithAi !== "boolean") {
          j.enhanceWithAi = true;
        }
        p.job = j;
      }
      if (p.actionType === "update_job" && p.updates && typeof p.updates === "object") {
        const u = { ...(p.updates as Record<string, unknown>) };
        if (u.technicalProblemStatement === null) {
          delete u.technicalProblemStatement;
        }
        if (u.enhanceDescription === null) {
          u.enhanceDescription = false;
        }
        p.updates = u;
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

  // Deterministic safety net if user explicitly ordered an AI round rerun and LLM forgot proposals
  if (proposals.length === 0 && apps.length > 0) {
    const promptLower = input.prompt.toLowerCase();
    const asksRerun = /\b(re-?run|re-?score|re-?eval(?:uate)?|re-?analy[sz]e)\b/i.test(
      promptLower
    );
    const asksRoundOrCandidates =
      /\b(resume|cv|final interview|interview|candidate|application|applicant|all|every)\b/i.test(
        promptLower
      );
    if (asksRerun && asksRoundOrCandidates) {
      const round: "resume" | "final_interview" =
        promptLower.includes("final interview") ||
        (promptLower.includes("interview") && !promptLower.includes("resume"))
          ? "final_interview"
          : "resume";
      const wantsAll =
        /\b(all|every|everyone|entire|whole)\b/i.test(promptLower);
      const targetIds = wantsAll
        ? apps.map((a) => a.id)
        : topFocusApp && topFocusRelevance >= 60
        ? [topFocusApp.id]
        : round === "final_interview"
        ? apps
            .filter((a) => (a.final_interviews || []).some((fi) => Boolean(fi.transcript)))
            .map((a) => a.id)
        : apps
            .filter((a) => a.status === "Applied" || a.status === "AI Assessed")
            .slice(0, 25)
            .map((a) => a.id);

      if (targetIds.length > 0) {
        proposals.push({
          id: `prop-rerun-${Date.now()}`,
          actionType: "rerun_ai_round",
          title:
            round === "final_interview"
              ? `Re-run Final Interview AI (${targetIds.length})`
              : `Re-run Resume AI Analysis (${targetIds.length})`,
          description: `Re-evaluate ${targetIds.length} candidate(s) using the upgraded RootedAI rubric.`,
          riskLevel: "low",
          round,
          scope: wantsAll ? "all" : "specific",
          applicationIds: targetIds,
          candidatesPreview: buildCandidatesPreview(targetIds, appMap),
        });
      }
    }
  }

  const requestedInspectIds = sanitizeArrayOfStrings(raw.deepInspectIds).filter((id) =>
    appMap.has(id)
  );
  if (
    requestedInspectIds.length === 0 &&
    deepContextRequested &&
    topFocusApp &&
    topFocusRelevance >= 90
  ) {
    requestedInspectIds.push(topFocusApp.id);
  }
  const deepInspect =
    requestedInspectIds.length > 0
      ? await hydrateDeepInspectCandidates(supabase, requestedInspectIds, appMap)
      : [];

  const crmUiCommand = includeLeads
    ? sanitizeCrmUiCommand(raw.crmUiCommand, prospectMap)
    : null;

  return {
    assistantMessage,
    summaryBullets,
    uiCommand,
    crmUiCommand,
    comparison,
    interviewQuestions,
    analytics: includeHiring && includeAnalytics ? analyticsSnapshot : null,
    metrics,
    tables,
    deepInspect,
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

async function enhanceJobFieldsWithAi(params: {
  title: string;
  description: string;
  requirements?: string[];
  type?: string;
  location?: string;
  department?: string;
}): Promise<{ description: string; requirements: string[] }> {
  const fallbackReqs =
    params.requirements && params.requirements.length > 0
      ? params.requirements
      : [];
  try {
    const raw = await callGroqJson({
      model: GROQ_AGENT_MODELS[0],
      fallbackModels: GROQ_AGENT_MODELS.slice(1),
      systemPrompt: `You are RootedAI's Executive Technical Recruiter. Polish job postings for our engineering-first AI systems studio.
Return valid JSON ONLY:
{
  "description": "Plain text ONLY (NO markdown #, **, or * bullets). Use ALL-CAPS section headers: ABOUT ROOTEDAI, ABOUT THE ROLE, KEY RESPONSIBILITIES (use • bullets), and WHAT WE OFFER (use • bullets).",
  "requirements": ["10 to 15 crisp skills/qualifications strings (e.g. 'TypeScript & Next.js', 'Production LLM Systems')"]
}`,
      userPrompt: JSON.stringify({
        title: params.title,
        draftDescription: params.description,
        existingRequirements: fallbackReqs,
        type: params.type || "Full-time",
        location: params.location || "Remote",
        department: params.department || "Engineering",
      }),
      maxTokens: 1400,
      functionName: "hiring-agent-enhance-job",
      reasoningEffort: "low",
    });

    const polishedDesc =
      typeof raw.description === "string" && raw.description.trim().length > 40
        ? raw.description.trim()
        : params.description;
    const polishedReqs = Array.isArray(raw.requirements)
      ? raw.requirements
          .map((r) => (typeof r === "string" ? r.trim() : ""))
          .filter((r) => r.length > 0)
          .slice(0, 20)
      : fallbackReqs;

    return {
      description: polishedDesc,
      requirements: polishedReqs.length > 0 ? polishedReqs : fallbackReqs,
    };
  } catch (err) {
    console.warn("enhanceJobFieldsWithAi fallback triggered:", err);
    return {
      description: params.description,
      requirements: fallbackReqs,
    };
  }
}

async function evaluateFinalInterviewTranscriptWithAi(params: {
  candidateName: string;
  roleTitle: string;
  roleDescription: string;
  requirements: string[];
  transcript: string;
}) {
  const raw = await callGroqJson({
    model: GROQ_AGENT_MODELS[0],
    fallbackModels: GROQ_AGENT_MODELS.slice(1),
    systemPrompt: `You are RootedAI's Chief Technical Architect & Hiring Bar Raiser. Evaluate this Final Interview transcript rigorously.
Return valid JSON ONLY:
{
  "technical_score": 0,
  "communication_score": 0,
  "behaviour_score": 0,
  "culture_fit_score": 0,
  "recommendation": "Strong Hire" | "Hire" | "No Hire",
  "reasoning_summary": "3-5 sentence crisp evidence-backed summary referencing specific answers or gaps."
}
Each score MUST be an integer from 0 to 10.`,
    userPrompt: `CANDIDATE: ${params.candidateName}
ROLE: ${params.roleTitle}
REQUIREMENTS: ${params.requirements.join(", ")}
ROLE_CONTEXT: ${params.roleDescription.slice(0, 1000)}

INTERVIEW_TRANSCRIPT:
${params.transcript.slice(0, 11000)}`,
    maxTokens: 900,
    functionName: "hiring-agent-rerun-final-interview",
    reasoningEffort: "low",
  });

  const clamp10 = (val: unknown): number => {
    const n = typeof val === "number" ? val : Number(val);
    if (!Number.isFinite(n)) return 5;
    return Math.max(0, Math.min(10, Math.round(n)));
  };

  const technical_score = clamp10(raw.technical_score);
  const communication_score = clamp10(raw.communication_score);
  const behaviour_score = clamp10(raw.behaviour_score);
  const culture_fit_score = clamp10(raw.culture_fit_score);
  const avg =
    Math.round(
      ((technical_score +
        communication_score +
        behaviour_score +
        culture_fit_score) /
        4) *
        10
    ) / 10;

  const recRaw = String(raw.recommendation || "").trim();
  const recommendation: "Strong Hire" | "Hire" | "No Hire" =
    recRaw === "Strong Hire" || recRaw === "Hire" || recRaw === "No Hire"
      ? recRaw
      : avg >= 8
      ? "Strong Hire"
      : avg >= 6
      ? "Hire"
      : "No Hire";

  const feedbackObj = {
    technical_score,
    communication_score,
    behaviour_score,
    culture_fit_score,
    recommendation,
    reasoning_summary:
      typeof raw.reasoning_summary === "string" && raw.reasoning_summary.trim()
        ? raw.reasoning_summary.trim()
        : "Evaluated final interview transcript against role requirements.",
  };

  return {
    feedbackObj,
    roleFitScore: avg,
    recommendation,
  };
}

async function downloadResumeBufferForApplication(
  supabase: ReturnType<typeof getSupabaseAdmin>,
  resumeUrl?: string | null
): Promise<{ buffer: Buffer; fileName: string } | null> {
  if (!resumeUrl || !resumeUrl.trim()) return null;
  const trimmed = resumeUrl.trim();
  const storagePath = normalizeResumesStoragePath(trimmed);
  const guessName = storagePath.split("/").pop() || "resume.pdf";

  if (/^https?:\/\//i.test(trimmed) && !trimmed.includes("/storage/v1/object/")) {
    const res = await fetch(trimmed);
    if (!res.ok) return null;
    const arr = await res.arrayBuffer();
    return { buffer: Buffer.from(arr), fileName: guessName };
  }

  const { data, error } = await supabase.storage
    .from("resumes")
    .download(storagePath);
  if (!error && data) {
    const arr = await data.arrayBuffer();
    return { buffer: Buffer.from(arr), fileName: guessName };
  }

  if (/^https?:\/\//i.test(trimmed)) {
    const res = await fetch(trimmed);
    if (res.ok) {
      const arr = await res.arrayBuffer();
      return { buffer: Buffer.from(arr), fileName: guessName };
    }
  }
  return null;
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
      if (CRM_PROPOSAL_ACTION_TYPES.has(proposal.actionType)) {
        const crmRes = await executeCrmProposal(
          supabase,
          proposal as unknown as {
            id: string;
            actionType: string;
            title: string;
            [key: string]: unknown;
          }
        );
        results.push({
          ...crmRes,
          actionType: proposal.actionType,
        });
        continue;
      }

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
              replyTo: proposal.replyTo || undefined,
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

      if (proposal.actionType === "rerun_ai_round") {
        if (proposal.round === "resume") {
          const { data: appRows, error: fetchErr } = await supabase
            .from("applications")
            .select(
              "id, job_id, full_name, email, status, ai_score, resume_url, resume_text, jobs(id, title, description, requirements, type, location, salary_range, department, is_active)"
            )
            .in("id", proposal.applicationIds);
          if (fetchErr) throw new Error(fetchErr.message);

          type RawRerunAppRow = Omit<RawApplicationRow, "jobs"> & {
            jobs: RawJobRow | Array<RawJobRow> | null;
          };
          const rows = (appRows || []) as unknown as RawRerunAppRow[];

          let completed = 0;
          const details: string[] = [];

          for (const row of rows) {
            try {
              const rawJob = Array.isArray(row.jobs) ? row.jobs[0] : row.jobs;
              if (!rawJob) {
                throw new Error("Associated job record not found");
              }
              const parsedJob = JobRecordSchema.parse({
                id: rawJob.id,
                title: rawJob.title,
                description: rawJob.description || "",
                requirements: rawJob.requirements || [],
                type: rawJob.type || "Full-time",
                location: rawJob.location || "Remote",
                salary_range: rawJob.salary_range ?? null,
                department: rawJob.department ?? null,
                is_active: rawJob.is_active ?? true,
              });

              let extractedContent: {
                text: string;
                emails: string[];
                links: string[];
                pageCount: number | null;
                fileType: string;
              };

              const downloaded = await downloadResumeBufferForApplication(
                supabase,
                row.resume_url
              );
              if (downloaded) {
                extractedContent = await extractResumeContent(
                  downloaded.buffer,
                  downloaded.fileName
                );
                if (!extractedContent.text.trim() && row.resume_text) {
                  extractedContent = {
                    ...extractedContent,
                    text: row.resume_text.trim(),
                  };
                }
              } else if (row.resume_text && row.resume_text.trim()) {
                const fallbackText = row.resume_text.trim();
                extractedContent = {
                  text: fallbackText,
                  emails: [],
                  links: [],
                  pageCount: null,
                  fileType: "txt",
                };
              } else {
                throw new Error("No resume file or extracted resume text found");
              }

              const insight = await analyzeResumeForRole(
                extractedContent,
                parsedJob
              );
              const formattedFeedback = formatInsightFeedback(insight);
              const prevScore = row.ai_score;
              const nextScore = Math.round(insight.scores.matchScore);
              const extractedText = extractedContent.text;

              const statusEligibleForAutoUpdate =
                row.status === "Applied" ||
                row.status === "AI Assessed" ||
                row.status === "Rejected";
              const nextStatus = statusEligibleForAutoUpdate
                ? nextScore < 50
                  ? "Rejected"
                  : "AI Assessed"
                : row.status;

              if (
                statusEligibleForAutoUpdate &&
                nextStatus !== row.status &&
                APPLICATION_STATUSES.includes(row.status as ApplicationStatus)
              ) {
                rollbackStatusUpdates.push({
                  applicationId: row.id,
                  previousStatus: row.status as ApplicationStatus,
                });
              }

              const { error: updErr } = await supabase
                .from("applications")
                .update({
                  ai_score: nextScore,
                  ai_feedback: formattedFeedback,
                  resume_text: extractedText,
                  status: nextStatus,
                })
                .eq("id", row.id);
              if (updErr) throw new Error(updErr.message);

              completed += 1;
              details.push(
                `${row.full_name}: Resume AI ${prevScore ?? "N/A"} -> ${nextScore}/100 (${nextStatus})`
              );
            } catch (err) {
              const msg = err instanceof Error ? err.message : "Re-run failed";
              details.push(`${row.full_name || "Candidate"}: FAILED — ${msg}`);
            }
          }

          results.push({
            proposalId: proposal.id,
            actionType: proposal.actionType,
            title: proposal.title,
            status:
              completed === rows.length
                ? "success"
                : completed > 0
                ? "partial"
                : "failed",
            summary: `Re-evaluated Resume AI round for ${completed}/${rows.length} candidate(s).`,
            details,
          });
          continue;
        }

        // round === "final_interview"
        const { data: appRows, error: fetchErr } = await supabase
          .from("applications")
          .select(
            "id, full_name, status, jobs(id, title, description, requirements), final_interviews(id, status, transcript, ai_role_fit_score, ai_recommendation, created_at)"
          )
          .in("id", proposal.applicationIds);
        if (fetchErr) throw new Error(fetchErr.message);

        type RawFinalRerunAppRow = Omit<RawApplicationRow, "jobs"> & {
          jobs: RawJobRow | Array<RawJobRow> | null;
        };
        const rows = (appRows || []) as unknown as RawFinalRerunAppRow[];
        let completed = 0;
        const details: string[] = [];

        for (const row of rows) {
          try {
            const interviews = [...(row.final_interviews || [])].sort((a, b) =>
              String(b.created_at || "").localeCompare(String(a.created_at || ""))
            );
            const targetFi = interviews.find(
              (fi) => fi.id && typeof fi.transcript === "string" && fi.transcript.trim().length > 0
            );
            if (!targetFi || !targetFi.id || !targetFi.transcript) {
              throw new Error("No Final Interview transcript available to evaluate");
            }

            const rawJob = Array.isArray(row.jobs) ? row.jobs[0] : row.jobs;
            const evalOut = await evaluateFinalInterviewTranscriptWithAi({
              candidateName: row.full_name,
              roleTitle: rawJob?.title || "Open Role",
              roleDescription: rawJob?.description || "",
              requirements: rawJob?.requirements || [],
              transcript: targetFi.transcript,
            });

            const { error: fiUpdErr } = await supabase
              .from("final_interviews")
              .update({
                ai_feedback: JSON.stringify(evalOut.feedbackObj),
                ai_role_fit_score: evalOut.roleFitScore,
                ai_recommendation: evalOut.recommendation,
                status: "Analyzed",
                updated_at: new Date().toISOString(),
              })
              .eq("id", targetFi.id);
            if (fiUpdErr) throw new Error(fiUpdErr.message);

            completed += 1;
            details.push(
              `${row.full_name}: Final Interview AI -> ${evalOut.roleFitScore}/10 (${evalOut.recommendation})`
            );
          } catch (err) {
            const msg = err instanceof Error ? err.message : "Re-run failed";
            details.push(`${row.full_name || "Candidate"}: FAILED — ${msg}`);
          }
        }

        results.push({
          proposalId: proposal.id,
          actionType: proposal.actionType,
          title: proposal.title,
          status:
            completed === rows.length
              ? "success"
              : completed > 0
              ? "partial"
              : "failed",
          summary: `Re-evaluated Final Interview AI round for ${completed}/${rows.length} candidate(s).`,
          details,
        });
        continue;
      }

      if (proposal.actionType === "create_job") {
        let finalDescription = proposal.job.description;
        let finalRequirements = proposal.job.requirements;
        if (proposal.job.enhanceWithAi) {
          const enhanced = await enhanceJobFieldsWithAi({
            title: proposal.job.title,
            description: proposal.job.description,
            requirements: proposal.job.requirements,
            type: proposal.job.type,
            location: proposal.job.location,
            department: proposal.job.department,
          });
          finalDescription = enhanced.description;
          finalRequirements = enhanced.requirements;
        }

        const { data: created, error: insErr } = await supabase
          .from("jobs")
          .insert({
            title: proposal.job.title,
            description: finalDescription,
            requirements: finalRequirements,
            type: proposal.job.type,
            location: proposal.job.location,
            salary_range: proposal.job.salaryRange || null,
            department: proposal.job.department || "Engineering",
            technical_problem_statement:
              proposal.job.technicalProblemStatement || null,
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
          summary: `Created role "${created.title}" (${proposal.job.type}, ${proposal.job.location})${
            proposal.job.enhanceWithAi ? " with AI-polished JD" : ""
          }.`,
          details: [
            `Job ID: ${created.id}`,
            `Requirements: ${finalRequirements.length} items`,
            ...(proposal.job.technicalProblemStatement
              ? ["Added technical problem statement"]
              : []),
          ],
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
        if (u.technicalProblemStatement !== undefined) {
          patchPayload.technical_problem_statement =
            u.technicalProblemStatement || null;
        }
        if (u.isActive !== undefined) patchPayload.is_active = u.isActive;

        if (u.enhanceDescription) {
          const { data: existingJob } = await supabase
            .from("jobs")
            .select("title, description, requirements, type, location, department")
            .eq("id", proposal.jobId)
            .maybeSingle();

          const enhanced = await enhanceJobFieldsWithAi({
            title: u.title || existingJob?.title || proposal.jobTitle || "Role",
            description:
              u.description || existingJob?.description || "Technical engineering role at RootedAI.",
            requirements:
              u.requirements ??
              ((existingJob?.requirements as string[] | null) || []),
            type: u.type || existingJob?.type || "Full-time",
            location: u.location || existingJob?.location || "Remote",
            department: u.department || existingJob?.department || "Engineering",
          });
          patchPayload.description = enhanced.description;
          patchPayload.requirements = enhanced.requirements;
        }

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
          summary: `Updated role "${proposal.jobTitle || proposal.jobId}"${
            u.enhanceDescription ? " with AI-polished JD" : ""
          }.`,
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

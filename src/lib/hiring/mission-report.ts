import { z } from "zod";
import {
  callGroqJson,
  GROQ_AGENT_MODELS,
} from "@/lib/hiring/resume-analyzer";
import { getSupabaseAdmin } from "@/lib/leads/pipeline";
import { extractCandidateLocation } from "@/types/hiring";

export const MissionReportRequestSchema = z.object({
  jobId: z.string().uuid().optional().or(z.literal("")),
});

export interface MissionReportKpis {
  totalCandidates: number;
  activeRoles: number;
  avgScore: number | null;
  readyCount: number;
  finalInterviewCount: number;
  rejectedCount: number;
}

export interface MissionReportTopCandidate {
  rank: number;
  applicationId: string;
  fullName: string;
  email: string;
  roleTitle: string;
  location: string | null;
  status: string;
  resumeScore: number | null;
  finalFitScore: number | null;
  finalConfidencePct: number | null;
  highlight: string;
  strengths: string[];
  caution: string | null;
}

export interface MissionReportCandidateRow {
  rank: number;
  applicationId: string;
  fullName: string;
  email: string;
  roleTitle: string;
  location: string | null;
  status: string;
  resumeScore: number | null;
  finalFitScore: number | null;
  comment: string;
}

export interface MissionReportData {
  generatedAt: string;
  roleFilter: {
    id: string | null;
    title: string;
  };
  kpis: MissionReportKpis;
  stageBreakdown: Array<{ stage: string; count: number }>;
  scoreBuckets: {
    gte80: number;
    from70to79: number;
    from50to69: number;
    lt50: number;
    noScore: number;
  };
  executiveSummary: string;
  topRecommendations: MissionReportTopCandidate[];
  rankedCandidates: MissionReportCandidateRow[];
  concernsAndRisks: string[];
  recommendedActions: string[];
  aiEnhanced: boolean;
}

interface RawJobRow {
  id: string;
  title: string;
  is_active: boolean;
}

interface RawApplicationRow {
  id: string;
  job_id: string;
  full_name: string;
  email: string;
  cover_letter: string | null;
  status: string;
  ai_score: number | null;
  ai_feedback: string | null;
  created_at: string;
  jobs: { id?: string; title?: string } | Array<{ id?: string; title?: string }> | null;
  final_interviews?: Array<{
    status?: string | null;
    ai_confidence_score?: number | null;
    ai_role_fit_score?: number | null;
    ai_recommendation?: string | null;
    ai_feedback?: string | null;
  }>;
}

function getJobTitle(app: RawApplicationRow): string {
  if (!app.jobs) return "Open Role";
  if (Array.isArray(app.jobs)) return app.jobs[0]?.title || "Open Role";
  return app.jobs.title || "Open Role";
}

function extractFeedbackSummary(raw: string | null): {
  summary: string;
  strengths: string[];
  caution: string | null;
} {
  if (!raw) return { summary: "", strengths: [], caution: null };
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (parsed && typeof parsed === "object") {
      const strengths = Array.isArray(parsed.reasonsToSelect)
        ? parsed.reasonsToSelect
            .slice(0, 3)
            .map((r: unknown) => {
              if (typeof r === "string") return r.trim();
              const obj = (r && typeof r === "object" ? r : {}) as Record<string, unknown>;
              return String(obj.point || "").trim();
            })
            .filter(Boolean)
        : [];
      const risks = Array.isArray(parsed.reasonsToReject)
        ? parsed.reasonsToReject
            .slice(0, 2)
            .map((r: unknown) => {
              if (typeof r === "string") return r.trim();
              const obj = (r && typeof r === "object" ? r : {}) as Record<string, unknown>;
              return String(obj.point || "").trim();
            })
            .filter(Boolean)
        : [];
      const summary =
        typeof parsed.executiveSummary === "string"
          ? parsed.executiveSummary.replace(/\s+/g, " ").trim()
          : "";
      return {
        summary: summary.slice(0, 220),
        strengths,
        caution: risks[0] || null,
      };
    }
  } catch {
    // Plain text / markdown feedback
  }
  const compact = raw
    .replace(/[#*_`>|]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return {
    summary: compact.slice(0, 180),
    strengths: [],
    caution: null,
  };
}

function buildFallbackComment(app: RawApplicationRow): string {
  const score = app.ai_score;
  const latestFinal = (app.final_interviews || [])[0];
  if (latestFinal?.ai_recommendation) {
    return `Final round: ${latestFinal.ai_recommendation}`;
  }
  if (app.status === "Hired" || app.status === "Offer Sent") {
    return `Advanced to ${app.status}`;
  }
  if (app.status === "Final Interview") {
    return score !== null && score >= 70
      ? "Strong fit — in Final Interview stage"
      : "In Final Interview stage";
  }
  if (app.status === "Rejected") {
    return typeof score === "number" && score < 50
      ? "Below cutoff score; rejected"
      : "Previously rejected";
  }
  if (typeof score !== "number") return "Awaiting AI resume screening";
  if (score >= 80) return "Top-tier match — priority shortlist";
  if (score >= 70) return "Strong candidate — ready for Final Interview";
  if (score >= 55) return "Moderate fit — review gaps before advancing";
  if (score >= 40) return "Below target threshold";
  return "Weak alignment with core requirements";
}

export async function generateMissionReport(
  rawJobId?: string
): Promise<MissionReportData> {
  const jobId = rawJobId?.trim() || null;
  const supabase = getSupabaseAdmin();

  const [jobsRes, appsRes] = await Promise.all([
    supabase
      .from("jobs")
      .select("id, title, is_active")
      .order("created_at", { ascending: false }),
    (() => {
      let q = supabase
        .from("applications")
        .select(
          "id, job_id, full_name, email, cover_letter, status, ai_score, ai_feedback, created_at, jobs(id, title), final_interviews(status, ai_confidence_score, ai_role_fit_score, ai_recommendation, ai_feedback)"
        )
        .order("created_at", { ascending: false })
        .limit(300);
      if (jobId) {
        q = q.eq("job_id", jobId);
      }
      return q;
    })(),
  ]);

  if (jobsRes.error) {
    throw new Error(`Failed to load jobs: ${jobsRes.error.message}`);
  }
  if (appsRes.error) {
    throw new Error(`Failed to load applications: ${appsRes.error.message}`);
  }

  const jobs = (jobsRes.data || []) as RawJobRow[];
  const apps = (appsRes.data || []) as RawApplicationRow[];

  const selectedJob = jobId ? jobs.find((j) => j.id === jobId) || null : null;

  // Deterministic ranking: active pipeline ahead of Rejected, then final fit / resume score desc
  const sorted = apps.slice().sort((a, b) => {
    const aRej = a.status === "Rejected" ? 1 : 0;
    const bRej = b.status === "Rejected" ? 1 : 0;
    if (aRej !== bRej) return aRej - bRej;

    const aStageBoost =
      a.status === "Hired"
        ? 4
        : a.status === "Offer Sent"
        ? 3
        : a.status === "Final Interview"
        ? 2
        : 0;
    const bStageBoost =
      b.status === "Hired"
        ? 4
        : b.status === "Offer Sent"
        ? 3
        : b.status === "Final Interview"
        ? 2
        : 0;
    if (aStageBoost !== bStageBoost) return bStageBoost - aStageBoost;

    const aFinalFit = (a.final_interviews || [])[0]?.ai_role_fit_score ?? -1;
    const bFinalFit = (b.final_interviews || [])[0]?.ai_role_fit_score ?? -1;
    if (aFinalFit !== bFinalFit && (aFinalFit >= 0 || bFinalFit >= 0)) {
      return bFinalFit - aFinalFit;
    }

    const aScore = typeof a.ai_score === "number" ? a.ai_score : -1;
    const bScore = typeof b.ai_score === "number" ? b.ai_score : -1;
    if (bScore !== aScore) return bScore - aScore;

    return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
  });

  const stageMap = new Map<string, number>();
  let scoreSum = 0;
  let scoreCount = 0;
  let readyCount = 0;
  let finalInterviewCount = 0;
  let rejectedCount = 0;
  const scoreBuckets = {
    gte80: 0,
    from70to79: 0,
    from50to69: 0,
    lt50: 0,
    noScore: 0,
  };

  for (const app of sorted) {
    stageMap.set(app.status, (stageMap.get(app.status) ?? 0) + 1);
    if (app.status === "Final Interview") finalInterviewCount += 1;
    if (app.status === "Rejected") rejectedCount += 1;

    if (typeof app.ai_score === "number") {
      scoreSum += app.ai_score;
      scoreCount += 1;
      if (app.ai_score >= 70 && app.status !== "Rejected") readyCount += 1;
      if (app.ai_score >= 80) scoreBuckets.gte80 += 1;
      else if (app.ai_score >= 70) scoreBuckets.from70to79 += 1;
      else if (app.ai_score >= 50) scoreBuckets.from50to69 += 1;
      else scoreBuckets.lt50 += 1;
    } else {
      scoreBuckets.noScore += 1;
    }
  }

  const kpis: MissionReportKpis = {
    totalCandidates: sorted.length,
    activeRoles: jobs.filter((j) => j.is_active).length,
    avgScore: scoreCount > 0 ? Math.round(scoreSum / scoreCount) : null,
    readyCount,
    finalInterviewCount,
    rejectedCount,
  };

  const stageBreakdown = Array.from(stageMap.entries()).map(([stage, count]) => ({
    stage,
    count,
  }));

  const rankedCandidates: MissionReportCandidateRow[] = sorted.map((app, idx) => {
    const latestFinal = (app.final_interviews || [])[0];
    return {
      rank: idx + 1,
      applicationId: app.id,
      fullName: app.full_name,
      email: app.email,
      roleTitle: getJobTitle(app),
      location: extractCandidateLocation(app),
      status: app.status,
      resumeScore: typeof app.ai_score === "number" ? app.ai_score : null,
      finalFitScore:
        typeof latestFinal?.ai_role_fit_score === "number"
          ? latestFinal.ai_role_fit_score
          : null,
      comment: buildFallbackComment(app),
    };
  });

  const nonRejected = sorted.filter((a) => a.status !== "Rejected");
  const topSource = (nonRejected.length > 0 ? nonRejected : sorted).slice(0, 3);

  const topRecommendations: MissionReportTopCandidate[] = topSource.map((app, idx) => {
    const latestFinal = (app.final_interviews || [])[0];
    const parsedFb = extractFeedbackSummary(app.ai_feedback);
    const rankIndex = sorted.findIndex((s) => s.id === app.id);
    return {
      rank: rankIndex >= 0 ? rankIndex + 1 : idx + 1,
      applicationId: app.id,
      fullName: app.full_name,
      email: app.email,
      roleTitle: getJobTitle(app),
      location: extractCandidateLocation(app),
      status: app.status,
      resumeScore: typeof app.ai_score === "number" ? app.ai_score : null,
      finalFitScore:
        typeof latestFinal?.ai_role_fit_score === "number"
          ? latestFinal.ai_role_fit_score
          : null,
      finalConfidencePct:
        typeof latestFinal?.ai_confidence_score === "number"
          ? Math.round(latestFinal.ai_confidence_score * 100)
          : null,
      highlight: parsedFb.summary || buildFallbackComment(app),
      strengths:
        parsedFb.strengths.length > 0
          ? parsedFb.strengths
          : [`Match score: ${app.ai_score ?? "N/A"}/100`],
      caution: parsedFb.caution,
    };
  });

  let executiveSummary =
    sorted.length === 0
      ? "No candidate applications found for this scope yet."
      : `Evaluated ${sorted.length} candidate(s) across ${kpis.activeRoles} active role(s). Average match score is ${
          kpis.avgScore ?? "N/A"
        }/100 with ${kpis.readyCount} unrejected candidate(s) scoring 70+ and ${kpis.finalInterviewCount} currently in Final Interview.`;

  const concernsAndRisks: string[] = [];
  if (scoreBuckets.noScore > 0) {
    concernsAndRisks.push(
      `${scoreBuckets.noScore} candidate(s) have not been AI-scored yet.`
    );
  }
  const uncontactedTop = nonRejected.filter(
    (a) =>
      typeof a.ai_score === "number" &&
      a.ai_score >= 70 &&
      (a.status === "Applied" || a.status === "AI Assessed")
  ).length;
  if (uncontactedTop > 0) {
    concernsAndRisks.push(
      `${uncontactedTop} strong candidate(s) (>= 70) are still waiting in Applied / AI Assessed without a Final Interview invite.`
    );
  }
  if (sorted.length > 0 && rejectedCount / sorted.length > 0.5) {
    concernsAndRisks.push(
      `High rejection ratio (${Math.round((rejectedCount / sorted.length) * 100)}%). Review job requirements or sourcing channels.`
    );
  }

  let recommendedActions: string[] = [
    uncontactedTop > 0
      ? `Invite the ${uncontactedTop} top-scoring uncontacted candidate(s) (>= 70) to Final Interview.`
      : "Review the top 3 spotlighted candidates and finalize interview feedback.",
    scoreBuckets.lt50 > 0
      ? `Batch-review or send polite rejections for low-scoring unrejected applicants (< 50).`
      : "Keep pipeline stages updated after each founder interview.",
  ];

  let aiEnhanced = false;

  if (sorted.length > 0 && process.env.GROQ_API_KEY) {
    try {
      const compactSample = [
        ...sorted.slice(0, 12),
        ...sorted.slice(-5).filter((a) => !sorted.slice(0, 12).some((t) => t.id === a.id)),
      ].map((app) => ({
        id: app.id,
        name: app.full_name,
        role: getJobTitle(app),
        loc: extractCandidateLocation(app),
        status: app.status,
        score: app.ai_score,
        notes: extractFeedbackSummary(app.ai_feedback).summary.slice(0, 180),
      }));

      const rawAi = await callGroqJson({
        model: GROQ_AGENT_MODELS[0],
        fallbackModels: GROQ_AGENT_MODELS.slice(1),
        systemPrompt: `You are RootedAI's Executive Hiring Analyst. Return valid JSON ONLY (no markdown) synthesizing the hiring pipeline snapshot:
{
  "executiveSummary": "2-3 crisp executive sentences summarizing talent quality, top contenders, and pipeline health",
  "topHighlights": [{ "applicationId": "uuid", "highlight": "1-2 concise sentences citing real strengths/fit", "strengths": ["2-3 short concrete points"], "caution": "1 short risk or null" }],
  "candidateComments": [{ "applicationId": "uuid", "comment": "4-10 word crisp assessment" }],
  "concernsAndRisks": ["2-3 concrete pipeline/candidate risks"],
  "recommendedActions": ["2-3 concrete next recruiter steps"]
}
Only reference provided applicationIds and facts.`,
        userPrompt: JSON.stringify({
          scope: selectedJob ? selectedJob.title : "All Roles",
          kpis,
          scoreBuckets,
          candidates: compactSample,
        }),
        maxTokens: 1300,
        functionName: "generate-hiring-report",
        reasoningEffort: "low",
      });

      if (typeof rawAi.executiveSummary === "string" && rawAi.executiveSummary.trim()) {
        executiveSummary = rawAi.executiveSummary.trim();
      }

      if (Array.isArray(rawAi.topHighlights)) {
        for (const item of rawAi.topHighlights) {
          if (!item || typeof item !== "object") continue;
          const obj = item as Record<string, unknown>;
          const target = topRecommendations.find(
            (t) => t.applicationId === String(obj.applicationId || "")
          );
          if (!target) continue;
          if (typeof obj.highlight === "string" && obj.highlight.trim()) {
            target.highlight = obj.highlight.trim();
          }
          if (Array.isArray(obj.strengths)) {
            const cleaned = obj.strengths
              .map((s) => (typeof s === "string" ? s.trim() : ""))
              .filter(Boolean);
            if (cleaned.length > 0) target.strengths = cleaned.slice(0, 3);
          }
          if (typeof obj.caution === "string" && obj.caution.trim()) {
            target.caution = obj.caution.trim();
          }
        }
      }

      if (Array.isArray(rawAi.candidateComments)) {
        const commentMap = new Map<string, string>();
        for (const item of rawAi.candidateComments) {
          if (!item || typeof item !== "object") continue;
          const obj = item as Record<string, unknown>;
          const id = String(obj.applicationId || "");
          const comment = typeof obj.comment === "string" ? obj.comment.trim() : "";
          if (id && comment) commentMap.set(id, comment);
        }
        for (const row of rankedCandidates) {
          const updated = commentMap.get(row.applicationId);
          if (updated) row.comment = updated;
        }
      }

      if (Array.isArray(rawAi.concernsAndRisks)) {
        const aiRisks = rawAi.concernsAndRisks
          .map((r) => (typeof r === "string" ? r.trim() : ""))
          .filter(Boolean);
        if (aiRisks.length > 0) {
          concernsAndRisks.splice(0, concernsAndRisks.length, ...aiRisks.slice(0, 5));
        }
      }

      if (Array.isArray(rawAi.recommendedActions)) {
        const aiActions = rawAi.recommendedActions
          .map((r) => (typeof r === "string" ? r.trim() : ""))
          .filter(Boolean);
        if (aiActions.length > 0) {
          recommendedActions = aiActions.slice(0, 5);
        }
      }

      aiEnhanced = true;
    } catch (err) {
      console.warn("Mission report AI enhancement fell back to deterministic mode:", err);
    }
  }

  return {
    generatedAt: new Date().toISOString(),
    roleFilter: {
      id: selectedJob?.id || null,
      title: selectedJob?.title || "All Operations",
    },
    kpis,
    stageBreakdown,
    scoreBuckets,
    executiveSummary,
    topRecommendations,
    rankedCandidates,
    concernsAndRisks:
      concernsAndRisks.length > 0
        ? concernsAndRisks
        : ["No critical pipeline bottlenecks flagged."],
    recommendedActions,
    aiEnhanced,
  };
}

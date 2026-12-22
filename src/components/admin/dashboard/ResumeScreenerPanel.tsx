'use client';

import { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Job } from "@/types/hiring";
import { LillyLogo } from "@/components/ui/LillyLogo";
import type {
  EmailIntent,
  ExistingApplicationRecord,
  ResumeInsight,
} from "@/lib/hiring/resume-analyzer";
import {
  AlertTriangle,
  BookmarkPlus,
  Briefcase,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Database,
  ExternalLink,
  FileSearch,
  FileText,
  Github,
  Globe,
  Linkedin,
  Loader2,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldAlert,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  Upload,
  UserCheck,
} from "lucide-react";

interface ResumeScreenerPanelProps {
  jobs: Job[];
  selectedJobId: string;
  onSelectJobId: (jobId: string) => void;
  onApplicationSaved: () => void;
}

interface AnalyzeMeta {
  fileName: string;
  fileSize: number;
  fileType: string;
  pageCount: number | null;
  characterCount: number;
  extractedEmails: string[];
  textPreview: string;
}

interface StorageStatusInfo {
  status:
    | "saved"
    | "replaced"
    | "duplicate"
    | "skipped_no_email"
    | "skipped"
    | "error";
  applicationId?: string;
  storagePath?: string;
  message?: string;
}

interface ScreenedResumeItem {
  id: string;
  file: File;
  status:
    | "queued"
    | "analyzing"
    | "waiting_rate_limit"
    | "completed"
    | "duplicate_skipped"
    | "error";
  statusNote?: string;
  errorMessage?: string;
  insight?: ResumeInsight;
  existingApplication?: ExistingApplicationRecord;
  meta?: AnalyzeMeta;
  storage?: StorageStatusInfo;
  analyzedJobId?: string;
  analyzedJobTitle?: string;
  draftRecipientEmail?: string;
  draftSubject?: string;
  draftBody?: string;
  emailedAt?: string;
}

interface SentMailReceipt {
  candidateName: string;
  to: string;
  subject: string;
  sentAt: string;
  messageId: string;
}

const EMAIL_PRESETS: Array<{ intent: EmailIntent; label: string }> = [
  { intent: "screening_call", label: "Screening Call" },
  { intent: "interview_invite", label: "Interview Invite" },
  { intent: "technical_challenge", label: "Technical Task" },
  { intent: "talent_pool", label: "Talent Pool" },
  { intent: "polite_pass", label: "Polite Pass" },
];

// Sequential pacing prevents hitting Groq's 8,000 TPM per-minute bursts
const BATCH_CONCURRENCY = 1;
const MAX_RATE_LIMIT_RETRIES = 5;
const AVG_ANALYSIS_SECONDS = 5;

function formatDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  if (mins === 0) return `${secs}s`;
  return `${mins}m ${secs.toString().padStart(2, "0")}s`;
}

async function parseApiJson<T = Record<string, unknown>>(
  response: Response
): Promise<T & { error?: string; retryAfterSeconds?: number }> {
  const raw = await response.text();
  try {
    return JSON.parse(raw) as T & {
      error?: string;
      retryAfterSeconds?: number;
    };
  } catch {
    throw new Error(
      `Server returned ${response.status} (${response.statusText || "non-JSON response"}).`
    );
  }
}

function buildClientFeedbackSummary(insight: ResumeInsight): string {
  const lines = [
    `Recommendation: ${insight.recommendation} (Match: ${insight.scores.matchScore}% | Nerd: ${insight.scores.nerdScore}% | Exp: ${insight.scores.experienceFitScore}% | Tech: ${insight.scores.technicalDepthScore}%)`,
    "",
    `Executive Summary:\n${insight.executiveSummary}`,
  ];
  if (insight.reasonsToSelect.length > 0) {
    lines.push(
      `\nReasons to Select:\n${insight.reasonsToSelect
        .map((r) => `- ${r.point}${r.proof ? ` (${r.proof})` : ""}`)
        .join("\n")}`
    );
  }
  if (insight.reasonsToReject.length > 0) {
    lines.push(
      `\nReasons to Reject / Risks:\n${insight.reasonsToReject
        .map(
          (r) =>
            `- [${r.severity}] ${r.point}${
              r.consequence ? ` -> Consequence: ${r.consequence}` : ""
            }`
        )
        .join("\n")}`
    );
  } else {
    lines.push("\nReasons to Reject / Risks:\n- No material reasons to reject found.");
  }
  return lines.join("\n").trim();
}

function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export const ResumeScreenerPanel = ({
  jobs,
  selectedJobId,
  onSelectJobId,
  onApplicationSaved,
}: ResumeScreenerPanelProps) => {
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [items, setItems] = useState<ScreenedResumeItem[]>([]);
  const [activeItemId, setActiveItemId] = useState<string | null>(null);
  const [autoSaveToDb, setAutoSaveToDb] = useState(true);
  const [cooldownSeconds, setCooldownSeconds] = useState<number>(12);
  const [sortByScore, setSortByScore] = useState(true);
  const [isDragging, setIsDragging] = useState(false);
  const [isBatchRunning, setIsBatchRunning] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [batchTimer, setBatchTimer] = useState<{
    totalTargetCount: number;
    startedAt: number;
    completedInBatch: number;
    phaseText: string;
    activeWaitSeconds: number;
    avgItemMs: number;
  } | null>(null);
  const [showRawText, setShowRawText] = useState(false);

  // Email Composer State (synced to active item)
  const [replyToEmail, setReplyToEmail] = useState("");
  const [customDraftPrompt, setCustomDraftPrompt] = useState("");
  const [isDraftingEmail, setIsDraftingEmail] = useState(false);
  const [isSendingEmail, setIsSendingEmail] = useState(false);
  const [sentReceipts, setSentReceipts] = useState<SentMailReceipt[]>([]);
  const [isSavingSingle, setIsSavingSingle] = useState(false);
  const [rerunningItemId, setRerunningItemId] = useState<string | null>(null);

  useEffect(() => {
    if (!isBatchRunning) return;
    setNowMs(Date.now());
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, [isBatchRunning]);

  useEffect(() => {
    if (!selectedJobId && jobs.length > 0) {
      const firstActive = jobs.find((j) => j.is_active) || jobs[0];
      if (firstActive) onSelectJobId(firstActive.id);
    }
  }, [jobs, selectedJobId, onSelectJobId]);

  const selectedJob = jobs.find((j) => j.id === selectedJobId) || null;

  const activeItem = useMemo(
    () => items.find((item) => item.id === activeItemId) || null,
    [items, activeItemId]
  );

  const reviewableItems = useMemo(() => {
    const ready = items.filter(
      (item) =>
        (item.status === "completed" && item.insight) ||
        (item.status === "duplicate_skipped" && item.existingApplication)
    );
    if (!sortByScore) return ready;
    return [...ready].sort((a, b) => {
      const scoreA =
        a.insight?.scores.matchScore ?? a.existingApplication?.ai_score ?? 0;
      const scoreB =
        b.insight?.scores.matchScore ?? b.existingApplication?.ai_score ?? 0;
      return scoreB - scoreA;
    });
  }, [items, sortByScore]);

  const stats = useMemo(() => {
    const total = items.length;
    const queued = items.filter((i) => i.status === "queued").length;
    const completed = items.filter((i) => i.status === "completed").length;
    const duplicates = items.filter(
      (i) => i.status === "duplicate_skipped"
    ).length;
    const failed = items.filter((i) => i.status === "error").length;
    const stored = items.filter(
      (i) => i.storage?.status === "saved" || i.storage?.status === "replaced"
    ).length;
    return {
      total,
      queued,
      completed,
      duplicates,
      failed,
      stored,
      done: completed + duplicates,
    };
  }, [items]);

  const getAuthHeaders = async (): Promise<Record<string, string>> => {
    const headers: Record<string, string> = {};
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (session?.access_token) {
        headers["Authorization"] = `Bearer ${session.access_token}`;
      }
    } catch (err) {
      console.error("Failed to retrieve Supabase session token:", err);
    }
    return headers;
  };

  const addFilesToQueue = (fileList: FileList | File[] | null) => {
    if (!fileList) return;
    const incoming = Array.from(fileList);
    if (incoming.length === 0) return;

    const validFiles: File[] = [];
    const rejectedNames: string[] = [];

    for (const file of incoming) {
      const ext = file.name.split(".").pop()?.toLowerCase() || "";
      if (
        !["pdf", "docx", "txt", "md"].includes(ext) ||
        file.size > 8 * 1024 * 1024 ||
        file.size === 0
      ) {
        rejectedNames.push(file.name);
        continue;
      }
      validFiles.push(file);
    }

    if (rejectedNames.length > 0) {
      toast({
        title: "Some Files Skipped",
        description: `Only PDF, DOCX, TXT, or MD files up to 8 MB are supported (${rejectedNames.join(", ")}).`,
        variant: "destructive",
      });
    }

    if (validFiles.length === 0) return;

    setItems((prev) => {
      const existingKeys = new Set(
        prev.map((i) => `${i.file.name}::${i.file.size}::${i.file.lastModified}`)
      );
      const nextAdditions: ScreenedResumeItem[] = [];
      for (const file of validFiles) {
        const key = `${file.name}::${file.size}::${file.lastModified}`;
        if (existingKeys.has(key)) continue;
        existingKeys.add(key);
        nextAdditions.push({
          id: `${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
          file,
          status: "queued",
        });
      }
      return [...prev, ...nextAdditions];
    });
  };

  const removeItem = (id: string) => {
    setItems((prev) => prev.filter((i) => i.id !== id));
    if (activeItemId === id) {
      setActiveItemId(null);
    }
  };

  const updateActiveItemDraft = (patch: Partial<ScreenedResumeItem>) => {
    if (!activeItemId) return;
    setItems((prev) =>
      prev.map((item) => (item.id === activeItemId ? { ...item, ...patch } : item))
    );
  };

  const processSingleResume = async (
    item: ScreenedResumeItem,
    jobId: string,
    authHeaders: Record<string, string>,
    forceReplace = false
  ): Promise<{ stored: boolean; duplicateSkipped: boolean }> => {
    setItems((prev) =>
      prev.map((entry) =>
        entry.id === item.id
          ? {
              ...entry,
              status: "analyzing",
              statusNote: forceReplace ? "Rerunning & replacing..." : undefined,
              errorMessage: undefined,
            }
          : entry
      )
    );

    try {
      let attempt = 0;
      while (attempt <= MAX_RATE_LIMIT_RETRIES) {
        const formData = new FormData();
        formData.append("jobId", jobId);
        formData.append("autoSave", autoSaveToDb ? "true" : "false");
        formData.append("forceReplace", forceReplace ? "true" : "false");
        formData.append("file", item.file);

        const response = await fetch("/api/admin/hiring/analyze-resume", {
          method: "POST",
          headers: authHeaders,
          credentials: "include",
          body: formData,
        });

        const data = await parseApiJson<{
          duplicateFound?: boolean;
          replaced?: boolean;
          existingApplication?: ExistingApplicationRecord;
          job?: { id?: string; title?: string };
          insight?: ResumeInsight;
          meta: AnalyzeMeta;
          storage: StorageStatusInfo;
        }>(response);

        if (response.status === 429 && attempt < MAX_RATE_LIMIT_RETRIES) {
          const waitSec = Math.min(
            65,
            Math.max(5, (data.retryAfterSeconds || 18) + 2)
          );
          for (let remaining = waitSec; remaining > 0; remaining -= 1) {
            setItems((prev) =>
              prev.map((entry) =>
                entry.id === item.id
                  ? {
                      ...entry,
                      status: "waiting_rate_limit",
                      statusNote: `Groq TPM cooldown; retrying in ${remaining}s (attempt ${
                        attempt + 1
                      }/${MAX_RATE_LIMIT_RETRIES})...`,
                    }
                  : entry
              )
            );
            setBatchTimer((prev) =>
              prev
                ? {
                    ...prev,
                    phaseText: `Groq TPM limit hit on ${item.file.name} — auto-retrying in ${remaining}s`,
                    activeWaitSeconds: remaining,
                  }
                : prev
            );
            await sleepMs(1000);
          }
          setBatchTimer((prev) =>
            prev
              ? {
                  ...prev,
                  phaseText: `Retrying ${item.file.name}...`,
                  activeWaitSeconds: 0,
                }
              : prev
          );
          setItems((prev) =>
            prev.map((entry) =>
              entry.id === item.id
                ? { ...entry, status: "analyzing", statusNote: "Retrying..." }
                : entry
            )
          );
          attempt += 1;
          continue;
        }

        if (!response.ok) {
          throw new Error(data.error || "Failed to analyze resume.");
        }

        if (data.duplicateFound && data.existingApplication) {
          const existing = data.existingApplication;
          const jobTitle = data.job?.title || selectedJob?.title || "";
          setItems((prev) =>
            prev.map((entry) =>
              entry.id === item.id
                ? {
                    ...entry,
                    status: "duplicate_skipped",
                    statusNote: undefined,
                    existingApplication: existing,
                    insight: undefined,
                    meta: data.meta,
                    storage: data.storage,
                    analyzedJobId: data.job?.id || jobId,
                    analyzedJobTitle: jobTitle,
                    draftRecipientEmail: existing.email,
                    draftSubject: `Regarding ${jobTitle || "your application"} at RootedAI Solutions`,
                    draftBody: `Hi ${existing.full_name},\n\nThank you for your interest in the ${jobTitle || "open"} role at RootedAI Solutions. Following up on your profile, we would love to connect regarding next steps.\n\nBest regards,\nRootedAI Hiring Team`,
                  }
                : entry
            )
          );
          setActiveItemId((current) => current || item.id);
          return { stored: false, duplicateSkipped: true };
        }

        const nextInsight = data.insight;
        if (!nextInsight) {
          throw new Error("Missing insight payload from server.");
        }

        const detectedEmail =
          nextInsight.candidate.email ||
          nextInsight.candidate.allEmailsFound[0] ||
          "";

        setItems((prev) =>
          prev.map((entry) =>
            entry.id === item.id
              ? {
                  ...entry,
                  status: "completed",
                  statusNote: undefined,
                  existingApplication: undefined,
                  insight: nextInsight,
                  meta: data.meta,
                  storage: data.storage,
                  analyzedJobId: data.job?.id || jobId,
                  analyzedJobTitle: data.job?.title || selectedJob?.title || "",
                  draftRecipientEmail: detectedEmail,
                  draftSubject: nextInsight.suggestedEmail.subject,
                  draftBody: nextInsight.suggestedEmail.body,
                }
              : entry
          )
        );

        setActiveItemId((current) => current || item.id);
        return {
          stored:
            data.storage?.status === "saved" ||
            data.storage?.status === "replaced",
          duplicateSkipped: false,
        };
      }

      throw new Error("Groq rate limit persisted after retries.");
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to analyze resume.";
      console.error(`Resume analysis error (${item.file.name}):`, err);
      setItems((prev) =>
        prev.map((entry) =>
          entry.id === item.id
            ? {
                ...entry,
                status: "error",
                statusNote: undefined,
                errorMessage: message,
              }
            : entry
        )
      );
      return { stored: false, duplicateSkipped: false };
    }
  };

  const handleAnalyzeBatch = async (
    mode: "queued" | "retry_failed" | "replace_duplicates" = "queued"
  ) => {
    if (!selectedJobId) {
      toast({
        title: "Select a Role",
        description: "Please choose the role to evaluate resumes against.",
        variant: "destructive",
      });
      return;
    }

    const targets = items.filter((item) => {
      if (mode === "retry_failed") return item.status === "error";
      if (mode === "replace_duplicates") return item.status === "duplicate_skipped";
      return item.status === "queued";
    });

    if (targets.length === 0) {
      toast({
        title: "Nothing to Process",
        description:
          mode === "retry_failed"
            ? "There are no failed resumes to retry."
            : mode === "replace_duplicates"
            ? "There are no skipped duplicates to replace."
            : "Add one or more resumes to the queue first.",
        variant: "destructive",
      });
      return;
    }

    const batchStartedAt = Date.now();
    setIsBatchRunning(true);
    setBatchTimer({
      totalTargetCount: targets.length,
      startedAt: batchStartedAt,
      completedInBatch: 0,
      phaseText: `Starting batch (${targets.length} resume${
        targets.length === 1 ? "" : "s"
      })...`,
      activeWaitSeconds: 0,
      avgItemMs: AVG_ANALYSIS_SECONDS * 1000,
    });
    let storedCount = 0;
    let duplicateCount = 0;
    let cursor = 0;
    let analyzedDurationSumMs = 0;
    let analyzedCount = 0;
    const forceReplace = mode === "replace_duplicates";

    try {
      const authHeaders = await getAuthHeaders();

      const worker = async () => {
        while (cursor < targets.length) {
          const currentIndex = cursor;
          cursor += 1;
          const target = targets[currentIndex];
          if (!target) continue;

          setBatchTimer((prev) =>
            prev
              ? {
                  ...prev,
                  phaseText: `Analyzing ${target.file.name} (${
                    currentIndex + 1
                  }/${targets.length})...`,
                  activeWaitSeconds: 0,
                }
              : prev
          );

          const itemStart = Date.now();
          const res = await processSingleResume(
            target,
            selectedJobId,
            authHeaders,
            forceReplace
          );
          const itemElapsed = Date.now() - itemStart;

          if (!res.duplicateSkipped) {
            analyzedDurationSumMs += itemElapsed;
            analyzedCount += 1;
          }

          if (res.stored) storedCount += 1;
          if (res.duplicateSkipped) duplicateCount += 1;

          setBatchTimer((prev) =>
            prev
              ? {
                  ...prev,
                  completedInBatch: prev.completedInBatch + 1,
                  avgItemMs:
                    analyzedCount > 0
                      ? Math.round(analyzedDurationSumMs / analyzedCount)
                      : prev.avgItemMs,
                }
              : prev
          );

          // Apply cooldown interval only after an actual LLM call when more items remain
          const hasMore = cursor < targets.length;
          if (hasMore && !res.duplicateSkipped && cooldownSeconds > 0) {
            for (let rem = cooldownSeconds; rem > 0; rem -= 1) {
              setBatchTimer((prev) =>
                prev
                  ? {
                      ...prev,
                      phaseText: `TPM cooldown interval before next resume: ${rem}s`,
                      activeWaitSeconds: rem,
                    }
                  : prev
              );
              await sleepMs(1000);
            }
          }
        }
      };

      const workerCount = Math.min(BATCH_CONCURRENCY, targets.length);
      await Promise.all(Array.from({ length: workerCount }, () => worker()));

      if (storedCount > 0) {
        onApplicationSaved();
      }

      toast({
        title: "Batch Screening Complete",
        description: `Processed ${targets.length} resume(s) in ${formatDuration(
          (Date.now() - batchStartedAt) / 1000
        )}: ${storedCount} stored/updated, ${duplicateCount} duplicate(s) skipped.`,
      });
    } finally {
      setIsBatchRunning(false);
      setBatchTimer(null);
    }
  };

  const handleRerunSingleDuplicate = async (item: ScreenedResumeItem) => {
    const jobIdForRun = item.analyzedJobId || selectedJobId;
    if (!jobIdForRun) return;
    setRerunningItemId(item.id);
    try {
      const authHeaders = await getAuthHeaders();
      const res = await processSingleResume(item, jobIdForRun, authHeaders, true);
      if (res.stored) {
        onApplicationSaved();
      }
      toast({
        title: "Rerun Complete",
        description: "Replaced existing application data with fresh AI insights.",
      });
    } finally {
      setRerunningItemId(null);
    }
  };

  const handleRegenerateDraft = async (
    intent: EmailIntent,
    instructions?: string
  ) => {
    if (!activeItem) return;
    const candidateName =
      activeItem.insight?.candidate.fullName ||
      activeItem.existingApplication?.full_name;
    if (!candidateName) return;

    const jobIdForDraft = activeItem.analyzedJobId || selectedJobId;
    if (!jobIdForDraft) return;

    setIsDraftingEmail(true);
    try {
      const authHeaders = await getAuthHeaders();
      const response = await fetch("/api/admin/hiring/draft-email", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders,
        },
        credentials: "include",
        body: JSON.stringify({
          jobId: jobIdForDraft,
          intent,
          candidateName,
          candidateEmail:
            activeItem.draftRecipientEmail ||
            activeItem.insight?.candidate.email ||
            activeItem.existingApplication?.email ||
            undefined,
          executiveSummary:
            activeItem.insight?.executiveSummary ||
            activeItem.existingApplication?.ai_feedback ||
            undefined,
          matchedRequirements:
            activeItem.insight?.roleAlignment.matchedRequirements || [],
          missingRequirements:
            activeItem.insight?.roleAlignment.missingRequirements || [],
          recommendation: activeItem.insight?.recommendation || undefined,
          customInstructions: instructions || undefined,
        }),
      });

      const data = await parseApiJson<{ subject: string; body: string }>(response);
      if (!response.ok) {
        throw new Error(data.error || "Failed to generate email draft.");
      }

      updateActiveItemDraft({
        draftSubject: data.subject,
        draftBody: data.body,
      });

      toast({
        title: "Email Draft Updated",
        description: "Personalized email draft generated.",
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to draft email.";
      console.error("Email draft error:", err);
      toast({
        title: "Draft Failed",
        description: message,
        variant: "destructive",
      });
    } finally {
      setIsDraftingEmail(false);
    }
  };

  const handleSendEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeItem) return;
    const candidateName =
      activeItem.insight?.candidate.fullName ||
      activeItem.existingApplication?.full_name ||
      "Candidate";
    const recipient = (activeItem.draftRecipientEmail || "").trim();
    const subject = (activeItem.draftSubject || "").trim();
    const body = (activeItem.draftBody || "").trim();

    if (!recipient) {
      toast({
        title: "Recipient Email Required",
        description: "Enter the candidate's email address before sending.",
        variant: "destructive",
      });
      return;
    }

    setIsSendingEmail(true);
    try {
      const authHeaders = await getAuthHeaders();
      const response = await fetch("/api/admin/hiring/send-email", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders,
        },
        credentials: "include",
        body: JSON.stringify({
          to: recipient,
          subject,
          body,
          candidateName,
          jobTitle: activeItem.analyzedJobTitle || selectedJob?.title,
          replyTo: replyToEmail.trim() || undefined,
        }),
      });

      const data = await parseApiJson<{
        to: string;
        sentAt: string;
        messageId: string;
      }>(response);
      if (!response.ok) {
        throw new Error(data.error || "Failed to send email.");
      }

      updateActiveItemDraft({ emailedAt: data.sentAt });
      setSentReceipts((prev) => [
        {
          candidateName,
          to: data.to,
          subject,
          sentAt: data.sentAt,
          messageId: data.messageId,
        },
        ...prev,
      ]);

      toast({
        title: "Email Sent Successfully",
        description: `Delivered to ${data.to} via Gmail SMTP.`,
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to send email.";
      console.error("Send email error:", err);
      toast({
        title: "Email Delivery Failed",
        description: message,
        variant: "destructive",
      });
    } finally {
      setIsSendingEmail(false);
    }
  };

  const handleSaveSingleToApplications = async () => {
    if (!activeItem?.insight) return;
    const jobIdForSave = activeItem.analyzedJobId || selectedJobId;
    const candidateEmail = (
      activeItem.draftRecipientEmail ||
      activeItem.insight.candidate.email ||
      ""
    ).trim();

    if (!candidateEmail) {
      toast({
        title: "Email Needed to Save",
        description:
          "Please enter a candidate email address in the Mail Composer before saving to Applications.",
        variant: "destructive",
      });
      return;
    }

    setIsSavingSingle(true);
    try {
      const authHeaders = await getAuthHeaders();
      const formData = new FormData();
      formData.append("file", activeItem.file);
      formData.append(
        "payload",
        JSON.stringify({
          jobId: jobIdForSave,
          fullName: activeItem.insight.candidate.fullName,
          email: candidateEmail,
          phone: activeItem.insight.candidate.phone,
          portfolioUrl:
            activeItem.insight.candidate.portfolioUrl ||
            activeItem.insight.candidate.githubUrl ||
            activeItem.insight.candidate.linkedinUrl,
          coverLetter: [
            activeItem.insight.candidate.currentTitle
              ? `Current Title: ${activeItem.insight.candidate.currentTitle}`
              : null,
            activeItem.insight.candidate.yearsOfExperience
              ? `Experience: ${activeItem.insight.candidate.yearsOfExperience}`
              : null,
            activeItem.insight.candidate.location
              ? `Location: ${activeItem.insight.candidate.location}`
              : null,
          ]
            .filter(Boolean)
            .join(" | "),
          aiScore: activeItem.insight.scores.matchScore,
          aiFeedback: buildClientFeedbackSummary(activeItem.insight),
          resumeText: activeItem.meta?.textPreview || "",
        })
      );

      const response = await fetch("/api/admin/hiring/save-application", {
        method: "POST",
        headers: authHeaders,
        credentials: "include",
        body: formData,
      });

      const data = await parseApiJson<{
        applicationId?: string;
        storagePath?: string;
      }>(response);
      if (!response.ok) {
        if (response.status === 409 && data.applicationId) {
          updateActiveItemDraft({
            storage: {
              status: "duplicate",
              applicationId: data.applicationId,
              message: "Already in Applications.",
            },
          });
          toast({
            title: "Already in Applications",
            description: "This candidate email is already stored for this role.",
          });
          return;
        }
        throw new Error(data.error || "Failed to save application.");
      }

      updateActiveItemDraft({
        storage: {
          status: "saved",
          applicationId: data.applicationId,
          storagePath: data.storagePath,
        },
      });
      onApplicationSaved();
      toast({
        title: "Saved to Applications",
        description: `${activeItem.insight.candidate.fullName} added to the Applications pipeline.`,
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to save application.";
      console.error("Save application error:", err);
      toast({
        title: "Save Failed",
        description: message,
        variant: "destructive",
      });
    } finally {
      setIsSavingSingle(false);
    }
  };

  const getRecommendationBadgeClass = (rec: ResumeInsight["recommendation"]) => {
    switch (rec) {
      case "Strong Hire":
        return "bg-green-500 text-[#240747]";
      case "Hire":
        return "bg-emerald-300 text-[#240747]";
      case "Maybe":
        return "bg-yellow-300 text-[#240747]";
      case "Pass":
        return "bg-red-500 text-white";
    }
  };

  const getScoreBarColor = (score: number) => {
    if (score >= 80) return "bg-green-500";
    if (score >= 60) return "bg-[#F6851B]";
    return "bg-red-500";
  };

  const renderStorageBadge = (storage?: StorageStatusInfo) => {
    if (!storage) return null;
    switch (storage.status) {
      case "saved":
        return (
          <span className="px-2 py-0.5 rounded bg-green-100 text-green-800 border border-green-700/30 text-[0.6rem] font-black uppercase tracking-wider">
            Stored
          </span>
        );
      case "replaced":
        return (
          <span className="px-2 py-0.5 rounded bg-purple-100 text-purple-900 border border-purple-700/30 text-[0.6rem] font-black uppercase tracking-wider">
            Replaced
          </span>
        );
      case "duplicate":
        return (
          <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-700/30 text-[0.6rem] font-black uppercase tracking-wider">
            Duplicate · Skipped
          </span>
        );
      case "skipped_no_email":
        return (
          <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-700/30 text-[0.6rem] font-black uppercase tracking-wider">
            Needs Email
          </span>
        );
      case "error":
        return (
          <span className="px-2 py-0.5 rounded bg-red-100 text-red-800 border border-red-700/30 text-[0.6rem] font-black uppercase tracking-wider">
            Save Failed
          </span>
        );
      default:
        return null;
    }
  };

  const activeCandidateName =
    activeItem?.insight?.candidate.fullName ||
    activeItem?.existingApplication?.full_name ||
    "Candidate";

  const estimatedQueuedSeconds = useMemo(() => {
    if (stats.queued <= 0) return 0;
    return (
      stats.queued * AVG_ANALYSIS_SECONDS +
      Math.max(0, stats.queued - 1) * cooldownSeconds
    );
  }, [stats.queued, cooldownSeconds]);

  const liveTiming = useMemo(() => {
    if (!batchTimer) return null;
    const elapsedSec = Math.max(
      0,
      Math.floor((nowMs - batchTimer.startedAt) / 1000)
    );
    const remainingCount = Math.max(
      0,
      batchTimer.totalTargetCount - batchTimer.completedInBatch
    );
    const avgSec = Math.max(3, Math.round(batchTimer.avgItemMs / 1000));
    const remainingCooldowns = Math.max(0, remainingCount - 1) * cooldownSeconds;
    const estRemainingSec =
      batchTimer.activeWaitSeconds + remainingCount * avgSec + remainingCooldowns;
    const pct =
      batchTimer.totalTargetCount > 0
        ? Math.min(
            100,
            Math.round(
              (batchTimer.completedInBatch / batchTimer.totalTargetCount) * 100
            )
          )
        : 0;
    return {
      elapsedSec,
      estRemainingSec,
      estTotalSec: elapsedSec + estRemainingSec,
      pct,
    };
  }, [batchTimer, nowMs, cooldownSeconds]);

  return (
    <div className="space-y-8">
      {/* Top Intake Card: Role Selector + Multi-Resume Upload */}
      <div className="relative overflow-hidden rounded-3xl border border-[#240747]/12 bg-white/75 backdrop-blur-xl ring-1 ring-white/60 shadow-[0_20px_50px_-16px_rgba(36,7,71,0.16)]">
        <div className="pointer-events-none absolute -top-24 right-10 h-60 w-60 rounded-full bg-[#F6851B]/12 blur-3xl" />
        <div className="relative overflow-hidden bg-gradient-to-r from-[#240747]/95 via-[#351162]/90 to-[#240747]/95 backdrop-blur-xl p-6 border-b border-white/15 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <LillyLogo size={38} />
            <div>
              <h3 className="text-xl font-black flex items-center gap-2" style={{ color: "#FFFFFF" }}>
                <FileSearch className="w-5 h-5 text-[#FFB347]" />
                Batch Role Resume Screener &amp; Direct Outreach
              </h3>
              <p className="text-xs font-semibold tracking-wide mt-0.5" style={{ color: "rgba(249, 239, 233, 0.75)" }}>
                Upload multiple PDF/DOCX resumes — skips duplicates automatically, compares Select vs Reject reasons, and emails candidates directly.
              </p>
            </div>
          </div>
          {items.length > 0 && (
            <button
              type="button"
              disabled={isBatchRunning}
              onClick={() => {
                setItems([]);
                setActiveItemId(null);
              }}
              className="rounded-xl border border-white/25 bg-white/10 px-4 py-2 text-xs font-bold text-white backdrop-blur-md transition hover:bg-white/20 disabled:opacity-40"
            >
              Clear All ({items.length})
            </button>
          )}
        </div>

        <div className="relative z-10 p-8 space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            {/* Role Selector */}
            <div className="space-y-4">
              <label className="text-[0.65rem] font-black uppercase tracking-widest text-[#F6851B] block">
                1. Target Role / Operation
              </label>
              <select
                value={selectedJobId}
                onChange={(e) => onSelectJobId(e.target.value)}
                className="w-full bg-[#FAF7F4]/85 backdrop-blur-md border border-[#240747]/15 p-3.5 rounded-2xl font-bold text-[#240747] focus:outline-none focus:ring-4 focus:ring-[#F6851B]/20 shadow-sm"
              >
                {jobs.length === 0 && <option value="">No roles available</option>}
                {jobs.map((job) => (
                  <option key={job.id} value={job.id}>
                    {job.title} ({job.department || "General"} · {job.type} ·{" "}
                    {job.is_active ? "Active" : "Closed"})
                  </option>
                ))}
              </select>

              {selectedJob && (
                <div className="p-4 rounded-2xl bg-[#FAF7F4]/75 backdrop-blur-md border border-[#240747]/12 space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-[#F6851B]/15 px-2.5 py-0.5 text-[0.6rem] font-black uppercase tracking-wider text-[#C76109] ring-1 ring-[#F6851B]/30">{selectedJob.type}</span>
                    <span className="px-2.5 py-0.5 bg-white/80 border border-[#240747]/15 rounded-full text-[0.6rem] font-bold uppercase tracking-widest text-[#240747]">
                      {selectedJob.location}
                    </span>
                    {selectedJob.department && (
                      <span className="px-2.5 py-0.5 bg-[#240747]/90 text-[#F9EFE9] rounded-full text-[0.6rem] font-bold uppercase tracking-widest">
                        {selectedJob.department}
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-medium text-[#240747]/75 line-clamp-3">
                    {selectedJob.description}
                  </p>
                  {selectedJob.requirements && selectedJob.requirements.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {selectedJob.requirements.slice(0, 6).map((req, idx) => (
                        <span
                          key={idx}
                          className="text-[0.65rem] font-bold bg-white/85 border border-[#240747]/12 px-2.5 py-0.5 rounded-lg text-[#240747]"
                        >
                          {req}
                        </span>
                      ))}
                      {selectedJob.requirements.length > 6 && (
                        <span className="text-[0.65rem] font-bold text-[#240747]/50 px-1 py-0.5">
                          +{selectedJob.requirements.length - 6} more
                        </span>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Auto-Store & Cooldown Controls */}
              <div className="space-y-3">
                <label className="flex items-start gap-3 p-4 rounded-2xl bg-[#FAF7F4]/80 backdrop-blur-md border border-[#240747]/12 cursor-pointer select-none shadow-sm transition hover:border-[#F6851B]/40">
                  <input
                    type="checkbox"
                    checked={autoSaveToDb}
                    onChange={(e) => setAutoSaveToDb(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[#F6851B]"
                  />
                  <div className="space-y-0.5">
                    <span className="text-xs font-black uppercase tracking-wider text-[#240747] flex items-center gap-1.5">
                      <Database className="w-3.5 h-3.5 text-[#F6851B]" />
                      Auto-extract &amp; store in Applications as usual
                    </span>
                    <p className="text-[0.7rem] font-medium text-[#240747]/65">
                      Checks for existing candidates first (skipping duplicates without spending AI tokens), then stores new resumes and extracted details in Applications.
                    </p>
                  </div>
                </label>

                <div className="p-4 rounded-2xl bg-[#FAF7F4]/80 backdrop-blur-md border border-[#240747]/12 shadow-sm space-y-2.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-xs font-black uppercase tracking-wider text-[#240747] flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-[#F6851B]" />
                      Cooldown Interval Between Resumes
                    </span>
                    {stats.queued > 0 && !isBatchRunning && (
                      <span className="text-[0.65rem] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#F6851B]/15 border border-[#F6851B]/30 text-[#C76109]">
                        Est. Total: ~{formatDuration(estimatedQueuedSeconds)}
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { value: 0, label: "Fast (0s)", sub: "Auto-retry on 429" },
                      { value: 12, label: "Auto (12s)", sub: "Recommended" },
                      { value: 20, label: "Safe (20s)", sub: "Zero-429 buffer" },
                    ].map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        disabled={isBatchRunning}
                        onClick={() => setCooldownSeconds(opt.value)}
                        className={`p-2.5 rounded-xl border text-left transition-all disabled:opacity-50 ${
                          cooldownSeconds === opt.value
                            ? "bg-gradient-to-br from-[#240747] to-[#3A146C] text-[#F9EFE9] border-white/20 shadow-md"
                            : "bg-white/80 text-[#240747] border-[#240747]/15 hover:border-[#F6851B]/50"
                        }`}
                      >
                        <div className="text-[0.7rem] font-black">{opt.label}</div>
                        <div
                          className={`text-[0.6rem] font-semibold ${
                            cooldownSeconds === opt.value
                              ? "text-[#F9EFE9]/70"
                              : "text-[#240747]/55"
                          }`}
                        >
                          {opt.sub}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Multi-Resume Dropzone */}
            <div className="space-y-4">
              <label className="text-[0.65rem] font-black uppercase tracking-widest text-[#F6851B] block">
                2. Upload Multiple Resumes (PDF, DOCX, TXT, MD)
              </label>

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  addFilesToQueue(e.dataTransfer.files);
                }}
                onClick={() => fileInputRef.current?.click()}
                className={`cursor-pointer rounded-2xl border-2 border-dashed p-6 transition-all flex flex-col items-center justify-center text-center min-h-[160px] backdrop-blur-md ${
                  isDragging
                    ? "border-[#F6851B] bg-[#F6851B]/12"
                    : "border-[#240747]/20 bg-[#FAF7F4]/70 hover:border-[#F6851B]/60 hover:bg-white/80"
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept=".pdf,.docx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
                  className="hidden"
                  onChange={(e) => {
                    addFilesToQueue(e.target.files);
                    e.target.value = "";
                  }}
                />
                <div className="space-y-2">
                  <div className="w-12 h-12 mx-auto bg-white/90 border border-[#240747]/15 rounded-2xl flex items-center justify-center text-[#240747] shadow-sm">
                    <Upload className="w-6 h-6" />
                  </div>
                  <p className="font-black text-[#240747]">
                    Drop multiple resumes here or click to select files
                  </p>
                  <p className="text-xs font-bold text-[#240747]/55 uppercase tracking-widest">
                    PDF, DOCX, TXT, or MD · Auto-rotates models &amp; paces rate limits
                  </p>
                </div>
              </div>

              {/* Queued / Processing File List */}
              {items.length > 0 && (
                <div className="rounded-2xl border border-[#240747]/12 bg-[#FAF7F4]/80 backdrop-blur-md p-4 space-y-3">
                  <div className="flex items-center justify-between flex-wrap gap-2 text-[0.65rem] font-black uppercase tracking-widest text-[#240747]">
                    <span>
                      Batch Queue ({stats.done}/{stats.total} Processed
                      {stats.stored > 0 ? ` · ${stats.stored} Stored` : ""}
                      {stats.duplicates > 0 ? ` · ${stats.duplicates} Duplicates` : ""})
                    </span>
                    {stats.failed > 0 && !isBatchRunning && (
                      <button
                        type="button"
                        onClick={() => handleAnalyzeBatch("retry_failed")}
                        className="inline-flex items-center gap-1 text-red-600 hover:underline"
                      >
                        <RotateCcw className="w-3 h-3" /> Retry Failed ({stats.failed})
                      </button>
                    )}
                  </div>

                  <div className="max-h-48 overflow-y-auto space-y-2 pr-1">
                    {items.map((item) => (
                      <div
                        key={item.id}
                        className={`flex items-center justify-between gap-3 p-2.5 rounded-xl border bg-white/85 backdrop-blur-sm text-xs ${
                          item.id === activeItemId
                            ? "border-[#F6851B] ring-1 ring-[#F6851B]/30"
                            : "border-[#240747]/12"
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <FileText className="w-4 h-4 text-[#240747] shrink-0" />
                          <div className="min-w-0">
                            <p className="font-bold text-[#240747] truncate">
                              {item.file.name}
                            </p>
                            <p className="text-[0.65rem] font-semibold text-[#240747]/55 truncate">
                              {(item.file.size / 1024).toFixed(1)} KB
                              {item.statusNote ? ` · ${item.statusNote}` : ""}
                              {item.errorMessage ? ` · ${item.errorMessage}` : ""}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {item.status === "queued" && (
                            <span className="px-2 py-0.5 rounded bg-slate-100 border border-[#240747]/20 text-[0.6rem] font-black uppercase">
                              Queued
                            </span>
                          )}
                          {(item.status === "analyzing" ||
                            item.status === "waiting_rate_limit") && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#F6851B]/20 border border-[#F6851B] text-[0.6rem] font-black uppercase text-[#240747]">
                              <Loader2 className="w-3 h-3 animate-spin" />
                              {item.status === "waiting_rate_limit"
                                ? "Waiting TPM"
                                : "Processing"}
                            </span>
                          )}
                          {item.status === "completed" && item.insight && (
                            <button
                              type="button"
                              onClick={() => setActiveItemId(item.id)}
                              className="px-2 py-0.5 rounded bg-green-500 text-[#240747] text-[0.6rem] font-black uppercase hover:opacity-90"
                            >
                              {item.insight.scores.matchScore}% Match
                            </button>
                          )}
                          {item.status === "duplicate_skipped" && (
                            <button
                              type="button"
                              onClick={() => setActiveItemId(item.id)}
                              className="px-2 py-0.5 rounded bg-amber-300 text-[#240747] text-[0.6rem] font-black uppercase hover:opacity-90"
                            >
                              Duplicate · Original
                            </button>
                          )}
                          {item.status === "error" && (
                            <span className="px-2 py-0.5 rounded bg-red-500 text-white text-[0.6rem] font-black uppercase">
                              Failed
                            </span>
                          )}
                          {item.status !== "analyzing" &&
                            item.status !== "waiting_rate_limit" && (
                              <button
                                type="button"
                                onClick={() => removeItem(item.id)}
                                title="Remove from list"
                                className="text-[#240747]/40 hover:text-red-600 p-1"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Live Batch Timer & Progress Banner */}
              {isBatchRunning && batchTimer && liveTiming && (
                <div className="p-4 rounded-2xl bg-gradient-to-r from-[#240747]/95 via-[#351162]/90 to-[#240747]/95 backdrop-blur-xl text-[#F9EFE9] border border-white/15 shadow-[0_12px_30px_-8px_rgba(36,7,71,0.45)] space-y-2.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-xs font-black uppercase tracking-wider flex items-center gap-2">
                      <Clock className="w-4 h-4 text-[#F6851B]" />
                      {batchTimer.phaseText}
                    </span>
                    <span className="text-[0.65rem] font-mono font-bold text-[#F6851B]">
                      {batchTimer.completedInBatch}/{batchTimer.totalTargetCount} ({liveTiming.pct}%)
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-[#F9EFE9]/15 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#F6851B] transition-all duration-300"
                      style={{ width: `${liveTiming.pct}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[0.65rem] font-bold uppercase tracking-widest text-[#F9EFE9]/75 flex-wrap gap-2">
                    <span>Elapsed: {formatDuration(liveTiming.elapsedSec)}</span>
                    <span>
                      Est. Remaining: ~{formatDuration(liveTiming.estRemainingSec)}
                    </span>
                    <span>
                      Est. Whole Batch: ~{formatDuration(liveTiming.estTotalSec)}
                    </span>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between gap-4 flex-wrap">
                {!isBatchRunning && stats.queued > 0 ? (
                  <p className="text-xs font-bold text-[#240747]/70 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-[#F6851B]" />
                    Estimated batch time:{" "}
                    <span className="font-black text-[#240747]">
                      ~{formatDuration(estimatedQueuedSeconds)}
                    </span>{" "}
                    ({stats.queued} file{stats.queued === 1 ? "" : "s"} · {cooldownSeconds}s cooldown)
                  </p>
                ) : (
                  <span />
                )}
                <button
                  type="button"
                  onClick={() => handleAnalyzeBatch("queued")}
                  disabled={isBatchRunning || stats.queued === 0 || !selectedJobId}
                  className="w-full md:w-auto px-7 py-3 rounded-2xl bg-gradient-to-r from-[#240747] to-[#3A146C] text-white font-bold text-xs uppercase tracking-wider shadow-[0_10px_28px_-8px_rgba(36,7,71,0.45)] ring-1 ring-[#F6851B]/40 flex items-center justify-center gap-2 transition hover:-translate-y-0.5 disabled:opacity-50"
                >
                  {isBatchRunning ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-[#FFB347]" />
                      Processing Batch ({stats.done}/{stats.total})...
                    </>
                  ) : (
                    <>
                      <LillyLogo size={18} variant="bare" />
                      {stats.queued > 1
                        ? `Analyze & Store ${stats.queued} Resumes`
                        : "Analyze & Store Resume"}
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Screened Candidates Leaderboard */}
      {reviewableItems.length > 0 && (
        <div className="bg-white/75 backdrop-blur-xl border border-[#240747]/12 ring-1 ring-white/60 shadow-[0_18px_46px_-16px_rgba(36,7,71,0.16)] rounded-3xl overflow-hidden">
          <div className="bg-[#FAF7F4]/85 backdrop-blur-md p-5 border-b border-[#240747]/12 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h4 className="text-lg font-black text-[#240747] uppercase tracking-tight">
                Candidates Ready ({reviewableItems.length})
              </h4>
              <p className="text-[0.65rem] font-bold uppercase tracking-widest text-[#240747]/65">
                Click any candidate to inspect Select vs Reject boxes or original duplicate data
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {stats.duplicates > 0 && !isBatchRunning && (
                <button
                  type="button"
                  onClick={() => handleAnalyzeBatch("replace_duplicates")}
                  className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-[#F6851B] to-[#FFB347] text-[0.65rem] font-black uppercase tracking-wider text-[#1E1926] shadow-sm inline-flex items-center gap-1.5 transition hover:brightness-105"
                >
                  <RefreshCw className="w-3 h-3" />
                  Rerun &amp; Replace Duplicates ({stats.duplicates})
                </button>
              )}
              <button
                type="button"
                onClick={() => setSortByScore((prev) => !prev)}
                className="px-3.5 py-1.5 rounded-xl bg-white/85 border border-[#240747]/15 text-[0.65rem] font-black uppercase tracking-wider text-[#240747] shadow-sm transition hover:border-[#F6851B]/50"
              >
                Sort: {sortByScore ? "Highest Match %" : "Upload Order"}
              </button>
            </div>
          </div>

          <div className="p-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {reviewableItems.map((item) => {
              const isSelected = item.id === activeItemId;
              const isDuplicate = item.status === "duplicate_skipped";
              const name =
                item.insight?.candidate.fullName ||
                item.existingApplication?.full_name ||
                "Candidate";
              const score =
                item.insight?.scores.matchScore ??
                item.existingApplication?.ai_score ??
                0;
              const badgeText = item.insight
                ? `${score}% · ${item.insight.recommendation}`
                : `${score}% · Existing`;

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveItemId(item.id);
                    setShowRawText(false);
                  }}
                  className={`text-left p-4 rounded-2xl transition-all space-y-2.5 backdrop-blur-md ${
                    isSelected
                      ? "bg-white/95 border border-[#F6851B]/60 ring-2 ring-[#F6851B]/30 shadow-[0_12px_28px_-10px_rgba(246,133,27,0.35)]"
                      : "bg-[#FAF7F4]/70 border border-[#240747]/12 hover:bg-white/85 hover:border-[#240747]/30"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-black text-sm text-[#240747] truncate">
                        {name}
                      </p>
                      <p className="text-[0.65rem] font-bold text-[#240747]/55 truncate">
                        {item.file.name}
                      </p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[0.6rem] font-black uppercase tracking-wider shrink-0 border border-[#240747] ${
                        item.insight
                          ? getRecommendationBadgeClass(item.insight.recommendation)
                          : isDuplicate
                          ? "bg-amber-300 text-[#240747]"
                          : "bg-white text-[#240747]"
                      }`}
                    >
                      {badgeText}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-[0.65rem] font-bold">
                    <span className="truncate text-[#240747]/75 flex items-center gap-1">
                      <Mail className="w-3 h-3 text-[#F6851B] shrink-0" />
                      {item.draftRecipientEmail || "No email detected"}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {renderStorageBadge(item.storage)}
                      {item.emailedAt && (
                        <span className="px-2 py-0.5 rounded bg-emerald-600 text-white text-[0.6rem] font-black uppercase">
                          Emailed
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Selected Candidate Detail Workspace + Direct Email Composer */}
      {activeItem &&
        (activeItem.insight || activeItem.existingApplication) && (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 items-start">
            {/* Left 7 Cols */}
            <div className="xl:col-span-7 space-y-6">
              {/* Duplicate Skipped View (Original Stored Data + Option to Rerun & Replace) */}
              {activeItem.status === "duplicate_skipped" &&
                activeItem.existingApplication && (
                  <div className="bg-white/75 backdrop-blur-xl border border-[#240747]/12 ring-1 ring-white/60 shadow-[0_20px_50px_-16px_rgba(36,7,71,0.16)] rounded-3xl overflow-hidden">
                    <div className="bg-amber-300/80 backdrop-blur-md p-5 border-b border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="space-y-1">
                        <p className="text-xs font-black uppercase tracking-widest text-[#240747] flex items-center gap-2">
                          <ShieldAlert className="w-4 h-4" />
                          Duplicate Resume Detected — Original Data Preserved
                        </p>
                        <p className="text-xs font-bold text-[#240747]/80">
                          Skipped AI rerun to save tokens. You can review the stored record below or rerun &amp; replace it.
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={rerunningItemId === activeItem.id}
                        onClick={() => handleRerunSingleDuplicate(activeItem)}
                        className="nb-btn bg-[#240747] text-[#F9EFE9] px-4 py-2 text-xs h-auto inline-flex items-center gap-2 shrink-0 disabled:opacity-60"
                      >
                        {rerunningItemId === activeItem.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <RefreshCw className="w-3.5 h-3.5 text-[#F6851B]" />
                        )}
                        Rerun &amp; Replace Existing Data
                      </button>
                    </div>

                    <div className="p-6 space-y-5">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <h4 className="text-2xl font-black text-[#240747]">
                            {activeItem.existingApplication.full_name}
                          </h4>
                          <p className="text-xs font-bold text-[#240747]/60">
                            Stored on{" "}
                            {new Date(
                              activeItem.existingApplication.created_at
                            ).toLocaleString()}{" "}
                            · Status: {activeItem.existingApplication.status}
                          </p>
                        </div>
                        <div className="px-4 py-2 rounded-2xl bg-[#F9EFE9] border-2 border-[#240747] text-center">
                          <p className="text-[0.6rem] font-black uppercase tracking-widest text-[#F6851B]">
                            Original AI Score
                          </p>
                          <p className="text-2xl font-black text-[#240747]">
                            {activeItem.existingApplication.ai_score ?? "N/A"}%
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-3 text-xs font-bold text-[#240747]">
                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F9EFE9] border-2 border-[#240747]">
                          <Mail className="w-3.5 h-3.5 text-[#F6851B]" />
                          {activeItem.existingApplication.email}
                        </span>
                        {activeItem.existingApplication.phone && (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border-2 border-[#240747]/20">
                            <Phone className="w-3.5 h-3.5 text-[#F6851B]" />
                            {activeItem.existingApplication.phone}
                          </span>
                        )}
                        {activeItem.existingApplication.portfolio_url && (
                          <a
                            href={activeItem.existingApplication.portfolio_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border-2 border-[#240747]/20 hover:border-[#240747]"
                          >
                            <Globe className="w-3.5 h-3.5 text-[#F6851B]" />
                            Portfolio / Link
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>

                      {activeItem.existingApplication.cover_letter && (
                        <div className="p-3.5 rounded-xl bg-[#FAF7F4] border-2 border-[#240747]/15 text-xs font-bold text-[#240747]">
                          {activeItem.existingApplication.cover_letter}
                        </div>
                      )}

                      <div className="space-y-2">
                        <h5 className="text-[0.65rem] font-black uppercase tracking-widest text-[#F6851B]">
                          Stored AI Feedback
                        </h5>
                        <div className="p-4 rounded-2xl bg-[#F9EFE9] border-2 border-[#240747]/25 text-xs font-semibold whitespace-pre-wrap text-[#240747] leading-relaxed">
                          {activeItem.existingApplication.ai_feedback ||
                            "No stored feedback text."}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

              {/* Fresh / Replaced Full Insights View */}
              {activeItem.insight && (
                <>
                  <div className="relative overflow-hidden bg-white/75 backdrop-blur-xl border border-[#240747]/12 ring-1 ring-white/60 shadow-[0_20px_50px_-16px_rgba(36,7,71,0.18)] rounded-3xl">
                    <div className="relative overflow-hidden bg-gradient-to-r from-[#240747]/95 via-[#351162]/90 to-[#240747]/95 backdrop-blur-xl text-[#F9EFE9] p-6 border-b border-white/15 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="pointer-events-none absolute -top-10 right-6 h-36 w-36 rounded-full bg-[#F6851B]/20 blur-2xl" />
                      <div className="relative z-10 flex items-start gap-3">
                        <LillyLogo size={34} />
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-3">
                            <h4 className="text-2xl font-black tracking-tight" style={{ color: "#FFFFFF" }}>
                              {activeItem.insight.candidate.fullName}
                            </h4>
                            <span
                              className={`px-3 py-1 rounded-full border border-white/25 text-[0.65rem] font-black uppercase tracking-widest ${getRecommendationBadgeClass(
                                activeItem.insight.recommendation
                              )}`}
                            >
                              {activeItem.insight.recommendation}
                            </span>
                          </div>
                          <p className="text-xs font-bold uppercase tracking-widest" style={{ color: "rgba(249, 239, 233, 0.72)" }}>
                            {[
                              activeItem.insight.candidate.currentTitle,
                              activeItem.insight.candidate.yearsOfExperience,
                              activeItem.analyzedJobTitle
                                ? `Evaluated for: ${activeItem.analyzedJobTitle}`
                                : null,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                        </div>
                      </div>

                      {activeItem.storage?.status === "saved" ||
                      activeItem.storage?.status === "replaced" ||
                      activeItem.storage?.status === "duplicate" ? (
                        <span className="relative z-10 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-400/90 text-[#1E1926] border border-white/30 text-[0.65rem] font-black uppercase tracking-widest shrink-0">
                          <UserCheck className="w-3.5 h-3.5" />
                          {activeItem.storage.status === "replaced"
                            ? "Replaced in Applications"
                            : activeItem.storage.status === "duplicate"
                            ? "Already in Applications"
                            : "Stored in Applications"}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={handleSaveSingleToApplications}
                          disabled={isSavingSingle}
                          className="relative z-10 rounded-xl bg-gradient-to-r from-[#F6851B] to-[#FFB347] text-[#1E1926] font-black px-4 py-2 text-[0.65rem] uppercase tracking-wider flex items-center gap-2 shrink-0 shadow-md transition hover:brightness-105 disabled:opacity-70"
                        >
                          {isSavingSingle ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <BookmarkPlus className="w-3.5 h-3.5" />
                          )}
                          Save to Applications
                        </button>
                      )}
                    </div>

                    <div className="p-6 space-y-6">
                      {/* Extracted Contact & Links Strip */}
                      <div className="p-4 rounded-2xl bg-[#FAF7F4]/80 backdrop-blur-md border border-[#240747]/12 space-y-3">
                        <div className="flex items-center justify-between flex-wrap gap-2">
                          <span className="text-[0.65rem] font-black uppercase tracking-widest text-[#F6851B]">
                            Extracted From {activeItem.file.name}
                          </span>
                          {activeItem.meta && (
                            <span className="text-[0.65rem] font-mono font-bold text-[#240747]/50">
                              {activeItem.meta.fileType}
                              {activeItem.meta.pageCount
                                ? ` · ${activeItem.meta.pageCount} pg`
                                : ""}{" "}
                              · {activeItem.meta.characterCount.toLocaleString()} chars
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap gap-3 text-xs font-bold text-[#240747]">
                          {activeItem.insight.candidate.allEmailsFound.length > 0 ? (
                            activeItem.insight.candidate.allEmailsFound.map((em) => (
                              <button
                                key={em}
                                type="button"
                                onClick={() =>
                                  updateActiveItemDraft({ draftRecipientEmail: em })
                                }
                                title="Use this email in composer"
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border-2 border-[#240747] transition-all ${
                                  activeItem.draftRecipientEmail === em
                                    ? "bg-[#F6851B] text-[#240747] shadow-[2px_2px_0_#240747]"
                                    : "bg-white hover:bg-[#F0DCC8]"
                                }`}
                              >
                                <Mail className="w-3.5 h-3.5" />
                                {em}
                              </button>
                            ))
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border-2 border-red-400 bg-red-50 text-red-700">
                              <AlertTriangle className="w-3.5 h-3.5" />
                              No email detected inside resume
                            </span>
                          )}

                          {activeItem.insight.candidate.phone && (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border-2 border-[#240747]/20 bg-white">
                              <Phone className="w-3.5 h-3.5 text-[#F6851B]" />
                              {activeItem.insight.candidate.phone}
                            </span>
                          )}

                          {activeItem.insight.candidate.location && (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border-2 border-[#240747]/20 bg-white">
                              <MapPin className="w-3.5 h-3.5 text-[#F6851B]" />
                              {activeItem.insight.candidate.location}
                            </span>
                          )}
                        </div>

                        {(activeItem.insight.candidate.linkedinUrl ||
                          activeItem.insight.candidate.githubUrl ||
                          activeItem.insight.candidate.portfolioUrl) && (
                          <div className="flex flex-wrap gap-3 pt-1">
                            {activeItem.insight.candidate.linkedinUrl && (
                              <a
                                href={activeItem.insight.candidate.linkedinUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1.5 text-xs font-black text-[#240747] hover:text-[#F6851B]"
                              >
                                <Linkedin className="w-3.5 h-3.5" /> LinkedIn
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                            {activeItem.insight.candidate.githubUrl && (
                              <a
                                href={activeItem.insight.candidate.githubUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1.5 text-xs font-black text-[#240747] hover:text-[#F6851B]"
                              >
                                <Github className="w-3.5 h-3.5" /> GitHub
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                            {activeItem.insight.candidate.portfolioUrl && (
                              <a
                                href={activeItem.insight.candidate.portfolioUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1.5 text-xs font-black text-[#240747] hover:text-[#F6851B]"
                              >
                                <Globe className="w-3.5 h-3.5" /> Portfolio
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </div>
                        )}
                      </div>

                      {/* 4 Score Cards */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        {[
                          {
                            label: "Role Match",
                            value: activeItem.insight.scores.matchScore,
                          },
                          {
                            label: "Nerd Score",
                            value: activeItem.insight.scores.nerdScore,
                          },
                          {
                            label: "Experience Fit",
                            value: activeItem.insight.scores.experienceFitScore,
                          },
                          {
                            label: "Tech Depth",
                            value: activeItem.insight.scores.technicalDepthScore,
                          },
                        ].map((metric) => (
                          <div
                            key={metric.label}
                            className="p-3.5 rounded-2xl bg-[#FAF7F4]/80 backdrop-blur-md border border-[#240747]/12 shadow-sm space-y-2"
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-[0.6rem] font-black uppercase tracking-widest text-[#240747]/60">
                                {metric.label}
                              </span>
                              <span className="text-lg font-black text-[#240747]">
                                {metric.value}%
                              </span>
                            </div>
                            <div className="w-full h-2 bg-[#240747]/10 rounded-full overflow-hidden">
                              <div
                                className={`h-full ${getScoreBarColor(
                                  metric.value
                                )}`}
                                style={{ width: `${metric.value}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* Executive Summary */}
                      <div className="space-y-2">
                        <h5 className="text-[0.65rem] font-black uppercase tracking-widest text-[#F6851B]">
                          Executive Verdict
                        </h5>
                        <p className="text-sm font-semibold leading-relaxed text-[#240747]">
                          {activeItem.insight.executiveSummary}
                        </p>
                      </div>

                      {/* TWO COMPARABLE DECISION BOXES: REASON TO SELECT vs REASON TO REJECT */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
                        {/* Box 1: Reasons to Select */}
                        <div className="p-5 rounded-2xl bg-emerald-50/75 backdrop-blur-md border border-emerald-600/25 shadow-[0_12px_30px_-14px_rgba(4,120,87,0.28)] flex flex-col space-y-3">
                          <div className="flex items-center justify-between border-b border-emerald-700/15 pb-2">
                            <h6 className="text-xs font-black uppercase tracking-widest text-emerald-900 flex items-center gap-2">
                              <ThumbsUp className="w-4 h-4 text-emerald-700" />
                              Reasons to Select
                            </h6>
                            <span className="px-2 py-0.5 rounded-full bg-emerald-200/80 text-emerald-900 text-[0.6rem] font-black">
                              {activeItem.insight.reasonsToSelect.length}
                            </span>
                          </div>
                          {activeItem.insight.reasonsToSelect.length > 0 ? (
                            <ul className="space-y-3">
                              {activeItem.insight.reasonsToSelect.map(
                                (item, idx) => (
                                  <li
                                    key={idx}
                                    className="p-3 rounded-xl bg-white/85 backdrop-blur-sm border border-emerald-700/15 space-y-1 shadow-xs"
                                  >
                                    <p className="text-xs font-black text-[#240747] flex items-start gap-1.5">
                                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                                      <span>{item.point}</span>
                                    </p>
                                    {item.proof && (
                                      <p className="text-[0.7rem] font-medium text-[#240747]/75 pl-5">
                                        Proof: {item.proof}
                                      </p>
                                    )}
                                  </li>
                                )
                              )}
                            </ul>
                          ) : (
                            <p className="text-xs font-bold text-[#240747]/60">
                              No strong selection reasons identified for this role.
                            </p>
                          )}
                        </div>

                        {/* Box 2: Reasons to Reject (incl. Hidden Risks & Consequences) */}
                        <div className="p-5 rounded-2xl bg-rose-50/75 backdrop-blur-md border border-rose-600/25 shadow-[0_12px_30px_-14px_rgba(190,18,60,0.28)] flex flex-col space-y-3">
                          <div className="flex items-center justify-between border-b border-rose-700/15 pb-2">
                            <h6 className="text-xs font-black uppercase tracking-widest text-rose-900 flex items-center gap-2">
                              <ThumbsDown className="w-4 h-4 text-rose-700" />
                              Reasons to Reject
                            </h6>
                            <span className="px-2 py-0.5 rounded-full bg-rose-200/80 text-rose-900 text-[0.6rem] font-black">
                              {activeItem.insight.reasonsToReject.length === 0
                                ? "None"
                                : activeItem.insight.reasonsToReject.length}
                            </span>
                          </div>
                          {activeItem.insight.reasonsToReject.length > 0 ? (
                            <ul className="space-y-3">
                              {activeItem.insight.reasonsToReject.map(
                                (item, idx) => (
                                  <li
                                    key={idx}
                                    className="p-3 rounded-xl bg-white/85 backdrop-blur-sm border border-rose-700/15 space-y-1.5 shadow-xs"
                                  >
                                    <div className="flex items-start justify-between gap-2">
                                      <p className="text-xs font-black text-[#240747]">
                                        {item.point}
                                      </p>
                                      <div className="flex items-center gap-1 shrink-0">
                                        {item.hiddenRisk && (
                                          <span className="px-1.5 py-0.5 rounded bg-amber-200 text-[#240747] text-[0.55rem] font-black uppercase">
                                            Hidden
                                          </span>
                                        )}
                                        <span
                                          className={`px-1.5 py-0.5 rounded text-[0.55rem] font-black uppercase ${
                                            item.severity === "Dealbreaker"
                                              ? "bg-red-600 text-white"
                                              : item.severity === "Moderate"
                                              ? "bg-amber-300 text-[#240747]"
                                              : "bg-slate-200 text-[#240747]"
                                          }`}
                                        >
                                          {item.severity}
                                        </span>
                                      </div>
                                    </div>
                                    {item.consequence && (
                                      <p className="text-[0.7rem] font-semibold text-rose-900/80">
                                        If accepted (consequence):{" "}
                                        <span className="text-[#240747]/80 font-medium">
                                          {item.consequence}
                                        </span>
                                      </p>
                                    )}
                                  </li>
                                )
                              )}
                            </ul>
                          ) : (
                            <div className="p-4 rounded-xl bg-white border border-emerald-700/25 text-xs font-bold text-emerald-800">
                              No material or hidden reasons to reject found for this role.
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Transferable Strengths */}
                      {activeItem.insight.roleAlignment.transferableStrengths
                        .length > 0 && (
                        <div className="flex flex-wrap gap-2 items-center">
                          <span className="text-[0.6rem] font-black uppercase tracking-widest text-[#240747]/60 mr-1">
                            Transferable:
                          </span>
                          {activeItem.insight.roleAlignment.transferableStrengths.map(
                            (item, i) => (
                              <span
                                key={i}
                                className="text-xs font-bold px-2.5 py-1 rounded-lg bg-[#F5E6C8] border border-[#240747]/30 text-[#240747]"
                              >
                                {item}
                              </span>
                            )
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Experience Highlights & Interview Questions */}
                  <div className="bg-white/75 backdrop-blur-xl border border-[#240747]/12 ring-1 ring-white/60 shadow-[0_18px_46px_-16px_rgba(36,7,71,0.14)] rounded-3xl p-6 space-y-6">
                    {activeItem.insight.experienceHighlights.length > 0 && (
                      <div className="space-y-3">
                        <h5 className="text-xs font-black uppercase tracking-widest text-[#F6851B] flex items-center gap-1.5">
                          <Briefcase className="w-3.5 h-3.5" /> Relevant Experience Highlights
                        </h5>
                        <div className="grid gap-3">
                          {activeItem.insight.experienceHighlights.map(
                            (exp, idx) => (
                              <div
                                key={idx}
                                className="p-4 rounded-2xl bg-[#FAF7F4]/80 backdrop-blur-sm border border-[#240747]/12 space-y-1.5"
                              >
                                <p className="font-black text-sm text-[#240747]">
                                  {exp.roleOrProject}
                                </p>
                                <p className="text-xs font-semibold text-[#240747]/85">
                                  {exp.impact}
                                </p>
                                <p className="text-[0.7rem] font-bold text-[#F6851B]">
                                  Role Relevance:{" "}
                                  <span className="text-[#240747]/70">
                                    {exp.relevanceToRole}
                                  </span>
                                </p>
                              </div>
                            )
                          )}
                        </div>
                      </div>
                    )}

                    {activeItem.insight.suggestedInterviewQuestions.length >
                      0 && (
                      <div className="space-y-3">
                        <h5 className="text-xs font-black uppercase tracking-widest text-[#F6851B] flex items-center gap-1.5">
                          <MessageSquare className="w-3.5 h-3.5" /> Tailored Interview Questions
                        </h5>
                        <div className="space-y-2.5">
                          {activeItem.insight.suggestedInterviewQuestions.map(
                            (q, idx) => (
                              <div
                                key={idx}
                                className="p-3.5 rounded-xl bg-[#F9EFE9] border-2 border-[#240747]/20 space-y-1"
                              >
                                <span className="text-[0.6rem] font-black uppercase tracking-widest text-[#F6851B]">
                                  {q.focusArea}
                                </span>
                                <p className="text-xs font-bold text-[#240747]">
                                  {q.question}
                                </p>
                              </div>
                            )
                          )}
                        </div>
                      </div>
                    )}

                    {activeItem.meta?.textPreview && (
                      <div className="pt-2 border-t-2 border-[#240747]/10">
                        <button
                          type="button"
                          onClick={() => setShowRawText((prev) => !prev)}
                          className="flex items-center gap-2 text-xs font-black uppercase tracking-widest text-[#240747]/70 hover:text-[#240747]"
                        >
                          {showRawText ? (
                            <ChevronUp className="w-4 h-4" />
                          ) : (
                            <ChevronDown className="w-4 h-4" />
                          )}
                          {showRawText
                            ? "Hide Extracted Resume Text"
                            : "Inspect Extracted Resume Text"}
                        </button>
                        {showRawText && (
                          <pre className="mt-3 p-4 rounded-xl bg-[#FAF7F4] border-2 border-[#240747]/20 text-[0.72rem] font-mono whitespace-pre-wrap max-h-80 overflow-y-auto text-[#240747]/85">
                            {activeItem.meta.textPreview}
                          </pre>
                        )}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>

            {/* Right 5 Cols: Direct Candidate Mail Composer */}
            <div className="xl:col-span-5 xl:sticky xl:top-6 space-y-6">
              <div className="bg-white/75 backdrop-blur-xl border border-[#240747]/12 ring-1 ring-white/60 shadow-[0_20px_50px_-16px_rgba(246,133,27,0.22)] rounded-3xl overflow-hidden">
                <div className="bg-gradient-to-r from-[#240747]/95 via-[#351162]/90 to-[#240747]/95 backdrop-blur-xl p-6 border-b border-white/15 flex items-center gap-3">
                  <LillyLogo size={34} />
                  <div>
                    <h4 className="text-lg font-black flex items-center gap-2" style={{ color: "#FFFFFF" }}>
                      <Mail className="w-4 h-4 text-[#FFB347]" />
                      Send Mail to {activeCandidateName}
                    </h4>
                    <p className="text-xs font-semibold tracking-wide mt-0.5" style={{ color: "rgba(249, 239, 233, 0.72)" }}>
                      Auto-filled with email detected inside their resume
                    </p>
                  </div>
                </div>

                <form onSubmit={handleSendEmail} className="p-6 space-y-5">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-[0.65rem] font-black uppercase tracking-widest text-[#F6851B]">
                        Candidate Email (To)
                      </label>
                      {(activeItem.insight?.candidate.allEmailsFound.length ||
                        activeItem.existingApplication?.email) && (
                        <span className="text-[0.6rem] font-black uppercase tracking-widest px-2 py-0.5 rounded bg-green-100 text-green-800 border border-green-700/30">
                          From Resume
                        </span>
                      )}
                    </div>
                    <input
                      type="email"
                      required
                      value={activeItem.draftRecipientEmail || ""}
                      onChange={(e) =>
                        updateActiveItemDraft({
                          draftRecipientEmail: e.target.value,
                        })
                      }
                      placeholder="candidate@example.com"
                      className="w-full bg-[#FAF7F4]/85 backdrop-blur-sm border border-[#240747]/15 p-3 rounded-xl font-bold text-sm text-[#240747] focus:outline-none focus:ring-4 focus:ring-[#F6851B]/20 shadow-xs"
                    />
                    {activeItem.insight &&
                      activeItem.insight.candidate.allEmailsFound.length > 1 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {activeItem.insight.candidate.allEmailsFound.map(
                            (em) => (
                              <button
                                key={em}
                                type="button"
                                onClick={() =>
                                  updateActiveItemDraft({
                                    draftRecipientEmail: em,
                                  })
                                }
                                className={`text-[0.65rem] font-bold px-2 py-0.5 rounded border ${
                                  activeItem.draftRecipientEmail === em
                                    ? "bg-[#240747] text-[#F9EFE9] border-[#240747]"
                                    : "bg-white text-[#240747] border-[#240747]/30"
                                }`}
                              >
                                {em}
                              </button>
                            )
                          )}
                        </div>
                      )}
                  </div>

                  <div className="space-y-2.5 p-3.5 rounded-2xl bg-[#FAF7F4]/80 backdrop-blur-md border border-[#240747]/12">
                    <span className="text-[0.6rem] font-black uppercase tracking-widest text-[#240747]/70 block">
                      AI Quick-Draft Presets
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {EMAIL_PRESETS.map((preset) => (
                        <button
                          key={preset.intent}
                          type="button"
                          disabled={isDraftingEmail}
                          onClick={() => handleRegenerateDraft(preset.intent)}
                          className="px-2.5 py-1 rounded-lg bg-white/90 border border-[#240747]/15 text-[0.65rem] font-bold text-[#240747] hover:bg-[#FFF0E0] hover:border-[#F6851B]/50 transition-colors disabled:opacity-50"
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                    <div className="flex gap-2 pt-1">
                      <input
                        type="text"
                        value={customDraftPrompt}
                        onChange={(e) => setCustomDraftPrompt(e.target.value)}
                        placeholder="Custom instruction (e.g. ask for GitHub links & Tuesday availability)"
                        className="flex-1 bg-white/90 border border-[#240747]/20 px-3 py-1.5 rounded-lg text-xs font-semibold text-[#240747] focus:outline-none focus:border-[#F6851B]"
                      />
                      <button
                        type="button"
                        disabled={isDraftingEmail || !customDraftPrompt.trim()}
                        onClick={() =>
                          handleRegenerateDraft(
                            "custom",
                            customDraftPrompt.trim()
                          )
                        }
                        className="px-3 py-1.5 rounded-lg bg-[#240747] text-[#F9EFE9] text-[0.65rem] font-black uppercase tracking-wider flex items-center gap-1.5 disabled:opacity-40"
                      >
                        {isDraftingEmail ? (
                          <Loader2 className="w-3 h-3 animate-spin text-[#FFB347]" />
                        ) : (
                          <LillyLogo size={14} variant="bare" />
                        )}
                        Rewrite
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="text-[0.65rem] font-black uppercase tracking-widest text-[#F6851B] block">
                      Subject
                    </label>
                    <input
                      type="text"
                      required
                      value={activeItem.draftSubject || ""}
                      onChange={(e) =>
                        updateActiveItemDraft({ draftSubject: e.target.value })
                      }
                      placeholder="Email subject..."
                      className="w-full bg-[#FAF7F4]/85 backdrop-blur-sm border border-[#240747]/15 p-3 rounded-xl font-bold text-sm text-[#240747] focus:outline-none focus:ring-4 focus:ring-[#F6851B]/20 shadow-xs"
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="text-[0.65rem] font-black uppercase tracking-widest text-[#F6851B] block">
                      Message Body
                    </label>
                    <textarea
                      required
                      rows={10}
                      value={activeItem.draftBody || ""}
                      onChange={(e) =>
                        updateActiveItemDraft({ draftBody: e.target.value })
                      }
                      placeholder="Write your message to the candidate..."
                      className="w-full bg-[#FAF7F4]/85 backdrop-blur-sm border border-[#240747]/15 p-3 rounded-xl font-semibold text-sm text-[#240747] leading-relaxed focus:outline-none focus:ring-4 focus:ring-[#F6851B]/20 shadow-xs"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[0.6rem] font-black uppercase tracking-widest text-[#240747]/50 block">
                      Reply-To (Optional — defaults to RootedAI official email)
                    </label>
                    <input
                      type="email"
                      value={replyToEmail}
                      onChange={(e) => setReplyToEmail(e.target.value)}
                      placeholder="recruiter@rootedai.co.in"
                      className="w-full bg-white border-2 border-[#240747]/30 px-3 py-2 rounded-xl font-semibold text-xs text-[#240747] focus:outline-none focus:border-[#240747]"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={isSendingEmail || isDraftingEmail}
                    className="nb-btn nb-btn-primary w-full py-3.5 text-xs flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    {isSendingEmail ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Sending Email...
                      </>
                    ) : (
                      <>
                        <Send className="w-4 h-4" />
                        Send Email to {activeItem.draftRecipientEmail || "Candidate"}
                      </>
                    )}
                  </button>
                </form>

                {sentReceipts.length > 0 && (
                  <div className="px-6 pb-6 space-y-2">
                    <p className="text-[0.6rem] font-black uppercase tracking-widest text-green-700">
                      Sent History (This Session)
                    </p>
                    {sentReceipts.map((r, i) => (
                      <div
                        key={`${r.messageId}-${i}`}
                        className="p-3 rounded-xl bg-green-50 border-2 border-green-700/30 text-xs font-bold text-[#240747] flex items-center justify-between gap-2"
                      >
                        <span className="truncate">
                          Sent to <span className="text-green-800">{r.to}</span> —{" "}
                          {r.subject}
                        </span>
                        <span className="text-[0.6rem] text-[#240747]/60 shrink-0">
                          {new Date(r.sentAt).toLocaleTimeString()}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
    </div>
  );
};

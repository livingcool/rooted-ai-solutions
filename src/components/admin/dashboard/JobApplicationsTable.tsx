'use client';

import { useEffect, useMemo, useState } from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { extractCandidateLocation, Job, JobApplication } from "@/types/hiring";
import { getStatusColor } from "@/utils/adminUtils";
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  Filter,
  Loader2,
  Mail,
  MapPin,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  UserX,
} from "lucide-react";

export interface ExternalTableFilterCommand {
  search?: string;
  roleFilter?: string;
  statusFilter?: string;
  scorePreset?: ScorePreset;
  nonce: number;
}

interface JobApplicationsTableProps {
  applications: JobApplication[];
  setSelectedApp: (app: JobApplication) => void;
  handleDeleteApplication: (id: string) => void;
  jobs?: Job[];
  onRefresh?: () => void;
  externalFilterCommand?: ExternalTableFilterCommand | null;
}

type ScorePreset =
  | "all"
  | "lt40"
  | "lt50"
  | "lt60"
  | "lt70"
  | "gte70"
  | "gte80"
  | "no_score";

type DateWindow = "all" | "today" | "7d" | "30d";
type SortOption =
  | "newest"
  | "oldest"
  | "score_asc"
  | "score_desc"
  | "name_asc";

const STATUS_OPTIONS: JobApplication["status"][] = [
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
];

const DEFAULT_REJECTION_SUBJECT =
  "Update on Your Application for {{role}} — RootedAI";

const DEFAULT_REJECTION_BODY = `Hi {{name}},

Thank you for taking the time to apply for the {{role}} position at RootedAI Solutions and sharing your background with us.

After carefully reviewing your profile, {{reason}}. For this opening, we are moving forward with other candidates at this stage.

We truly appreciate your interest in RootedAI and encourage you to stay connected for future roles that align with your strengths.

Best regards,
RootedAI Hiring Team`;

function interpolatePreview(
  template: string,
  vars: { name: string; role: string; reason: string }
): string {
  return template
    .replace(/\{\{\s*name\s*\}\}/gi, vars.name)
    .replace(/\{\{\s*role\s*\}\}/gi, vars.role)
    .replace(/\{\{\s*reason\s*\}\}/gi, vars.reason);
}

export const JobApplicationsTable = ({
  applications,
  setSelectedApp,
  handleDeleteApplication,
  jobs = [],
  onRefresh,
  externalFilterCommand,
}: JobApplicationsTableProps) => {
  const { toast } = useToast();

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [scorePreset, setScorePreset] = useState<ScorePreset>("all");
  const [minScoreInput, setMinScoreInput] = useState<string>("");
  const [maxScoreInput, setMaxScoreInput] = useState<string>("");
  const [dateWindow, setDateWindow] = useState<DateWindow>("all");
  const [sortBy, setSortBy] = useState<SortOption>("newest");

  // Multi-select
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // Bulk Reject Modal
  const [isBulkRejectOpen, setIsBulkRejectOpen] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("");
  const [subjectTemplate, setSubjectTemplate] = useState(
    DEFAULT_REJECTION_SUBJECT
  );
  const [bodyTemplate, setBodyTemplate] = useState(DEFAULT_REJECTION_BODY);
  const [skipAlreadyRejected, setSkipAlreadyRejected] = useState(true);
  const [replyToEmail, setReplyToEmail] = useState("");
  const [isGeneratingTemplate, setIsGeneratingTemplate] = useState(false);
  const [isBulkRejecting, setIsBulkRejecting] = useState(false);
  const [bulkResults, setBulkResults] = useState<
    Array<{
      id: string;
      fullName: string;
      email: string;
      outcome: "rejected_and_emailed" | "skipped_already_rejected" | "failed";
      error?: string;
    }>
  >([]);

  const roleOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const job of jobs) {
      map.set(job.id, job.title);
    }
    for (const app of applications) {
      if (app.job_id && !map.has(app.job_id)) {
        map.set(app.job_id, app.jobs?.title || "Unknown Role");
      }
    }
    return Array.from(map.entries()).map(([id, title]) => ({ id, title }));
  }, [jobs, applications]);

  useEffect(() => {
    if (!externalFilterCommand) return;
    setSearchQuery(externalFilterCommand.search ?? "");
    setRoleFilter(externalFilterCommand.roleFilter ?? "all");
    setStatusFilter(externalFilterCommand.statusFilter ?? "all");
    applyScorePreset(externalFilterCommand.scorePreset ?? "all");
  }, [externalFilterCommand]);

  const applyScorePreset = (preset: ScorePreset) => {
    setScorePreset(preset);
    switch (preset) {
      case "lt40":
        setMinScoreInput("");
        setMaxScoreInput("39");
        break;
      case "lt50":
        setMinScoreInput("");
        setMaxScoreInput("49");
        break;
      case "lt60":
        setMinScoreInput("");
        setMaxScoreInput("59");
        break;
      case "lt70":
        setMinScoreInput("");
        setMaxScoreInput("69");
        break;
      case "gte70":
        setMinScoreInput("70");
        setMaxScoreInput("");
        break;
      case "gte80":
        setMinScoreInput("80");
        setMaxScoreInput("");
        break;
      default:
        setMinScoreInput("");
        setMaxScoreInput("");
    }
  };

  const resetFilters = () => {
    setSearchQuery("");
    setRoleFilter("all");
    setStatusFilter("all");
    setScorePreset("all");
    setMinScoreInput("");
    setMaxScoreInput("");
    setDateWindow("all");
    setSortBy("newest");
  };

  const filteredApplications = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const minScore =
      minScoreInput.trim() !== "" ? Number(minScoreInput) : null;
    const maxScore =
      maxScoreInput.trim() !== "" ? Number(maxScoreInput) : null;
    const now = Date.now();

    const filtered = applications.filter((app) => {
      if (q) {
        const roleTitle = (app.jobs?.title || "").toLowerCase();
        const candidateLocation = (extractCandidateLocation(app) || "").toLowerCase();
        const hay = `${app.full_name} ${app.email} ${roleTitle} ${candidateLocation} ${
          app.cover_letter || ""
        } ${app.ai_feedback || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      if (roleFilter !== "all" && app.job_id !== roleFilter) {
        return false;
      }

      if (statusFilter === "exclude_rejected") {
        if (app.status === "Rejected") return false;
      } else if (statusFilter !== "all" && app.status !== statusFilter) {
        return false;
      }

      const hasScore = typeof app.ai_score === "number";
      if (scorePreset === "no_score") {
        if (hasScore) return false;
      } else {
        if (minScore !== null && !Number.isNaN(minScore)) {
          if (!hasScore || (app.ai_score as number) < minScore) return false;
        }
        if (maxScore !== null && !Number.isNaN(maxScore)) {
          if (!hasScore || (app.ai_score as number) > maxScore) return false;
        }
      }

      if (dateWindow !== "all") {
        const createdMs = new Date(app.created_at).getTime();
        const dayMs = 24 * 60 * 60 * 1000;
        if (dateWindow === "today" && now - createdMs > dayMs) return false;
        if (dateWindow === "7d" && now - createdMs > 7 * dayMs) return false;
        if (dateWindow === "30d" && now - createdMs > 30 * dayMs) return false;
      }

      return true;
    });

    return [...filtered].sort((a, b) => {
      switch (sortBy) {
        case "oldest":
          return (
            new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
          );
        case "score_asc":
          return (a.ai_score ?? -1) - (b.ai_score ?? -1);
        case "score_desc":
          return (b.ai_score ?? -1) - (a.ai_score ?? -1);
        case "name_asc":
          return a.full_name.localeCompare(b.full_name);
        case "newest":
        default:
          return (
            new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
          );
      }
    });
  }, [
    applications,
    searchQuery,
    roleFilter,
    statusFilter,
    scorePreset,
    minScoreInput,
    maxScoreInput,
    dateWindow,
    sortBy,
  ]);

  const selectedApps = useMemo(
    () => applications.filter((app) => selectedIds.has(app.id)),
    [applications, selectedIds]
  );

  const allFilteredSelected =
    filteredApplications.length > 0 &&
    filteredApplications.every((app) => selectedIds.has(app.id));

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAllFiltered = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allFilteredSelected) {
        for (const app of filteredApplications) next.delete(app.id);
      } else {
        for (const app of filteredApplications) next.add(app.id);
      }
      return next;
    });
  };

  const selectNonRejectedFiltered = () => {
    const next = new Set<string>();
    for (const app of filteredApplications) {
      if (app.status !== "Rejected") {
        next.add(app.id);
      }
    }
    setSelectedIds(next);
  };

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

  const openBulkRejectModal = () => {
    setBulkResults([]);
    setIsBulkRejectOpen(true);
  };

  const handleAiPolishRejectionTemplate = async () => {
    const sampleApp = selectedApps[0];
    const targetJobId =
      (roleFilter !== "all" ? roleFilter : sampleApp?.job_id) || jobs[0]?.id;
    if (!targetJobId) return;

    setIsGeneratingTemplate(true);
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
          jobId: targetJobId,
          intent: "polite_pass",
          candidateName: "{{name}}",
          customInstructions: `Write a reusable polite rejection email template keeping literal placeholders {{name}} for candidate name, {{role}} for job title, and {{reason}} if appropriate. Reason context: ${
            rejectionReason.trim() || "stronger role alignment with other applicants"
          }.`,
        }),
      });

      const raw = await response.text();
      const data = JSON.parse(raw) as {
        subject?: string;
        body?: string;
        error?: string;
      };
      if (!response.ok) {
        throw new Error(data.error || "Failed to generate rejection template.");
      }

      if (data.subject) setSubjectTemplate(data.subject);
      if (data.body) setBodyTemplate(data.body);
      toast({
        title: "Template Generated",
        description: "AI drafted a polite rejection email template.",
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to generate template.";
      console.error("Bulk rejection AI template error:", err);
      toast({
        title: "Template Failed",
        description: message,
        variant: "destructive",
      });
    } finally {
      setIsGeneratingTemplate(false);
    }
  };

  const handleExecuteBulkReject = async () => {
    if (selectedApps.length === 0) return;

    setIsBulkRejecting(true);
    setBulkResults([]);
    try {
      const authHeaders = await getAuthHeaders();
      const response = await fetch("/api/admin/hiring/bulk-reject", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders,
        },
        credentials: "include",
        body: JSON.stringify({
          applicationIds: selectedApps.map((a) => a.id),
          subjectTemplate,
          bodyTemplate,
          reason: rejectionReason.trim() || undefined,
          skipAlreadyRejected,
          replyTo: replyToEmail.trim() || undefined,
        }),
      });

      const raw = await response.text();
      let data: {
        error?: string;
        summary?: {
          totalRequested: number;
          rejectedAndEmailed: number;
          skippedAlreadyRejected: number;
          failed: number;
        };
        results?: Array<{
          id: string;
          fullName: string;
          email: string;
          outcome: "rejected_and_emailed" | "skipped_already_rejected" | "failed";
          error?: string;
        }>;
      };
      try {
        data = JSON.parse(raw);
      } catch {
        throw new Error(
          `Server returned ${response.status} (${response.statusText || "non-JSON response"}).`
        );
      }

      if (!response.ok && !data.results) {
        throw new Error(data.error || "Bulk rejection failed.");
      }

      const summary = data.summary;
      setBulkResults(data.results || []);

      if (summary) {
        toast({
          title:
            summary.failed === 0
              ? "Bulk Rejection Complete"
              : "Bulk Rejection Finished With Warnings",
          description: `${summary.rejectedAndEmailed} rejected & emailed, ${summary.skippedAlreadyRejected} skipped, ${summary.failed} failed.`,
          variant: summary.failed > 0 ? "destructive" : "default",
        });
      }

      setSelectedIds(new Set());
      onRefresh?.();
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to execute bulk rejection.";
      console.error("Bulk reject execution error:", err);
      toast({
        title: "Bulk Reject Failed",
        description: message,
        variant: "destructive",
      });
    } finally {
      setIsBulkRejecting(false);
    }
  };

  if (applications.length === 0) {
    return (
      <div className="text-center py-12 border-4 border-dashed border-[#240747]/10 rounded-3xl bg-[#F9EFE9]/50">
        <p className="font-mono text-xs font-bold uppercase tracking-widest opacity-40 text-[#240747]">
          No active applicants found.
        </p>
      </div>
    );
  }

  const previewCandidate =
    selectedApps.find((a) => !skipAlreadyRejected || a.status !== "Rejected") ||
    selectedApps[0];
  const previewVars = {
    name: previewCandidate?.full_name || "Candidate",
    role: previewCandidate?.jobs?.title || "the open role",
    reason:
      rejectionReason.trim() ||
      "we are moving forward with candidates whose qualifications more closely match our current requirements for this role",
  };

  const eligibleForRejectionCount = selectedApps.filter(
    (a) => !skipAlreadyRejected || a.status !== "Rejected"
  ).length;

  return (
    <div className="space-y-6">
      {/* Filter & Score Toolbar */}
      <div className="p-5 rounded-2xl bg-[#F9EFE9] border-2 border-[#240747] shadow-[4px_4px_0_#240747] space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-2 text-xs font-black uppercase tracking-widest text-[#240747]">
            <Filter className="w-4 h-4 text-[#F6851B]" />
            Filter &amp; Score Screening
          </div>
          <div className="flex items-center gap-3 flex-wrap">
            <span className="text-xs font-bold text-[#240747]/70">
              Showing{" "}
              <span className="font-black text-[#240747]">
                {filteredApplications.length}
              </span>{" "}
              of {applications.length}
            </span>
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-[#240747]/30 text-[0.65rem] font-black uppercase tracking-wider text-[#240747] hover:border-[#240747]"
            >
              <RotateCcw className="w-3 h-3" /> Reset
            </button>
          </div>
        </div>

        {/* Row 1: Search, Role, Status, Date, Sort */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative lg:col-span-1">
            <Search className="w-3.5 h-3.5 text-[#240747]/50 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, email, location, notes..."
              className="w-full bg-white border-2 border-[#240747]/30 focus:border-[#240747] rounded-xl pl-8 pr-3 py-2 text-xs font-bold text-[#240747] focus:outline-none"
            />
          </div>

          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="bg-white border-2 border-[#240747]/30 focus:border-[#240747] rounded-xl px-3 py-2 text-xs font-bold text-[#240747] focus:outline-none"
          >
            <option value="all">All Roles ({roleOptions.length})</option>
            {roleOptions.map((role) => (
              <option key={role.id} value={role.id}>
                {role.title}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="bg-white border-2 border-[#240747]/30 focus:border-[#240747] rounded-xl px-3 py-2 text-xs font-bold text-[#240747] focus:outline-none"
          >
            <option value="all">All Statuses</option>
            <option value="exclude_rejected">Exclude Already Rejected</option>
            {STATUS_OPTIONS.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          <select
            value={dateWindow}
            onChange={(e) => setDateWindow(e.target.value as DateWindow)}
            className="bg-white border-2 border-[#240747]/30 focus:border-[#240747] rounded-xl px-3 py-2 text-xs font-bold text-[#240747] focus:outline-none"
          >
            <option value="all">Any Date</option>
            <option value="today">Last 24 Hours</option>
            <option value="7d">Last 7 Days</option>
            <option value="30d">Last 30 Days</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortOption)}
            className="bg-white border-2 border-[#240747]/30 focus:border-[#240747] rounded-xl px-3 py-2 text-xs font-bold text-[#240747] focus:outline-none"
          >
            <option value="newest">Sort: Newest First</option>
            <option value="oldest">Sort: Oldest First</option>
            <option value="score_asc">Sort: Lowest Score First</option>
            <option value="score_desc">Sort: Highest Score First</option>
            <option value="name_asc">Sort: Name (A–Z)</option>
          </select>
        </div>

        {/* Row 2: Score Threshold Presets + Custom Min/Max + Quick Select */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[0.65rem] font-black uppercase tracking-widest text-[#240747]/65 mr-1">
              AI Score:
            </span>
            {(
              [
                { id: "all", label: "All" },
                { id: "lt40", label: "< 40%" },
                { id: "lt50", label: "< 50%" },
                { id: "lt60", label: "< 60%" },
                { id: "lt70", label: "< 70%" },
                { id: "gte70", label: "≥ 70%" },
                { id: "gte80", label: "≥ 80%" },
                { id: "no_score", label: "No Score" },
              ] as const
            ).map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => applyScorePreset(chip.id)}
                className={`px-2.5 py-1 rounded-lg border-2 text-[0.65rem] font-black transition-all ${
                  scorePreset === chip.id
                    ? "bg-[#240747] text-[#F9EFE9] border-[#240747]"
                    : "bg-white text-[#240747] border-[#240747]/25 hover:border-[#240747]"
                }`}
              >
                {chip.label}
              </button>
            ))}

            <div className="flex items-center gap-1.5 ml-1">
              <input
                type="number"
                min={0}
                max={100}
                value={minScoreInput}
                onChange={(e) => {
                  setScorePreset("all");
                  setMinScoreInput(e.target.value);
                }}
                placeholder="Min %"
                className="w-16 bg-white border-2 border-[#240747]/30 rounded-lg px-2 py-1 text-xs font-bold text-[#240747]"
              />
              <span className="text-xs font-bold text-[#240747]/40">–</span>
              <input
                type="number"
                min={0}
                max={100}
                value={maxScoreInput}
                onChange={(e) => {
                  setScorePreset("all");
                  setMaxScoreInput(e.target.value);
                }}
                placeholder="Max %"
                className="w-16 bg-white border-2 border-[#240747]/30 rounded-lg px-2 py-1 text-xs font-bold text-[#240747]"
              />
            </div>
          </div>

          {filteredApplications.length > 0 && (
            <button
              type="button"
              onClick={selectNonRejectedFiltered}
              className="px-3 py-1.5 rounded-xl bg-white border-2 border-[#240747] text-[0.65rem] font-black uppercase tracking-wider text-[#240747] hover:bg-[#F0DCC8] shadow-[2px_2px_0_#240747]"
            >
              Select Filtered Non-Rejected
            </button>
          )}
        </div>
      </div>

      {/* Bulk Action Bar */}
      {selectedIds.size > 0 && (
        <div className="sticky top-3 z-20 p-4 rounded-2xl bg-[#240747] text-[#F9EFE9] border-4 border-[#240747] shadow-[6px_6px_0_#F6851B] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="px-2.5 py-1 rounded-lg bg-[#F6851B] text-[#240747] text-xs font-black">
              {selectedIds.size} Selected
            </span>
            <span className="text-xs font-bold text-[#F9EFE9]/80">
              Ready for bulk action ({eligibleForRejectionCount} non-rejected)
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              className="px-3 py-2 rounded-xl border-2 border-[#F9EFE9]/30 text-xs font-black uppercase tracking-wider text-[#F9EFE9] hover:bg-[#F9EFE9]/10"
            >
              Clear Selection
            </button>
            <button
              type="button"
              onClick={openBulkRejectModal}
              className="px-4 py-2 rounded-xl bg-red-500 hover:bg-red-600 text-white border-2 border-[#F9EFE9] text-xs font-black uppercase tracking-wider inline-flex items-center gap-2"
            >
              <UserX className="w-4 h-4" />
              Bulk Reject &amp; Send Mail ({selectedIds.size})
            </button>
          </div>
        </div>
      )}

      {filteredApplications.length === 0 ? (
        <div className="text-center py-12 border-4 border-dashed border-[#240747]/15 rounded-3xl bg-[#F9EFE9]/50 space-y-3">
          <p className="font-mono text-xs font-bold uppercase tracking-widest text-[#240747]/50">
            No candidates match your current filters.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="nb-btn nb-btn-ghost py-2 px-4 text-xs h-auto"
          >
            Clear Filters
          </button>
        </div>
      ) : (
        <>
          {/* Desktop View */}
          <div className="hidden md:block overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="border-b-4 border-[#240747] hover:bg-transparent">
                  <TableHead className="w-10 py-6">
                    <input
                      type="checkbox"
                      aria-label="Select all filtered candidates"
                      checked={allFilteredSelected}
                      onChange={toggleSelectAllFiltered}
                      className="h-4 w-4 accent-[#F6851B] cursor-pointer"
                    />
                  </TableHead>
                  <TableHead className="text-[#240747] font-black uppercase tracking-widest text-[0.65rem] py-6">
                    Candidate
                  </TableHead>
                  <TableHead className="text-[#240747] font-black uppercase tracking-widest text-[0.65rem] py-6">
                    Role
                  </TableHead>
                  <TableHead className="text-[#240747] font-black uppercase tracking-widest text-[0.65rem] py-6">
                    Location
                  </TableHead>
                  <TableHead className="text-[#240747] font-black uppercase tracking-widest text-[0.65rem] py-6">
                    Status
                  </TableHead>
                  <TableHead className="text-[#240747] font-black uppercase tracking-widest text-[0.65rem] py-6">
                    AI Score
                  </TableHead>
                  <TableHead className="text-[#240747] font-black uppercase tracking-widest text-[0.65rem] py-6">
                    Date
                  </TableHead>
                  <TableHead className="text-[#240747] font-black uppercase tracking-widest text-[0.65rem] py-6 text-right">
                    Action
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredApplications.map((app) => {
                  const isChecked = selectedIds.has(app.id);
                  return (
                    <TableRow
                      key={app.id}
                      className={`border-b-2 border-[#240747]/10 transition-colors ${
                        isChecked
                          ? "bg-[#F6851B]/10"
                          : "hover:bg-[#F9EFE9]/50"
                      }`}
                    >
                      <TableCell className="py-6">
                        <input
                          type="checkbox"
                          aria-label={`Select ${app.full_name}`}
                          checked={isChecked}
                          onChange={() => toggleSelectOne(app.id)}
                          className="h-4 w-4 accent-[#F6851B] cursor-pointer"
                        />
                      </TableCell>
                      <TableCell className="py-6">
                        <div className="font-black text-[#240747]">
                          {app.full_name}
                        </div>
                        <div className="text-[0.65rem] font-bold text-[#240747]/40 uppercase tracking-widest">
                          {app.email}
                        </div>
                      </TableCell>
                      <TableCell className="font-bold text-[#240747]/70 text-sm">
                        {app.jobs?.title || "Unknown"}
                      </TableCell>
                      <TableCell className="text-xs font-bold text-[#240747]/75">
                        {(() => {
                          const loc = extractCandidateLocation(app);
                          return loc ? (
                            <span className="inline-flex items-center gap-1 rounded-full border border-[#240747]/20 bg-[#F9EFE9] px-2.5 py-0.5 text-[11px]">
                              <MapPin className="h-3 w-3 shrink-0 text-[#F6851B]" />
                              {loc}
                            </span>
                          ) : (
                            <span className="text-[#240747]/40">—</span>
                          );
                        })()}
                      </TableCell>
                      <TableCell>
                        <span className={getStatusColor(app.status)}>
                          {app.status}
                        </span>
                      </TableCell>
                      <TableCell>
                        {typeof app.ai_score === "number" ? (
                          <div className="flex items-center gap-2">
                            <div className="w-12 h-2 bg-[#240747]/10 rounded-full overflow-hidden border border-[#240747]/20">
                              <div
                                className={`h-full ${
                                  app.ai_score >= 80
                                    ? "bg-green-500"
                                    : app.ai_score >= 60
                                    ? "bg-yellow-500"
                                    : "bg-red-500"
                                }`}
                                style={{ width: `${app.ai_score}%` }}
                              />
                            </div>
                            <span
                              className={`text-xs font-black ${
                                app.ai_score >= 80
                                  ? "text-green-600"
                                  : app.ai_score >= 60
                                  ? "text-yellow-600"
                                  : "text-red-600"
                              }`}
                            >
                              {app.ai_score}%
                            </span>
                          </div>
                        ) : (
                          <span className="text-[#240747]/50 font-mono text-xs">
                            NO_DATA
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="text-[#240747]/50 font-bold text-xs">
                        {new Date(app.created_at).toLocaleDateString()}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-2">
                          <button
                            className="nb-btn nb-btn-ghost py-1.5 px-4 text-[0.65rem] h-auto"
                            onClick={() => setSelectedApp(app)}
                          >
                            View
                          </button>
                          <button
                            className="nb-btn nb-btn-ghost py-1.5 px-4 text-[0.65rem] h-auto border-red-500/20 text-red-500"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteApplication(app.id);
                            }}
                          >
                            Delete
                          </button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>

          {/* Mobile View */}
          <div className="md:hidden space-y-6">
            {filteredApplications.map((app) => {
              const isChecked = selectedIds.has(app.id);
              return (
                <div
                  key={app.id}
                  className={`border-4 border-[#240747] p-6 rounded-2xl shadow-[6px_6px_0_#240747] space-y-6 ${
                    isChecked ? "bg-[#F6851B]/15" : "bg-[#F9EFE9]"
                  }`}
                >
                  <div className="flex justify-between items-start gap-3">
                    <div className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        aria-label={`Select ${app.full_name}`}
                        checked={isChecked}
                        onChange={() => toggleSelectOne(app.id)}
                        className="mt-1 h-4 w-4 accent-[#F6851B]"
                      />
                      <div className="space-y-1">
                        <h4 className="text-xl font-black text-[#240747] leading-none">
                          {app.full_name}
                        </h4>
                        <p className="text-[0.65rem] font-bold text-[#240747]/40 uppercase tracking-widest">
                          {app.email}
                        </p>
                        {(() => {
                          const loc = extractCandidateLocation(app);
                          return loc ? (
                            <p className="inline-flex items-center gap-1 text-[0.7rem] font-bold text-[#240747]/75">
                              <MapPin className="h-3 w-3 text-[#F6851B]" />
                              {loc}
                            </p>
                          ) : null;
                        })()}
                      </div>
                    </div>
                    <span className="text-[0.6rem] font-black text-[#240747]/40 uppercase tracking-[0.2em]">
                      {typeof app.ai_score === "number"
                        ? `${app.ai_score}%`
                        : "NO_DATA"}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-4 pt-4 border-t-2 border-[#240747]/5">
                    <div className="space-y-1">
                      <p className="text-[0.55rem] font-black text-[#F6851B] uppercase tracking-widest">
                        Operation
                      </p>
                      <p className="text-sm font-bold text-[#240747]">
                        {app.jobs?.title || "Unknown"}
                      </p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-[0.55rem] font-black text-[#F6851B] uppercase tracking-widest">
                        Status
                      </p>
                      <div>
                        <span className={getStatusColor(app.status)}>
                          {app.status}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex gap-3 pt-4">
                    <button
                      className="flex-1 nb-btn nb-btn-primary py-3 text-xs"
                      onClick={() => setSelectedApp(app)}
                    >
                      <Eye size={14} className="mr-2" />
                      View Brief
                    </button>
                    <button
                      className="nb-btn nb-btn-ghost p-3 border-red-500/20 text-red-500"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteApplication(app.id);
                      }}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Bulk Reject & Send Email Dialog */}
      <Dialog open={isBulkRejectOpen} onOpenChange={setIsBulkRejectOpen}>
        <DialogContent className="bg-[#F9EFE9] border-4 border-[#240747] p-0 overflow-hidden max-w-4xl max-h-[90vh] flex flex-col shadow-[16px_16px_0_#240747] rounded-3xl">
          <div className="nb-tile-inverted p-6 border-b-4 border-[#240747] rounded-none shrink-0">
            <DialogHeader>
              <DialogTitle className="text-2xl font-black text-[#F9EFE9] uppercase tracking-tight flex items-center gap-2">
                <UserX className="text-red-400" />
                Bulk Reject &amp; Send Notification ({selectedApps.length})
              </DialogTitle>
              <DialogDescription className="text-[#F9EFE9]/60 text-xs font-bold uppercase tracking-widest mt-1">
                Marks selected candidates as Rejected and sends a personalized rejection email to each via Gmail SMTP.
              </DialogDescription>
            </DialogHeader>
          </div>

          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {/* Selected Candidates Summary */}
            <div className="p-4 rounded-2xl bg-white border-2 border-[#240747] space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <span className="text-xs font-black uppercase tracking-widest text-[#240747]">
                  Recipients ({eligibleForRejectionCount} will be emailed)
                </span>
                <label className="inline-flex items-center gap-2 text-xs font-bold text-[#240747] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={skipAlreadyRejected}
                    onChange={(e) => setSkipAlreadyRejected(e.target.checked)}
                    className="h-4 w-4 accent-[#F6851B]"
                  />
                  Skip candidates already marked Rejected
                </label>
              </div>
              <div className="max-h-36 overflow-y-auto flex flex-wrap gap-2">
                {selectedApps.map((app) => {
                  const willSkip =
                    skipAlreadyRejected && app.status === "Rejected";
                  return (
                    <span
                      key={app.id}
                      className={`px-2.5 py-1 rounded-lg border text-xs font-bold inline-flex items-center gap-1.5 ${
                        willSkip
                          ? "bg-slate-100 border-slate-300 text-slate-500 line-through"
                          : "bg-[#F9EFE9] border-[#240747]/30 text-[#240747]"
                      }`}
                    >
                      <span>{app.full_name}</span>
                      <span className="opacity-60">({app.email})</span>
                      {typeof app.ai_score === "number" && (
                        <span className="text-[0.65rem] font-black text-[#F6851B]">
                          {app.ai_score}%
                        </span>
                      )}
                    </span>
                  );
                })}
              </div>
            </div>

            {/* Reason + AI Template Polish */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
              <div className="md:col-span-2 space-y-1.5">
                <label className="text-[0.65rem] font-black uppercase tracking-widest text-[#F6851B] block">
                  Rejection Reason (Used for {"{{reason}}"} &amp; AI Draft)
                </label>
                <input
                  type="text"
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  placeholder="e.g. role requires stronger production backend & computer vision experience"
                  className="w-full bg-white border-2 border-[#240747] p-3 rounded-xl font-bold text-xs text-[#240747] focus:outline-none"
                />
              </div>
              <button
                type="button"
                disabled={isGeneratingTemplate}
                onClick={handleAiPolishRejectionTemplate}
                className="nb-btn bg-[#240747] text-[#F9EFE9] py-3 px-4 text-xs h-auto flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {isGeneratingTemplate ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5 text-[#F6851B]" />
                )}
                AI Polish Template
              </button>
            </div>

            {/* Email Template Editor + Live Preview */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-[0.65rem] font-black uppercase tracking-widest text-[#F6851B]">
                      Subject Template
                    </label>
                    <span className="text-[0.6rem] font-mono text-[#240747]/55">
                      Placeholders: {"{{name}}"}, {"{{role}}"}, {"{{reason}}"}
                    </span>
                  </div>
                  <input
                    type="text"
                    value={subjectTemplate}
                    onChange={(e) => setSubjectTemplate(e.target.value)}
                    className="w-full bg-white border-2 border-[#240747] p-3 rounded-xl font-bold text-xs text-[#240747]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[0.65rem] font-black uppercase tracking-widest text-[#F6851B] block">
                    Body Template
                  </label>
                  <textarea
                    rows={9}
                    value={bodyTemplate}
                    onChange={(e) => setBodyTemplate(e.target.value)}
                    className="w-full bg-white border-2 border-[#240747] p-3 rounded-xl font-semibold text-xs text-[#240747] leading-relaxed"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[0.6rem] font-black uppercase tracking-widest text-[#240747]/60 block">
                    Reply-To (Optional)
                  </label>
                  <input
                    type="email"
                    value={replyToEmail}
                    onChange={(e) => setReplyToEmail(e.target.value)}
                    placeholder="hr@rootedai.co.in"
                    className="w-full bg-white border-2 border-[#240747]/30 px-3 py-2 rounded-xl font-semibold text-xs text-[#240747]"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <span className="text-[0.65rem] font-black uppercase tracking-widest text-[#240747]/70 flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-[#F6851B]" />
                  Live Preview (for {previewVars.name})
                </span>
                <div className="p-4 rounded-2xl bg-white border-2 border-[#240747] space-y-3 h-[310px] overflow-y-auto">
                  <p className="text-xs font-black text-[#240747] border-b border-[#240747]/15 pb-2">
                    Subject: {interpolatePreview(subjectTemplate, previewVars)}
                  </p>
                  <pre className="text-xs font-sans whitespace-pre-wrap text-[#240747]/85 leading-relaxed">
                    {interpolatePreview(bodyTemplate, previewVars)}
                  </pre>
                </div>
              </div>
            </div>

            {/* Delivery Results (after run) */}
            {bulkResults.length > 0 && (
              <div className="p-4 rounded-2xl bg-white border-2 border-[#240747] space-y-2">
                <p className="text-xs font-black uppercase tracking-widest text-[#240747]">
                  Delivery Results
                </p>
                <div className="max-h-40 overflow-y-auto space-y-1.5">
                  {bulkResults.map((res) => (
                    <div
                      key={res.id}
                      className="flex items-center justify-between text-xs font-bold p-2 rounded-lg bg-[#F9EFE9]"
                    >
                      <span className="truncate">
                        {res.fullName} ({res.email})
                      </span>
                      {res.outcome === "rejected_and_emailed" ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700 shrink-0">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Rejected &amp;
                          Emailed
                        </span>
                      ) : res.outcome === "skipped_already_rejected" ? (
                        <span className="text-slate-500 shrink-0">
                          Skipped (Already Rejected)
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-red-600 shrink-0">
                          <AlertTriangle className="w-3.5 h-3.5" />{" "}
                          {res.error || "Failed"}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="p-5 bg-white border-t-4 border-[#240747] flex items-center justify-end gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setIsBulkRejectOpen(false)}
              className="nb-btn nb-btn-ghost py-2.5 px-6 text-xs h-auto"
            >
              Close
            </button>
            <button
              type="button"
              disabled={isBulkRejecting || eligibleForRejectionCount === 0}
              onClick={handleExecuteBulkReject}
              className="nb-btn bg-red-600 hover:bg-red-700 text-white border-2 border-[#240747] py-2.5 px-6 text-xs h-auto inline-flex items-center gap-2 disabled:opacity-50"
            >
              {isBulkRejecting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Rejecting &amp; Sending Emails...
                </>
              ) : (
                <>
                  <UserX className="w-4 h-4" />
                  Reject &amp; Email {eligibleForRejectionCount} Candidate
                  {eligibleForRejectionCount === 1 ? "" : "s"}
                </>
              )}
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

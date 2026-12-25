"use client";

import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  BarChart3,
  Briefcase,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clipboard,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Filter,
  Loader2,
  Mail,
  MapPin,
  Maximize2,
  Minimize2,
  RefreshCw,
  RotateCcw,
  Send,
  Sparkles,
  Table2,
  Trash2,
  UserCheck,
  Wand2,
  X,
} from "lucide-react";
import { LillyLogo } from "@/components/ui/LillyLogo";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import type { Job, JobApplication } from "@/types/hiring";
import type {
  AgentDataTable,
  AgentMetricItem,
  AgentPlanResponse,
  AgentProposal,
  CrmUiCommand,
  ExecutedActionResult,
  RollbackStatusEntry,
  UiCommand,
} from "@/lib/hiring/agent";

type LillyWorkspaceScope = "hiring" | "leads" | "both";

interface CopilotMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  plan?: AgentPlanResponse;
  executedResults?: ExecutedActionResult[];
  rollbackStatusUpdates?: RollbackStatusEntry[];
  undone?: boolean;
}

interface HiringAgentCopilotProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  jobs?: Job[];
  applications?: JobApplication[];
  activeJobId?: string;
  crmCount?: number;
  defaultScope?: LillyWorkspaceScope;
  onApplyUiCommand?: (cmd: UiCommand) => void;
  onOpenCandidate?: (appId: string) => void;
  onApplyCrmUiCommand?: (cmd: CrmUiCommand) => void;
  onOpenLead?: (leadId: string) => void;
  onRefresh: () => void | Promise<void>;
}

interface ExecutionProgressState {
  msgId: string;
  title: string;
  actionType: AgentProposal["actionType"];
  round?: "resume" | "final_interview";
  total: number;
  completed: number;
  currentIndex: number;
  currentCandidate: string;
  liveDetails: Array<{
    index: number;
    candidate: string;
    label: string;
    ok: boolean;
  }>;
}

const LILLY_CHAT_STORAGE_KEY = "rooted_lilly_copilot_history_v1";
const AUTO_BCC_NOTE = "ganeshkhovalan2203@gmail.com, rootedaiofficial@gmail.com";

function getScopeStorageKey(scope: LillyWorkspaceScope): string {
  return `${LILLY_CHAT_STORAGE_KEY}_${scope}`;
}

function loadMessagesForScope(scope: LillyWorkspaceScope): CopilotMessage[] {
  try {
    const key = getScopeStorageKey(scope);
    let saved = window.localStorage.getItem(key);
    if (!saved && scope === "hiring") {
      saved = window.localStorage.getItem(LILLY_CHAT_STORAGE_KEY);
      if (saved) {
        window.localStorage.setItem(key, saved);
        window.localStorage.removeItem(LILLY_CHAT_STORAGE_KEY);
      }
    }
    if (!saved) return [];
    const parsed = JSON.parse(saved) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (m): m is CopilotMessage =>
          Boolean(m && typeof m === "object") &&
          typeof (m as CopilotMessage).id === "string" &&
          ((m as CopilotMessage).role === "user" ||
            (m as CopilotMessage).role === "assistant") &&
          typeof (m as CopilotMessage).content === "string"
      )
      .slice(-30);
  } catch {
    return [];
  }
}

const QUICK_COMMANDS_BY_SCOPE: Record<
  LillyWorkspaceScope,
  Array<{ label: string; prompt: string }>
> = {
  hiring: [
    {
      label: "Pipeline stats",
      prompt:
        "Give me a concise hiring analytics breakdown with KPI metrics and a stage-by-stage breakdown table.",
    },
    {
      label: "Rank top 10",
      prompt:
        "Show a ranked data table of our top 10 candidates with role, location, status, resume score, final interview fit, and key signal.",
    },
    {
      label: "Compare top 3",
      prompt:
        "Compare the top 3 highest-scoring candidates side-by-side with strengths, risks, and verdict.",
    },
    {
      label: "Re-run Resume AI",
      prompt:
        "Propose re-running the Resume AI round on the latest Applied or AI Assessed candidates.",
    },
    {
      label: "Interview Qs",
      prompt:
        "Generate 5 targeted technical interview questions for our highest-scoring candidate.",
    },
    {
      label: "New role draft",
      prompt:
        "Create a new Full-time Remote Senior AI Systems Engineer role in Engineering (₹18–26 LPA) with AI-enhanced JD.",
    },
  ],
  leads: [
    {
      label: "CRM metrics & funnel",
      prompt:
        "Give me a full Lead CRM KPI snapshot and a stage-by-stage + stale follow-up breakdown table.",
    },
    {
      label: "Sync inbound mail",
      prompt:
        "Sync inbound emails from info@rootedai.co.in and rootedaiofficial@gmail.com and map replies to CRM leads.",
    },
    {
      label: "Follow-ups due",
      prompt:
        "List all contacted leads with no reply after 4+ days in a table and prepare polite follow-up emails.",
    },
    {
      label: "Replied & hot leads",
      prompt:
        "Show a ranked table of replied, meeting-booked, and high-priority leads with deal value and latest inbound reply.",
    },
    {
      label: "Enrich websites",
      prompt:
        "Propose website AI enrichment for active leads that have websites so we get tailored pitch insights.",
    },
  ],
  both: [
    {
      label: "Executive brief",
      prompt:
        "Give me a unified RootedAI executive brief covering Hiring Pipeline KPIs and Lead CRM revenue/replies with structured tables.",
    },
    {
      label: "Sync inbound mail",
      prompt:
        "Sync inbound client emails and match any replies or new enquiries to Lead CRM.",
    },
    {
      label: "Top candidates table",
      prompt:
        "Show a ranked data table of the top 8 hiring candidates across active roles.",
    },
    {
      label: "Hot CRM deals",
      prompt:
        "Show a ranked table of active high-priority and replied leads in the CRM with next steps.",
    },
  ],
};

const METRIC_TONE_STYLE: Record<
  NonNullable<AgentMetricItem["tone"]>,
  string
> = {
  default: "bg-[#FAF7F4] text-[#240747] ring-1 ring-[#240747]/10",
  accent: "bg-[#FFF4EA] text-[#240747] ring-1 ring-[#F6851B]/35",
  success: "bg-emerald-50 text-emerald-950 ring-1 ring-emerald-200",
  warning: "bg-amber-50 text-amber-950 ring-1 ring-amber-200",
  danger: "bg-red-50 text-red-950 ring-1 ring-red-200",
};

const STAGE_PILL_STYLE: Record<string, string> = {
  Hired: "bg-emerald-100 text-emerald-800",
  "Strong Hire": "bg-emerald-100 text-emerald-800",
  Hire: "bg-emerald-50 text-emerald-700",
  "Offer Sent": "bg-sky-100 text-sky-800",
  "Final Interview": "bg-purple-100 text-purple-800",
  "AI Assessed": "bg-amber-100 text-amber-800",
  Applied: "bg-slate-100 text-slate-700",
  Rejected: "bg-red-100 text-red-800",
  "No Hire": "bg-red-100 text-red-800",
};

function renderFormattedInline(text: string): React.ReactNode {
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return tokens.map((tok, i) => {
    if (tok.startsWith("**") && tok.endsWith("**") && tok.length > 4) {
      return (
        <strong key={i} className="font-bold text-[#240747]">
          {tok.slice(2, -2)}
        </strong>
      );
    }
    if (tok.startsWith("`") && tok.endsWith("`") && tok.length > 2) {
      return (
        <code
          key={i}
          className="rounded bg-[#FAF7F4] px-1 py-0.5 font-mono text-[10px] text-[#B85700] ring-1 ring-[#240747]/10"
        >
          {tok.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={i}>{tok}</React.Fragment>;
  });
}

function getScoreBadgeClass(num: number): string {
  if (num >= 75) return "bg-emerald-100 text-emerald-800 ring-1 ring-emerald-200";
  if (num >= 50) return "bg-amber-100 text-amber-800 ring-1 ring-amber-200";
  return "bg-red-100 text-red-800 ring-1 ring-red-200";
}

function LillyPlanningBubble({ prompt }: { prompt: string }) {
  const lower = prompt.toLowerCase();
  const statusText = /re-?run|rescore|re-?eval|re-?analy/.test(lower)
    ? "Preparing candidates for AI re-evaluation..."
    : /table|rank|compare|stats/.test(lower)
    ? "Organizing pipeline data & table..."
    : /inspect|resume|portfolio/.test(lower)
    ? "Fetching candidate dossier..."
    : "Lilly is working on your request...";

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex items-center gap-3 rounded-2xl bg-white/95 px-3.5 py-3 shadow-sm ring-1 ring-[#240747]/12"
    >
      <div className="relative flex h-8 w-8 shrink-0 items-center justify-center">
        <motion.span
          animate={{ scale: [0.95, 1.35, 0.95], opacity: [0.55, 0.15, 0.55] }}
          transition={{ repeat: Infinity, duration: 1.8, ease: "easeInOut" }}
          className="absolute inset-0 rounded-full bg-[#F6851B]/25"
        />
        <LillyLogo size={26} animated variant="bare" />
      </div>
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="truncate text-xs font-semibold text-[#240747]">
          {statusText}
        </div>
        <div className="relative h-1 overflow-hidden rounded-full bg-[#240747]/10">
          <motion.div
            animate={{ x: ["-60%", "140%"] }}
            transition={{ repeat: Infinity, duration: 1.35, ease: "easeInOut" }}
            className="h-full w-1/2 rounded-full bg-gradient-to-r from-[#240747] via-[#F6851B] to-[#FF9F43]"
          />
        </div>
      </div>
    </motion.div>
  );
}

function AgentDataTableCard({
  table,
  expanded,
  onExpand,
  onOpenCandidate,
  onOpenLead,
  onCopyTable,
}: {
  table: AgentDataTable;
  expanded: boolean;
  onExpand: () => void;
  onOpenCandidate?: (appId: string) => void;
  onOpenLead?: (leadId: string) => void;
  onCopyTable: (text: string) => void;
}) {
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  const sortedRows = React.useMemo(() => {
    if (!sortKey) return table.rows;
    const copy = [...table.rows];
    copy.sort((a, b) => {
      const av = a.cells[sortKey];
      const bv = b.cells[sortKey];
      const aNum = typeof av === "number" ? av : Number(String(av ?? "").replace(/[^0-9.-]/g, ""));
      const bNum = typeof bv === "number" ? bv : Number(String(bv ?? "").replace(/[^0-9.-]/g, ""));
      const bothNumeric =
        av !== null &&
        bv !== null &&
        String(av).trim() !== "" &&
        String(bv).trim() !== "" &&
        Number.isFinite(aNum) &&
        Number.isFinite(bNum);
      if (bothNumeric) {
        return sortDir === "asc" ? aNum - bNum : bNum - aNum;
      }
      const aStr = String(av ?? "").toLowerCase();
      const bStr = String(bv ?? "").toLowerCase();
      return sortDir === "asc"
        ? aStr.localeCompare(bStr)
        : bStr.localeCompare(aStr);
    });
    return copy;
  }, [sortDir, sortKey, table.rows]);

  const toggleSort = (key: string) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === "desc" ? "asc" : "desc"));
    } else {
      setSortKey(key);
      setSortDir("desc");
    }
  };

  const handleCopyMarkdown = () => {
    const header = `| ${table.columns.map((c) => c.label).join(" | ")} |`;
    const sep = `| ${table.columns.map(() => "---").join(" | ")} |`;
    const body = sortedRows
      .map(
        (r) =>
          `| ${table.columns
            .map((c) => String(r.cells[c.key] ?? "—").replace(/\|/g, "/"))
            .join(" | ")} |`
      )
      .join("\n");
    onCopyTable(`${table.title}\n\n${header}\n${sep}\n${body}`);
  };

  const handleDownloadCsv = () => {
    const escapeCsv = (val: string | number | null | undefined) => {
      const s = String(val ?? "");
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const header = table.columns.map((c) => escapeCsv(c.label)).join(",");
    const lines = sortedRows.map((r) =>
      table.columns.map((c) => escapeCsv(r.cells[c.key])).join(",")
    );
    const blob = new Blob([[header, ...lines].join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${table.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      className="rounded-2xl bg-white p-3 shadow-sm ring-1 ring-[#240747]/12 space-y-2"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#240747]">
            <Table2 className="h-3.5 w-3.5 text-[#F6851B] shrink-0" />
            <span className="truncate">{table.title}</span>
            <span className="rounded-full bg-[#FAF7F4] px-2 py-0.5 text-[10px] font-bold text-[#5C5266] ring-1 ring-[#240747]/10">
              {table.rows.length} rows
            </span>
          </div>
          {table.subtitle && (
            <p className="text-[10px] text-[#5C5266] truncate">{table.subtitle}</p>
          )}
        </div>

        <div className="flex items-center gap-1">
          {!expanded && table.columns.length >= 4 && (
            <button
              type="button"
              onClick={onExpand}
              className="inline-flex items-center gap-1 rounded-full bg-[#FFF4EA] px-2 py-1 text-[10px] font-bold text-[#B85700] ring-1 ring-[#F6851B]/30 hover:bg-[#F6851B] hover:text-[#1E1926]"
            >
              <Maximize2 className="h-2.5 w-2.5" />
              Wide
            </button>
          )}
          <button
            type="button"
            onClick={handleCopyMarkdown}
            className="inline-flex items-center gap-1 rounded-full bg-[#FAF7F4] px-2 py-1 text-[10px] font-bold text-[#240747] ring-1 ring-[#240747]/12 hover:bg-[#240747] hover:text-white"
          >
            <Clipboard className="h-2.5 w-2.5" />
            MD
          </button>
          <button
            type="button"
            onClick={handleDownloadCsv}
            className="inline-flex items-center gap-1 rounded-full bg-[#FAF7F4] px-2 py-1 text-[10px] font-bold text-[#240747] ring-1 ring-[#240747]/12 hover:bg-[#240747] hover:text-white"
          >
            <Download className="h-2.5 w-2.5" />
            CSV
          </button>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl ring-1 ring-[#240747]/10">
        <table className="w-full border-collapse text-left text-[11px]">
          <thead>
            <tr className="bg-[#240747] text-white">
              {table.columns.map((col) => {
                const isSorted = sortKey === col.key;
                return (
                  <th
                    key={col.key}
                    onClick={() => toggleSort(col.key)}
                    className={`cursor-pointer select-none whitespace-nowrap px-2.5 py-2 text-[10px] font-bold uppercase tracking-wide transition hover:bg-[#3B126E] ${
                      col.align === "right"
                        ? "text-right"
                        : col.align === "center"
                        ? "text-center"
                        : "text-left"
                    }`}
                  >
                    <span className="inline-flex items-center gap-1">
                      {col.label}
                      {isSorted ? (
                        sortDir === "asc" ? (
                          <ArrowUp className="h-2.5 w-2.5 text-[#FFB347]" />
                        ) : (
                          <ArrowDown className="h-2.5 w-2.5 text-[#FFB347]" />
                        )
                      ) : (
                        <ArrowUpDown className="h-2.5 w-2.5 opacity-45" />
                      )}
                    </span>
                  </th>
                );
              })}
              {sortedRows.some((r) => Boolean(r.applicationId || r.leadId)) && (
                <th className="w-9 px-2 py-2 text-right text-[10px] font-bold uppercase">
                  Open
                </th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#240747]/8 bg-white">
            {sortedRows.map((row, rIdx) => {
              const hasAnyActionCol = sortedRows.some((r) =>
                Boolean(r.applicationId || r.leadId)
              );
              return (
                <motion.tr
                  key={row.applicationId || row.leadId || `row-${rIdx}`}
                  initial={{ opacity: 0, x: -4 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: Math.min(rIdx * 0.025, 0.25) }}
                  className="transition hover:bg-[#FAF7F4]"
                >
                  {table.columns.map((col) => {
                    const val = row.cells[col.key];
                    const strVal = val === null || val === undefined ? "—" : String(val);

                    let cellBody: React.ReactNode = strVal;
                    if (col.kind === "score") {
                      const numMatch = strVal.match(/-?\d+(\.\d+)?/);
                      const parsedNum = numMatch ? Number(numMatch[0]) : NaN;
                      const normalizedPct =
                        Number.isFinite(parsedNum) && parsedNum <= 10 && strVal.includes("/10")
                          ? parsedNum * 10
                          : parsedNum;
                      if (Number.isFinite(normalizedPct)) {
                        cellBody = (
                          <span
                            className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-extrabold tabular-nums ${getScoreBadgeClass(
                              normalizedPct
                            )}`}
                          >
                            {strVal}
                          </span>
                        );
                      }
                    } else if (col.kind === "status" && strVal !== "—") {
                      const badgeCls =
                        STAGE_PILL_STYLE[strVal] ||
                        "bg-[#FAF7F4] text-[#240747] ring-1 ring-[#240747]/10";
                      cellBody = (
                        <span
                          className={`inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-bold ${badgeCls}`}
                        >
                          {strVal}
                        </span>
                      );
                    }

                    return (
                      <td
                        key={col.key}
                        className={`px-2.5 py-2 text-[#240747] align-top ${
                          col.align === "right"
                            ? "text-right tabular-nums"
                            : col.align === "center"
                            ? "text-center"
                            : "text-left"
                        }`}
                      >
                        {cellBody}
                      </td>
                    );
                  })}
                  {hasAnyActionCol && (
                    <td className="px-2 py-2 text-right align-top">
                      {row.leadId ? (
                        <button
                          type="button"
                          onClick={() => {
                            if (onOpenLead) {
                              onOpenLead(row.leadId!);
                            } else {
                              window.open(
                                `/lead-pipeline?leadId=${encodeURIComponent(row.leadId!)}`,
                                "_blank"
                              );
                            }
                          }}
                          aria-label="Open lead dossier"
                          className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#FAF7F4] text-[#240747] ring-1 ring-[#240747]/12 hover:bg-[#F6851B] hover:text-[#1E1926]"
                        >
                          <Eye className="h-3 w-3" />
                        </button>
                      ) : row.applicationId && onOpenCandidate ? (
                        <button
                          type="button"
                          onClick={() => onOpenCandidate(row.applicationId!)}
                          aria-label="Open candidate profile"
                          className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#FAF7F4] text-[#240747] ring-1 ring-[#240747]/12 hover:bg-[#F6851B] hover:text-[#1E1926]"
                        >
                          <Eye className="h-3 w-3" />
                        </button>
                      ) : (
                        <span className="text-[#5C5266]/40">—</span>
                      )}
                    </td>
                  )}
                </motion.tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </motion.div>
  );
}

function ExecutionOutcomeTable({ details }: { details: string[] }) {
  const rows = details.map((line) => {
    const colonIdx = line.indexOf(":");
    const candidate =
      colonIdx > 0 ? line.slice(0, colonIdx).trim() : "Record";
    const outcome =
      colonIdx > 0 ? line.slice(colonIdx + 1).trim() : line;
    const isFailed = outcome.includes("FAILED");
    const isSkipped = outcome.toLowerCase().includes("skipped");
    return { candidate, outcome, isFailed, isSkipped };
  });

  return (
    <div className="mt-1.5 overflow-x-auto rounded-lg ring-1 ring-[#240747]/10">
      <table className="w-full border-collapse text-left text-[10px]">
        <thead>
          <tr className="bg-[#FAF7F4] text-[#5C5266]">
            <th className="px-2 py-1 font-bold uppercase">Target</th>
            <th className="px-2 py-1 font-bold uppercase">Outcome</th>
            <th className="px-2 py-1 text-right font-bold uppercase">State</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#240747]/8 bg-white">
          {rows.map((r, i) => (
            <motion.tr
              key={i}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: Math.min(i * 0.03, 0.25) }}
            >
              <td className="px-2 py-1.5 font-semibold text-[#240747] whitespace-nowrap">
                {r.candidate}
              </td>
              <td className="px-2 py-1.5 text-[#433A4D]">{r.outcome}</td>
              <td className="px-2 py-1.5 text-right whitespace-nowrap">
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                    r.isFailed
                      ? "bg-red-100 text-red-700"
                      : r.isSkipped
                      ? "bg-amber-100 text-amber-800"
                      : "bg-emerald-100 text-emerald-700"
                  }`}
                >
                  {r.isFailed ? "Failed" : r.isSkipped ? "Skipped" : "Done"}
                </span>
              </td>
            </motion.tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const RISK_STYLE: Record<string, string> = {
  low: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200",
  medium: "bg-amber-50 text-amber-700 ring-1 ring-amber-200",
  high: "bg-red-50 text-red-700 ring-1 ring-red-200",
};

export function HiringAgentCopilot({
  open,
  onOpenChange,
  jobs = [],
  applications = [],
  activeJobId,
  crmCount = 0,
  defaultScope = "hiring",
  onApplyUiCommand,
  onOpenCandidate,
  onApplyCrmUiCommand,
  onOpenLead,
  onRefresh,
}: HiringAgentCopilotProps) {
  const { toast } = useToast();
  const [workspaceScope, setWorkspaceScope] =
    useState<LillyWorkspaceScope>(defaultScope);
  const [promptInput, setPromptInput] = useState("");
  const [activePlanningPrompt, setActivePlanningPrompt] = useState("");
  const [messages, setMessages] = useState<CopilotMessage[]>([]);
  const [planning, setPlanning] = useState(false);
  const [executingMsgId, setExecutingMsgId] = useState<string | null>(null);
  const [executionProgress, setExecutionProgress] =
    useState<ExecutionProgressState | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [expandedInspectTabs, setExpandedInspectTabs] = useState<
    Record<string, "resume" | "transcript" | "cover" | null>
  >({});

  const [excludedCandidateMap, setExcludedCandidateMap] = useState<
    Record<string, Set<string>>
  >({});
  const [proposalEdits, setProposalEdits] = useState<
    Record<
      string,
      {
        subjectTemplate?: string;
        bodyTemplate?: string;
        ccText?: string;
        replyTo?: string;
        reason?: string;
        enhanceWithAi?: boolean;
      }
    >
  >({});

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const hydratedScopeRef = useRef<LillyWorkspaceScope | null>(null);
  const cancelExecutionRef = useRef(false);

  useEffect(() => {
    hydratedScopeRef.current = null;
    const loaded = loadMessagesForScope(workspaceScope);
    setMessages(loaded);
    setExcludedCandidateMap({});
    setProposalEdits({});
    setExpandedInspectTabs({});
    hydratedScopeRef.current = workspaceScope;
  }, [workspaceScope]);

  useEffect(() => {
    if (hydratedScopeRef.current !== workspaceScope) return;
    const storageKey = getScopeStorageKey(workspaceScope);
    try {
      if (messages.length === 0) {
        window.localStorage.removeItem(storageKey);
      } else {
        window.localStorage.setItem(
          storageKey,
          JSON.stringify(messages.slice(-30))
        );
      }
    } catch {
      // Ignore quota errors in restricted browsing modes
    }
  }, [messages, workspaceScope]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onOpenChange(!open);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onOpenChange, open]);

  useEffect(() => {
    if (open) {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, open, planning, executionProgress]);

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
      console.error("Failed to fetch Supabase token:", err);
    }
    return headers;
  };

  const runPrompt = async (customPrompt?: string) => {
    const text = (customPrompt ?? promptInput).trim();
    if (!text || planning) return;

    const userMsg: CopilotMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      content: text,
    };

    const historyPayload = messages.slice(-8).map((m) => {
      if (m.role !== "assistant" || !m.plan) {
        return { role: m.role, content: m.content };
      }
      const contextNotes: string[] = [];
      if (m.plan.comparison?.length) {
        contextNotes.push(
          `Compared: ${m.plan.comparison
            .map((c) => `${c.fullName} (id:${c.applicationId}, score:${c.aiScore ?? "N/A"})`)
            .join("; ")}`
        );
      }
      if (m.plan.proposals?.length) {
        contextNotes.push(
          `Proposed: ${m.plan.proposals
            .map((p) => {
              const cands =
                "candidatesPreview" in p && p.candidatesPreview.length > 0
                  ? p.candidatesPreview.map((c) => `${c.fullName}(${c.id})`).join(", ")
                  : "";
              const cc =
                "cc" in p && Array.isArray(p.cc) && p.cc.length > 0
                  ? ` CC:[${p.cc.join(", ")}]`
                  : "";
              return `${p.actionType}${cands ? ` [${cands}]` : ""}${cc}`;
            })
            .join(" | ")}`
        );
      }
      if (m.executedResults?.length) {
        contextNotes.push(
          `Executed: ${m.executedResults.map((r) => r.summary).join("; ")}`
        );
      }
      const enriched =
        contextNotes.length > 0
          ? `${m.content}\n[CONTEXT: ${contextNotes.join(" || ")}]`
          : m.content;
      return { role: m.role, content: enriched.slice(0, 5800) };
    });

    setMessages((prev) => [...prev, userMsg]);
    setActivePlanningPrompt(text);
    if (!customPrompt) setPromptInput("");
    setPlanning(true);

    try {
      const authHeaders = await getAuthHeaders();
      const res = await fetch("/api/admin/hiring/agent", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders,
        },
        credentials: "include",
        body: JSON.stringify({
          prompt: text,
          history: historyPayload,
          activeJobId: activeJobId || "",
          workspaceScope,
        }),
      });

      const raw = await res.text();
      let data: (AgentPlanResponse & { error?: string }) | null = null;
      try {
        data = JSON.parse(raw) as AgentPlanResponse & { error?: string };
      } catch {
        throw new Error(
          `Server returned unexpected response (${res.status}).`
        );
      }

      if (!res.ok || !data) {
        throw new Error(data?.error || "Lilly failed to process command.");
      }

      if (data.uiCommand && onApplyUiCommand) {
        onApplyUiCommand(data.uiCommand);
      }
      if (data.crmUiCommand && onApplyCrmUiCommand) {
        onApplyCrmUiCommand(data.crmUiCommand);
      }

      const assistantMsg: CopilotMessage = {
        id: `asst-${Date.now()}`,
        role: "assistant",
        content: data.assistantMessage,
        plan: data,
      };
      setMessages((prev) => [...prev, assistantMsg]);

      const shouldAutoRunSafeRerun =
        data.proposals.length > 0 &&
        data.proposals.every((p) => p.actionType === "rerun_ai_round");
      if (shouldAutoRunSafeRerun) {
        setPlanning(false);
        void handleExecuteProposals(assistantMsg.id, data.proposals);
        return;
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Failed to reach Lilly.";
      toast({
        title: "Lilly Error",
        description: msg,
        variant: "destructive",
      });
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: "assistant",
          content: `Could not complete command: ${msg}`,
        },
      ]);
    } finally {
      setPlanning(false);
    }
  };

  const toggleCandidateInProposal = (proposalId: string, candidateId: string) => {
    setExcludedCandidateMap((prev) => {
      const curr = new Set(prev[proposalId] ?? []);
      if (curr.has(candidateId)) curr.delete(candidateId);
      else curr.add(candidateId);
      return { ...prev, [proposalId]: curr };
    });
  };

  const buildHydratedProposal = (proposal: AgentProposal): AgentProposal | null => {
    const excluded = excludedCandidateMap[proposal.id];
    const edit = proposalEdits[proposal.id];

    let updated: AgentProposal = { ...proposal };

    if ("applicationIds" in updated) {
      const remainingIds = updated.applicationIds.filter(
        (id) => !excluded?.has(id)
      );
      if (remainingIds.length === 0) return null;
      updated = {
        ...updated,
        applicationIds: remainingIds,
        candidatesPreview: updated.candidatesPreview.filter((c) =>
          remainingIds.includes(c.id)
        ),
      };
    }

    if ("leadIds" in updated) {
      const remainingLeadIds = updated.leadIds.filter(
        (id) => !excluded?.has(id)
      );
      if (remainingLeadIds.length === 0) return null;
      updated = {
        ...updated,
        leadIds: remainingLeadIds,
        leadsPreview: updated.leadsPreview.filter((l) =>
          remainingLeadIds.includes(l.id)
        ),
      };
    }

    if (
      edit &&
      (updated.actionType === "bulk_email" ||
        updated.actionType === "bulk_reject" ||
        updated.actionType === "schedule_final_interview" ||
        updated.actionType === "assign_technical_assessment" ||
        updated.actionType === "crm_bulk_email")
    ) {
      const parsedCc =
        edit.ccText !== undefined
          ? edit.ccText
              .split(/[,;]+/)
              .map((s) => s.trim())
              .filter((s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s))
          : undefined;
      const trimmedReplyTo = edit.replyTo?.trim();
      const validReplyTo =
        edit.replyTo !== undefined
          ? trimmedReplyTo && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedReplyTo)
            ? trimmedReplyTo
            : ""
          : undefined;
      updated = {
        ...updated,
        ...(edit.subjectTemplate !== undefined
          ? { subjectTemplate: edit.subjectTemplate }
          : {}),
        ...(edit.bodyTemplate !== undefined
          ? { bodyTemplate: edit.bodyTemplate }
          : {}),
        ...(parsedCc !== undefined &&
        (updated.actionType === "bulk_email" ||
          updated.actionType === "bulk_reject" ||
          updated.actionType === "schedule_final_interview" ||
          updated.actionType === "crm_bulk_email")
          ? { cc: parsedCc }
          : {}),
        ...(validReplyTo !== undefined &&
        (updated.actionType === "bulk_email" ||
          updated.actionType === "bulk_reject" ||
          updated.actionType === "schedule_final_interview" ||
          updated.actionType === "crm_bulk_email")
          ? { replyTo: validReplyTo }
          : {}),
        ...(updated.actionType === "bulk_reject" && edit.reason !== undefined
          ? { reason: edit.reason }
          : {}),
      };
    }

    if (edit?.enhanceWithAi !== undefined) {
      if (updated.actionType === "create_job") {
        updated = {
          ...updated,
          job: {
            ...updated.job,
            enhanceWithAi: edit.enhanceWithAi,
          },
        };
      } else if (updated.actionType === "update_job") {
        updated = {
          ...updated,
          updates: {
            ...updated.updates,
            enhanceDescription: edit.enhanceWithAi,
          },
        };
      }
    }

    return updated;
  };

  const executeBatchRequest = async (
    authHeaders: Record<string, string>,
    payload: AgentProposal[],
    attempt = 0
  ): Promise<{
    results: ExecutedActionResult[];
    rollbackStatusUpdates: RollbackStatusEntry[];
  }> => {
    const res = await fetch("/api/admin/hiring/agent/execute", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...authHeaders,
      },
      credentials: "include",
      body: JSON.stringify({ proposals: payload }),
    });

    const raw = await res.text();
    let data: {
      error?: string;
      retryAfterSeconds?: number;
      results?: ExecutedActionResult[];
      rollbackStatusUpdates?: RollbackStatusEntry[];
    } | null = null;
    try {
      data = JSON.parse(raw) as {
        error?: string;
        retryAfterSeconds?: number;
        results?: ExecutedActionResult[];
        rollbackStatusUpdates?: RollbackStatusEntry[];
      };
    } catch {
      throw new Error(`Server returned unexpected response (${res.status}).`);
    }

    if (res.status === 429 && attempt < 2 && !cancelExecutionRef.current) {
      const waitSec = Math.min(18, Math.max(3, Number(data?.retryAfterSeconds) || 8));
      setExecutionProgress((prev) =>
        prev
          ? {
              ...prev,
              currentCandidate: `${prev.currentCandidate} (waiting ${waitSec}s for rate limit...)`,
            }
          : prev
      );
      await new Promise((resolve) => setTimeout(resolve, waitSec * 1000));
      if (!cancelExecutionRef.current) {
        return executeBatchRequest(authHeaders, payload, attempt + 1);
      }
    }

    if (!res.ok || !data?.results) {
      throw new Error(data?.error || "Execution failed.");
    }

    return {
      results: data.results,
      rollbackStatusUpdates: data.rollbackStatusUpdates || [],
    };
  };

  const handleExecuteProposals = async (
    msgId: string,
    rawProposals: AgentProposal[]
  ) => {
    const hydrated = rawProposals
      .map(buildHydratedProposal)
      .filter((p): p is AgentProposal => p !== null);

    if (hydrated.length === 0) {
      toast({
        title: "Nothing Selected",
        description: "Select at least one candidate to execute this action.",
        variant: "destructive",
      });
      return;
    }

    cancelExecutionRef.current = false;
    setExecutingMsgId(msgId);
    try {
      const authHeaders = await getAuthHeaders();
      const aggregatedResults: ExecutedActionResult[] = [];
      const aggregatedRollback: RollbackStatusEntry[] = [];

      const shouldStreamPerCandidate = (prop: AgentProposal): boolean =>
        (prop.actionType === "rerun_ai_round" ||
          prop.actionType === "bulk_email" ||
          prop.actionType === "bulk_reject" ||
          prop.actionType === "schedule_final_interview" ||
          prop.actionType === "assign_technical_assessment") &&
        prop.applicationIds.length > 0;

      const shouldStreamPerLead = (prop: AgentProposal): boolean =>
        (prop.actionType === "crm_bulk_email" ||
          prop.actionType === "crm_enrich_websites" ||
          prop.actionType === "crm_schedule_event") &&
        prop.leadIds.length > 0;

      for (const prop of hydrated) {
        if (shouldStreamPerLead(prop) && "leadIds" in prop) {
          const total = prop.leadIds.length;
          const stepDetails: string[] = [];
          const liveDetails: Array<{
            index: number;
            candidate: string;
            label: string;
            ok: boolean;
          }> = [];
          let failedCount = 0;
          let stoppedEarly = false;

          for (let i = 0; i < prop.leadIds.length; i++) {
            if (cancelExecutionRef.current) {
              stoppedEarly = true;
              break;
            }
            const lid = prop.leadIds[i];
            const leadMeta = prop.leadsPreview.find((l) => l.id === lid);
            const leadName = leadMeta?.name || `Lead ${i + 1}`;

            setExecutionProgress({
              msgId,
              title: prop.title,
              actionType: prop.actionType,
              total,
              completed: i,
              currentIndex: i + 1,
              currentCandidate: leadName,
              liveDetails: [...liveDetails],
            });

            const singleProp = {
              ...prop,
              leadIds: [lid],
              leadsPreview: leadMeta ? [leadMeta] : [],
            } as AgentProposal;

            const stepRes = await executeBatchRequest(authHeaders, [singleProp]);
            for (const r of stepRes.results) {
              if (r.status === "failed") failedCount += 1;
              if (r.details.length > 0) {
                for (const d of r.details) {
                  stepDetails.push(d);
                  const isOk = !d.includes("FAILED") && r.status !== "failed";
                  liveDetails.unshift({
                    index: i + 1,
                    candidate: leadName,
                    label: d,
                    ok: isOk,
                  });
                }
              } else {
                stepDetails.push(r.summary);
                liveDetails.unshift({
                  index: i + 1,
                  candidate: leadName,
                  label: r.summary,
                  ok: r.status !== "failed",
                });
              }
            }

            setExecutionProgress({
              msgId,
              title: prop.title,
              actionType: prop.actionType,
              total,
              completed: i + 1,
              currentIndex: Math.min(total, i + 2),
              currentCandidate:
                i + 1 < total
                  ? prop.leadsPreview[i + 1]?.name || "Next lead"
                  : "Completed",
              liveDetails: [...liveDetails],
            });
          }

          const processedCount = liveDetails.length;
          const succeeded = Math.max(0, processedCount - failedCount);
          aggregatedResults.push({
            proposalId: prop.id,
            actionType: prop.actionType,
            title: prop.title,
            status:
              stoppedEarly || failedCount > 0
                ? succeeded > 0
                  ? "partial"
                  : "failed"
                : "success",
            summary: `Processed ${succeeded}/${total} CRM lead(s)${
              stoppedEarly ? " (stopped early)" : ""
            }.`,
            details: stepDetails,
          });
        } else if (shouldStreamPerCandidate(prop) && "applicationIds" in prop) {
          const total = prop.applicationIds.length;
          const stepDetails: string[] = [];
          const liveDetails: Array<{
            index: number;
            candidate: string;
            label: string;
            ok: boolean;
          }> = [];
          let failedCount = 0;
          let stoppedEarly = false;

          for (let i = 0; i < prop.applicationIds.length; i++) {
            if (cancelExecutionRef.current) {
              stoppedEarly = true;
              break;
            }
            const candId = prop.applicationIds[i];
            const candMeta = prop.candidatesPreview.find((c) => c.id === candId);
            const candName = candMeta?.fullName || `Candidate ${i + 1}`;

            setExecutionProgress({
              msgId,
              title: prop.title,
              actionType: prop.actionType,
              round: prop.actionType === "rerun_ai_round" ? prop.round : undefined,
              total,
              completed: i,
              currentIndex: i + 1,
              currentCandidate: candName,
              liveDetails: [...liveDetails],
            });

            const singleProp = {
              ...prop,
              applicationIds: [candId],
              candidatesPreview: candMeta ? [candMeta] : [],
            } as AgentProposal;

            const stepRes = await executeBatchRequest(authHeaders, [singleProp]);
            aggregatedRollback.push(...stepRes.rollbackStatusUpdates);

            for (const r of stepRes.results) {
              if (r.status === "failed") failedCount += 1;
              if (r.details.length > 0) {
                for (const d of r.details) {
                  stepDetails.push(d);
                  const isOk = !d.includes("FAILED") && r.status !== "failed";
                  liveDetails.unshift({
                    index: i + 1,
                    candidate: candName,
                    label: d,
                    ok: isOk,
                  });
                }
              } else {
                stepDetails.push(r.summary);
                liveDetails.unshift({
                  index: i + 1,
                  candidate: candName,
                  label: r.summary,
                  ok: r.status !== "failed",
                });
              }
            }

            setExecutionProgress({
              msgId,
              title: prop.title,
              actionType: prop.actionType,
              round: prop.actionType === "rerun_ai_round" ? prop.round : undefined,
              total,
              completed: i + 1,
              currentIndex: Math.min(total, i + 2),
              currentCandidate:
                i + 1 < total
                  ? prop.candidatesPreview[i + 1]?.fullName || "Next candidate"
                  : "Completed",
              liveDetails: [...liveDetails],
            });
          }

          const processedCount = liveDetails.length;
          const succeeded = Math.max(0, processedCount - failedCount);
          const summaryVerb =
            prop.actionType === "rerun_ai_round"
              ? `Re-analyzed ${
                  prop.round === "final_interview"
                    ? "Final Interview"
                    : "Resume"
                } AI`
              : "Processed";
          aggregatedResults.push({
            proposalId: prop.id,
            actionType: prop.actionType,
            title: prop.title,
            status:
              stoppedEarly || failedCount > 0
                ? succeeded > 0
                  ? "partial"
                  : "failed"
                : "success",
            summary: `${summaryVerb}: ${succeeded}/${total} candidate(s)${
              stoppedEarly ? " (stopped early)" : ""
            }.`,
            details: stepDetails,
          });
        } else {
          setExecutionProgress({
            msgId,
            title: prop.title,
            actionType: prop.actionType,
            total: 1,
            completed: 0,
            currentIndex: 1,
            currentCandidate: prop.title,
            liveDetails: [],
          });
          const batchRes = await executeBatchRequest(authHeaders, [prop]);
          aggregatedResults.push(...batchRes.results);
          aggregatedRollback.push(...batchRes.rollbackStatusUpdates);
        }
      }

      const anyFailed = aggregatedResults.some((r) => r.status === "failed");
      const anyPartial = aggregatedResults.some((r) => r.status === "partial");

      setMessages((prev) =>
        prev.map((m) =>
          m.id === msgId
            ? {
                ...m,
                executedResults: aggregatedResults,
                rollbackStatusUpdates: aggregatedRollback,
                undone: false,
              }
            : m
        )
      );

      toast({
        title: anyFailed
          ? "Action Failed"
          : anyPartial
          ? "Partially Completed"
          : "Actions Executed",
        description: aggregatedResults.map((r) => r.summary).join(" "),
        ...(anyFailed ? { variant: "destructive" as const } : {}),
      });
      await onRefresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Execution failed.";
      toast({
        title: "Execution Error",
        description: msg,
        variant: "destructive",
      });
    } finally {
      setExecutionProgress(null);
      setExecutingMsgId(null);
    }
  };

  const handleUndo = async (
    msgId: string,
    rollback: RollbackStatusEntry[]
  ) => {
    if (rollback.length === 0) return;
    setExecutingMsgId(msgId);
    try {
      const authHeaders = await getAuthHeaders();
      const res = await fetch("/api/admin/hiring/agent/execute", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders,
        },
        credentials: "include",
        body: JSON.stringify({ rollbackStatusUpdates: rollback }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Undo failed.");

      setMessages((prev) =>
        prev.map((m) => (m.id === msgId ? { ...m, undone: true } : m))
      );
      toast({
        title: "Changes Undone",
        description: `Restored ${rollback.length} candidate status(es).`,
      });
      await onRefresh();
    } catch (err) {
      toast({
        title: "Undo Failed",
        description: err instanceof Error ? err.message : "Could not undo.",
        variant: "destructive",
      });
    } finally {
      setExecutingMsgId(null);
    }
  };

  const copyQuestions = async (msgId: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(msgId);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      toast({
        title: "Copy Failed",
        description: "Clipboard permission blocked by browser.",
        variant: "destructive",
      });
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            key="lilly-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => {
              if (!planning && !executingMsgId) {
                onOpenChange(false);
              }
            }}
            style={{
              backdropFilter:
                planning || executingMsgId ? "blur(12px)" : "blur(6px)",
              WebkitBackdropFilter:
                planning || executingMsgId ? "blur(12px)" : "blur(6px)",
            }}
            className={`fixed inset-0 z-40 transition-colors duration-300 ${
              planning || executingMsgId
                ? "bg-[#18062E]/50"
                : "bg-[#18062E]/30"
            }`}
          />
          <motion.div
            key="lilly-drawer"
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.96 }}
            transition={{ type: "spring", stiffness: 360, damping: 28 }}
            className={`fixed bottom-4 right-4 z-50 flex flex-col overflow-hidden rounded-3xl border border-[#240747]/15 bg-[#FAF7F4]/95 backdrop-blur-xl shadow-[0_24px_64px_-12px_rgba(36,7,71,0.38)] ${
              expanded
                ? "h-[88vh] w-[calc(100vw-2rem)] sm:w-[700px]"
                : "h-[min(620px,82vh)] w-[calc(100vw-2rem)] sm:w-[450px]"
            }`}
          >
          {/* Sleek Gradient Header */}
          <div className="relative flex items-center justify-between gap-2 bg-gradient-to-r from-[#240747] via-[#340E63] to-[#240747] px-4 py-3.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="relative shrink-0">
                <LillyLogo size={38} />
                <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#240747] bg-emerald-400" />
              </div>

              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2
                    className="truncate text-base font-extrabold tracking-tight"
                    style={{ color: "#FFFFFF" }}
                  >
                    Lilly
                  </h2>
                  <span className="rounded-full bg-[#F6851B]/20 px-2 py-0.5 text-[10px] font-bold tracking-wide text-[#FFB347] ring-1 ring-[#F6851B]/40">
                    RootedAI
                  </span>
                </div>
                <p
                  className="truncate text-[11px] font-medium"
                  style={{ color: "rgba(249, 239, 233, 0.72)" }}
                >
                  {workspaceScope === "leads"
                    ? `${crmCount} CRM leads`
                    : workspaceScope === "both"
                    ? `${applications.length} candidates · ${crmCount} CRM leads`
                    : `${jobs.length} roles · ${applications.length} candidates`}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <div className="hidden sm:flex items-center rounded-full bg-white/10 p-0.5 text-[10px] font-bold">
                {(["hiring", "leads", "both"] as const).map((sc) => (
                  <button
                    key={sc}
                    type="button"
                    onClick={() => setWorkspaceScope(sc)}
                    className={`rounded-full px-2 py-0.5 capitalize transition ${
                      workspaceScope === sc
                        ? "bg-[#F6851B] text-[#1E1926]"
                        : "text-white/75 hover:text-white"
                    }`}
                  >
                    {sc === "both" ? "Unified" : sc}
                  </button>
                ))}
              </div>
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setMessages([]);
                    setExcludedCandidateMap({});
                    setProposalEdits({});
                    setExpandedInspectTabs({});
                    try {
                      window.localStorage.removeItem(
                        getScopeStorageKey(workspaceScope)
                      );
                    } catch {
                      // Ignore storage restrictions
                    }
                  }}
                  className="rounded-lg px-2 py-1 text-[11px] font-semibold transition hover:bg-white/10"
                  style={{ color: "rgba(255,255,255,0.8)" }}
                >
                  Clear
                </button>
              )}
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                aria-label={expanded ? "Compact Lilly" : "Expand Lilly"}
                className="rounded-lg p-1.5 transition hover:bg-white/10"
                style={{ color: "rgba(255,255,255,0.85)" }}
              >
                {expanded ? (
                  <Minimize2 className="h-4 w-4" />
                ) : (
                  <Maximize2 className="h-4 w-4" />
                )}
              </button>
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                aria-label="Close Lilly"
                className="rounded-lg p-1.5 transition hover:bg-white/10"
                style={{ color: "#FFFFFF" }}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Chat Body */}
          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
            {messages.length === 0 && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25 }}
                className="space-y-4 pt-2"
              >
                <div className="space-y-1 px-1">
                  <p className="text-sm font-bold text-[#240747]">
                    {workspaceScope === "leads"
                      ? "Hey! What should we do in Lead CRM?"
                      : workspaceScope === "both"
                      ? "Hey! Ask across Hiring & Lead CRM."
                      : "Hey! What should we do in hiring?"}
                  </p>
                  <p className="text-xs text-[#5C5266]">
                    {workspaceScope === "leads"
                      ? "Sync replies, rank leads, enrich sites, send follow-ups, or move stages."
                      : "Filter candidates, compare profiles, rerun AI, or manage leads."}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {QUICK_COMMANDS_BY_SCOPE[workspaceScope].map((cmd, idx) => (
                    <motion.button
                      key={cmd.label}
                      type="button"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: idx * 0.04, duration: 0.2 }}
                      whileHover={{ scale: 1.03, y: -1 }}
                      whileTap={{ scale: 0.97 }}
                      onClick={() => void runPrompt(cmd.prompt)}
                      className="ai-glossy-chip rounded-full px-3 py-1.5 text-xs font-semibold"
                    >
                      <Sparkles className="h-3 w-3 text-[#F6851B]" />
                      {cmd.label}
                    </motion.button>
                  ))}
                </div>
              </motion.div>
            )}

            {messages.map((msg) => {
              if (msg.role === "user") {
                return (
                  <motion.div
                    key={msg.id}
                    initial={{ opacity: 0, y: 8, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ duration: 0.18 }}
                    className="flex justify-end"
                  >
                    <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-gradient-to-br from-[#240747] to-[#3B126E] px-3.5 py-2 text-xs font-medium leading-relaxed text-white shadow-sm">
                      {msg.content}
                    </div>
                  </motion.div>
                );
              }

              const plan = msg.plan;
              const hasExecuted = Boolean(
                msg.executedResults && msg.executedResults.length > 0
              );

              return (
                <motion.div
                  key={msg.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.22 }}
                  className="space-y-2.5"
                >
                  {/* Lilly Bubble */}
                  <div className="rounded-2xl rounded-tl-sm bg-white/80 backdrop-blur-md p-3.5 shadow-sm ring-1 ring-[#240747]/10 space-y-2">
                    <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#F6851B]">
                      <LillyLogo size={16} animated={false} variant="bare" />
                      Lilly
                    </div>
                    <p className="whitespace-pre-line text-xs font-medium leading-relaxed text-[#240747]">
                      {renderFormattedInline(msg.content)}
                    </p>

                    {plan?.metrics && plan.metrics.length > 0 && (
                      <div className="grid grid-cols-2 gap-1.5 pt-1 sm:grid-cols-3">
                        {plan.metrics.map((metric, mIdx) => (
                          <motion.div
                            key={`${metric.label}-${mIdx}`}
                            initial={{ opacity: 0, scale: 0.96 }}
                            animate={{ opacity: 1, scale: 1 }}
                            transition={{ delay: mIdx * 0.04 }}
                            className={`rounded-xl px-2.5 py-2 ${
                              METRIC_TONE_STYLE[metric.tone || "default"]
                            }`}
                          >
                            <div className="text-[9px] font-bold uppercase tracking-wider opacity-70">
                              {metric.label}
                            </div>
                            <div className="text-sm font-extrabold tabular-nums">
                              {metric.value}
                            </div>
                            {metric.subtext && (
                              <div className="truncate text-[10px] opacity-75">
                                {metric.subtext}
                              </div>
                            )}
                          </motion.div>
                        ))}
                      </div>
                    )}

                    {plan?.summaryBullets && plan.summaryBullets.length > 0 && (
                      <ul className="space-y-1 border-t border-[#240747]/10 pt-2 text-[11px] text-[#433A4D]">
                        {plan.summaryBullets.map((b, i) => (
                          <li key={i} className="flex items-start gap-1.5">
                            <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[#F6851B]" />
                            <span>{renderFormattedInline(b)}</span>
                          </li>
                        ))}
                      </ul>
                    )}

                    {plan?.uiCommand && (
                      <div className="inline-flex items-center gap-1.5 rounded-full bg-[#FAF7F4] px-2.5 py-1 text-[10px] font-semibold text-[#240747] ring-1 ring-[#240747]/10">
                        <Filter className="h-3 w-3 text-[#F6851B]" />
                        Dashboard view updated
                      </div>
                    )}

                    {plan?.warnings &&
                      plan.warnings.map((w, idx) => (
                        <div
                          key={idx}
                          className="flex items-start gap-1.5 rounded-xl bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-900 ring-1 ring-amber-200"
                        >
                          <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                          <span>{w}</span>
                        </div>
                      ))}
                  </div>

                  {/* Structured Sortable Data Tables */}
                  {plan?.tables && plan.tables.length > 0 && (
                    <div className="space-y-2">
                      {plan.tables.map((tbl, tIdx) => (
                        <AgentDataTableCard
                          key={`${msg.id}-tbl-${tIdx}`}
                          table={tbl}
                          expanded={expanded}
                          onExpand={() => setExpanded(true)}
                          onOpenCandidate={onOpenCandidate}
                          onOpenLead={onOpenLead}
                          onCopyTable={(text) => {
                            void copyQuestions(msg.id, text);
                            toast({
                              title: "Table Copied",
                              description: "Copied Markdown table to clipboard.",
                            });
                          }}
                        />
                      ))}
                    </div>
                  )}

                  {/* Compact Analytics Card */}
                  {plan?.analytics && (
                    <div className="rounded-2xl bg-white p-3.5 shadow-sm ring-1 ring-[#240747]/10 space-y-2.5">
                      <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#240747]">
                        <BarChart3 className="h-3.5 w-3.5 text-[#F6851B]" />
                        Pipeline Snapshot
                      </div>
                      <div className="grid grid-cols-4 gap-1.5 text-center">
                        <div className="rounded-xl bg-[#FAF7F4] p-2">
                          <div className="text-[9px] font-bold uppercase text-[#5C5266]">
                            Apps
                          </div>
                          <div className="text-sm font-extrabold text-[#240747]">
                            {plan.analytics.totalApplications}
                          </div>
                        </div>
                        <div className="rounded-xl bg-[#FAF7F4] p-2">
                          <div className="text-[9px] font-bold uppercase text-[#5C5266]">
                            Roles
                          </div>
                          <div className="text-sm font-extrabold text-[#240747]">
                            {plan.analytics.activeJobsCount}
                          </div>
                        </div>
                        <div className="rounded-xl bg-[#FAF7F4] p-2">
                          <div className="text-[9px] font-bold uppercase text-[#5C5266]">
                            Avg
                          </div>
                          <div className="text-sm font-extrabold text-[#240747]">
                            {plan.analytics.avgScore ?? "—"}
                          </div>
                        </div>
                        <div className="rounded-xl bg-[#FFF4EA] p-2">
                          <div className="text-[9px] font-bold uppercase text-[#5C5266]">
                            Wait &ge;70
                          </div>
                          <div className="text-sm font-extrabold text-[#F6851B]">
                            {plan.analytics.uncontactedHighScorers}
                          </div>
                        </div>
                      </div>

                      {plan.analytics.stageBreakdown.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {plan.analytics.stageBreakdown.map((s) => (
                            <span
                              key={s.stage}
                              className="rounded-full bg-[#FAF7F4] px-2 py-0.5 text-[10px] font-semibold text-[#240747] ring-1 ring-[#240747]/10"
                            >
                              {s.stage}: {s.count}
                            </span>
                          ))}
                        </div>
                      )}

                      {plan.analytics.locationBreakdown &&
                        plan.analytics.locationBreakdown.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {plan.analytics.locationBreakdown.map((loc) => (
                              <span
                                key={loc.location}
                                className="inline-flex items-center gap-1 rounded-full bg-[#FAF7F4] px-2 py-0.5 text-[10px] font-semibold text-[#240747] ring-1 ring-[#240747]/10"
                              >
                                <MapPin className="h-2.5 w-2.5 text-[#F6851B]" />
                                {loc.location}: {loc.count}
                              </span>
                            ))}
                          </div>
                        )}

                      {plan.analytics.bottlenecks.length > 0 && (
                        <div className="rounded-xl bg-amber-50/90 p-2.5 text-[11px] text-amber-900 space-y-0.5">
                          {plan.analytics.bottlenecks.map((b, i) => (
                            <div key={i}>• {b}</div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Compact Comparison Cards */}
                  {plan?.comparison && plan.comparison.length > 0 && (
                    <div className="space-y-2">
                      {plan.comparison.map((row) => (
                        <div
                          key={row.applicationId}
                          className="rounded-2xl bg-white p-3 shadow-sm ring-1 ring-[#240747]/10 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="truncate text-xs font-extrabold text-[#240747]">
                                {row.fullName}
                              </div>
                              <div className="truncate text-[10px] text-[#5C5266]">
                                {row.jobTitle}
                                {row.location ? ` · ${row.location}` : ""} ·{" "}
                                <span className="font-bold text-[#240747]">
                                  {row.aiScore ?? "N/A"}%
                                </span>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => onOpenCandidate(row.applicationId)}
                              className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#FAF7F4] px-2.5 py-1 text-[10px] font-bold text-[#240747] ring-1 ring-[#240747]/15 hover:bg-[#F6851B] hover:text-[#1E1926]"
                            >
                              <Eye className="h-3 w-3" />
                              View
                            </button>
                          </div>

                          <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                            <div className="rounded-xl bg-emerald-50/70 p-2 text-emerald-950">
                              {row.strengths.map((s, idx) => (
                                <div key={idx}>+ {s}</div>
                              ))}
                            </div>
                            <div className="rounded-xl bg-red-50/70 p-2 text-red-950">
                              {row.redFlags.map((r, idx) => (
                                <div key={idx}>- {r}</div>
                              ))}
                            </div>
                          </div>

                          <div className="text-[11px] font-semibold text-[#433A4D]">
                            {row.verdict}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Deep Candidate Inspection Cards */}
                  {plan?.deepInspect && plan.deepInspect.length > 0 && (
                    <div className="space-y-2">
                      {plan.deepInspect.map((cand) => {
                        const tabKey = `${msg.id}-${cand.applicationId}`;
                        const activeTab = expandedInspectTabs[tabKey] ?? null;
                        const toggleTab = (tab: "resume" | "transcript" | "cover") => {
                          setExpandedInspectTabs((prev) => ({
                            ...prev,
                            [tabKey]: prev[tabKey] === tab ? null : tab,
                          }));
                        };

                        return (
                          <div
                            key={cand.applicationId}
                            className="rounded-2xl bg-white p-3.5 shadow-sm ring-1 ring-[#240747]/12 space-y-2.5"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <FileText className="h-3.5 w-3.5 text-[#F6851B] shrink-0" />
                                  <span className="truncate text-xs font-extrabold text-[#240747]">
                                    {cand.fullName}
                                  </span>
                                  <span className="rounded-full bg-[#FAF7F4] px-2 py-0.5 text-[10px] font-bold text-[#240747] ring-1 ring-[#240747]/10">
                                    {cand.aiScore ?? "—"}%
                                  </span>
                                </div>
                                <div className="truncate text-[10px] text-[#5C5266]">
                                  {cand.roleTitle} · {cand.status}
                                  {cand.location ? ` · ${cand.location}` : ""}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => onOpenCandidate(cand.applicationId)}
                                className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#FAF7F4] px-2.5 py-1 text-[10px] font-bold text-[#240747] ring-1 ring-[#240747]/15 hover:bg-[#F6851B] hover:text-[#1E1926]"
                              >
                                <Eye className="h-3 w-3" />
                                Profile
                              </button>
                            </div>

                            <div className="flex flex-wrap gap-1.5">
                              {cand.resumeSignedUrl && (
                                <a
                                  href={cand.resumeSignedUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 rounded-full bg-[#240747] px-2.5 py-1 text-[10px] font-bold text-white hover:bg-[#3B126E]"
                                >
                                  <ExternalLink className="h-3 w-3" />
                                  Open Resume PDF
                                </a>
                              )}
                              {cand.portfolioUrl && (
                                <a
                                  href={cand.portfolioUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 rounded-full bg-[#FAF7F4] px-2.5 py-1 text-[10px] font-bold text-[#240747] ring-1 ring-[#240747]/15 hover:bg-[#FFF4EA]"
                                >
                                  <ExternalLink className="h-3 w-3 text-[#F6851B]" />
                                  Portfolio
                                </a>
                              )}
                              {cand.resumeText && (
                                <button
                                  type="button"
                                  onClick={() => toggleTab("resume")}
                                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold ring-1 ${
                                    activeTab === "resume"
                                      ? "bg-[#F6851B] text-[#1E1926] ring-[#F6851B]"
                                      : "bg-[#FAF7F4] text-[#240747] ring-[#240747]/12"
                                  }`}
                                >
                                  {activeTab === "resume" ? (
                                    <ChevronUp className="h-3 w-3" />
                                  ) : (
                                    <ChevronDown className="h-3 w-3" />
                                  )}
                                  Resume Text
                                </button>
                              )}
                              {cand.finalInterview?.transcript && (
                                <button
                                  type="button"
                                  onClick={() => toggleTab("transcript")}
                                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold ring-1 ${
                                    activeTab === "transcript"
                                      ? "bg-[#F6851B] text-[#1E1926] ring-[#F6851B]"
                                      : "bg-[#FAF7F4] text-[#240747] ring-[#240747]/12"
                                  }`}
                                >
                                  {activeTab === "transcript" ? (
                                    <ChevronUp className="h-3 w-3" />
                                  ) : (
                                    <ChevronDown className="h-3 w-3" />
                                  )}
                                  Interview Transcript
                                </button>
                              )}
                              {cand.coverLetter && (
                                <button
                                  type="button"
                                  onClick={() => toggleTab("cover")}
                                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold ring-1 ${
                                    activeTab === "cover"
                                      ? "bg-[#F6851B] text-[#1E1926] ring-[#F6851B]"
                                      : "bg-[#FAF7F4] text-[#240747] ring-[#240747]/12"
                                  }`}
                                >
                                  Cover Note
                                </button>
                              )}
                            </div>

                            {cand.finalInterview && (
                              <div className="rounded-xl bg-[#FAF7F4] px-2.5 py-1.5 text-[10px] text-[#433A4D]">
                                Final Interview:{" "}
                                <span className="font-bold text-[#240747]">
                                  {cand.finalInterview.status || "Pending"}
                                </span>
                                {cand.finalInterview.roleFitScore !== null &&
                                  ` · Fit ${cand.finalInterview.roleFitScore}/10`}
                                {cand.finalInterview.recommendation &&
                                  ` · ${cand.finalInterview.recommendation}`}
                              </div>
                            )}

                            {activeTab === "resume" && cand.resumeText && (
                              <pre className="max-h-52 overflow-y-auto whitespace-pre-wrap rounded-xl bg-[#1E1926] p-2.5 font-mono text-[10px] leading-relaxed text-[#F9EFE9]">
                                {cand.resumeText}
                              </pre>
                            )}
                            {activeTab === "transcript" &&
                              cand.finalInterview?.transcript && (
                                <pre className="max-h-52 overflow-y-auto whitespace-pre-wrap rounded-xl bg-[#1E1926] p-2.5 font-mono text-[10px] leading-relaxed text-[#F9EFE9]">
                                  {cand.finalInterview.transcript}
                                </pre>
                              )}
                            {activeTab === "cover" && cand.coverLetter && (
                              <div className="max-h-40 overflow-y-auto whitespace-pre-wrap rounded-xl bg-[#FAF7F4] p-2.5 text-[11px] text-[#240747]">
                                {cand.coverLetter}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Compact Interview Questions */}
                  {plan?.interviewQuestions && (
                    <div className="rounded-2xl bg-white p-3.5 shadow-sm ring-1 ring-[#240747]/10 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-xs font-extrabold text-[#240747]">
                          Questions · {plan.interviewQuestions.candidateName}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const text = plan
                              .interviewQuestions!.questions.map(
                                (q, i) =>
                                  `${i + 1}. ${q.question}\n   Why: ${q.whyAsk}\n   Look for: ${q.whatToLookFor}`
                              )
                              .join("\n\n");
                            void copyQuestions(msg.id, text);
                          }}
                          className="inline-flex items-center gap-1 rounded-full bg-[#FAF7F4] px-2.5 py-1 text-[10px] font-bold text-[#240747] ring-1 ring-[#240747]/12"
                        >
                          {copiedId === msg.id ? (
                            <Check className="h-3 w-3 text-emerald-600" />
                          ) : (
                            <Clipboard className="h-3 w-3" />
                          )}
                          {copiedId === msg.id ? "Copied" : "Copy"}
                        </button>
                      </div>
                      <div className="space-y-1.5">
                        {plan.interviewQuestions.questions.map((q, idx) => (
                          <div
                            key={idx}
                            className="rounded-xl bg-[#FAF7F4] p-2.5 text-[11px] space-y-0.5"
                          >
                            <div className="font-bold text-[#240747]">
                              {idx + 1}. {q.question}
                            </div>
                            <div className="text-[#5C5266]">{q.whyAsk}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Sleek Action Preview Card or Live Batch Re-Analysis Progress */}
                  {plan?.proposals &&
                    plan.proposals.length > 0 &&
                    !hasExecuted &&
                    (executionProgress && executionProgress.msgId === msg.id ? (
                      (() => {
                        const pct = Math.max(
                          4,
                          Math.round(
                            (executionProgress.completed /
                              Math.max(1, executionProgress.total)) *
                              100
                          )
                        );
                        const roundNoun =
                          executionProgress.actionType === "rerun_ai_round"
                            ? executionProgress.round === "final_interview"
                              ? "final interview"
                              : "resume"
                            : "record";

                        return (
                          <motion.div
                            initial={{ opacity: 0, y: 8, scale: 0.98 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#240747] via-[#340E63] to-[#240747] p-3.5 text-white shadow-lg ring-1 ring-[#F6851B]/45 space-y-2.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div className="relative flex h-8 w-8 shrink-0 items-center justify-center">
                                  <motion.div
                                    animate={{ rotate: 360 }}
                                    transition={{
                                      repeat: Infinity,
                                      duration: 2.4,
                                      ease: "linear",
                                    }}
                                    className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-[#F6851B]/70 border-t-white bg-white/10"
                                  >
                                    <LillyLogo
                                      size={18}
                                      animated={false}
                                      variant="bare"
                                    />
                                  </motion.div>
                                </div>

                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-white">
                                    <span className="tabular-nums text-[#FFB347]">
                                      {executionProgress.currentIndex}/
                                      {executionProgress.total}
                                    </span>
                                    <span>
                                      {executionProgress.actionType ===
                                      "rerun_ai_round"
                                        ? `Re-analyzing ${roundNoun}`
                                        : executionProgress.title}
                                    </span>
                                  </div>
                                  <AnimatePresence mode="wait">
                                    <motion.div
                                      key={`${executionProgress.currentIndex}-${executionProgress.currentCandidate}`}
                                      initial={{ opacity: 0, y: 4 }}
                                      animate={{ opacity: 1, y: 0 }}
                                      exit={{ opacity: 0, y: -4 }}
                                      transition={{ duration: 0.18 }}
                                      className="truncate text-[11px] font-semibold text-[#F9EFE9]"
                                    >
                                      {executionProgress.currentCandidate}
                                    </motion.div>
                                  </AnimatePresence>
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-extrabold tabular-nums">
                                  {pct}%
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    cancelExecutionRef.current = true;
                                  }}
                                  className="rounded-full bg-red-500/20 px-2.5 py-0.5 text-[10px] font-bold text-red-200 ring-1 ring-red-400/40 hover:bg-red-500/35"
                                >
                                  Stop
                                </button>
                              </div>
                            </div>

                            <div className="relative h-2 overflow-hidden rounded-full bg-white/15">
                              <motion.div
                                className="h-full rounded-full bg-gradient-to-r from-[#F6851B] via-[#FFB347] to-emerald-400"
                                initial={{ width: "4%" }}
                                animate={{ width: `${pct}%` }}
                                transition={{ duration: 0.28 }}
                              />
                            </div>

                            {executionProgress.liveDetails.length > 0 && (
                              <div className="max-h-32 overflow-y-auto space-y-1 border-t border-white/10 pt-2">
                                {executionProgress.liveDetails.map((item) => (
                                  <motion.div
                                    key={`${item.index}-${item.candidate}`}
                                    initial={{ opacity: 0, x: -6 }}
                                    animate={{ opacity: 1, x: 0 }}
                                    transition={{ duration: 0.18 }}
                                    className={`flex items-center justify-between gap-2 rounded-lg px-2 py-1 text-[10px] ${
                                      item.ok
                                        ? "bg-white/8 text-emerald-100"
                                        : "bg-red-500/15 text-red-200"
                                    }`}
                                  >
                                    <span className="truncate font-semibold">
                                      <span className="text-[#FFB347] tabular-nums">
                                        {item.index}/{executionProgress.total}
                                      </span>{" "}
                                      · Re-analyzed {roundNoun} ·{" "}
                                      {item.candidate}
                                    </span>
                                    <span className="shrink-0 opacity-90">
                                      {item.ok
                                        ? item.label.split(":").slice(1).join(":").trim()
                                        : "Failed"}
                                    </span>
                                  </motion.div>
                                ))}
                              </div>
                            )}
                          </motion.div>
                        );
                      })()
                    ) : (
                      <div className="rounded-2xl bg-white p-3.5 shadow-md ring-1 ring-[#F6851B]/40 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-[#F6851B]">
                            Confirm Action ({plan.proposals.length})
                          </span>
                        </div>

                        <div className="space-y-2.5">
                          {plan.proposals.map((prop) => {
                            const excludedSet =
                              excludedCandidateMap[prop.id] ??
                              new Set<string>();
                            const editState = proposalEdits[prop.id] ?? {};

                            return (
                              <div
                                key={prop.id}
                                className="rounded-xl bg-[#FAF7F4] p-2.5 space-y-2"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <div className="text-xs font-extrabold text-[#240747]">
                                    {prop.title}
                                  </div>
                                  <span
                                    className={`rounded-full px-2 py-0.5 text-[9px] font-bold uppercase ${
                                      RISK_STYLE[prop.riskLevel] ||
                                      RISK_STYLE.medium
                                    }`}
                                  >
                                    {prop.riskLevel}
                                  </span>
                                </div>

                                {"candidatesPreview" in prop &&
                                  prop.candidatesPreview.length > 0 && (
                                    <div className="max-h-32 overflow-y-auto space-y-1">
                                      {prop.candidatesPreview.map((cand) => {
                                        const included = !excludedSet.has(
                                          cand.id
                                        );
                                        return (
                                          <label
                                            key={cand.id}
                                            className="flex cursor-pointer items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-1 text-[11px]"
                                          >
                                            <span className="flex items-center gap-1.5 font-semibold text-[#240747] truncate">
                                              <input
                                                type="checkbox"
                                                checked={included}
                                                onChange={() =>
                                                  toggleCandidateInProposal(
                                                    prop.id,
                                                    cand.id
                                                  )
                                                }
                                                className="h-3.5 w-3.5 accent-[#240747]"
                                              />
                                              <span className="truncate">
                                                {cand.fullName}
                                              </span>
                                              {cand.location && (
                                                <span className="text-[10px] font-normal text-[#5C5266]">
                                                  · {cand.location}
                                                </span>
                                              )}
                                            </span>
                                            <span className="shrink-0 text-[10px] text-[#5C5266]">
                                              {cand.aiScore ?? "—"}
                                            </span>
                                          </label>
                                        );
                                      })}
                                    </div>
                                  )}

                                {"leadsPreview" in prop &&
                                  prop.leadsPreview.length > 0 && (
                                    <div className="max-h-32 overflow-y-auto space-y-1">
                                      {prop.leadsPreview.map((lead) => {
                                        const included = !excludedSet.has(
                                          lead.id
                                        );
                                        return (
                                          <label
                                            key={lead.id}
                                            className="flex cursor-pointer items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-1 text-[11px]"
                                          >
                                            <span className="flex items-center gap-1.5 font-semibold text-[#240747] truncate">
                                              <input
                                                type="checkbox"
                                                checked={included}
                                                onChange={() =>
                                                  toggleCandidateInProposal(
                                                    prop.id,
                                                    lead.id
                                                  )
                                                }
                                                className="h-3.5 w-3.5 accent-[#240747]"
                                              />
                                              <span className="truncate">
                                                {lead.name}
                                              </span>
                                              {lead.company && (
                                                <span className="text-[10px] font-normal text-[#5C5266]">
                                                  · {lead.company}
                                                </span>
                                              )}
                                            </span>
                                            <span className="shrink-0 text-[10px] text-[#5C5266]">
                                              {lead.crmStage}
                                            </span>
                                          </label>
                                        );
                                      })}
                                    </div>
                                  )}

                                {(prop.actionType === "bulk_email" ||
                                  prop.actionType === "bulk_reject" ||
                                  prop.actionType ===
                                    "schedule_final_interview" ||
                                  prop.actionType ===
                                    "assign_technical_assessment" ||
                                  prop.actionType === "crm_bulk_email") && (
                                  <div className="space-y-1.5">
                                    <div className="flex flex-wrap items-center justify-between gap-1">
                                      <div className="inline-flex items-center gap-1 text-[10px] font-bold text-[#5C5266]">
                                        <Mail className="h-3 w-3 text-[#F6851B]" />
                                        Email Preview
                                      </div>
                                      <span className="rounded-full bg-[#240747]/8 px-2 py-0.5 text-[9px] font-semibold text-[#5C5266]">
                                        Auto-BCC: {AUTO_BCC_NOTE}
                                      </span>
                                    </div>
                                    {"candidatesPreview" in prop &&
                                      prop.candidatesPreview.length > 0 && (
                                        <div className="flex flex-wrap gap-1">
                                          {prop.candidatesPreview
                                            .filter((c) => !excludedSet.has(c.id))
                                            .slice(0, 6)
                                            .map((c) => (
                                              <span
                                                key={c.id}
                                                className="rounded-full bg-white px-2 py-0.5 text-[10px] font-medium text-[#240747] ring-1 ring-[#240747]/12"
                                              >
                                                To: {c.email}
                                              </span>
                                            ))}
                                        </div>
                                      )}
                                    {"leadsPreview" in prop &&
                                      prop.leadsPreview.length > 0 && (
                                        <div className="flex flex-wrap gap-1">
                                          {prop.leadsPreview
                                            .filter((l) => !excludedSet.has(l.id))
                                            .slice(0, 6)
                                            .map((l) => (
                                              <span
                                                key={l.id}
                                                className="rounded-full bg-white px-2 py-0.5 text-[10px] font-medium text-[#240747] ring-1 ring-[#240747]/12"
                                              >
                                                To: {l.email}
                                              </span>
                                            ))}
                                        </div>
                                      )}
                                    {(prop.actionType === "bulk_email" ||
                                      prop.actionType === "bulk_reject" ||
                                      prop.actionType ===
                                        "schedule_final_interview" ||
                                      prop.actionType === "crm_bulk_email") && (
                                      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                                        <input
                                          type="text"
                                          aria-label="CC email addresses"
                                          placeholder="CC (comma-separated)"
                                          value={
                                            editState.ccText ??
                                            (prop.cc || []).join(", ")
                                          }
                                          onChange={(e) =>
                                            setProposalEdits((prev) => ({
                                              ...prev,
                                              [prop.id]: {
                                                ...prev[prop.id],
                                                ccText: e.target.value,
                                              },
                                            }))
                                          }
                                          className="w-full rounded-lg bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#240747] ring-1 ring-[#240747]/12 placeholder:text-[#5C5266]/60 focus:outline-none focus:ring-[#F6851B]"
                                        />
                                        <input
                                          type="email"
                                          aria-label="Reply-To email address"
                                          placeholder="Reply-To (optional)"
                                          value={
                                            editState.replyTo ??
                                            (prop.replyTo || "")
                                          }
                                          onChange={(e) =>
                                            setProposalEdits((prev) => ({
                                              ...prev,
                                              [prop.id]: {
                                                ...prev[prop.id],
                                                replyTo: e.target.value,
                                              },
                                            }))
                                          }
                                          className="w-full rounded-lg bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#240747] ring-1 ring-[#240747]/12 placeholder:text-[#5C5266]/60 focus:outline-none focus:ring-[#F6851B]"
                                        />
                                      </div>
                                    )}
                                    <input
                                      type="text"
                                      aria-label="Email subject template"
                                      value={
                                        editState.subjectTemplate ??
                                        prop.subjectTemplate
                                      }
                                      onChange={(e) =>
                                        setProposalEdits((prev) => ({
                                          ...prev,
                                          [prop.id]: {
                                            ...prev[prop.id],
                                            subjectTemplate: e.target.value,
                                          },
                                        }))
                                      }
                                      className="w-full rounded-lg bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#240747] ring-1 ring-[#240747]/12 focus:outline-none focus:ring-[#F6851B]"
                                    />
                                    <textarea
                                      rows={3}
                                      aria-label="Email body template"
                                      value={
                                        editState.bodyTemplate ??
                                        prop.bodyTemplate
                                      }
                                      onChange={(e) =>
                                        setProposalEdits((prev) => ({
                                          ...prev,
                                          [prop.id]: {
                                            ...prev[prop.id],
                                            bodyTemplate: e.target.value,
                                          },
                                        }))
                                      }
                                      className="w-full rounded-lg bg-white p-2 text-[11px] text-[#240747] ring-1 ring-[#240747]/12 focus:outline-none focus:ring-[#F6851B]"
                                    />
                                  </div>
                                )}

                                {prop.actionType === "rerun_ai_round" && (
                                  <div className="flex items-center justify-between gap-2 rounded-lg bg-white p-2 text-[11px]">
                                    <div className="inline-flex items-center gap-1.5 font-bold text-[#240747]">
                                      <RefreshCw className="h-3.5 w-3.5 text-[#F6851B]" />
                                      Target Round:{" "}
                                      <span className="rounded-full bg-[#FFF4EA] px-2 py-0.5 text-[10px] text-[#B85700]">
                                        {prop.round === "final_interview"
                                          ? "Final Interview AI"
                                          : "Resume Screening AI"}
                                      </span>
                                    </div>
                                    <span className="text-[10px] text-[#5C5266]">
                                      Updates score &amp; feedback cleanly
                                    </span>
                                  </div>
                                )}

                                {prop.actionType === "create_job" && (
                                  <div className="rounded-lg bg-white p-2.5 text-[11px] space-y-1.5">
                                    <div className="inline-flex items-center gap-1 font-bold text-[#240747]">
                                      <Briefcase className="h-3 w-3 text-[#F6851B]" />
                                      {prop.job.title} · {prop.job.type} ·{" "}
                                      {prop.job.location}
                                    </div>
                                    {prop.job.requirements.length > 0 && (
                                      <div className="flex flex-wrap gap-1">
                                        {prop.job.requirements
                                          .slice(0, 6)
                                          .map((req, idx) => (
                                            <span
                                              key={idx}
                                              className="rounded-full bg-[#FAF7F4] px-2 py-0.5 text-[10px] text-[#433A4D]"
                                            >
                                              {req}
                                            </span>
                                          ))}
                                      </div>
                                    )}
                                    {prop.job.technicalProblemStatement && (
                                      <div className="rounded-md bg-[#FAF7F4] px-2 py-1 text-[10px] text-[#5C5266]">
                                        Challenge:{" "}
                                        {prop.job.technicalProblemStatement.slice(
                                          0,
                                          120
                                        )}
                                        {prop.job.technicalProblemStatement
                                          .length > 120
                                          ? "..."
                                          : ""}
                                      </div>
                                    )}
                                    <label className="flex cursor-pointer items-center gap-1.5 pt-0.5 text-[10px] font-semibold text-[#240747]">
                                      <input
                                        type="checkbox"
                                        checked={
                                          editState.enhanceWithAi ??
                                          prop.job.enhanceWithAi ??
                                          true
                                        }
                                        onChange={(e) =>
                                          setProposalEdits((prev) => ({
                                            ...prev,
                                            [prop.id]: {
                                              ...prev[prop.id],
                                              enhanceWithAi: e.target.checked,
                                            },
                                          }))
                                        }
                                        className="h-3 w-3 accent-[#F6851B]"
                                      />
                                      <Wand2 className="h-3 w-3 text-[#F6851B]" />
                                      Polish description &amp; requirements with AI
                                    </label>
                                  </div>
                                )}

                                {prop.actionType === "update_job" && (
                                  <div className="rounded-lg bg-white p-2.5 text-[11px] space-y-1.5">
                                    <div className="inline-flex items-center gap-1 font-bold text-[#240747]">
                                      <Briefcase className="h-3 w-3 text-[#F6851B]" />
                                      Update Role: {prop.jobTitle || prop.jobId}
                                    </div>
                                    <label className="flex cursor-pointer items-center gap-1.5 text-[10px] font-semibold text-[#240747]">
                                      <input
                                        type="checkbox"
                                        checked={
                                          editState.enhanceWithAi ??
                                          prop.updates.enhanceDescription ??
                                          false
                                        }
                                        onChange={(e) =>
                                          setProposalEdits((prev) => ({
                                            ...prev,
                                            [prop.id]: {
                                              ...prev[prop.id],
                                              enhanceWithAi: e.target.checked,
                                            },
                                          }))
                                        }
                                        className="h-3 w-3 accent-[#F6851B]"
                                      />
                                      <Wand2 className="h-3 w-3 text-[#F6851B]" />
                                      Polish updated JD &amp; requirements with AI
                                    </label>
                                  </div>
                                )}

                                {prop.actionType === "delete_applications" && (
                                  <div className="flex items-center gap-1.5 rounded-lg bg-red-50 px-2.5 py-1.5 text-[11px] font-semibold text-red-800">
                                    <Trash2 className="h-3.5 w-3.5 shrink-0" />
                                    Permanent deletion cannot be undone.
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>

                        <div className="flex justify-end">
                          <motion.button
                            type="button"
                            whileHover={{ scale: 1.02 }}
                            whileTap={{ scale: 0.98 }}
                            disabled={executingMsgId === msg.id}
                            onClick={() =>
                              void handleExecuteProposals(
                                msg.id,
                                plan.proposals
                              )
                            }
                            className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#F6851B] to-[#FF9F43] px-4 py-2 text-xs font-extrabold text-[#1E1926] shadow-md shadow-[#F6851B]/25 disabled:opacity-60"
                          >
                            {executingMsgId === msg.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <UserCheck className="h-3.5 w-3.5" />
                            )}
                            Approve &amp; Execute
                          </motion.button>
                        </div>
                      </div>
                    ))}

                  {/* Execution Result */}
                  {hasExecuted &&
                    msg.executedResults &&
                    (() => {
                      const hasFailed = msg.executedResults.some(
                        (r) => r.status === "failed"
                      );
                      const hasPartial = msg.executedResults.some(
                        (r) => r.status === "partial"
                      );
                      const boxTone = hasFailed
                        ? "bg-red-50 ring-red-200"
                        : hasPartial
                        ? "bg-amber-50 ring-amber-200"
                        : "bg-emerald-50 ring-emerald-200";
                      const headerTone = hasFailed
                        ? "text-red-800"
                        : hasPartial
                        ? "text-amber-800"
                        : "text-emerald-800";

                      return (
                        <div
                          className={`rounded-2xl p-3 ring-1 space-y-1.5 ${boxTone}`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div
                              className={`inline-flex items-center gap-1.5 text-[11px] font-bold uppercase ${headerTone}`}
                            >
                              {hasFailed || hasPartial ? (
                                <AlertTriangle className="h-3.5 w-3.5" />
                              ) : (
                                <CheckCircle2 className="h-3.5 w-3.5" />
                              )}
                              {hasFailed
                                ? "Failed"
                                : hasPartial
                                ? "Partial"
                                : "Done"}
                            </div>
                            {(hasFailed || hasPartial) &&
                              plan?.proposals &&
                              plan.proposals.length > 0 && (
                                <button
                                  type="button"
                                  disabled={executingMsgId === msg.id}
                                  onClick={() =>
                                    void handleExecuteProposals(
                                      msg.id,
                                      plan.proposals
                                    )
                                  }
                                  className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[10px] font-bold text-[#240747] ring-1 ring-[#240747]/15 hover:bg-[#FAF7F4]"
                                >
                                  <RotateCcw className="h-2.5 w-2.5" />
                                  Retry
                                </button>
                              )}
                            {msg.rollbackStatusUpdates &&
                              msg.rollbackStatusUpdates.length > 0 &&
                              !msg.undone && (
                                <button
                                  type="button"
                                  disabled={executingMsgId === msg.id}
                                  onClick={() =>
                                    void handleUndo(
                                      msg.id,
                                      msg.rollbackStatusUpdates!
                                    )
                                  }
                                  className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[10px] font-bold text-[#240747] ring-1 ring-[#240747]/15"
                                >
                                  <RotateCcw className="h-2.5 w-2.5" />
                                  Undo
                                </button>
                              )}
                            {msg.undone && (
                              <span className="text-[10px] font-bold text-emerald-700">
                                Reverted
                              </span>
                            )}
                          </div>
                          {msg.executedResults.map((res) => (
                            <div
                              key={res.proposalId}
                              className="rounded-xl bg-white/90 p-2 text-[11px]"
                            >
                              <div className="font-bold text-[#240747]">
                                {res.summary}
                              </div>
                              {res.details.length >= 2 ? (
                                <ExecutionOutcomeTable details={res.details} />
                              ) : (
                                res.details.length > 0 && (
                                  <div className="mt-0.5 space-y-0.5 text-[10px] text-[#5C5266]">
                                    {res.details.map((d, idx) => (
                                      <div
                                        key={idx}
                                        className={
                                          d.includes("FAILED")
                                            ? "font-semibold text-red-700"
                                            : undefined
                                        }
                                      >
                                        • {d}
                                      </div>
                                    ))}
                                  </div>
                                )
                              )}
                            </div>
                          ))}
                        </div>
                      );
                    })()}
                </motion.div>
              );
            })}

            {planning && (
              <LillyPlanningBubble prompt={activePlanningPrompt} />
            )}

            <div ref={bottomRef} />
          </div>

          {/* Sleek Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runPrompt();
            }}
            className="border-t border-[#240747]/10 bg-white/90 p-3"
          >
            <div className="flex items-center gap-2 rounded-2xl bg-[#FAF7F4] px-3 py-1.5 ring-1 ring-[#240747]/12 focus-within:ring-2 focus-within:ring-[#F6851B]/60">
              <textarea
                rows={1}
                value={promptInput}
                onChange={(e) => setPromptInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void runPrompt();
                  }
                }}
                placeholder="Ask Lilly anything... (⌘K)"
                className="max-h-24 flex-1 resize-none bg-transparent py-1.5 text-xs font-medium text-[#240747] placeholder:text-[#5C5266]/70 focus:outline-none"
              />
              <motion.button
                type="submit"
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.94 }}
                disabled={planning || !promptInput.trim()}
                aria-label="Send command to Lilly"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#F6851B] to-[#FF9F43] text-[#1E1926] shadow-sm disabled:opacity-40"
              >
                {planning ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
              </motion.button>
            </div>
          </form>
        </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

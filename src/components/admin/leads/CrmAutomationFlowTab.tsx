"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Calendar,
  CheckCircle2,
  Clock,
  Database,
  ExternalLink,
  Filter,
  Globe,
  Inbox,
  Loader2,
  Mail,
  Play,
  Plus,
  RefreshCw,
  Save,
  Search,
  Send,
  Settings2,
  Sparkles,
  Trash2,
  Workflow,
  X,
  XCircle,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import {
  CRM_STAGES,
  LEAD_TYPES,
} from "@/lib/leads/crm";
import type { EnrichedProspect } from "@/lib/leads/pipeline";
import {
  DEFAULT_SOUTH_INDIA_INSPECT_FLOW,
  FLOW_FUNCTION_CATALOG,
  parseFlowSchedule,
  serializeFlowSchedule,
  TARGET_CITIES,
  TARGET_INSPECTION_NICHES,
  WEEKDAY_OPTIONS,
  type DiscoveredCompanyCandidate,
  type FlowFunctionKey,
  type FlowFunctionMeta,
  type FlowNode,
  type FlowProgressEvent,
  type FlowRunSummaryMetrics,
  type FlowScheduleConfig,
  type FlowStepLog,
  type LeadAutomationFlowInput,
  type LeadAutomationFlowRow,
  type LeadAutomationRunRow,
} from "@/lib/leads/flows/types";

interface CrmAutomationFlowTabProps {
  prospects: EnrichedProspect[];
  buildAuthHeaders: () => Record<string, string>;
  onRefreshPipeline: () => Promise<void>;
  onSelectLead: (lead: EnrichedProspect) => void;
}

const FUNCTION_ICON_MAP: Record<
  FlowFunctionKey,
  React.ComponentType<{ className?: string }>
> = {
  discover_leads: Search,
  extract_contacts: Globe,
  deduplicate_and_store: Database,
  score_icp: Filter,
  draft_inspection_email: Sparkles,
  outreach_send_or_gate: Send,
  sync_replies_and_crm: Inbox,
};

const CATEGORY_BADGE_MAP: Record<FlowFunctionMeta["category"], string> = {
  Discovery: "bg-amber-100 text-amber-950 border-amber-400",
  Enrichment: "bg-sky-100 text-sky-900 border-sky-400",
  Storage: "bg-indigo-100 text-indigo-900 border-indigo-400",
  Qualification: "bg-purple-100 text-purple-900 border-purple-400",
  Outreach: "bg-emerald-100 text-emerald-900 border-emerald-500",
  "CRM Sync": "bg-stone-200 text-stone-800 border-stone-400",
};

function summarizeNodeConfig(node: FlowNode): string {
  const c = node.config || {};
  switch (node.functionKey) {
    case "discover_leads": {
      const cities = Array.isArray(c.cities) ? c.cities : TARGET_CITIES;
      const niches = Array.isArray(c.niches) ? c.niches : TARGET_INSPECTION_NICHES;
      const maxRes = typeof c.maxResults === "number" ? c.maxResults : 12;
      return `${cities.length} cities · ${niches.length} niches · max ${maxRes} companies`;
    }
    case "extract_contacts": {
      const mx = c.requireMxVerification !== false ? "MX check ON" : "MX optional";
      return `Home + Contact/About crawl · ${mx}`;
    }
    case "deduplicate_and_store": {
      const lt = typeof c.leadType === "string" ? c.leadType : "outbound";
      const st = typeof c.crmStage === "string" ? c.crmStage : "new_lead";
      return `Store as ${lt} -> ${st}`;
    }
    case "score_icp": {
      const min = typeof c.minIcpScore === "number" ? c.minIcpScore : 55;
      return `Min ICP score >= ${min}/100`;
    }
    case "draft_inspection_email":
      return "Tailored Rooted Inspect pitch per niche";
    case "outreach_send_or_gate": {
      const mode = c.mode === "auto_send" ? "Auto-Send" : "Approval Gate";
      const cap = typeof c.maxEmailsPerRun === "number" ? c.maxEmailsPerRun : 8;
      return `${mode} · up to ${cap} companies/run`;
    }
    case "sync_replies_and_crm": {
      const days = typeof c.daysBack === "number" ? c.daysBack : 14;
      return `Poll IMAP replies (${days}d lookback)`;
    }
  }
}

export function CrmAutomationFlowTab({
  prospects,
  buildAuthHeaders,
  onRefreshPipeline,
  onSelectLead,
}: CrmAutomationFlowTabProps) {
  const { toast } = useToast();

  const [loading, setLoading] = useState(true);
  const [setupRequired, setSetupRequired] = useState(false);
  const [migrationFile, setMigrationFile] = useState<string>(
    "supabase/migrations/20261225000000_create_lead_automation_flows.sql"
  );

  const [flows, setFlows] = useState<LeadAutomationFlowRow[]>([]);
  const [runs, setRuns] = useState<LeadAutomationRunRow[]>([]);
  const [selectedFlowId, setSelectedFlowId] = useState<string | null>(null);
  const [draftFlow, setDraftFlow] = useState<LeadAutomationFlowInput>(
    DEFAULT_SOUTH_INDIA_INSPECT_FLOW
  );
  const [selectedNodeId, setSelectedNodeId] = useState<string>(
    DEFAULT_SOUTH_INDIA_INSPECT_FLOW.nodes_json[0]?.id || ""
  );
  const [rightPanelTab, setRightPanelTab] = useState<"config" | "runs">(
    "config"
  );

  const [saving, setSaving] = useState(false);
  const [runningMode, setRunningMode] = useState<"idle" | "dry" | "live">("idle");
  const [latestRun, setLatestRun] = useState<LeadAutomationRunRow | null>(null);
  const [liveStepStates, setLiveStepStates] = useState<Record<string, FlowStepLog>>({});
  const [activeRunningNodeId, setActiveRunningNodeId] = useState<string | null>(null);
  const [omitDateInput, setOmitDateInput] = useState<string>("");

  const loadFlows = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/leads/flows", {
        headers: buildAuthHeaders(),
        cache: "no-store",
      });
      const data = (await res.json()) as {
        error?: string;
        setupRequired?: boolean;
        migrationFile?: string;
        flows?: LeadAutomationFlowRow[];
        runs?: LeadAutomationRunRow[];
      };
      if (!res.ok) {
        throw new Error(data.error || "Failed to load automation flows");
      }

      setSetupRequired(Boolean(data.setupRequired));
      if (data.migrationFile) setMigrationFile(data.migrationFile);

      const loadedFlows = data.flows || [];
      const loadedRuns = data.runs || [];
      setFlows(loadedFlows);
      setRuns(loadedRuns);

      if (loadedFlows.length > 0) {
        const target =
          loadedFlows.find((f) => f.id === selectedFlowId) || loadedFlows[0];
        setSelectedFlowId(target.id);
        setDraftFlow({
          name: target.name,
          description: target.description || "",
          is_active: target.is_active,
          trigger_type: target.trigger_type,
          schedule_cron: target.schedule_cron || "0 10 * * 1-5",
          daily_send_limit: target.daily_send_limit,
          nodes_json: target.nodes_json,
        });
        if (
          target.nodes_json.length > 0 &&
          !target.nodes_json.some((n) => n.id === selectedNodeId)
        ) {
          setSelectedNodeId(target.nodes_json[0].id);
        }
      } else {
        setSelectedFlowId(null);
        setDraftFlow(DEFAULT_SOUTH_INDIA_INSPECT_FLOW);
        setSelectedNodeId(DEFAULT_SOUTH_INDIA_INSPECT_FLOW.nodes_json[0].id);
      }

      if (loadedRuns.length > 0) {
        setLatestRun(loadedRuns[0]);
      }
    } catch (err) {
      toast({
        title: "Flow Load Failed",
        description: err instanceof Error ? err.message : "Could not load flows",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  }, [buildAuthHeaders, selectedFlowId, selectedNodeId, toast]);

  useEffect(() => {
    void loadFlows();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectedNode = useMemo(
    () => draftFlow.nodes_json.find((n) => n.id === selectedNodeId) || null,
    [draftFlow.nodes_json, selectedNodeId]
  );

  const flowRuns = useMemo(() => {
    if (!selectedFlowId) return runs;
    const filtered = runs.filter((r) => r.flow_id === selectedFlowId);
    return filtered.length > 0 ? filtered : runs;
  }, [runs, selectedFlowId]);

  const scheduleConfig = useMemo(
    () => parseFlowSchedule(draftFlow.schedule_cron),
    [draftFlow.schedule_cron]
  );

  const updateScheduleConfig = (patch: Partial<FlowScheduleConfig>) => {
    const next: FlowScheduleConfig = {
      ...scheduleConfig,
      ...patch,
    };
    setDraftFlow((prev) => ({
      ...prev,
      schedule_cron: serializeFlowSchedule(next),
    }));
  };

  const handleSelectFlow = (flowId: string) => {
    if (flowId === "__new__") {
      setSelectedFlowId(null);
      const template: LeadAutomationFlowInput = {
        ...DEFAULT_SOUTH_INDIA_INSPECT_FLOW,
        name: `Outbound Flow (${new Date().toLocaleDateString("en-IN")})`,
        is_active: false,
      };
      setDraftFlow(template);
      setSelectedNodeId(template.nodes_json[0]?.id || "");
      return;
    }
    const found = flows.find((f) => f.id === flowId);
    if (!found) return;
    setSelectedFlowId(found.id);
    setDraftFlow({
      name: found.name,
      description: found.description || "",
      is_active: found.is_active,
      trigger_type: found.trigger_type,
      schedule_cron: found.schedule_cron || "0 10 * * 1-5",
      daily_send_limit: found.daily_send_limit,
      nodes_json: found.nodes_json,
    });
    setSelectedNodeId(found.nodes_json[0]?.id || "");
  };

  const handleAddFunctionNode = (meta: FlowFunctionMeta) => {
    const newNode: FlowNode = {
      id: `step-${meta.key}-${Date.now().toString(36)}`,
      functionKey: meta.key,
      label: `${draftFlow.nodes_json.length + 1}. ${meta.title}`,
      enabled: true,
      config: { ...meta.defaultConfig },
    };
    setDraftFlow((prev) => ({
      ...prev,
      nodes_json: [...prev.nodes_json, newNode],
    }));
    setSelectedNodeId(newNode.id);
    setRightPanelTab("config");
  };

  const handleMoveNode = (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= draftFlow.nodes_json.length) return;
    setDraftFlow((prev) => {
      const next = [...prev.nodes_json];
      const [item] = next.splice(index, 1);
      next.splice(targetIdx, 0, item);
      return { ...prev, nodes_json: next };
    });
  };

  const handleRemoveNode = (nodeId: string) => {
    if (draftFlow.nodes_json.length <= 1) {
      toast({
        title: "Minimum 1 Step Required",
        description: "Keep at least one function step in the pipeline.",
        variant: "destructive",
      });
      return;
    }
    setDraftFlow((prev) => {
      const next = prev.nodes_json.filter((n) => n.id !== nodeId);
      if (selectedNodeId === nodeId) {
        setSelectedNodeId(next[0]?.id || "");
      }
      return { ...prev, nodes_json: next };
    });
  };

  const handleUpdateSelectedNode = (patch: Partial<FlowNode>) => {
    if (!selectedNode) return;
    setDraftFlow((prev) => ({
      ...prev,
      nodes_json: prev.nodes_json.map((n) =>
        n.id === selectedNode.id ? { ...n, ...patch } : n
      ),
    }));
  };

  const handleUpdateSelectedNodeConfig = (key: string, value: unknown) => {
    if (!selectedNode) return;
    handleUpdateSelectedNode({
      config: {
        ...selectedNode.config,
        [key]: value,
      },
    });
  };

  const handleSaveFlow = async (): Promise<LeadAutomationFlowRow | null> => {
    if (setupRequired) {
      toast({
        title: "Database Migration Required",
        description: `Apply ${migrationFile} in Supabase before saving flows.`,
        variant: "destructive",
      });
      return null;
    }
    setSaving(true);
    try {
      const url = selectedFlowId
        ? `/api/leads/flows/${selectedFlowId}`
        : "/api/leads/flows";
      const method = selectedFlowId ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: buildAuthHeaders(),
        body: JSON.stringify(draftFlow),
      });
      const data = (await res.json()) as {
        error?: string;
        flow?: LeadAutomationFlowRow;
      };
      if (!res.ok || !data.flow) {
        throw new Error(data.error || "Failed to save flow");
      }
      const saved = data.flow;
      setSelectedFlowId(saved.id);
      setFlows((curr) => {
        const exists = curr.some((f) => f.id === saved.id);
        return exists
          ? curr.map((f) => (f.id === saved.id ? saved : f))
          : [saved, ...curr];
      });
      toast({
        title: "Automation Flow Saved",
        description: `"${saved.name}" persisted with ${saved.nodes_json.length} steps.`,
      });
      return saved;
    } catch (err) {
      toast({
        title: "Save Failed",
        description: err instanceof Error ? err.message : "Could not save flow",
        variant: "destructive",
      });
      return null;
    } finally {
      setSaving(false);
    }
  };

  const handleRunFlow = async (dryRun: boolean) => {
    if (setupRequired) {
      toast({
        title: "Database Migration Required",
        description: `Apply ${migrationFile} in Supabase first.`,
        variant: "destructive",
      });
      return;
    }

    setRunningMode(dryRun ? "dry" : "live");
    setLiveStepStates({});
    setActiveRunningNodeId(null);
    try {
      const saved = await handleSaveFlow();
      const targetId = saved?.id || selectedFlowId;
      if (!targetId) {
        throw new Error("Save the flow before executing.");
      }

      const res = await fetch(`/api/leads/flows/${targetId}/run`, {
        method: "POST",
        headers: buildAuthHeaders(),
        body: JSON.stringify({ dryRun, stream: true }),
      });

      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errData.error || "Flow execution failed");
      }

      const contentType = res.headers.get("content-type") || "";
      let completedRun: LeadAutomationRunRow | null = null;

      if (contentType.includes("application/x-ndjson") && res.body) {
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        const handleEvent = (ev: FlowProgressEvent) => {
          if (ev.type === "step_started") {
            setActiveRunningNodeId(ev.nodeId);
            setLiveStepStates((prev) => ({
              ...prev,
              [ev.nodeId]: {
                nodeId: ev.nodeId,
                functionKey:
                  draftFlow.nodes_json.find((n) => n.id === ev.nodeId)
                    ?.functionKey || "discover_leads",
                label: ev.label,
                status: "running",
                durationMs: 0,
                inputCount: 0,
                outputCount: 0,
                summary: "Running step...",
              },
            }));
          } else if (ev.type === "step_finished") {
            setActiveRunningNodeId((curr) =>
              curr === ev.stepLog.nodeId ? null : curr
            );
            setLiveStepStates((prev) => ({
              ...prev,
              [ev.stepLog.nodeId]: ev.stepLog,
            }));
          } else if (ev.type === "run_finished") {
            completedRun = ev.run;
          } else if (ev.type === "run_error") {
            throw new Error(ev.message);
          }
        };

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() || "";
          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed) continue;
            const parsed = JSON.parse(trimmed) as FlowProgressEvent;
            handleEvent(parsed);
          }
        }
        if (buffer.trim()) {
          const parsed = JSON.parse(buffer.trim()) as FlowProgressEvent;
          handleEvent(parsed);
        }
      } else {
        const data = (await res.json()) as {
          error?: string;
          run?: LeadAutomationRunRow;
        };
        if (!data.run) {
          throw new Error(data.error || "Flow execution failed");
        }
        completedRun = data.run;
      }

      if (!completedRun) {
        throw new Error("Run stream closed without final run summary.");
      }

      const finalRun: LeadAutomationRunRow = completedRun;
      setLatestRun(finalRun);
      setRuns((curr) => [finalRun, ...curr.filter((r) => r.id !== finalRun.id)]);
      setRightPanelTab("runs");

      const metrics = finalRun.summary_metrics_json;
      toast({
        title: dryRun ? "Dry Run Complete" : "Automation Flow Executed",
        description: `Discovered ${metrics.discoveredCount || 0} · Stored ${
          metrics.storedLeadCount || 0
        } · Sent ${metrics.sentCount || 0} · Queued ${
          metrics.digestQueuedCount || 0
        }`,
      });

      if (!dryRun) {
        await onRefreshPipeline();
      }
    } catch (err) {
      toast({
        title: "Flow Execution Failed",
        description: err instanceof Error ? err.message : "Execution error",
        variant: "destructive",
      });
    } finally {
      setActiveRunningNodeId(null);
      setRunningMode("idle");
    }
  };

  if (loading) {
    return (
      <div className="rounded-2xl border-2 border-[#240747] bg-[#FFFFFF] p-8 shadow-[5px_5px_0_#240747] flex items-center justify-center gap-3">
        <Loader2 className="h-5 w-5 animate-spin text-[#F6851B]" />
        <span className="font-display text-sm font-black uppercase tracking-wider text-[#240747]">
          Loading Automation Flow Studio...
        </span>
      </div>
    );
  }

  const activeRun = latestRun || flowRuns[0] || null;

  return (
    <div className="space-y-6">
      {setupRequired && (
        <div className="rounded-2xl border-2 border-[#240747] bg-amber-50 p-5 shadow-[4px_4px_0_#240747]">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <AlertTriangle className="h-5 w-5 shrink-0 text-amber-700 mt-0.5" />
              <div>
                <h3 className="font-display text-sm font-black uppercase text-[#240747]">
                  Supabase Migration Needed for Flow Persistence
                </h3>
                <p className="mt-1 text-xs text-[#433A4D]">
                  Apply <code>{migrationFile}</code> to your Supabase project to persist and run automation flows. You can preview and construct steps below in the meantime.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void loadFlows()}
              className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#240747] bg-[#FFFFFF] px-3 py-2 text-xs font-black uppercase tracking-wider text-[#240747] hover:bg-[#F9EFE9]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry Check
            </button>
          </div>
        </div>
      )}

      {/* Top Flow Studio Control Bar */}
      <div className="rounded-2xl border-2 border-[#240747] bg-[#FFFFFF] p-5 shadow-[5px_5px_0_#240747] space-y-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-[#240747] bg-[#F6851B] text-[#1E1926]">
              <Workflow className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-black text-[#240747]">
                Pipeline Automation Flow Constructor
              </h2>
              <p className="text-xs text-[#5C5266]">
                Chain free lead discovery, website contact extraction, ICP scoring, Rooted Inspect outreach &amp; reply sync.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedFlowId || "__new__"}
              onChange={(e) => handleSelectFlow(e.target.value)}
              className="rounded-xl border-2 border-[#240747] bg-[#FAF7F4] px-3 py-2 text-xs font-bold text-[#240747]"
            >
              {flows.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name} {f.is_active ? "(Active)" : ""}
                </option>
              ))}
              <option value="__new__">+ New Automation Flow</option>
            </select>

            <button
              type="button"
              onClick={() => {
                setDraftFlow(DEFAULT_SOUTH_INDIA_INSPECT_FLOW);
                setSelectedNodeId(
                  DEFAULT_SOUTH_INDIA_INSPECT_FLOW.nodes_json[0].id
                );
              }}
              className="rounded-xl border-2 border-[#240747] bg-[#F9EFE9] px-3 py-2 text-xs font-black uppercase tracking-wider text-[#240747] hover:bg-[#F0DCC8]"
            >
              Load South India Template
            </button>

            <button
              type="button"
              onClick={() => void handleSaveFlow()}
              disabled={saving || runningMode !== "idle"}
              className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#240747] bg-[#240747] px-3.5 py-2 text-xs font-black uppercase tracking-wider text-[#F9EFE9] hover:bg-[#340E63] disabled:opacity-60"
            >
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              Save Flow
            </button>

            <button
              type="button"
              onClick={() => void handleRunFlow(true)}
              disabled={saving || runningMode !== "idle"}
              className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#240747] bg-[#FFFFFF] px-3.5 py-2 text-xs font-black uppercase tracking-wider text-[#240747] hover:bg-[#F9EFE9] disabled:opacity-60"
            >
              {runningMode === "dry" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#F6851B]" />
              ) : (
                <Play className="h-3.5 w-3.5 text-[#F6851B]" />
              )}
              Dry Run
            </button>

            <button
              type="button"
              onClick={() => void handleRunFlow(false)}
              disabled={saving || runningMode !== "idle"}
              className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#240747] bg-[#F6851B] px-4 py-2 text-xs font-black uppercase tracking-wider text-[#1E1926] shadow-[3px_3px_0_#240747] hover:translate-y-[-1px] disabled:opacity-60"
            >
              {runningMode === "live" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
              Run Flow Now
            </button>
          </div>
        </div>

        {/* Flow Metadata Bar */}
        <div className="grid grid-cols-1 gap-3 border-t-2 border-[#240747]/15 pt-4 sm:grid-cols-2 lg:grid-cols-5">
          <div className="lg:col-span-2">
            <label className="block text-[10px] font-black uppercase tracking-wider text-[#5C5266] mb-1">
              Flow Name
            </label>
            <input
              type="text"
              value={draftFlow.name}
              onChange={(e) =>
                setDraftFlow((prev) => ({ ...prev, name: e.target.value }))
              }
              className="w-full rounded-xl border-2 border-[#240747] bg-[#FAF7F4] px-3 py-2 text-xs font-bold text-[#1E1926]"
            />
          </div>

          <div>
            <label className="block text-[10px] font-black uppercase tracking-wider text-[#5C5266] mb-1">
              Trigger Mode
            </label>
            <select
              value={draftFlow.trigger_type}
              onChange={(e) =>
                setDraftFlow((prev) => ({
                  ...prev,
                  trigger_type: e.target.value as LeadAutomationFlowInput["trigger_type"],
                }))
              }
              className="w-full rounded-xl border-2 border-[#240747] bg-[#FAF7F4] px-3 py-2 text-xs font-bold text-[#1E1926]"
            >
              <option value="manual">Manual Trigger</option>
              <option value="schedule">Scheduled Cron</option>
              <option value="new_lead">On New Lead</option>
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-black uppercase tracking-wider text-[#5C5266] mb-1">
              Daily Email Cap
            </label>
            <input
              type="number"
              min={1}
              max={100}
              value={draftFlow.daily_send_limit}
              onChange={(e) =>
                setDraftFlow((prev) => ({
                  ...prev,
                  daily_send_limit: Math.max(
                    1,
                    Math.min(100, Number(e.target.value) || 10)
                  ),
                }))
              }
              className="w-full rounded-xl border-2 border-[#240747] bg-[#FAF7F4] px-3 py-2 text-xs font-bold text-[#1E1926]"
            />
          </div>

          <div className="flex items-end">
            <label className="flex w-full cursor-pointer items-center justify-between rounded-xl border-2 border-[#240747] bg-[#F9EFE9] px-3 py-2 text-xs font-black text-[#240747]">
              <span>Automation Active</span>
              <input
                type="checkbox"
                checked={draftFlow.is_active}
                onChange={(e) =>
                  setDraftFlow((prev) => ({
                    ...prev,
                    is_active: e.target.checked,
                  }))
                }
                className="h-4 w-4 accent-[#F6851B]"
              />
            </label>
          </div>
        </div>

        {/* Daily Timer & Omit Days Scheduler */}
        {draftFlow.trigger_type === "schedule" && (
          <div className="rounded-xl border-2 border-[#240747]/25 bg-[#FAF7F4] p-3.5 space-y-3">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-[#240747]">
                  <Clock className="h-4 w-4 text-[#F6851B]" />
                  <span>Daily Run Timer (IST)</span>
                </div>
                <input
                  type="time"
                  value={scheduleConfig.timeIst}
                  onChange={(e) =>
                    updateScheduleConfig({
                      timeIst: e.target.value || "10:00",
                    })
                  }
                  className="rounded-xl border-2 border-[#240747] bg-[#FFFFFF] px-3 py-1.5 text-xs font-black text-[#240747]"
                />
                <span className="text-[11px] font-semibold text-[#5C5266]">
                  Runs daily at {scheduleConfig.timeIst} IST except omitted days
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-[10px] font-black uppercase tracking-wider text-[#5C5266]">
                  Active / Omit Weekdays:
                </span>
                {WEEKDAY_OPTIONS.map((wk) => {
                  const isActiveDay = scheduleConfig.activeDays.includes(wk.day);
                  return (
                    <button
                      key={wk.day}
                      type="button"
                      title={
                        isActiveDay
                          ? `${wk.label}: Runs (click to omit)`
                          : `${wk.label}: Omitted (click to enable)`
                      }
                      onClick={() => {
                        const nextDays = isActiveDay
                          ? scheduleConfig.activeDays.filter((d) => d !== wk.day)
                          : [...scheduleConfig.activeDays, wk.day];
                        updateScheduleConfig({ activeDays: nextDays });
                      }}
                      className={`rounded-lg border-2 px-2.5 py-1 text-[11px] font-black transition ${
                        isActiveDay
                          ? "border-[#240747] bg-[#240747] text-[#F9EFE9]"
                          : "border-[#240747]/25 bg-[#FFFFFF] text-[#5C5266] line-through opacity-70 hover:opacity-100"
                      }`}
                    >
                      {wk.short}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 border-t border-[#240747]/10 pt-2.5">
              <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-[#5C5266]">
                <Calendar className="h-3.5 w-3.5 text-[#F6851B]" />
                Omit Specific Dates:
              </span>
              <input
                type="date"
                value={omitDateInput}
                onChange={(e) => setOmitDateInput(e.target.value)}
                className="rounded-lg border-2 border-[#240747]/40 bg-[#FFFFFF] px-2.5 py-1 text-xs font-bold text-[#240747]"
              />
              <button
                type="button"
                onClick={() => {
                  if (!omitDateInput) return;
                  updateScheduleConfig({
                    omitDates: [...scheduleConfig.omitDates, omitDateInput],
                  });
                  setOmitDateInput("");
                }}
                className="inline-flex items-center gap-1 rounded-lg border-2 border-[#240747] bg-[#F9EFE9] px-2.5 py-1 text-[11px] font-black text-[#240747] hover:bg-[#F0DCC8]"
              >
                <Plus className="h-3 w-3" />
                Omit Date
              </button>

              {scheduleConfig.omitDates.length === 0 ? (
                <span className="text-[11px] text-[#5C5266]">
                  No specific holiday dates omitted.
                </span>
              ) : (
                scheduleConfig.omitDates.map((d) => (
                  <span
                    key={d}
                    className="inline-flex items-center gap-1 rounded-full border border-red-300 bg-red-50 px-2.5 py-0.5 text-[11px] font-bold text-red-800"
                  >
                    {d}
                    <button
                      type="button"
                      onClick={() =>
                        updateScheduleConfig({
                          omitDates: scheduleConfig.omitDates.filter(
                            (item) => item !== d
                          ),
                        })
                      }
                      className="hover:text-red-950"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      {/* 3-Column Flow Builder Workspace */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Function Palette */}
        <div className="lg:col-span-3 rounded-2xl border-2 border-[#240747] bg-[#FFFFFF] p-4 shadow-[5px_5px_0_#240747] space-y-3 h-fit">
          <div className="flex items-center justify-between border-b-2 border-[#240747]/15 pb-2.5">
            <h3 className="font-display text-sm font-black uppercase text-[#240747]">
              Function Blocks
            </h3>
            <span className="rounded-full bg-[#F0DCC8] px-2 py-0.5 text-[10px] font-black text-[#240747]">
              Click to Add
            </span>
          </div>

          <div className="space-y-2.5">
            {FLOW_FUNCTION_CATALOG.map((meta) => {
              const Icon = FUNCTION_ICON_MAP[meta.key];
              return (
                <button
                  key={meta.key}
                  type="button"
                  onClick={() => handleAddFunctionNode(meta)}
                  className="w-full text-left rounded-xl border-2 border-[#240747]/25 bg-[#FAF7F4] p-3 transition hover:border-[#240747] hover:bg-[#F9EFE9]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-black uppercase ${
                        CATEGORY_BADGE_MAP[meta.category]
                      }`}
                    >
                      {meta.category}
                    </span>
                    <Plus className="h-3.5 w-3.5 text-[#F6851B]" />
                  </div>
                  <div className="mt-1.5 flex items-center gap-2">
                    <Icon className="h-4 w-4 shrink-0 text-[#240747]" />
                    <span className="text-xs font-black text-[#240747]">
                      {meta.title}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] leading-snug text-[#5C5266]">
                    {meta.description}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Center: Connected Flow Canvas */}
        <div className="lg:col-span-4 rounded-2xl border-2 border-[#240747] bg-[#F9EFE9] p-4 shadow-[5px_5px_0_#240747] space-y-3">
          <div className="flex items-center justify-between border-b-2 border-[#240747]/15 pb-2.5">
            <h3 className="font-display text-sm font-black uppercase text-[#240747]">
              Pipeline Sequence ({draftFlow.nodes_json.length})
            </h3>
            {runningMode !== "idle" ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F6851B] px-2.5 py-0.5 text-[10px] font-black uppercase text-[#1E1926] animate-pulse">
                <Loader2 className="h-3 w-3 animate-spin" />
                Executing Live
              </span>
            ) : (
              <span className="text-[11px] font-bold text-[#5C5266]">
                Click any step to configure
              </span>
            )}
          </div>

          <div className="space-y-2">
            {draftFlow.nodes_json.map((node, index) => {
              const Icon = FUNCTION_ICON_MAP[node.functionKey];
              const isSelected = node.id === selectedNode?.id;
              const isActivelyRunning = runningMode !== "idle";
              const stepRunLog = isActivelyRunning
                ? liveStepStates[node.id]
                : liveStepStates[node.id] ||
                  activeRun?.step_logs_json?.find((l) => l.nodeId === node.id);

              const stepStatus =
                stepRunLog?.status ||
                (isActivelyRunning && node.enabled ? "queued" : null);

              const cardAnimationClass =
                stepStatus === "running"
                  ? "border-[#F6851B] bg-[#FFF8F0] ring-2 ring-[#F6851B]/60 shadow-[0_0_20px_rgba(246,133,27,0.35)]"
                  : stepStatus === "completed"
                  ? isSelected
                    ? "border-emerald-600 bg-[#FFFFFF] shadow-[4px_4px_0_#10B981]"
                    : "border-emerald-600/80 bg-emerald-50/35 hover:border-emerald-700"
                  : stepStatus === "failed"
                  ? "border-red-600 bg-red-50/50 shadow-[4px_4px_0_#DC2626]"
                  : isSelected
                  ? "border-[#240747] bg-[#FFFFFF] shadow-[4px_4px_0_#F6851B]"
                  : "border-[#240747]/35 bg-[#FFFFFF]/85 hover:border-[#240747]";

              const nextNode = draftFlow.nodes_json[index + 1];
              const nextStatus = nextNode
                ? liveStepStates[nextNode.id]?.status
                : null;
              const connectorActive =
                isActivelyRunning &&
                (stepStatus === "completed" || nextStatus === "running");

              return (
                <React.Fragment key={node.id}>
                  <div
                    onClick={() => {
                      setSelectedNodeId(node.id);
                      setRightPanelTab("config");
                    }}
                    className={`relative overflow-hidden cursor-pointer rounded-xl border-2 p-3.5 transition-all duration-300 ${cardAnimationClass} ${
                      !node.enabled ? "opacity-55" : ""
                    }`}
                  >
                    {stepStatus === "running" && (
                      <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#240747] via-[#F6851B] to-[#240747] animate-pulse" />
                    )}

                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border text-[11px] font-black transition-colors ${
                            stepStatus === "running"
                              ? "border-[#F6851B] bg-[#F6851B] text-[#1E1926]"
                              : stepStatus === "completed"
                              ? "border-emerald-700 bg-emerald-600 text-white"
                              : stepStatus === "failed"
                              ? "border-red-700 bg-red-600 text-white"
                              : "border-[#240747] bg-[#240747] text-[#F9EFE9]"
                          }`}
                        >
                          {stepStatus === "running" ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : stepStatus === "completed" ? (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          ) : stepStatus === "failed" ? (
                            <XCircle className="h-3.5 w-3.5" />
                          ) : (
                            index + 1
                          )}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <Icon className="h-3.5 w-3.5 shrink-0 text-[#F6851B]" />
                            <p className="truncate text-xs font-black text-[#240747]">
                              {node.label}
                            </p>
                          </div>
                          <p className="mt-0.5 text-[11px] font-medium text-[#5C5266]">
                            {summarizeNodeConfig(node)}
                          </p>
                        </div>
                      </div>

                      <div
                        className="flex items-center gap-1 shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          title="Move Up"
                          onClick={() => handleMoveNode(index, -1)}
                          disabled={index === 0 || isActivelyRunning}
                          className="rounded-lg border border-[#240747]/25 p-1 text-[#240747] hover:bg-[#F0DCC8] disabled:opacity-30"
                        >
                          <ArrowUp className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          title="Move Down"
                          onClick={() => handleMoveNode(index, 1)}
                          disabled={
                            index === draftFlow.nodes_json.length - 1 ||
                            isActivelyRunning
                          }
                          className="rounded-lg border border-[#240747]/25 p-1 text-[#240747] hover:bg-[#F0DCC8] disabled:opacity-30"
                        >
                          <ArrowDown className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          title="Remove Step"
                          onClick={() => handleRemoveNode(node.id)}
                          disabled={isActivelyRunning}
                          className="rounded-lg border border-red-300 p-1 text-red-700 hover:bg-red-50 disabled:opacity-30"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>

                    {stepRunLog && (
                      <div
                        className={`mt-2 flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1 text-[10px] font-semibold transition-all ${
                          stepRunLog.status === "running"
                            ? "border-[#F6851B]/50 bg-[#F9EFE9] text-[#240747] animate-pulse"
                            : stepRunLog.status === "completed"
                            ? "border-emerald-300 bg-emerald-50 text-emerald-950"
                            : stepRunLog.status === "failed"
                            ? "border-red-300 bg-red-50 text-red-900"
                            : "border-[#240747]/15 bg-[#FAF7F4] text-[#433A4D]"
                        }`}
                      >
                        <span className="truncate">{stepRunLog.summary}</span>
                        <span
                          className={`shrink-0 font-black uppercase ${
                            stepRunLog.status === "running"
                              ? "text-[#D96B08]"
                              : stepRunLog.status === "completed"
                              ? "text-emerald-700"
                              : stepRunLog.status === "failed"
                              ? "text-red-700"
                              : "text-stone-500"
                          }`}
                        >
                          {stepRunLog.status === "running"
                            ? "Running..."
                            : stepRunLog.status === "completed"
                            ? `OK · ${stepRunLog.durationMs}ms`
                            : stepRunLog.status}
                        </span>
                      </div>
                    )}

                    {!stepRunLog && stepStatus === "queued" && (
                      <div className="mt-2 flex items-center justify-between rounded-lg border border-dashed border-[#240747]/20 bg-[#FAF7F4] px-2.5 py-1 text-[10px] font-bold text-[#5C5266]">
                        <span>Waiting for previous step...</span>
                        <span className="uppercase">Queued</span>
                      </div>
                    )}
                  </div>

                  {index < draftFlow.nodes_json.length - 1 && (
                    <div className="flex justify-center">
                      <div
                        className={`flex h-5 w-5 items-center justify-center rounded-full border border-[#240747] transition-all ${
                          connectorActive
                            ? "bg-[#F6851B] text-[#1E1926] animate-bounce shadow-[0_0_10px_rgba(246,133,27,0.6)]"
                            : activeRunningNodeId === nextNode?.id
                            ? "bg-[#F6851B] text-[#1E1926] animate-pulse"
                            : "bg-[#F6851B] text-[#1E1926]"
                        }`}
                      >
                        <ArrowDown className="h-3 w-3" />
                      </div>
                    </div>
                  )}
                </React.Fragment>
              );
            })}
          </div>
        </div>

        {/* Right: Configurator & Run Console */}
        <div className="lg:col-span-5 rounded-2xl border-2 border-[#240747] bg-[#FFFFFF] p-4 shadow-[5px_5px_0_#240747] space-y-4 h-fit">
          <div className="flex gap-2 border-b-2 border-[#240747]/15 pb-3">
            <button
              type="button"
              onClick={() => setRightPanelTab("config")}
              className={`inline-flex items-center gap-1.5 rounded-xl border-2 px-3 py-1.5 text-xs font-black uppercase tracking-wider ${
                rightPanelTab === "config"
                  ? "border-[#240747] bg-[#240747] text-[#F9EFE9]"
                  : "border-transparent bg-[#FAF7F4] text-[#240747]"
              }`}
            >
              <Settings2 className="h-3.5 w-3.5" />
              Step Config
            </button>
            <button
              type="button"
              onClick={() => setRightPanelTab("runs")}
              className={`inline-flex items-center gap-1.5 rounded-xl border-2 px-3 py-1.5 text-xs font-black uppercase tracking-wider ${
                rightPanelTab === "runs"
                  ? "border-[#240747] bg-[#240747] text-[#F9EFE9]"
                  : "border-transparent bg-[#FAF7F4] text-[#240747]"
              }`}
            >
              <Clock className="h-3.5 w-3.5" />
              Runs &amp; Contacts ({flowRuns.length})
            </button>
          </div>

          {rightPanelTab === "config" && selectedNode && (
            <StepConfigurator
              node={selectedNode}
              onUpdateNode={handleUpdateSelectedNode}
              onUpdateConfig={handleUpdateSelectedNodeConfig}
            />
          )}

          {rightPanelTab === "runs" && (
            <RunResultsConsole
              activeRun={activeRun}
              prospects={prospects}
              onSelectLead={onSelectLead}
            />
          )}
        </div>
      </div>
    </div>
  );
}

function StepConfigurator({
  node,
  onUpdateNode,
  onUpdateConfig,
}: {
  node: FlowNode;
  onUpdateNode: (patch: Partial<FlowNode>) => void;
  onUpdateConfig: (key: string, value: unknown) => void;
}) {
  const cfg = node.config || {};

  const toggleArrayItem = (key: string, value: string, defaults: readonly string[]) => {
    const current = Array.isArray(cfg[key])
      ? (cfg[key] as string[])
      : [...defaults];
    const next = current.includes(value)
      ? current.filter((v) => v !== value)
      : [...current, value];
    onUpdateConfig(key, next);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex-1">
          <label className="block text-[10px] font-black uppercase tracking-wider text-[#5C5266] mb-1">
            Step Label
          </label>
          <input
            type="text"
            value={node.label}
            onChange={(e) => onUpdateNode({ label: e.target.value })}
            className="w-full rounded-xl border-2 border-[#240747] bg-[#FAF7F4] px-3 py-2 text-xs font-bold text-[#1E1926]"
          />
        </div>
        <label className="mt-4 inline-flex cursor-pointer items-center gap-2 rounded-xl border-2 border-[#240747] bg-[#F9EFE9] px-3 py-2 text-xs font-black text-[#240747]">
          <input
            type="checkbox"
            checked={node.enabled}
            onChange={(e) => onUpdateNode({ enabled: e.target.checked })}
            className="h-4 w-4 accent-[#F6851B]"
          />
          Enabled
        </label>
      </div>

      {node.functionKey === "discover_leads" && (
        <div className="space-y-3">
          <div>
            <label className="block text-[10px] font-black uppercase tracking-wider text-[#5C5266] mb-1.5">
              Target Cities (South India Manufacturing Hubs)
            </label>
            <div className="grid grid-cols-2 gap-2">
              {TARGET_CITIES.map((city) => {
                const selected = (
                  Array.isArray(cfg.cities) ? cfg.cities : [...TARGET_CITIES]
                ).includes(city);
                return (
                  <label
                    key={city}
                    className={`flex cursor-pointer items-center gap-2 rounded-xl border-2 px-3 py-2 text-xs font-bold ${
                      selected
                        ? "border-[#240747] bg-[#F9EFE9] text-[#240747]"
                        : "border-[#240747]/20 bg-[#FAF7F4] text-[#5C5266]"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={selected}
                      onChange={() =>
                        toggleArrayItem("cities", city, TARGET_CITIES)
                      }
                      className="accent-[#F6851B]"
                    />
                    {city}
                  </label>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-black uppercase tracking-wider text-[#5C5266] mb-1.5">
              Target Niches Requiring Rooted Inspect
            </label>
            <div className="grid grid-cols-1 gap-1.5">
              {TARGET_INSPECTION_NICHES.map((niche) => {
                const selected = (
                  Array.isArray(cfg.niches)
                    ? cfg.niches
                    : [...TARGET_INSPECTION_NICHES]
                ).includes(niche);
                return (
                  <label
                    key={niche}
                    className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                      selected
                        ? "border-[#240747] bg-[#F9EFE9] text-[#240747]"
                        : "border-[#240747]/20 bg-[#FAF7F4] text-[#5C5266]"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={selected}
                      onChange={() =>
                        toggleArrayItem(
                          "niches",
                          niche,
                          TARGET_INSPECTION_NICHES
                        )
                      }
                      className="accent-[#F6851B]"
                    />
                    {niche}
                  </label>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] font-black uppercase tracking-wider text-[#5C5266] mb-1">
                Max Companies / Run
              </label>
              <input
                type="number"
                min={1}
                max={40}
                value={typeof cfg.maxResults === "number" ? cfg.maxResults : 12}
                onChange={(e) =>
                  onUpdateConfig(
                    "maxResults",
                    Math.max(1, Math.min(40, Number(e.target.value) || 12))
                  )
                }
                className="w-full rounded-xl border-2 border-[#240747] bg-[#FAF7F4] px-3 py-2 text-xs font-bold"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-[10px] font-black uppercase tracking-wider text-[#5C5266]">
                Free Sources (Zero Cost)
              </label>
              <div className="flex flex-col gap-1 text-xs font-semibold text-[#240747]">
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={cfg.useOverpass !== false}
                    onChange={(e) =>
                      onUpdateConfig("useOverpass", e.target.checked)
                    }
                    className="accent-[#F6851B]"
                  />
                  OSM Overpass Industrial
                </label>
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={cfg.useWikidata !== false}
                    onChange={(e) =>
                      onUpdateConfig("useWikidata", e.target.checked)
                    }
                    className="accent-[#F6851B]"
                  />
                  Wikidata Enterprises
                </label>
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={cfg.useDuckDuckGo !== false}
                    onChange={(e) =>
                      onUpdateConfig("useDuckDuckGo", e.target.checked)
                    }
                    className="accent-[#F6851B]"
                  />
                  Public Web Search
                </label>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-black uppercase tracking-wider text-[#5C5266] mb-1">
              Optional Seed Company Websites (One URL per line)
            </label>
            <textarea
              rows={3}
              value={
                Array.isArray(cfg.seedUrls)
                  ? (cfg.seedUrls as string[]).join("\n")
                  : ""
              }
              onChange={(e) =>
                onUpdateConfig(
                  "seedUrls",
                  e.target.value
                    .split(/\r?\n/)
                    .map((s) => s.trim())
                    .filter(Boolean)
                )
              }
              placeholder="https://example-precision-hosur.com"
              className="w-full rounded-xl border-2 border-[#240747] bg-[#FAF7F4] p-2.5 text-xs font-mono text-[#1E1926]"
            />
          </div>
        </div>
      )}

      {node.functionKey === "extract_contacts" && (
        <div className="space-y-3">
          <label className="flex items-center justify-between rounded-xl border-2 border-[#240747]/30 bg-[#FAF7F4] px-3 py-2.5 text-xs font-bold text-[#240747]">
            <span>Verify Email Domain via DNS MX</span>
            <input
              type="checkbox"
              checked={cfg.requireMxVerification !== false}
              onChange={(e) =>
                onUpdateConfig("requireMxVerification", e.target.checked)
              }
              className="h-4 w-4 accent-[#F6851B]"
            />
          </label>
          <div>
            <label className="block text-[10px] font-black uppercase tracking-wider text-[#5C5266] mb-1">
              Parallel Crawl Workers (1–6)
            </label>
            <input
              type="number"
              min={1}
              max={6}
              value={
                typeof cfg.maxConcurrency === "number" ? cfg.maxConcurrency : 3
              }
              onChange={(e) =>
                onUpdateConfig(
                  "maxConcurrency",
                  Math.max(1, Math.min(6, Number(e.target.value) || 3))
                )
              }
              className="w-full rounded-xl border-2 border-[#240747] bg-[#FAF7F4] px-3 py-2 text-xs font-bold"
            />
          </div>
        </div>
      )}

      {node.functionKey === "deduplicate_and_store" && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] font-black uppercase tracking-wider text-[#5C5266] mb-1">
                Lead Type
              </label>
              <select
                value={typeof cfg.leadType === "string" ? cfg.leadType : "outbound"}
                onChange={(e) => onUpdateConfig("leadType", e.target.value)}
                className="w-full rounded-xl border-2 border-[#240747] bg-[#FAF7F4] px-3 py-2 text-xs font-bold"
              >
                {LEAD_TYPES.map((lt) => (
                  <option key={lt} value={lt}>
                    {lt}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-black uppercase tracking-wider text-[#5C5266] mb-1">
                Initial CRM Stage
              </label>
              <select
                value={typeof cfg.crmStage === "string" ? cfg.crmStage : "new_lead"}
                onChange={(e) => onUpdateConfig("crmStage", e.target.value)}
                className="w-full rounded-xl border-2 border-[#240747] bg-[#FAF7F4] px-3 py-2 text-xs font-bold"
              >
                {CRM_STAGES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <label className="flex items-center justify-between rounded-xl border-2 border-[#240747]/30 bg-[#FAF7F4] px-3 py-2.5 text-xs font-bold text-[#240747]">
            <span>Skip Companies Without Business Email</span>
            <input
              type="checkbox"
              checked={cfg.requireEmailToStore !== false}
              onChange={(e) =>
                onUpdateConfig("requireEmailToStore", e.target.checked)
              }
              className="h-4 w-4 accent-[#F6851B]"
            />
          </label>
        </div>
      )}

      {node.functionKey === "score_icp" && (
        <div className="space-y-3">
          <div>
            <label className="block text-[10px] font-black uppercase tracking-wider text-[#5C5266] mb-1">
              Minimum Rooted Inspect ICP Score (0–100)
            </label>
            <input
              type="number"
              min={0}
              max={100}
              value={typeof cfg.minIcpScore === "number" ? cfg.minIcpScore : 55}
              onChange={(e) =>
                onUpdateConfig(
                  "minIcpScore",
                  Math.max(0, Math.min(100, Number(e.target.value) || 55))
                )
              }
              className="w-full rounded-xl border-2 border-[#240747] bg-[#FAF7F4] px-3 py-2 text-xs font-bold"
            />
          </div>
          <label className="flex items-center justify-between rounded-xl border-2 border-[#240747]/30 bg-[#FAF7F4] px-3 py-2.5 text-xs font-bold text-[#240747]">
            <span>Include Existing Uncontacted Outbound Leads</span>
            <input
              type="checkbox"
              checked={cfg.includeExistingUncontactedOutbound !== false}
              onChange={(e) =>
                onUpdateConfig(
                  "includeExistingUncontactedOutbound",
                  e.target.checked
                )
              }
              className="h-4 w-4 accent-[#F6851B]"
            />
          </label>
        </div>
      )}

      {node.functionKey === "draft_inspection_email" && (
        <div className="space-y-3">
          <div>
            <label className="block text-[10px] font-black uppercase tracking-wider text-[#5C5266] mb-1">
              Sender Signature
            </label>
            <input
              type="text"
              value={
                typeof cfg.senderSignature === "string"
                  ? cfg.senderSignature
                  : "Ganesh K | RootedAI Solutions"
              }
              onChange={(e) =>
                onUpdateConfig("senderSignature", e.target.value)
              }
              className="w-full rounded-xl border-2 border-[#240747] bg-[#FAF7F4] px-3 py-2 text-xs font-bold"
            />
          </div>
          <label className="flex items-center justify-between rounded-xl border-2 border-[#240747]/30 bg-[#FAF7F4] px-3 py-2.5 text-xs font-bold text-[#240747]">
            <span>Overwrite Existing Drafts</span>
            <input
              type="checkbox"
              checked={cfg.overwriteExistingDraft === true}
              onChange={(e) =>
                onUpdateConfig("overwriteExistingDraft", e.target.checked)
              }
              className="h-4 w-4 accent-[#F6851B]"
            />
          </label>
        </div>
      )}

      {node.functionKey === "outreach_send_or_gate" && (
        <div className="space-y-3">
          <div>
            <label className="block text-[10px] font-black uppercase tracking-wider text-[#5C5266] mb-1">
              Dispatch Mode
            </label>
            <select
              value={cfg.mode === "auto_send" ? "auto_send" : "approval_gate"}
              onChange={(e) => onUpdateConfig("mode", e.target.value)}
              className="w-full rounded-xl border-2 border-[#240747] bg-[#FAF7F4] px-3 py-2 text-xs font-bold"
            >
              <option value="approval_gate">
                Approval Gate (Workbench + Owner Digest Email)
              </option>
              <option value="auto_send">
                Automated Send (Direct via info@rootedai.co.in)
              </option>
            </select>
          </div>
          <div>
            <label className="block text-[10px] font-black uppercase tracking-wider text-[#5C5266] mb-1">
              Companies Reached Per Run (Recommended 5–10)
            </label>
            <input
              type="number"
              min={1}
              max={25}
              value={
                typeof cfg.maxEmailsPerRun === "number"
                  ? cfg.maxEmailsPerRun
                  : 8
              }
              onChange={(e) =>
                onUpdateConfig(
                  "maxEmailsPerRun",
                  Math.max(1, Math.min(25, Number(e.target.value) || 8))
                )
              }
              className="w-full rounded-xl border-2 border-[#240747] bg-[#FAF7F4] px-3 py-2 text-xs font-bold"
            />
          </div>
        </div>
      )}

      {node.functionKey === "sync_replies_and_crm" && (
        <div>
          <label className="block text-[10px] font-black uppercase tracking-wider text-[#5C5266] mb-1">
            IMAP Inbox Lookback (Days)
          </label>
          <input
            type="number"
            min={1}
            max={60}
            value={typeof cfg.daysBack === "number" ? cfg.daysBack : 14}
            onChange={(e) =>
              onUpdateConfig(
                "daysBack",
                Math.max(1, Math.min(60, Number(e.target.value) || 14))
              )
            }
            className="w-full rounded-xl border-2 border-[#240747] bg-[#FAF7F4] px-3 py-2 text-xs font-bold"
          />
        </div>
      )}
    </div>
  );
}

function RunResultsConsole({
  activeRun,
  prospects,
  onSelectLead,
}: {
  activeRun: LeadAutomationRunRow | null;
  prospects: EnrichedProspect[];
  onSelectLead: (lead: EnrichedProspect) => void;
}) {
  if (!activeRun) {
    return (
      <div className="rounded-xl border-2 border-dashed border-[#240747]/30 bg-[#FAF7F4] p-6 text-center text-xs text-[#5C5266]">
        No runs yet. Click <strong>Dry Run</strong> to preview free lead discovery across Hosur, Bangalore, Coimbatore &amp; Chennai, or <strong>Run Flow Now</strong> to store and reach out.
      </div>
    );
  }

  const metrics: Partial<FlowRunSummaryMetrics> =
    activeRun.summary_metrics_json ?? {};
  const candidates: DiscoveredCompanyCandidate[] = Array.isArray(
    metrics.candidatePreview
  )
    ? metrics.candidatePreview
    : [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-[#240747] bg-[#F9EFE9] px-3 py-2">
        <div className="flex items-center gap-2 text-xs font-black text-[#240747]">
          {activeRun.status === "completed" ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-700" />
          ) : (
            <XCircle className="h-4 w-4 text-red-700" />
          )}
          <span className="uppercase">{activeRun.status}</span>
          {activeRun.dry_run && (
            <span className="rounded-full bg-[#240747] px-2 py-0.5 text-[10px] text-[#F9EFE9]">
              DRY RUN
            </span>
          )}
        </div>
        <span className="text-[11px] font-semibold text-[#5C5266]">
          {new Date(activeRun.started_at).toLocaleString("en-IN", {
            timeZone: "Asia/Kolkata",
          })}
        </span>
      </div>

      {/* Metrics Grid */}
      <div className="grid grid-cols-4 gap-2 text-center">
        {[
          { label: "Discovered", value: metrics.discoveredCount ?? 0 },
          { label: "Contacts", value: metrics.contactsExtractedCount ?? 0 },
          { label: "Stored", value: metrics.storedLeadCount ?? 0 },
          {
            label: "Sent/Queued",
            value: (metrics.sentCount ?? 0) + (metrics.digestQueuedCount ?? 0),
          },
        ].map((m) => (
          <div
            key={m.label}
            className="rounded-xl border border-[#240747]/25 bg-[#FAF7F4] p-2"
          >
            <div className="font-display text-base font-black text-[#240747]">
              {m.value}
            </div>
            <div className="text-[10px] font-bold uppercase text-[#5C5266]">
              {m.label}
            </div>
          </div>
        ))}
      </div>

      {/* Step Execution Logs */}
      <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
        {(activeRun.step_logs_json || []).map((step) => (
          <div
            key={`${step.nodeId}-${step.functionKey}`}
            className="rounded-xl border border-[#240747]/20 bg-[#FAF7F4] p-2.5 text-xs"
          >
            <div className="flex items-center justify-between gap-2 font-black text-[#240747]">
              <span className="truncate">{step.label}</span>
              <span className="shrink-0 text-[10px] text-[#5C5266]">
                {step.durationMs}ms
              </span>
            </div>
            <p className="mt-1 text-[11px] text-[#433A4D]">{step.summary}</p>
          </div>
        ))}
      </div>

      {/* Extracted Contacts Preview */}
      {candidates.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-[11px] font-black uppercase tracking-wider text-[#240747]">
            Discovered Companies &amp; Extracted Contacts ({candidates.length})
          </h4>
          <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
            {candidates.map((cand) => {
              const matchingLead = prospects.find(
                (p) =>
                  (cand.primaryEmail &&
                    p.email.toLowerCase() === cand.primaryEmail.toLowerCase()) ||
                  (cand.website && p.website === cand.website)
              );
              return (
                <div
                  key={`${cand.website}-${cand.companyName}`}
                  className="rounded-xl border border-[#240747]/25 bg-[#FFFFFF] p-2.5 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-black text-[#240747] truncate">
                        {cand.companyName}
                      </p>
                      <p className="text-[11px] text-[#5C5266]">
                        {cand.city} · {cand.niche} · ICP {cand.icpScore ?? 0}
                      </p>
                    </div>
                    <a
                      href={cand.website}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-[#240747]/25 px-2 py-0.5 text-[10px] font-bold text-[#240747] hover:bg-[#F9EFE9]"
                    >
                      Site <ExternalLink className="h-2.5 w-2.5" />
                    </a>
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-2 text-[11px] text-[#1E1926]">
                    <span className="inline-flex items-center gap-1">
                      <Mail className="h-3 w-3 text-[#F6851B]" />
                      {cand.primaryEmail || "No public email"}
                    </span>
                    {cand.mxVerified && (
                      <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-black text-emerald-800">
                        MX OK
                      </span>
                    )}
                    {cand.primaryPhone && (
                      <span className="text-[#5C5266]">{cand.primaryPhone}</span>
                    )}
                  </div>
                  {matchingLead && (
                    <button
                      type="button"
                      onClick={() => onSelectLead(matchingLead)}
                      className="mt-1.5 text-[11px] font-black text-[#F6851B] hover:underline"
                    >
                      Open in CRM Dossier &rarr;
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

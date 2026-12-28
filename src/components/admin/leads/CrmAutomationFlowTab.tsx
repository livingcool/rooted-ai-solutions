"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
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
  History,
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
import { CRM_STAGES, LEAD_TYPES } from "@/lib/leads/crm";
import type { EnrichedProspect } from "@/lib/leads/pipeline";
import {
  DEFAULT_SOUTH_INDIA_INSPECT_FLOW,
  FLOW_FUNCTION_CATALOG,
  parseFlowSchedule,
  serializeFlowSchedule,
  shouldRunFlowNow,
  TARGET_CITIES,
  TARGET_INSPECTION_NICHES,
  WEEKDAY_OPTIONS,
  type FlowFunctionKey,
  type FlowFunctionMeta,
  type FlowNode,
  type FlowProgressEvent,
  type FlowRunSummaryMetrics,
  type FlowScheduleConfig,
  type FlowStepLog,
  type FlowStepProcessedItem,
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

const CATEGORY_COLORS: Record<FlowFunctionMeta["category"], string> = {
  Discovery: "bg-amber-100 text-amber-950 border-amber-300",
  Enrichment: "bg-sky-100 text-sky-900 border-sky-300",
  Storage: "bg-indigo-100 text-indigo-900 border-indigo-300",
  Qualification: "bg-purple-100 text-purple-900 border-purple-300",
  Outreach: "bg-emerald-100 text-emerald-900 border-emerald-300",
  "CRM Sync": "bg-stone-200 text-stone-800 border-stone-300",
};

function summarizeNodeConfig(node: FlowNode): string {
  const c = node.config || {};
  switch (node.functionKey) {
    case "discover_leads": {
      const cities = Array.isArray(c.cities) ? c.cities : TARGET_CITIES;
      const niches = Array.isArray(c.niches) ? c.niches : TARGET_INSPECTION_NICHES;
      const maxRes = typeof c.maxResults === "number" ? c.maxResults : 10;
      return `${cities.length} cities · ${niches.length} niches · target ${maxRes}`;
    }
    case "extract_contacts": {
      const mx = c.requireMxVerification !== false ? "MX on" : "MX optional";
      return `Site crawl + theme match · ${mx}`;
    }
    case "deduplicate_and_store": {
      const lt = typeof c.leadType === "string" ? c.leadType : "outbound";
      const st = typeof c.crmStage === "string" ? c.crmStage : "new_lead";
      return `Deduplicate -> ${lt} (${st})`;
    }
    case "score_icp": {
      const min = typeof c.minIcpScore === "number" ? c.minIcpScore : 55;
      return `Min ICP score >= ${min}/100`;
    }
    case "draft_inspection_email":
      return "Theme-matched outreach (Inspect / ML / Edge AI)";
    case "outreach_send_or_gate": {
      const mode = c.mode === "auto_send" ? "Auto-Send" : "Approval Gate";
      const cap = typeof c.maxEmailsPerRun === "number" ? c.maxEmailsPerRun : 8;
      return `${mode} · cap ${cap}/run`;
    }
    case "sync_replies_and_crm": {
      const days = typeof c.daysBack === "number" ? c.daysBack : 14;
      return `Sync IMAP replies (${days}d)`;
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
  const [inspectorTab, setInspectorTab] = useState<"feed" | "config" | "history">(
    "feed"
  );
  const [showAddBlockMenu, setShowAddBlockMenu] = useState(false);

  const [saving, setSaving] = useState(false);
  const [runningMode, setRunningMode] = useState<"idle" | "dry" | "live">("idle");
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const [liveStepStates, setLiveStepStates] = useState<Record<string, FlowStepLog>>(
    {}
  );
  const [liveStepItems, setLiveStepItems] = useState<
    Record<string, FlowStepProcessedItem[]>
  >({});
  const [omitDateInput, setOmitDateInput] = useState<string>("");
  const [triggeringCron, setTriggeringCron] = useState(false);

  const loadFlows = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/leads/flows", {
        headers: buildAuthHeaders(),
        credentials: "same-origin",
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
          schedule_cron: target.schedule_cron || "0 10 * * 1,2,3,4,5",
          daily_send_limit: target.daily_send_limit,
          nodes_json: target.nodes_json,
        });
        if (
          target.nodes_json.length > 0 &&
          !target.nodes_json.some((n) => n.id === selectedNodeId)
        ) {
          setSelectedNodeId(target.nodes_json[0].id);
        }
      }

      if (loadedRuns.length > 0 && !selectedRunId) {
        setSelectedRunId(loadedRuns[0].id);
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
  }, [buildAuthHeaders, selectedFlowId, selectedNodeId, selectedRunId, toast]);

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
    const matching = runs.filter((r) => r.flow_id === selectedFlowId);
    return matching.length > 0 ? matching : runs;
  }, [runs, selectedFlowId]);

  const activeRun = useMemo(() => {
    if (selectedRunId) {
      const found = runs.find((r) => r.id === selectedRunId);
      if (found) return found;
    }
    return flowRuns[0] || null;
  }, [flowRuns, runs, selectedRunId]);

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
      schedule_cron: found.schedule_cron || "0 10 * * 1,2,3,4,5",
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
    setInspectorTab("config");
    setShowAddBlockMenu(false);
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
        credentials: "same-origin",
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
        title: "Flow Saved",
        description: `"${saved.name}" saved.`,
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
    setLiveStepItems({});
    setInspectorTab("feed");
    try {
      const saved = await handleSaveFlow();
      const targetId = saved?.id || selectedFlowId;
      if (!targetId) {
        throw new Error("Save the flow before executing.");
      }

      const res = await fetch(`/api/leads/flows/${targetId}/run`, {
        method: "POST",
        headers: buildAuthHeaders(),
        credentials: "same-origin",
        body: JSON.stringify({ dryRun, stream: true }),
      });

      if (res.status === 401) {
        await onRefreshPipeline();
        throw new Error("Admin session expired. Please unlock the Lead CRM again.");
      }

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
          if (ev.type === "run_started") {
            const placeholderRun: LeadAutomationRunRow = {
              id: ev.runId,
              flow_id: targetId,
              status: "running",
              dry_run: dryRun,
              trigger_source: dryRun ? "manual_dry_run" : "manual",
              started_at: ev.startedAt || new Date().toISOString(),
              finished_at: null,
              step_logs_json: [],
              summary_metrics_json: {
                discoveredCount: 0,
                contactsExtractedCount: 0,
                storedLeadCount: 0,
                qualifiedCount: 0,
                draftedCount: 0,
                sentCount: 0,
                digestQueuedCount: 0,
                repliesSyncedCount: 0,
                affectedLeadIds: [],
                candidatePreview: [],
              },
            };
            setRuns((curr) => [placeholderRun, ...curr.filter((r) => r.id !== ev.runId)]);
            setSelectedRunId(ev.runId);
          } else if (ev.type === "step_started") {
            setSelectedNodeId(ev.nodeId);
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
          } else if (ev.type === "step_item") {
            setLiveStepItems((prev) => {
              const currList = prev[ev.nodeId] || [];
              const filtered = currList.filter((item) => item.id !== ev.item.id);
              const nextList =
                ev.item.outcome === "processing"
                  ? [ev.item, ...filtered]
                  : [...filtered, ev.item];
              return { ...prev, [ev.nodeId]: nextList.slice(0, 60) };
            });
          } else if (ev.type === "step_finished") {
            setLiveStepStates((prev) => ({
              ...prev,
              [ev.stepLog.nodeId]: ev.stepLog,
            }));
            if (ev.stepLog.processedItems) {
              setLiveStepItems((prev) => ({
                ...prev,
                [ev.stepLog.nodeId]: ev.stepLog.processedItems || [],
              }));
            }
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
        void loadFlows();
        throw new Error(
          "Run stream closed before completion summary arrived (likely server timeout). Check Run History for partial step logs."
        );
      }

      const finalRun: LeadAutomationRunRow = completedRun;
      setRuns((curr) => [finalRun, ...curr.filter((r) => r.id !== finalRun.id)]);
      setSelectedRunId(finalRun.id);

      const metrics = finalRun.summary_metrics_json;
      toast({
        title: dryRun ? "Dry Run Complete" : "Automation Flow Executed",
        description: `Found ${metrics.discoveredCount || 0} applicable · Stored ${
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
      setRunningMode("idle");
    }
  };

  const handleRunCronTrigger = async () => {
    setTriggeringCron(true);
    try {
      await handleSaveFlow();
      const res = await fetch("/api/leads/flows/cron", {
        method: "POST",
        headers: buildAuthHeaders(),
        credentials: "same-origin",
      });
      const data = (await res.json()) as {
        error?: string;
        executedFlowsCount?: number;
        skippedCount?: number;
        skipped?: Array<{ flowName: string; reason: string }>;
      };
      if (!res.ok) {
        throw new Error(data.error || "Scheduler trigger failed");
      }
      const executed = data.executedFlowsCount ?? 0;
      const skipNote =
        data.skipped && data.skipped.length > 0
          ? data.skipped.map((s) => `${s.flowName}: ${s.reason}`).join(" | ")
          : "No active scheduled flows due right now.";
      toast({
        title: executed > 0 ? `Ran ${executed} Due Scheduled Flow(s)` : "Scheduler Checked",
        description: executed > 0 ? "Check Run History & Outbound Approvals." : skipNote,
      });
      await loadFlows();
      if (executed > 0) await onRefreshPipeline();
    } catch (err) {
      toast({
        title: "Scheduler Check Failed",
        description: err instanceof Error ? err.message : "Could not check schedule",
        variant: "destructive",
      });
    } finally {
      setTriggeringCron(false);
    }
  };

  if (loading) {
    return (
      <div className="rounded-3xl border-2 border-[#240747] bg-[#FFFFFF] p-10 shadow-[6px_6px_0_#240747] flex items-center justify-center gap-3">
        <Loader2 className="h-5 w-5 animate-spin text-[#F6851B]" />
        <span className="font-display text-sm font-black uppercase tracking-wider text-[#240747]">
          Loading Automation Studio...
        </span>
      </div>
    );
  }

  const isActivelyRunning = runningMode !== "idle";
  const selectedFlowObj = flows.find((f) => f.id === selectedFlowId) || null;
  const scheduleStatus = shouldRunFlowNow({
    schedule_cron: draftFlow.schedule_cron,
    last_run_at: selectedFlowObj?.last_run_at || null,
  });
  const selectedStepLog = isActivelyRunning
    ? liveStepStates[selectedNodeId]
    : activeRun?.step_logs_json?.find((l) => l.nodeId === selectedNodeId) ||
      liveStepStates[selectedNodeId];
  const selectedStepItems = isActivelyRunning
    ? liveStepItems[selectedNodeId] || []
    : selectedStepLog?.processedItems || liveStepItems[selectedNodeId] || [];

  return (
    <div className="space-y-5">
      {setupRequired && (
        <div className="rounded-2xl border-2 border-[#240747] bg-amber-50 p-4 shadow-[4px_4px_0_#240747] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 shrink-0 text-amber-700 mt-0.5" />
            <div>
              <h3 className="font-display text-xs font-black uppercase text-[#240747]">
                Supabase Migration Needed
              </h3>
              <p className="text-xs text-[#433A4D]">
                Run <code>{migrationFile}</code> in Supabase to enable flow persistence and run history.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void loadFlows()}
            className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#240747] bg-white px-3 py-1.5 text-xs font-black text-[#240747]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </button>
        </div>
      )}

      {/* Studio Header Card */}
      <div className="rounded-3xl border-2 border-[#240747] bg-[#FFFFFF] shadow-[6px_6px_0_#240747] overflow-hidden">
        {/* Top Plum Command Strip */}
        <div className="bg-[#240747] px-6 py-4 text-[#F9EFE9] flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border-2 border-[#FAF7F4] bg-[#F6851B] text-[#1E1926] shadow-[2px_2px_0_#FAF7F4]">
              <Workflow className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-black uppercase tracking-widest text-[#F6851B]">
                  RootedAI Outbound Studio
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-black uppercase ${
                    draftFlow.is_active
                      ? "bg-emerald-400/20 text-emerald-200 border border-emerald-400/40"
                      : "bg-white/10 text-[#F0DCC8]"
                  }`}
                >
                  {draftFlow.is_active ? "Active" : "Paused"}
                </span>
              </div>
              <input
                type="text"
                value={draftFlow.name}
                onChange={(e) =>
                  setDraftFlow((prev) => ({ ...prev, name: e.target.value }))
                }
                className="mt-0.5 w-full bg-transparent font-display text-lg font-black text-white focus:outline-none border-b border-transparent focus:border-[#F6851B]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedFlowId || "__new__"}
              onChange={(e) => handleSelectFlow(e.target.value)}
              className="max-w-[230px] rounded-xl border border-white/25 bg-[#340E63] px-3 py-2 text-xs font-bold text-white focus:outline-none"
            >
              {flows.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
              <option value="__new__">+ New Flow</option>
            </select>

            <button
              type="button"
              onClick={() => {
                setDraftFlow(DEFAULT_SOUTH_INDIA_INSPECT_FLOW);
                setSelectedNodeId(
                  DEFAULT_SOUTH_INDIA_INSPECT_FLOW.nodes_json[0].id
                );
              }}
              className="rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-xs font-bold text-[#F0DCC8] hover:bg-white/20"
            >
              Reset Template
            </button>

            <button
              type="button"
              onClick={() => void handleSaveFlow()}
              disabled={saving || isActivelyRunning}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/30 bg-white px-3.5 py-2 text-xs font-black uppercase tracking-wider text-[#240747] hover:bg-[#F9EFE9] disabled:opacity-60"
            >
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              Save
            </button>

            <button
              type="button"
              onClick={() => void handleRunFlow(true)}
              disabled={saving || isActivelyRunning}
              className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#FAF7F4]/60 bg-[#340E63] px-3.5 py-2 text-xs font-black uppercase tracking-wider text-[#FAF7F4] hover:bg-[#42157B] disabled:opacity-60"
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
              disabled={saving || isActivelyRunning}
              className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#1E1926] bg-[#F6851B] px-4 py-2 text-xs font-black uppercase tracking-wider text-[#1E1926] shadow-[2px_2px_0_#FAF7F4] hover:translate-y-[-1px] disabled:opacity-60"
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

        {/* Clean Controls & Schedule Bar */}
        <div className="bg-[#FAF7F4] px-6 py-3.5 border-t border-[#240747]/15 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-black uppercase tracking-wider text-[#5C5266]">
                Trigger
              </span>
              <select
                value={draftFlow.trigger_type}
                onChange={(e) => {
                  const nextTrigger = e.target
                    .value as LeadAutomationFlowInput["trigger_type"];
                  setDraftFlow((prev) => ({
                    ...prev,
                    trigger_type: nextTrigger,
                    is_active: nextTrigger === "schedule" ? true : prev.is_active,
                  }));
                }}
                className="rounded-xl border border-[#240747]/30 bg-white px-2.5 py-1.5 text-xs font-bold text-[#240747]"
              >
                <option value="manual">Manual</option>
                <option value="schedule">Daily Timer</option>
                <option value="new_lead">On New Lead</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[10px] font-black uppercase tracking-wider text-[#5C5266]">
                Daily Cap
              </span>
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
                className="w-16 rounded-xl border border-[#240747]/30 bg-white px-2.5 py-1.5 text-xs font-bold text-[#240747] text-center"
              />
            </div>

            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#240747]/30 bg-white px-3 py-1.5 text-xs font-bold text-[#240747]">
              <input
                type="checkbox"
                checked={draftFlow.is_active}
                onChange={(e) =>
                  setDraftFlow((prev) => ({
                    ...prev,
                    is_active: e.target.checked,
                  }))
                }
                className="h-3.5 w-3.5 accent-[#F6851B]"
              />
              Automation Active
            </label>
          </div>

          {draftFlow.trigger_type === "schedule" && (
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="inline-flex items-center gap-1.5 rounded-xl border border-[#240747]/30 bg-white px-2.5 py-1 text-xs font-bold text-[#240747]">
                <Clock className="h-3.5 w-3.5 text-[#F6851B]" />
                <input
                  type="time"
                  value={scheduleConfig.timeIst}
                  onChange={(e) =>
                    updateScheduleConfig({ timeIst: e.target.value || "10:00" })
                  }
                  className="bg-transparent text-xs font-black text-[#240747] focus:outline-none"
                />
                <span className="text-[10px] text-[#5C5266]">IST</span>
              </div>

              <div className="flex items-center gap-1">
                {WEEKDAY_OPTIONS.map((wk) => {
                  const active = scheduleConfig.activeDays.includes(wk.day);
                  return (
                    <button
                      key={wk.day}
                      type="button"
                      title={
                        active
                          ? `${wk.label}: Runs (click to omit)`
                          : `${wk.label}: Omitted (click to enable)`
                      }
                      onClick={() => {
                        const next = active
                          ? scheduleConfig.activeDays.filter((d) => d !== wk.day)
                          : [...scheduleConfig.activeDays, wk.day];
                        updateScheduleConfig({ activeDays: next });
                      }}
                      className={`rounded-lg border px-2 py-1 text-[10px] font-black transition ${
                        active
                          ? "border-[#240747] bg-[#240747] text-white"
                          : "border-[#240747]/20 bg-white text-[#5C5266] line-through opacity-60"
                      }`}
                    >
                      {wk.short}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-1.5">
                <input
                  type="date"
                  value={omitDateInput}
                  onChange={(e) => setOmitDateInput(e.target.value)}
                  className="rounded-lg border border-[#240747]/25 bg-white px-2 py-1 text-[11px] font-semibold text-[#240747]"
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
                  className="inline-flex items-center gap-1 rounded-lg border border-[#240747] bg-[#F9EFE9] px-2 py-1 text-[10px] font-black text-[#240747] hover:bg-[#F0DCC8]"
                >
                  <Calendar className="h-3 w-3 text-[#F6851B]" />
                  Omit
                </button>
                {scheduleConfig.omitDates.map((d) => (
                  <span
                    key={d}
                    className="inline-flex items-center gap-1 rounded-full border border-red-300 bg-red-50 px-2 py-0.5 text-[10px] font-bold text-red-800"
                  >
                    {d}
                    <button
                      type="button"
                      onClick={() =>
                        updateScheduleConfig({
                          omitDates: scheduleConfig.omitDates.filter((x) => x !== d),
                        })
                      }
                    >
                      <X className="h-2.5 w-2.5" />
                    </button>
                  </span>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2 w-full pt-1">
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-black ${
                    !draftFlow.is_active
                      ? "bg-amber-100 text-amber-900 border border-amber-300"
                      : scheduleStatus.shouldRun
                      ? "bg-emerald-100 text-emerald-900 border border-emerald-300"
                      : "bg-white text-[#5C5266] border border-[#240747]/20"
                  }`}
                >
                  {!draftFlow.is_active
                    ? "Paused — enable Automation Active & Save to run daily"
                    : `Timer Status: ${scheduleStatus.reason}`}
                </span>
                <button
                  type="button"
                  onClick={() => void handleRunCronTrigger()}
                  disabled={triggeringCron || isActivelyRunning}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#240747] bg-white px-2.5 py-0.5 text-[10px] font-black text-[#240747] hover:bg-[#F9EFE9] disabled:opacity-60"
                >
                  {triggeringCron ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Play className="h-3 w-3 text-[#F6851B]" />
                  )}
                  Run Due Timer Now
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Main 2-Zone Studio Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* Left Zone (5 cols): Visual Pipeline Spine */}
        <div className="lg:col-span-5 rounded-3xl border-2 border-[#240747] bg-[#F9EFE9] p-5 shadow-[6px_6px_0_#240747] space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-[#240747]/15">
            <div>
              <h3 className="font-display text-sm font-black uppercase text-[#240747]">
                Pipeline Flow ({draftFlow.nodes_json.length} Steps)
              </h3>
              <p className="text-[11px] text-[#5C5266]">
                Click any step to inspect processed companies or edit settings
              </p>
            </div>
            {isActivelyRunning && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F6851B] px-2.5 py-1 text-[10px] font-black uppercase text-[#1E1926] animate-pulse">
                <Loader2 className="h-3 w-3 animate-spin" />
                Live
              </span>
            )}
          </div>

          <div className="space-y-1.5">
            {draftFlow.nodes_json.map((node, index) => {
              const Icon = FUNCTION_ICON_MAP[node.functionKey];
              const isSelected = node.id === selectedNode?.id;
              const stepLog = isActivelyRunning
                ? liveStepStates[node.id]
                : activeRun?.step_logs_json?.find((l) => l.nodeId === node.id) ||
                  liveStepStates[node.id];
              const stepItemsCount = isActivelyRunning
                ? (liveStepItems[node.id] || []).length
                : (stepLog?.processedItems || liveStepItems[node.id] || []).length;
              const stepStatus =
                stepLog?.status ||
                (isActivelyRunning && node.enabled ? "queued" : null);

              const cardStyle =
                stepStatus === "running"
                  ? "border-[#F6851B] bg-[#FFF8F0] ring-2 ring-[#F6851B]/50 shadow-[0_0_16px_rgba(246,133,27,0.3)]"
                  : stepStatus === "completed" && isSelected
                  ? "border-emerald-600 bg-white shadow-[4px_4px_0_#10B981]"
                  : stepStatus === "completed"
                  ? "border-emerald-600/60 bg-white/95 hover:border-emerald-700"
                  : stepStatus === "failed"
                  ? "border-red-600 bg-red-50/70 shadow-[4px_4px_0_#DC2626]"
                  : isSelected
                  ? "border-[#240747] bg-white shadow-[4px_4px_0_#F6851B]"
                  : "border-[#240747]/25 bg-white/85 hover:border-[#240747]";

              return (
                <React.Fragment key={node.id}>
                  <div
                    onClick={() => {
                      setSelectedNodeId(node.id);
                      if (stepLog || isActivelyRunning) {
                        setInspectorTab("feed");
                      }
                    }}
                    className={`group relative overflow-hidden cursor-pointer rounded-2xl border-2 p-3.5 transition-all ${cardStyle} ${
                      !node.enabled ? "opacity-55" : ""
                    }`}
                  >
                    {stepStatus === "running" && (
                      <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#240747] via-[#F6851B] to-[#240747] animate-pulse" />
                    )}

                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-3 min-w-0">
                        <span
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-xl border text-xs font-black transition-colors ${
                            stepStatus === "running"
                              ? "border-[#F6851B] bg-[#F6851B] text-[#1E1926]"
                              : stepStatus === "completed"
                              ? "border-emerald-700 bg-emerald-600 text-white"
                              : stepStatus === "failed"
                              ? "border-red-700 bg-red-600 text-white"
                              : "border-[#240747] bg-[#240747] text-white"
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
                        className="flex items-center gap-1 shrink-0 opacity-75 group-hover:opacity-100 transition-opacity"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => handleMoveNode(index, -1)}
                          disabled={index === 0 || isActivelyRunning}
                          className="rounded-lg border border-[#240747]/20 p-1 text-[#240747] hover:bg-[#F0DCC8] disabled:opacity-30"
                        >
                          <ArrowUp className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveNode(index, 1)}
                          disabled={
                            index === draftFlow.nodes_json.length - 1 ||
                            isActivelyRunning
                          }
                          className="rounded-lg border border-[#240747]/20 p-1 text-[#240747] hover:bg-[#F0DCC8] disabled:opacity-30"
                        >
                          <ArrowDown className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveNode(node.id)}
                          disabled={isActivelyRunning}
                          className="rounded-lg border border-red-200 p-1 text-red-700 hover:bg-red-50 disabled:opacity-30"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>

                    {(stepLog || stepStatus === "queued") && (
                      <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl bg-[#FAF7F4] border border-[#240747]/10 px-2.5 py-1.5 text-[10px]">
                        <span className="truncate font-semibold text-[#433A4D]">
                          {stepLog ? stepLog.summary : "Waiting for previous step..."}
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {stepItemsCount > 0 && (
                            <span className="rounded-full bg-[#240747] px-1.5 py-0.5 text-[9px] font-black text-white">
                              {stepItemsCount}
                            </span>
                          )}
                          <span
                            className={`font-black uppercase ${
                              stepStatus === "running"
                                ? "text-[#D96B08]"
                                : stepStatus === "completed"
                                ? "text-emerald-700"
                                : stepStatus === "failed"
                                ? "text-red-700"
                                : "text-stone-500"
                            }`}
                          >
                            {stepStatus === "running"
                              ? "Live..."
                              : stepStatus === "completed"
                              ? `${stepLog?.durationMs ?? 0}ms`
                              : stepStatus}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

                  {index < draftFlow.nodes_json.length - 1 && (
                    <div className="flex justify-center py-0.5">
                      <div
                        className={`h-4 w-0.5 ${
                          stepStatus === "completed"
                            ? "bg-emerald-500"
                            : stepStatus === "running"
                            ? "bg-[#F6851B] animate-pulse"
                            : "bg-[#240747]/25"
                        }`}
                      />
                    </div>
                  )}
                </React.Fragment>
              );
            })}
          </div>

          {/* Compact Add Function Block Drawer */}
          <div className="pt-2">
            <button
              type="button"
              onClick={() => setShowAddBlockMenu((prev) => !prev)}
              className="w-full inline-flex items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#240747]/40 bg-white/80 py-2.5 text-xs font-black uppercase tracking-wider text-[#240747] hover:border-[#240747] hover:bg-white transition"
            >
              <Plus className="h-4 w-4 text-[#F6851B]" />
              {showAddBlockMenu ? "Close Function Blocks" : "Add Function Step"}
            </button>

            {showAddBlockMenu && (
              <div className="mt-2.5 grid grid-cols-1 gap-2 rounded-2xl border-2 border-[#240747] bg-white p-3 shadow-[4px_4px_0_#240747]">
                {FLOW_FUNCTION_CATALOG.map((meta) => {
                  const Icon = FUNCTION_ICON_MAP[meta.key];
                  return (
                    <button
                      key={meta.key}
                      type="button"
                      onClick={() => handleAddFunctionNode(meta)}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[#240747]/15 bg-[#FAF7F4] px-3 py-2 text-left hover:border-[#240747] hover:bg-[#F9EFE9]"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Icon className="h-3.5 w-3.5 shrink-0 text-[#F6851B]" />
                        <span className="truncate text-xs font-black text-[#240747]">
                          {meta.title}
                        </span>
                      </div>
                      <span
                        className={`shrink-0 rounded-full border px-2 py-0.5 text-[9px] font-black uppercase ${
                          CATEGORY_COLORS[meta.category]
                        }`}
                      >
                        {meta.category}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right Zone (7 cols): Unified Step & History Inspector */}
        <div className="lg:col-span-7 rounded-3xl border-2 border-[#240747] bg-[#FFFFFF] p-5 shadow-[6px_6px_0_#240747] space-y-5">
          {/* Inspector Segmented Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#240747]/10 pb-3.5">
            <div className="flex flex-wrap gap-1.5 rounded-2xl bg-[#FAF7F4] p-1 border border-[#240747]/15">
              <button
                type="button"
                onClick={() => setInspectorTab("feed")}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-black uppercase tracking-wider transition ${
                  inspectorTab === "feed"
                    ? "bg-[#240747] text-white shadow-sm"
                    : "text-[#240747] hover:bg-white"
                }`}
              >
                <Activity className="h-3.5 w-3.5 text-[#F6851B]" />
                Step Feed
                {selectedStepItems.length > 0 && (
                  <span className="rounded-full bg-[#F6851B] px-1.5 py-0.5 text-[10px] text-[#1E1926]">
                    {selectedStepItems.length}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setInspectorTab("config")}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-black uppercase tracking-wider transition ${
                  inspectorTab === "config"
                    ? "bg-[#240747] text-white shadow-sm"
                    : "text-[#240747] hover:bg-white"
                }`}
              >
                <Settings2 className="h-3.5 w-3.5 text-[#F6851B]" />
                Configure Step
              </button>

              <button
                type="button"
                onClick={() => setInspectorTab("history")}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-black uppercase tracking-wider transition ${
                  inspectorTab === "history"
                    ? "bg-[#240747] text-white shadow-sm"
                    : "text-[#240747] hover:bg-white"
                }`}
              >
                <History className="h-3.5 w-3.5 text-[#F6851B]" />
                Run History ({flowRuns.length})
              </button>
            </div>

            {activeRun && (
              <span className="text-[11px] font-bold text-[#5C5266]">
                Inspecting:{" "}
                <strong className="text-[#240747]">
                  {activeRun.dry_run ? "Dry Run" : "Live Run"} ·{" "}
                  {new Date(activeRun.started_at).toLocaleString("en-IN", {
                    timeZone: "Asia/Kolkata",
                    day: "2-digit",
                    month: "short",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </strong>
              </span>
            )}
          </div>

          {/* Inspector View 1: Live & Recorded Step Processed Companies */}
          {inspectorTab === "feed" && (
            <StepFeedInspector
              selectedNode={selectedNode}
              stepLog={selectedStepLog}
              items={selectedStepItems}
              activeRun={activeRun}
              prospects={prospects}
              onSelectLead={onSelectLead}
              onOpenConfig={() => setInspectorTab("config")}
            />
          )}

          {/* Inspector View 2: Clean Compact Step Configurator */}
          {inspectorTab === "config" && selectedNode && (
            <StepConfigurator
              node={selectedNode}
              onUpdateNode={handleUpdateSelectedNode}
              onUpdateConfig={handleUpdateSelectedNodeConfig}
            />
          )}

          {/* Inspector View 3: Complete Run History */}
          {inspectorTab === "history" && (
            <RunHistoryPanel
              runs={flowRuns}
              selectedRunId={activeRun?.id || null}
              onSelectRun={(runId) => {
                setSelectedRunId(runId);
                setInspectorTab("feed");
              }}
            />
          )}
        </div>
      </div>
    </div>
  );
}

function StepFeedInspector({
  selectedNode,
  stepLog,
  items,
  activeRun,
  prospects,
  onSelectLead,
  onOpenConfig,
}: {
  selectedNode: FlowNode | null;
  stepLog?: FlowStepLog;
  items: FlowStepProcessedItem[];
  activeRun: LeadAutomationRunRow | null;
  prospects: EnrichedProspect[];
  onSelectLead: (lead: EnrichedProspect) => void;
  onOpenConfig: () => void;
}) {
  const metrics: Partial<FlowRunSummaryMetrics> =
    activeRun?.summary_metrics_json ?? {};
  const candidatesFallback = Array.isArray(metrics.candidatePreview)
    ? metrics.candidatePreview
    : [];

  return (
    <div className="space-y-4">
      {/* Run KPI Strip */}
      {activeRun && (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {[
            { label: "Applicable", value: metrics.discoveredCount ?? 0 },
            { label: "Filtered Out", value: metrics.rejectedCount ?? 0 },
            { label: "Stored CRM", value: metrics.storedLeadCount ?? 0 },
            {
              label: "Sent / Queued",
              value: (metrics.sentCount ?? 0) + (metrics.digestQueuedCount ?? 0),
            },
          ].map((k) => (
            <div
              key={k.label}
              className="rounded-2xl border border-[#240747]/15 bg-[#FAF7F4] px-3 py-2.5 text-center"
            >
              <div className="font-display text-lg font-black text-[#240747]">
                {k.value}
              </div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#5C5266]">
                {k.label}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Selected Step Header */}
      {selectedNode && (
        <div className="rounded-2xl border-2 border-[#240747]/20 bg-[#F9EFE9]/60 p-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-black text-[#240747]">
                {selectedNode.label}
              </span>
              {stepLog && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-black uppercase ${
                    stepLog.status === "running"
                      ? "bg-[#F6851B] text-[#1E1926] animate-pulse"
                      : stepLog.status === "completed"
                      ? "bg-emerald-100 text-emerald-900"
                      : stepLog.status === "failed"
                      ? "bg-red-100 text-red-800"
                      : "bg-stone-200 text-stone-700"
                  }`}
                >
                  {stepLog.status}
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-[#433A4D]">
              {stepLog?.summary || summarizeNodeConfig(selectedNode)}
            </p>
            {stepLog?.error && (
              <p className="mt-1.5 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-semibold text-red-800">
                Error: {stepLog.error}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onOpenConfig}
            className="rounded-xl border border-[#240747]/30 bg-white px-3 py-1.5 text-[11px] font-black text-[#240747] hover:bg-[#FAF7F4]"
          >
            Edit Step
          </button>
        </div>
      )}

      {/* Processed Companies Feed */}
      {items.length > 0 ? (
        <div className="space-y-2 max-h-[520px] overflow-y-auto pr-1">
          {items.map((item) => {
            const matchingLead = prospects.find(
              (p) =>
                p.id === item.id ||
                (item.email &&
                  p.email.toLowerCase() === item.email.toLowerCase()) ||
                (item.website && p.website === item.website)
            );
            const badgeClass =
              item.outcome === "processing"
                ? "bg-[#F6851B] text-[#1E1926] animate-pulse"
                : item.outcome === "matched" ||
                  item.outcome === "stored" ||
                  item.outcome === "sent"
                ? "bg-emerald-100 text-emerald-900"
                : item.outcome === "queued" || item.outcome === "drafted"
                ? "bg-indigo-100 text-indigo-900"
                : item.outcome === "duplicate"
                ? "bg-amber-100 text-amber-950"
                : "bg-stone-200 text-stone-700";

            return (
              <div
                key={`${item.id}-${item.outcome}`}
                className={`rounded-2xl border p-3.5 text-xs transition ${
                  item.outcome === "processing"
                    ? "border-[#F6851B] bg-[#FFF8F0]"
                    : item.outcome === "matched" ||
                      item.outcome === "stored" ||
                      item.outcome === "sent" ||
                      item.outcome === "queued"
                    ? "border-emerald-200 bg-white"
                    : "border-[#240747]/15 bg-[#FAF7F4]"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-sm font-black text-[#240747]">
                        {item.companyName}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-black uppercase ${badgeClass}`}
                      >
                        {item.outcome}
                      </span>
                      {item.matchedTheme && item.matchedTheme !== "Not Applicable" && (
                        <span className="rounded-full bg-[#240747] px-2 py-0.5 text-[10px] font-bold text-[#F9EFE9]">
                          {item.matchedTheme}
                        </span>
                      )}
                      {item.icpScore !== undefined && item.icpScore !== null && (
                        <span className="text-[10px] font-black text-[#5C5266]">
                          ICP {item.icpScore}/100
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-[11px] text-[#433A4D]">{item.reason}</p>
                  </div>

                  {item.website && (
                    <a
                      href={item.website}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-[#240747]/20 bg-[#FAF7F4] px-2 py-1 text-[10px] font-bold text-[#240747] hover:bg-[#F9EFE9]"
                    >
                      Site <ExternalLink className="h-2.5 w-2.5" />
                    </a>
                  )}
                </div>

                {(item.email || item.phone || item.city) && (
                  <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-[#5C5266]">
                    {item.city && <span>{item.city}</span>}
                    {item.email && (
                      <span className="inline-flex items-center gap-1 font-semibold text-[#1E1926]">
                        <Mail className="h-3 w-3 text-[#F6851B]" />
                        {item.email}
                        {item.mxVerified && (
                          <span className="text-[9px] font-black text-emerald-700">
                            (MX)
                          </span>
                        )}
                      </span>
                    )}
                    {item.phone && <span>{item.phone}</span>}
                  </div>
                )}

                {item.acquisitionAngle && (
                  <p className="mt-1.5 rounded-xl bg-[#F9EFE9] px-2.5 py-1.5 text-[11px] font-medium text-[#240747]">
                    <strong>Target Angle:</strong> {item.acquisitionAngle}
                  </p>
                )}

                {matchingLead && (
                  <button
                    type="button"
                    onClick={() => onSelectLead(matchingLead)}
                    className="mt-2 text-[11px] font-black text-[#F6851B] hover:underline"
                  >
                    Open CRM Dossier &rarr;
                  </button>
                )}
              </div>
            );
          })}
        </div>
      ) : candidatesFallback.length > 0 ? (
        <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
          {candidatesFallback.map((c) => (
            <div
              key={c.website}
              className="rounded-2xl border border-[#240747]/15 bg-[#FAF7F4] p-3 text-xs"
            >
              <div className="flex items-center justify-between">
                <span className="font-black text-[#240747]">{c.companyName}</span>
                <span className="text-[10px] font-bold text-[#5C5266]">
                  {c.city} · ICP {c.icpScore ?? 0}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-[#5C5266]">
                {c.primaryEmail || "No email"} · {c.applicableOffering || c.niche}
              </p>
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-2xl border-2 border-dashed border-[#240747]/20 bg-[#FAF7F4] p-8 text-center text-xs text-[#5C5266]">
          Click <strong>Dry Run</strong> to preview discovered companies live, or <strong>Run Flow Now</strong> to store applicable companies into CRM &amp; Outbound Approvals.
        </div>
      )}
    </div>
  );
}

function RunHistoryPanel({
  runs,
  selectedRunId,
  onSelectRun,
}: {
  runs: LeadAutomationRunRow[];
  selectedRunId: string | null;
  onSelectRun: (runId: string) => void;
}) {
  if (runs.length === 0) {
    return (
      <div className="rounded-2xl border-2 border-dashed border-[#240747]/20 bg-[#FAF7F4] p-8 text-center text-xs text-[#5C5266]">
        No historical runs recorded yet. Execute a <strong>Dry Run</strong> or <strong>Run Flow Now</strong> to start building history.
      </div>
    );
  }

  return (
    <div className="space-y-2.5 max-h-[560px] overflow-y-auto pr-1">
      {runs.map((run) => {
        const m: Partial<FlowRunSummaryMetrics> = run.summary_metrics_json ?? {};
        const isSelected = run.id === selectedRunId;
        return (
          <button
            key={run.id}
            type="button"
            onClick={() => onSelectRun(run.id)}
            className={`w-full text-left rounded-2xl border-2 p-3.5 transition ${
              isSelected
                ? "border-[#240747] bg-[#F9EFE9] shadow-[3px_3px_0_#F6851B]"
                : "border-[#240747]/20 bg-[#FAF7F4] hover:border-[#240747] hover:bg-white"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-black uppercase ${
                    run.status === "completed"
                      ? "bg-emerald-100 text-emerald-900"
                      : run.status === "running"
                      ? "bg-[#F6851B] text-[#1E1926] animate-pulse"
                      : "bg-red-100 text-red-800"
                  }`}
                >
                  {run.status}
                </span>
                <span className="rounded-full bg-[#240747] px-2 py-0.5 text-[10px] font-black text-white">
                  {run.dry_run ? "DRY RUN" : "LIVE"}
                </span>
                <span className="text-[11px] font-bold text-[#5C5266]">
                  {run.trigger_source}
                </span>
              </div>
              <span className="text-[11px] font-semibold text-[#5C5266]">
                {new Date(run.started_at).toLocaleString("en-IN", {
                  timeZone: "Asia/Kolkata",
                })}
              </span>
            </div>

            <div className="mt-2 flex flex-wrap gap-3 text-[11px] font-bold text-[#240747]">
              <span>Applicable: {m.discoveredCount ?? 0}</span>
              <span>Filtered: {m.rejectedCount ?? 0}</span>
              <span>Stored: {m.storedLeadCount ?? 0}</span>
              <span>Sent: {m.sentCount ?? 0}</span>
              <span>Queued: {m.digestQueuedCount ?? 0}</span>
            </div>
          </button>
        );
      })}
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

  const toggleArrayItem = (
    key: string,
    value: string,
    defaults: readonly string[]
  ) => {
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
            className="w-full rounded-xl border-2 border-[#240747]/30 bg-[#FAF7F4] px-3 py-2 text-xs font-bold text-[#1E1926]"
          />
        </div>
        <label className="mt-4 inline-flex cursor-pointer items-center gap-2 rounded-xl border-2 border-[#240747]/30 bg-[#F9EFE9] px-3 py-2 text-xs font-black text-[#240747]">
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
        <div className="space-y-4">
          <div>
            <label className="block text-[10px] font-black uppercase tracking-wider text-[#5C5266] mb-1.5">
              Target Cities
            </label>
            <div className="flex flex-wrap gap-2">
              {TARGET_CITIES.map((city) => {
                const selected = (
                  Array.isArray(cfg.cities) ? cfg.cities : [...TARGET_CITIES]
                ).includes(city);
                return (
                  <button
                    key={city}
                    type="button"
                    onClick={() => toggleArrayItem("cities", city, TARGET_CITIES)}
                    className={`rounded-xl border-2 px-3 py-1.5 text-xs font-black transition ${
                      selected
                        ? "border-[#240747] bg-[#240747] text-white"
                        : "border-[#240747]/20 bg-[#FAF7F4] text-[#5C5266]"
                    }`}
                  >
                    {city}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-black uppercase tracking-wider text-[#5C5266] mb-1.5">
              Target Niches (Rooted Inspect · ML Training · Edge AI)
            </label>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {TARGET_INSPECTION_NICHES.map((niche) => {
                const selected = (
                  Array.isArray(cfg.niches)
                    ? cfg.niches
                    : [...TARGET_INSPECTION_NICHES]
                ).includes(niche);
                return (
                  <button
                    key={niche}
                    type="button"
                    onClick={() =>
                      toggleArrayItem("niches", niche, TARGET_INSPECTION_NICHES)
                    }
                    className={`rounded-xl border px-3 py-2 text-left text-xs font-bold transition ${
                      selected
                        ? "border-[#240747] bg-[#F9EFE9] text-[#240747]"
                        : "border-[#240747]/15 bg-[#FAF7F4] text-[#5C5266]"
                    }`}
                  >
                    {selected ? "✓ " : "+ "}
                    {niche}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-[10px] font-black uppercase tracking-wider text-[#5C5266] mb-1">
                Target Applicable Companies / Run
              </label>
              <input
                type="number"
                min={1}
                max={40}
                value={typeof cfg.maxResults === "number" ? cfg.maxResults : 10}
                onChange={(e) =>
                  onUpdateConfig(
                    "maxResults",
                    Math.max(1, Math.min(40, Number(e.target.value) || 10))
                  )
                }
                className="w-full rounded-xl border-2 border-[#240747]/30 bg-[#FAF7F4] px-3 py-2 text-xs font-bold"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-[10px] font-black uppercase tracking-wider text-[#5C5266]">
                Free Sources (Zero Paid APIs)
              </label>
              <div className="flex flex-wrap gap-2 text-xs font-bold">
                {[
                  { key: "useOverpass", label: "OSM Overpass" },
                  { key: "useWikidata", label: "Wikidata Mfg" },
                  { key: "useDuckDuckGo", label: "Wikipedia / Web" },
                ].map((src) => {
                  const on = cfg[src.key] !== false;
                  return (
                    <button
                      key={src.key}
                      type="button"
                      onClick={() => onUpdateConfig(src.key, !on)}
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-black ${
                        on
                          ? "border-[#240747] bg-[#F6851B] text-[#1E1926]"
                          : "border-[#240747]/20 bg-[#FAF7F4] text-[#5C5266]"
                      }`}
                    >
                      {src.label}
                    </button>
                  );
                })}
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
              className="w-full rounded-xl border-2 border-[#240747]/30 bg-[#FAF7F4] p-2.5 text-xs font-mono text-[#1E1926]"
            />
          </div>
        </div>
      )}

      {node.functionKey === "extract_contacts" && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="flex items-center justify-between rounded-xl border border-[#240747]/25 bg-[#FAF7F4] px-3 py-2.5 text-xs font-bold text-[#240747]">
            <span>Verify Domain MX</span>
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
              Crawl Workers (1–6)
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
              className="w-full rounded-xl border border-[#240747]/30 bg-[#FAF7F4] px-3 py-2 text-xs font-bold"
            />
          </div>
        </div>
      )}

      {node.functionKey === "deduplicate_and_store" && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-[10px] font-black uppercase tracking-wider text-[#5C5266] mb-1">
              Lead Type
            </label>
            <select
              value={typeof cfg.leadType === "string" ? cfg.leadType : "outbound"}
              onChange={(e) => onUpdateConfig("leadType", e.target.value)}
              className="w-full rounded-xl border border-[#240747]/30 bg-[#FAF7F4] px-3 py-2 text-xs font-bold"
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
              className="w-full rounded-xl border border-[#240747]/30 bg-[#FAF7F4] px-3 py-2 text-xs font-bold"
            >
              {CRM_STAGES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {node.functionKey === "score_icp" && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-[10px] font-black uppercase tracking-wider text-[#5C5266] mb-1">
              Min ICP Score (0–100)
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
              className="w-full rounded-xl border border-[#240747]/30 bg-[#FAF7F4] px-3 py-2 text-xs font-bold"
            />
          </div>
          <label className="mt-4 flex items-center justify-between rounded-xl border border-[#240747]/25 bg-[#FAF7F4] px-3 py-2 text-xs font-bold text-[#240747]">
            <span>Include Uncontacted Outbound</span>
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
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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
              className="w-full rounded-xl border border-[#240747]/30 bg-[#FAF7F4] px-3 py-2 text-xs font-bold"
            />
          </div>
          <label className="mt-4 flex items-center justify-between rounded-xl border border-[#240747]/25 bg-[#FAF7F4] px-3 py-2 text-xs font-bold text-[#240747]">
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
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-[10px] font-black uppercase tracking-wider text-[#5C5266] mb-1">
              Dispatch Mode
            </label>
            <select
              value={cfg.mode === "auto_send" ? "auto_send" : "approval_gate"}
              onChange={(e) => onUpdateConfig("mode", e.target.value)}
              className="w-full rounded-xl border border-[#240747]/30 bg-[#FAF7F4] px-3 py-2 text-xs font-bold"
            >
              <option value="approval_gate">
                Approval Gate (Outbound Approvals + Digest)
              </option>
              <option value="auto_send">
                Auto-Send (Direct via info@rootedai.co.in)
              </option>
            </select>
          </div>
          <div>
            <label className="block text-[10px] font-black uppercase tracking-wider text-[#5C5266] mb-1">
              Max Companies / Run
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
              className="w-full rounded-xl border border-[#240747]/30 bg-[#FAF7F4] px-3 py-2 text-xs font-bold"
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
            className="w-full rounded-xl border border-[#240747]/30 bg-[#FAF7F4] px-3 py-2 text-xs font-bold"
          />
        </div>
      )}
    </div>
  );
}

"use client";

import { useState } from "react";
import { Clock, GitBranch, Train, Pin, RotateCcw, Table2 } from "lucide-react";
import type {
  CourierStructuredData,
  DmStructuredData,
  PertCrashingStructuredData,
  PertStructuredData,
} from "@/types/decision-making";

interface StructuredDataCardProps {
  data: DmStructuredData;
  defaultExpanded?: boolean;
}

function isCourierData(data: DmStructuredData): data is CourierStructuredData {
  return Boolean(data && typeof data === "object" && "trains_jamshedpur_to_howrah" in data);
}

function isPertData(data: DmStructuredData): data is PertStructuredData {
  return Boolean(data && typeof data === "object" && "activity_times_minutes" in data);
}

function isPertCrashingData(
  data: DmStructuredData
): data is PertCrashingStructuredData {
  return Boolean(
    data &&
      typeof data === "object" &&
      "activities" in data &&
      "contract_terms" in data
  );
}

export function StructuredDataCard({
  data,
  defaultExpanded = true,
}: StructuredDataCardProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);

  if (!data) return null;

  if (isCourierData(data)) {
    return (
      <CourierWorkbench
        data={data}
        expanded={expanded}
        onToggle={() => setExpanded((prev) => !prev)}
      />
    );
  }

  if (isPertData(data)) {
    return (
      <PertWorkbench
        data={data}
        expanded={expanded}
        onToggle={() => setExpanded((prev) => !prev)}
      />
    );
  }

  if (isPertCrashingData(data)) {
    return (
      <PertCrashingWorkbench
        data={data}
        expanded={expanded}
        onToggle={() => setExpanded((prev) => !prev)}
      />
    );
  }

  return (
    <GenericStructuredWorkbench
      data={data}
      expanded={expanded}
      onToggle={() => setExpanded((prev) => !prev)}
    />
  );
}

function CourierWorkbench({
  data,
  expanded,
  onToggle,
}: {
  data: CourierStructuredData;
  expanded: boolean;
  onToggle: () => void;
}) {
  const [activeDir, setActiveDir] = useState<"j2h" | "h2j" | "both">("both");
  const [pinnedTrains, setPinnedTrains] = useState<string[]>([]);

  const togglePin = (trainId: string) => {
    setPinnedTrains((prev) =>
      prev.includes(trainId) ? prev.filter((t) => t !== trainId) : [...prev, trainId]
    );
  };

  const rules = data.travel_and_processing_rules;

  return (
    <div
      className="mt-4 rounded-xl border-2 border-[#240747] bg-[#F5E6C8] shadow-[4px_4px_0_#240747]"
      data-testid="structured-data-timetable"
    >
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-center justify-between px-4 py-3 text-left"
      >
        <span className="flex items-center gap-2 font-display text-sm font-extrabold uppercase tracking-wide text-[#240747]">
          <Train size={16} className="text-[#F6851B]" />
          Interactive Courier Timetable & Rules
        </span>
        <span className="font-mono text-xs font-bold uppercase text-[#240747] underline">
          {expanded ? "Collapse" : "Expand"}
        </span>
      </button>

      {expanded && (
        <div className="border-t-2 border-[#240747] bg-[#F9EFE9] p-4 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
            <div className="rounded-lg border-2 border-[#240747] bg-[#F0DCC8] p-2">
              <div className="font-mono text-[10px] uppercase opacity-70">Station ↔ Office</div>
              <div className="font-display font-bold text-[#240747] flex items-center gap-1">
                <Clock size={12} /> {rules.station_to_office_minutes} min each way
              </div>
            </div>
            <div className="rounded-lg border-2 border-[#240747] bg-[#F0DCC8] p-2">
              <div className="font-mono text-[10px] uppercase opacity-70">Intermediate Stop</div>
              <div className="font-display font-bold text-[#240747]">
                {rules.total_turnaround_at_intermediate_station_minutes} min total (40+10+40)
              </div>
            </div>
            <div className="col-span-2 sm:col-span-1 rounded-lg border-2 border-[#240747] bg-[#F5E6C8] p-2">
              <div className="font-mono text-[10px] uppercase opacity-70">Final Delivery</div>
              <div className="font-display font-bold text-[#240747]">
                {rules.total_time_at_final_delivery_station_minutes} min (40+10)
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: "both", label: "Both Routes" },
                  { id: "j2h", label: "Jamshedpur → Howrah" },
                  { id: "h2j", label: "Howrah → Jamshedpur" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveDir(tab.id)}
                  className={`rounded-md border-2 border-[#240747] px-2.5 py-1 font-mono text-[11px] font-bold transition-colors ${
                    activeDir === tab.id
                      ? "bg-[#240747] text-[#F9EFE9]"
                      : "bg-[#F0DCC8] text-[#240747] hover:bg-[#F5E6C8]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            {pinnedTrains.length > 0 && (
              <button
                type="button"
                onClick={() => setPinnedTrains([])}
                className="flex items-center gap-1 font-mono text-[11px] font-bold text-[#240747] underline"
              >
                <RotateCcw size={12} /> Clear Pins ({pinnedTrains.length})
              </button>
            )}
          </div>

          <p className="font-mono text-[11px] text-[#240747]/70">
            Tip: Click any train row to pin & highlight it while tracing connections.
          </p>

          {(activeDir === "both" || activeDir === "j2h") && (
            <div>
              <h4 className="mb-1.5 font-mono text-xs font-bold uppercase tracking-wider text-[#240747]">
                Jamshedpur → Kharagpur → Howrah
              </h4>
              <div className="overflow-x-auto rounded-lg border-2 border-[#240747]">
                <table className="w-full min-w-[340px] text-left font-mono text-xs">
                  <thead className="bg-[#240747] text-[#F9EFE9]">
                    <tr>
                      <th className="px-2.5 py-2 whitespace-nowrap">Train</th>
                      <th className="px-2.5 py-2 whitespace-nowrap">Jamshedpur</th>
                      <th className="px-2.5 py-2 whitespace-nowrap">Kharagpur</th>
                      <th className="px-2.5 py-2 whitespace-nowrap">Howrah</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.trains_jamshedpur_to_howrah.map((row) => {
                      const pinned = pinnedTrains.includes(row.train);
                      return (
                        <tr
                          key={row.train}
                          onClick={() => togglePin(row.train)}
                          className={`cursor-pointer border-t border-[#240747]/20 transition-colors ${
                            pinned
                              ? "bg-[#F6851B]/30 font-bold"
                              : "bg-[#F9EFE9] hover:bg-[#F5E6C8]"
                          }`}
                        >
                          <td className="px-2.5 py-1.5 flex items-center gap-1 font-bold">
                            <Pin
                              size={11}
                              className={pinned ? "text-[#F6851B]" : "opacity-30"}
                            />
                            {row.train}
                          </td>
                          <td className="px-2.5 py-1.5">{row["Jamshedpur Station"]}</td>
                          <td className="px-2.5 py-1.5">{row["Kharagpur Station"]}</td>
                          <td className="px-2.5 py-1.5">{row["Howrah Station"]}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {(activeDir === "both" || activeDir === "h2j") && (
            <div>
              <h4 className="mb-1.5 font-mono text-xs font-bold uppercase tracking-wider text-[#240747]">
                Howrah → Kharagpur → Jamshedpur
              </h4>
              <div className="overflow-x-auto rounded-lg border-2 border-[#240747]">
                <table className="w-full min-w-[340px] text-left font-mono text-xs">
                  <thead className="bg-[#240747] text-[#F9EFE9]">
                    <tr>
                      <th className="px-2.5 py-2 whitespace-nowrap">Train</th>
                      <th className="px-2.5 py-2 whitespace-nowrap">Howrah</th>
                      <th className="px-2.5 py-2 whitespace-nowrap">Kharagpur</th>
                      <th className="px-2.5 py-2 whitespace-nowrap">Jamshedpur</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.trains_howrah_to_jamshedpur.map((row) => {
                      const pinned = pinnedTrains.includes(row.train);
                      return (
                        <tr
                          key={row.train}
                          onClick={() => togglePin(row.train)}
                          className={`cursor-pointer border-t border-[#240747]/20 transition-colors ${
                            pinned
                              ? "bg-[#F6851B]/30 font-bold"
                              : "bg-[#F9EFE9] hover:bg-[#F5E6C8]"
                          }`}
                        >
                          <td className="px-2.5 py-1.5 flex items-center gap-1 font-bold">
                            <Pin
                              size={11}
                              className={pinned ? "text-[#F6851B]" : "opacity-30"}
                            />
                            {row.train}
                          </td>
                          <td className="px-2.5 py-1.5">{row["Howrah Station"]}</td>
                          <td className="px-2.5 py-1.5">{row["Kharagpur Station"]}</td>
                          <td className="px-2.5 py-1.5">{row["Jamshedpur Station"]}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

const NODE_COORDS: Record<string, { x: number; y: number }> = {
  A: { x: 40, y: 75 },
  B: { x: 120, y: 35 },
  D: { x: 205, y: 35 },
  F: { x: 290, y: 35 },
  G: { x: 375, y: 35 },
  C: { x: 120, y: 115 },
  E: { x: 205, y: 115 },
  H: { x: 290, y: 115 },
  I: { x: 455, y: 75 },
};

const CRASHING_NODE_COORDS: Record<string, { x: number; y: number }> = {
  A: { x: 45, y: 85 },
  B: { x: 155, y: 30 },
  C: { x: 155, y: 85 },
  D: { x: 155, y: 140 },
  E: { x: 285, y: 30 },
  F: { x: 285, y: 112 },
  G: { x: 415, y: 85 },
};

function PertNetworkSvg({
  nodes,
  edges,
  coords,
  viewBox = "0 0 500 150",
  activePathNodes,
}: {
  nodes: string[];
  edges: [string, string][];
  coords: Record<string, { x: number; y: number }>;
  viewBox?: string;
  activePathNodes: Set<string> | null;
}) {
  return (
    <div className="overflow-x-auto rounded-lg border-2 border-[#240747] bg-white p-2">
      <svg
        viewBox={viewBox}
        className="w-full min-w-[280px] h-auto"
        role="img"
        aria-label="PERT/CPM Activity Network Diagram"
      >
        <defs>
          <marker
            id="pert-arrow"
            markerWidth="8"
            markerHeight="8"
            refX="14"
            refY="3"
            orient="auto"
          >
            <path d="M0,0 L0,6 L7,3 z" fill="#240747" />
          </marker>
          <marker
            id="pert-arrow-active"
            markerWidth="8"
            markerHeight="8"
            refX="14"
            refY="3"
            orient="auto"
          >
            <path d="M0,0 L0,6 L7,3 z" fill="#F6851B" />
          </marker>
        </defs>

        {edges.map(([from, to]) => {
          const p1 = coords[from];
          const p2 = coords[to];
          if (!p1 || !p2) return null;
          const isActive =
            activePathNodes !== null &&
            activePathNodes.has(from) &&
            activePathNodes.has(to);
          return (
            <line
              key={`${from}-${to}`}
              x1={p1.x}
              y1={p1.y}
              x2={p2.x}
              y2={p2.y}
              stroke={isActive ? "#F6851B" : "#240747"}
              strokeWidth={isActive ? 3 : 1.75}
              strokeOpacity={activePathNodes && !isActive ? 0.25 : 1}
              markerEnd={isActive ? "url(#pert-arrow-active)" : "url(#pert-arrow)"}
            />
          );
        })}

        {nodes.map((node) => {
          const pos = coords[node];
          if (!pos) return null;
          const isActive = activePathNodes ? activePathNodes.has(node) : false;
          const isDimmed = activePathNodes !== null && !isActive;
          return (
            <g key={node} opacity={isDimmed ? 0.35 : 1}>
              <circle
                cx={pos.x}
                cy={pos.y}
                r={16}
                fill={isActive ? "#F6851B" : "#F5E6C8"}
                stroke="#240747"
                strokeWidth={2.5}
              />
              <text
                x={pos.x}
                y={pos.y + 4}
                textAnchor="middle"
                fontSize="12"
                fontWeight="800"
                fill="#240747"
                fontFamily="monospace"
              >
                {node}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function PertWorkbench({
  data,
  expanded,
  onToggle,
}: {
  data: PertStructuredData;
  expanded: boolean;
  onToggle: () => void;
}) {
  const [selectedPathIdx, setSelectedPathIdx] = useState<number | null>(null);
  const activePathNodes =
    selectedPathIdx !== null
      ? new Set(data.network_diagram.parallel_paths[selectedPathIdx] ?? [])
      : null;

  return (
    <div
      className="mt-4 rounded-xl border-2 border-[#240747] bg-[#F5E6C8] shadow-[4px_4px_0_#240747]"
      data-testid="structured-data-pert"
    >
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-center justify-between px-4 py-3 text-left"
      >
        <span className="flex items-center gap-2 font-display text-sm font-extrabold uppercase tracking-wide text-[#240747]">
          <GitBranch size={16} className="text-[#F6851B]" />
          PERT / CPM Activity Network & Times
        </span>
        <span className="font-mono text-xs font-bold uppercase text-[#240747] underline">
          {expanded ? "Collapse" : "Expand"}
        </span>
      </button>

      {expanded && (
        <div className="border-t-2 border-[#240747] bg-[#F9EFE9] p-4 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[11px] font-bold uppercase text-[#240747]/70">
              Trace Path:
            </span>
            <button
              type="button"
              onClick={() => setSelectedPathIdx(null)}
              className={`rounded-md border-2 border-[#240747] px-2.5 py-1 font-mono text-[11px] font-bold ${
                selectedPathIdx === null
                  ? "bg-[#240747] text-[#F9EFE9]"
                  : "bg-[#F0DCC8] text-[#240747]"
              }`}
            >
              All Activities
            </button>
            {data.network_diagram.parallel_paths.map((pathArr, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setSelectedPathIdx(idx)}
                className={`rounded-md border-2 border-[#240747] px-2.5 py-1 font-mono text-[11px] font-bold ${
                  selectedPathIdx === idx
                    ? "bg-[#F6851B] text-[#240747]"
                    : "bg-[#F0DCC8] text-[#240747] hover:bg-[#F5E6C8]"
                }`}
              >
                Path {idx + 1}: {pathArr.join("→")}
              </button>
            ))}
          </div>

          <PertNetworkSvg
            nodes={data.network_diagram.nodes}
            edges={data.network_diagram.edges}
            coords={NODE_COORDS}
            activePathNodes={activePathNodes}
          />

          <div className="overflow-x-auto rounded-lg border-2 border-[#240747]">
            <table className="w-full text-left font-mono text-xs">
              <thead className="bg-[#240747] text-[#F9EFE9]">
                <tr>
                  <th className="px-2.5 py-2">Activity</th>
                  <th className="px-2.5 py-2">Optimistic (16.7%)</th>
                  <th className="px-2.5 py-2">Most Likely (66.7%)</th>
                  <th className="px-2.5 py-2">Pessimistic (16.7%)</th>
                </tr>
              </thead>
              <tbody>
                {data.activity_times_minutes.map((row) => {
                  const highlighted = activePathNodes
                    ? activePathNodes.has(row.activity)
                    : false;
                  return (
                    <tr
                      key={row.activity}
                      className={`border-t border-[#240747]/20 ${
                        highlighted
                          ? "bg-[#F6851B]/25 font-bold"
                          : activePathNodes
                          ? "bg-[#F9EFE9] opacity-50"
                          : "bg-[#F9EFE9]"
                      }`}
                    >
                      <td className="px-2.5 py-1.5 font-bold">{row.activity}</td>
                      <td className="px-2.5 py-1.5">{row["optimistic_16.666pct"]} min</td>
                      <td className="px-2.5 py-1.5">{row["most_likely_66.666pct"]} min</td>
                      <td className="px-2.5 py-1.5">{row["pessimistic_16.666pct"]} min</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function PertCrashingWorkbench({
  data,
  expanded,
  onToggle,
}: {
  data: PertCrashingStructuredData;
  expanded: boolean;
  onToggle: () => void;
}) {
  const [selectedPathIdx, setSelectedPathIdx] = useState<number | null>(null);
  const parsedPaths = data.network_diagram.paths.map((p) => ({
    ...p,
    nodes: p.path.split("->").map((s) => s.trim()),
  }));

  const activePathNodes =
    selectedPathIdx !== null
      ? new Set(parsedPaths[selectedPathIdx]?.nodes ?? [])
      : null;

  return (
    <div
      className="mt-4 rounded-xl border-2 border-[#240747] bg-[#F5E6C8] shadow-[4px_4px_0_#240747]"
      data-testid="structured-data-pert-crashing"
    >
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-center justify-between px-4 py-3 text-left"
      >
        <span className="flex items-center gap-2 font-display text-sm font-extrabold uppercase tracking-wide text-[#240747]">
          <GitBranch size={16} className="text-[#F6851B]" />
          PERT / CPM Crashing Network & Cost Table
        </span>
        <span className="font-mono text-xs font-bold uppercase text-[#240747] underline">
          {expanded ? "Collapse" : "Expand"}
        </span>
      </button>

      {expanded && (
        <div className="border-t-2 border-[#240747] bg-[#F9EFE9] p-4 space-y-4">
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-lg border-2 border-[#240747] bg-[#F0DCC8] p-2.5">
              <div className="font-mono text-[10px] uppercase opacity-70">Target Deadline</div>
              <div className="font-display font-bold text-[#240747]">
                {data.contract_terms.target_deadline_days} days
              </div>
            </div>
            <div className="rounded-lg border-2 border-[#240747] bg-rose-100 p-2.5">
              <div className="font-mono text-[10px] uppercase opacity-70">Delay SLA Penalty</div>
              <div className="font-display font-bold text-rose-900">
                ₹{data.contract_terms.delay_penalty_per_day_lakhs} lakh / day
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[11px] font-bold uppercase text-[#240747]/70">
              Trace Path:
            </span>
            <button
              type="button"
              onClick={() => setSelectedPathIdx(null)}
              className={`rounded-md border-2 border-[#240747] px-2.5 py-1 font-mono text-[11px] font-bold ${
                selectedPathIdx === null
                  ? "bg-[#240747] text-[#F9EFE9]"
                  : "bg-[#F0DCC8] text-[#240747]"
              }`}
            >
              All Paths
            </button>
            {parsedPaths.map((p, idx) => (
              <button
                key={p.path}
                type="button"
                onClick={() => setSelectedPathIdx(idx)}
                className={`rounded-md border-2 border-[#240747] px-2.5 py-1 font-mono text-[11px] font-bold ${
                  selectedPathIdx === idx
                    ? "bg-[#F6851B] text-[#240747]"
                    : "bg-[#F0DCC8] text-[#240747] hover:bg-[#F5E6C8]"
                }`}
              >
                P{idx + 1}: {p.nodes.join("→")} ({p.normal_duration_days}d)
              </button>
            ))}
          </div>

          <PertNetworkSvg
            nodes={data.network_diagram.nodes}
            edges={data.network_diagram.edges}
            coords={CRASHING_NODE_COORDS}
            viewBox="0 0 470 170"
            activePathNodes={activePathNodes}
          />

          <div className="overflow-x-auto rounded-lg border-2 border-[#240747]">
            <table className="w-full text-left font-mono text-xs">
              <thead className="bg-[#240747] text-[#F9EFE9]">
                <tr>
                  <th className="px-2.5 py-2">Activity</th>
                  <th className="px-2.5 py-2">Normal Days</th>
                  <th className="px-2.5 py-2">Max Crash</th>
                  <th className="px-2.5 py-2">Crash Cost / Day</th>
                </tr>
              </thead>
              <tbody>
                {data.activities.map((row) => {
                  const highlighted = activePathNodes
                    ? activePathNodes.has(row.activity)
                    : false;
                  return (
                    <tr
                      key={row.activity}
                      className={`border-t border-[#240747]/20 ${
                        highlighted
                          ? "bg-[#F6851B]/25 font-bold"
                          : activePathNodes
                          ? "bg-[#F9EFE9] opacity-50"
                          : "bg-[#F9EFE9]"
                      }`}
                    >
                      <td className="px-2.5 py-1.5 font-bold">{row.activity}</td>
                      <td className="px-2.5 py-1.5">{row.normal_days} days</td>
                      <td className="px-2.5 py-1.5">{row.max_crash_days} days</td>
                      <td className="px-2.5 py-1.5">
                        {row.crash_cost_per_day_lakhs !== null
                          ? `₹${row.crash_cost_per_day_lakhs}L`
                          : "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function formatStructuredHeading(rawKey: string): string {
  return rawKey
    .replace(/_/g, " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function formatCellValue(val: unknown): string {
  if (val === null || val === undefined) return "—";
  if (typeof val === "number") return val.toLocaleString("en-IN");
  if (typeof val === "string" || typeof val === "boolean") return String(val);
  if (Array.isArray(val)) return val.map((v) => formatCellValue(v)).join(", ");
  if (typeof val === "object") {
    return Object.entries(val as Record<string, unknown>)
      .map(([k, v]) => `${k}: ${formatCellValue(v)}`)
      .join(" | ");
  }
  return String(val);
}

function isPlainRecord(val: unknown): val is Record<string, unknown> {
  return Boolean(val && typeof val === "object" && !Array.isArray(val));
}

function isNestedMatrix(val: unknown): val is Record<string, Record<string, unknown>> {
  if (!isPlainRecord(val)) return false;
  const entries = Object.values(val);
  return entries.length > 0 && entries.every((row) => isPlainRecord(row));
}

function GenericStructuredWorkbench({
  data,
  expanded,
  onToggle,
}: {
  data: Record<string, unknown>;
  expanded: boolean;
  onToggle: () => void;
}) {
  const entries = Object.entries(data);
  const scalarEntries = entries.filter(
    ([, v]) => typeof v === "string" || typeof v === "number" || typeof v === "boolean"
  );
  const complexEntries = entries.filter(
    ([, v]) => typeof v === "object" && v !== null
  );

  return (
    <div
      className="mt-4 rounded-xl border-2 border-[#240747] bg-[#F5E6C8] shadow-[4px_4px_0_#240747]"
      data-testid="structured-data-generic"
    >
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-center justify-between px-4 py-3 text-left"
      >
        <span className="flex items-center gap-2 font-display text-sm font-extrabold uppercase tracking-wide text-[#240747]">
          <Table2 size={16} className="text-[#F6851B]" />
          Quantitative Data Tables & Constraints
        </span>
        <span className="font-mono text-xs font-bold uppercase text-[#240747] underline">
          {expanded ? "Collapse" : "Expand"}
        </span>
      </button>

      {expanded && (
        <div className="border-t-2 border-[#240747] bg-[#F9EFE9] p-4 space-y-4">
          {scalarEntries.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {scalarEntries.map(([k, v]) => (
                <div
                  key={k}
                  className="rounded-lg border-2 border-[#240747] bg-[#F0DCC8] px-3 py-2"
                >
                  <div className="font-mono text-[10px] font-bold uppercase opacity-75">
                    {formatStructuredHeading(k)}
                  </div>
                  <div className="font-display text-sm font-black text-[#240747]">
                    {formatCellValue(v)}
                  </div>
                </div>
              ))}
            </div>
          )}

          {complexEntries.map(([sectionKey, sectionVal]) => {
            if (Array.isArray(sectionVal)) {
              if (sectionVal.length === 0) return null;
              if (sectionVal.every((item) => isPlainRecord(item))) {
                const rows = sectionVal as Record<string, unknown>[];
                const columns = Array.from(
                  new Set(rows.flatMap((r) => Object.keys(r)))
                );
                return (
                  <div key={sectionKey} className="space-y-1.5">
                    <div className="font-mono text-[11px] font-black uppercase tracking-wider text-[#240747]">
                      {formatStructuredHeading(sectionKey)}
                    </div>
                    <div className="overflow-x-auto rounded-lg border-2 border-[#240747]">
                      <table className="w-full text-left font-mono text-xs">
                        <thead className="bg-[#240747] text-[#F9EFE9]">
                          <tr>
                            {columns.map((col) => (
                              <th key={col} className="px-2.5 py-2 whitespace-nowrap">
                                {formatStructuredHeading(col)}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {rows.map((row, idx) => (
                            <tr
                              key={idx}
                              className="border-t border-[#240747]/20 bg-[#F9EFE9]"
                            >
                              {columns.map((col) => (
                                <td key={col} className="px-2.5 py-2 align-top">
                                  {formatCellValue(row[col])}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              }

              return (
                <div
                  key={sectionKey}
                  className="rounded-lg border-2 border-[#240747] bg-[#F5E6C8] p-3 space-y-1.5"
                >
                  <div className="font-mono text-[11px] font-black uppercase tracking-wider text-[#240747]">
                    {formatStructuredHeading(sectionKey)}
                  </div>
                  <ul className="space-y-1 font-sans text-xs font-medium text-[#240747] list-disc pl-4">
                    {sectionVal.map((item, idx) => (
                      <li key={idx}>{formatCellValue(item)}</li>
                    ))}
                  </ul>
                </div>
              );
            }

            if (isNestedMatrix(sectionVal)) {
              const rowKeys = Object.keys(sectionVal);
              const colKeys = Array.from(
                new Set(rowKeys.flatMap((rk) => Object.keys(sectionVal[rk])))
              );
              return (
                <div key={sectionKey} className="space-y-1.5">
                  <div className="font-mono text-[11px] font-black uppercase tracking-wider text-[#240747]">
                    {formatStructuredHeading(sectionKey)}
                  </div>
                  <div className="overflow-x-auto rounded-lg border-2 border-[#240747]">
                    <table className="w-full text-left font-mono text-xs">
                      <thead className="bg-[#240747] text-[#F9EFE9]">
                        <tr>
                          <th className="px-2.5 py-2">From / To</th>
                          {colKeys.map((ck) => (
                            <th key={ck} className="px-2.5 py-2">
                              {ck}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {rowKeys.map((rk) => (
                          <tr
                            key={rk}
                            className="border-t border-[#240747]/20 bg-[#F9EFE9]"
                          >
                            <td className="px-2.5 py-1.5 font-black bg-[#F0DCC8]">
                              {rk}
                            </td>
                            {colKeys.map((ck) => (
                              <td key={ck} className="px-2.5 py-1.5">
                                {formatCellValue(sectionVal[rk][ck])}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            }

            if (isPlainRecord(sectionVal)) {
              return (
                <div
                  key={sectionKey}
                  className="rounded-lg border-2 border-[#240747] bg-[#F0DCC8] p-3 space-y-2"
                >
                  <div className="font-mono text-[11px] font-black uppercase tracking-wider text-[#240747]">
                    {formatStructuredHeading(sectionKey)}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 font-mono text-xs text-[#240747]">
                    {Object.entries(sectionVal).map(([k, v]) => (
                      <div
                        key={k}
                        className="flex items-center justify-between gap-2 rounded border border-[#240747]/25 bg-[#F9EFE9] px-2.5 py-1.5"
                      >
                        <span className="font-bold opacity-80">
                          {formatStructuredHeading(k)}
                        </span>
                        <span className="font-black text-right">
                          {formatCellValue(v)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            }

            return null;
          })}
        </div>
      )}
    </div>
  );
}

"use client";

import React, { useState } from "react";
import { GripVertical, Mail, ShieldAlert, Sparkles } from "lucide-react";
import {
  CRM_STAGE_META,
  formatCompactInr,
  formatDealValue,
  formatLeadEmailDisplay,
  LEAD_TYPE_META,
  LEAD_TYPES,
  toInrEquivalent,
  type CrmStage,
  type LeadType,
} from "@/lib/leads/crm";
import type { EnrichedProspect } from "@/lib/leads/pipeline";

interface CrmKanbanTabProps {
  prospects: EnrichedProspect[];
  onSelectLead: (lead: EnrichedProspect) => void;
  onChangeStage: (leadId: string, nextStage: CrmStage) => Promise<void>;
  onOpenWorkbench: (lead: EnrichedProspect) => void;
}

const BOARD_STAGES: CrmStage[] = [
  "new_lead",
  "contacted",
  "replied",
  "meeting_booked",
  "proposal_sent",
  "converted",
  "lost",
];

const PRIORITY_BADGE: Record<string, string> = {
  high: "bg-[#F6851B] text-[#1E1926] border-[#240747]",
  medium: "bg-[#240747] text-[#F9EFE9] border-[#240747]",
  low: "bg-[#F0DCC8] text-[#240747] border-[#240747]",
  spam: "bg-stone-200 text-stone-700 border-stone-400",
};

export function CrmKanbanTab({
  prospects,
  onSelectLead,
  onChangeStage,
  onOpenWorkbench,
}: CrmKanbanTabProps) {
  const [draggedLeadId, setDraggedLeadId] = useState<string | null>(null);
  const [draggedFromStage, setDraggedFromStage] = useState<CrmStage | null>(
    null
  );
  const [dragOverStage, setDragOverStage] = useState<CrmStage | null>(null);
  const [leadTypeFilter, setLeadTypeFilter] = useState<"all" | LeadType>("all");

  const visibleProspects =
    leadTypeFilter === "all"
      ? prospects
      : prospects.filter((p) => p.crm.leadType === leadTypeFilter);

  const handleDragStart = (
    e: React.DragEvent<HTMLDivElement>,
    lead: EnrichedProspect
  ) => {
    setDraggedLeadId(lead.id);
    setDraggedFromStage(lead.crm.crmStage);
    e.dataTransfer.setData("text/plain", lead.id);
    e.dataTransfer.effectAllowed = "move";
  };

  const handleDragEnd = () => {
    setDraggedLeadId(null);
    setDraggedFromStage(null);
    setDragOverStage(null);
  };

  const handleColumnDragOver = (
    e: React.DragEvent<HTMLDivElement>,
    stage: CrmStage
  ) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (dragOverStage !== stage) {
      setDragOverStage(stage);
    }
  };

  const handleColumnDrop = (
    e: React.DragEvent<HTMLDivElement>,
    targetStage: CrmStage
  ) => {
    e.preventDefault();
    const droppedId = e.dataTransfer.getData("text/plain") || draggedLeadId;
    const originStage = draggedFromStage;
    handleDragEnd();

    if (!droppedId) return;
    if (originStage === targetStage) return;

    void onChangeStage(droppedId, targetStage);
  };

  return (
    <div className="space-y-3">
      {/* Lead Type Segregator Pills */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border-2 border-[#240747] bg-[#FFFFFF] p-3 shadow-[4px_4px_0_#240747]">
        <span className="text-[11px] font-black uppercase tracking-wider text-[#5C5266] mr-1">
          Segregate by Type:
        </span>
        <button
          type="button"
          onClick={() => setLeadTypeFilter("all")}
          className={`rounded-full border px-3 py-1 text-xs font-bold transition ${
            leadTypeFilter === "all"
              ? "border-[#240747] bg-[#240747] text-[#F9EFE9]"
              : "border-[#240747]/30 bg-[#FAF7F4] text-[#240747]"
          }`}
        >
          All ({prospects.filter((p) => BOARD_STAGES.includes(p.crm.crmStage)).length})
        </button>
        {LEAD_TYPES.map((lt) => {
          const meta = LEAD_TYPE_META[lt];
          const count = prospects.filter(
            (p) =>
              p.crm.leadType === lt && BOARD_STAGES.includes(p.crm.crmStage)
          ).length;
          const active = leadTypeFilter === lt;
          return (
            <button
              key={lt}
              type="button"
              onClick={() => setLeadTypeFilter(lt)}
              className={`rounded-full border px-3 py-1 text-xs font-bold transition ${
                active
                  ? "border-[#240747] bg-[#F6851B] text-[#1E1926] shadow-[2px_2px_0_#240747]"
                  : "border-[#240747]/30 bg-[#FAF7F4] text-[#240747] hover:bg-[#F9EFE9]"
              }`}
            >
              {meta.shortLabel} ({count})
            </button>
          );
        })}
      </div>

      {/* Drag Hint & Quick Spam Drop Zone while dragging */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#240747]/25 bg-[#FFFFFF] px-4 py-2 text-xs text-[#5C5266]">
        <span className="inline-flex items-center gap-1.5 font-semibold">
          <GripVertical className="h-4 w-4 text-[#F6851B]" />
          Drag and drop any lead card between columns to update its CRM stage.
        </span>

        {draggedLeadId && (
          <div
            onDragOver={(e) => handleColumnDragOver(e, "spam")}
            onDragLeave={() => {
              if (dragOverStage === "spam") setDragOverStage(null);
            }}
            onDrop={(e) => handleColumnDrop(e, "spam")}
            className={`inline-flex items-center gap-1.5 rounded-lg border-2 border-dashed px-3 py-1 font-bold transition ${
              dragOverStage === "spam"
                ? "border-red-600 bg-red-100 text-red-900 scale-105"
                : "border-red-400 bg-red-50 text-red-700"
            }`}
          >
            <ShieldAlert className="h-3.5 w-3.5" />
            Drop here to Mark Spam
          </div>
        )}
      </div>

      {/* Horizontal Kanban Board */}
      <div className="overflow-x-auto pb-4">
        <div className="flex min-w-max gap-3.5">
          {BOARD_STAGES.map((stage) => {
            const meta = CRM_STAGE_META[stage];
            const cards = visibleProspects.filter((p) => p.crm.crmStage === stage);
            const colTotalInr = cards.reduce(
              (sum, p) => sum + toInrEquivalent(p.crm.dealValue, p.crm.currency),
              0
            );
            const isDropTarget =
              draggedLeadId !== null &&
              dragOverStage === stage &&
              draggedFromStage !== stage;

            return (
              <div
                key={stage}
                onDragOver={(e) => handleColumnDragOver(e, stage)}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                    if (dragOverStage === stage) setDragOverStage(null);
                  }
                }}
                onDrop={(e) => handleColumnDrop(e, stage)}
                className={`flex w-[248px] shrink-0 flex-col rounded-2xl border-2 transition-all ${
                  isDropTarget
                    ? "border-dashed border-[#F6851B] bg-[#F5E6C8] shadow-[0_0_0_3px_#F6851B]"
                    : "border-[#240747] bg-[#F9EFE9] shadow-[4px_4px_0_#240747]"
                }`}
              >
                {/* Column Header */}
                <div className="border-b-2 border-[#240747] bg-[#FFFFFF] p-3.5 rounded-t-2xl">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-black uppercase ${meta.badgeClass}`}
                    >
                      {meta.label}
                    </span>
                    <span className="font-display text-sm font-black text-[#240747]">
                      {cards.length}
                    </span>
                  </div>
                  <div className="mt-1.5 text-[11px] font-bold text-[#5C5266]">
                    Value: {formatCompactInr(colTotalInr)}
                  </div>
                </div>

                {/* Cards Drop Zone */}
                <div className="flex-1 space-y-2.5 p-3 min-h-[260px] max-h-[640px] overflow-y-auto">
                  {isDropTarget && (
                    <div className="rounded-xl border-2 border-dashed border-[#F6851B] bg-[#FFFFFF]/80 px-3 py-2 text-center text-[11px] font-black uppercase text-[#240747]">
                      Drop to move to {meta.shortLabel}
                    </div>
                  )}

                  {cards.length === 0 && !isDropTarget ? (
                    <div className="rounded-xl border border-dashed border-[#240747]/30 p-4 text-center text-[11px] text-[#5C5266]">
                      No leads in {meta.shortLabel}
                    </div>
                  ) : (
                    cards.map((lead) => {
                      const displayName =
                        [lead.first_name, lead.last_name]
                          .filter(Boolean)
                          .join(" ")
                          .trim() ||
                        formatLeadEmailDisplay(lead.email) ||
                        lead.company_name ||
                        lead.analysis.phone ||
                        "Unnamed Lead";
                      const isBeingDragged = draggedLeadId === lead.id;

                      return (
                        <div
                          key={lead.id}
                          draggable
                          onDragStart={(e) => handleDragStart(e, lead)}
                          onDragEnd={handleDragEnd}
                          className={`cursor-grab active:cursor-grabbing select-none rounded-xl border-2 border-[#240747] bg-[#FFFFFF] p-3 shadow-[3px_3px_0_#240747] space-y-2 transition ${
                            isBeingDragged
                              ? "opacity-45 scale-[0.98] ring-2 ring-[#F6851B]"
                              : "hover:translate-y-[-1px]"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <div className="flex items-center gap-1">
                              <GripVertical className="h-3.5 w-3.5 text-[#5C5266]" />
                              <span
                                className={`rounded-full border px-2 py-0.5 text-[9px] font-black uppercase ${
                                  PRIORITY_BADGE[lead.analysis.priority] ||
                                  PRIORITY_BADGE.low
                                }`}
                              >
                                {lead.analysis.priority}
                              </span>
                              <span
                                className={`rounded-full border px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                                  LEAD_TYPE_META[lead.crm.leadType].badgeClass
                                }`}
                              >
                                {LEAD_TYPE_META[lead.crm.leadType].shortLabel}
                              </span>
                            </div>
                            {lead.crm.dealValue > 0 && (
                              <span className="text-[11px] font-black text-emerald-800">
                                {formatDealValue(
                                  lead.crm.dealValue,
                                  lead.crm.currency
                                )}
                              </span>
                            )}
                          </div>

                          <div
                            role="button"
                            tabIndex={0}
                            onClick={() => onSelectLead(lead)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                onSelectLead(lead);
                              }
                            }}
                            className="block w-full text-left cursor-pointer"
                          >
                            <div className="font-display text-sm font-black text-[#240747] hover:underline">
                              {displayName}
                            </div>
                            {lead.company_name && (
                              <div className="text-[11px] font-semibold text-[#5C5266] truncate">
                                {lead.company_name}
                              </div>
                            )}
                            <p className="mt-1 line-clamp-2 text-[11px] text-[#1E1926]/80">
                              {lead.analysis.requirementSummary}
                            </p>
                          </div>

                          <div
                            className="flex items-center justify-between gap-1.5 pt-1 border-t border-[#240747]/10"
                            onMouseDown={(e) => e.stopPropagation()}
                          >
                            <select
                              aria-label={`Move ${displayName} stage`}
                              value={lead.crm.crmStage}
                              onChange={(e) =>
                                void onChangeStage(
                                  lead.id,
                                  e.target.value as CrmStage
                                )
                              }
                              className="w-full rounded-lg border border-[#240747]/40 bg-[#FAF7F4] px-2 py-1 text-[10px] font-bold text-[#240747]"
                            >
                              {BOARD_STAGES.map((opt) => (
                                <option key={opt} value={opt}>
                                  Move → {CRM_STAGE_META[opt].shortLabel}
                                </option>
                              ))}
                              <option value="spam">Move → Spam</option>
                            </select>

                            <button
                              type="button"
                              onClick={() => onOpenWorkbench(lead)}
                              title="Open in Email Workbench"
                              className="shrink-0 rounded-lg border border-[#240747] bg-[#F9EFE9] p-1.5 text-[#240747] hover:bg-[#F6851B]"
                            >
                              <Mail className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onSelectLead(lead)}
                              title="Open CRM Dossier"
                              className="shrink-0 rounded-lg border border-[#240747] bg-[#240747] p-1.5 text-[#F9EFE9] hover:bg-[#F6851B] hover:text-[#1E1926]"
                            >
                              <Sparkles className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

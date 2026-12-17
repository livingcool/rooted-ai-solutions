"use client";

import React from "react";
import { Mail, Sparkles } from "lucide-react";
import {
  CRM_STAGE_META,
  formatCompactInr,
  formatDealValue,
  toInrEquivalent,
  type CrmStage,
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
  return (
    <div className="overflow-x-auto pb-4">
      <div className="flex min-w-[1260px] gap-4">
        {BOARD_STAGES.map((stage) => {
          const meta = CRM_STAGE_META[stage];
          const cards = prospects.filter((p) => p.crm.crmStage === stage);
          const colTotalInr = cards.reduce(
            (sum, p) => sum + toInrEquivalent(p.crm.dealValue, p.crm.currency),
            0
          );

          return (
            <div
              key={stage}
              className="flex w-[265px] shrink-0 flex-col rounded-2xl border-2 border-[#240747] bg-[#F9EFE9] shadow-[4px_4px_0_#240747]"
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

              {/* Cards */}
              <div className="flex-1 space-y-2.5 p-3 max-h-[640px] overflow-y-auto">
                {cards.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#240747]/30 p-4 text-center text-[11px] text-[#5C5266]">
                    No leads in {meta.shortLabel}
                  </div>
                ) : (
                  cards.map((lead) => {
                    const displayName =
                      [lead.first_name, lead.last_name]
                        .filter(Boolean)
                        .join(" ")
                        .trim() || lead.email;

                    return (
                      <div
                        key={lead.id}
                        className="rounded-xl border-2 border-[#240747] bg-[#FFFFFF] p-3 shadow-[3px_3px_0_#240747] space-y-2"
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[9px] font-black uppercase ${
                              PRIORITY_BADGE[lead.analysis.priority] ||
                              PRIORITY_BADGE.low
                            }`}
                          >
                            {lead.analysis.priority}
                          </span>
                          {lead.crm.dealValue > 0 && (
                            <span className="text-[11px] font-black text-emerald-800">
                              {formatDealValue(
                                lead.crm.dealValue,
                                lead.crm.currency
                              )}
                            </span>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => onSelectLead(lead)}
                          className="block w-full text-left"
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
                        </button>

                        <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-[#240747]/10">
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
  );
}

"use client";

import React, { useMemo, useState } from "react";
import { GitMerge, Loader2, Sparkles } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  CRM_STAGE_META,
  findDuplicateLeadClusters,
  formatLeadEmailDisplay,
} from "@/lib/leads/crm";
import type { EnrichedProspect } from "@/lib/leads/pipeline";

interface DuplicateLeadsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  prospects: EnrichedProspect[];
  buildAuthHeaders: () => Record<string, string>;
  onMerged: () => Promise<void>;
}

export function DuplicateLeadsDialog({
  open,
  onOpenChange,
  prospects,
  buildAuthHeaders,
  onMerged,
}: DuplicateLeadsDialogProps) {
  const clusters = useMemo(
    () => findDuplicateLeadClusters(prospects),
    [prospects]
  );
  const [mergingKey, setMergingKey] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleMergePair = async (primaryId: string, secondaryId: string) => {
    setMergingKey(`${primaryId}-${secondaryId}`);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/leads/merge", {
        method: "POST",
        headers: buildAuthHeaders(),
        body: JSON.stringify({ primaryId, secondaryId }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Merge failed");
      await onMerged();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not merge.");
    } finally {
      setMergingKey(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[88vh] overflow-y-auto border-2 border-[#240747] bg-[#FAF7F4] text-[#1E1926] shadow-[6px_6px_0_#240747]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-display text-xl font-black text-[#240747]">
            <GitMerge className="h-5 w-5 text-[#F6851B]" />
            Duplicate Leads Detector ({clusters.length})
          </DialogTitle>
          <DialogDescription className="text-xs text-[#5C5266]">
            Automatically scans for duplicate emails, 10-digit phone numbers, and matching company records. Merging combines activities, deal value, events, and contact info.
          </DialogDescription>
        </DialogHeader>

        {errorMsg && (
          <div className="rounded-xl border border-red-400 bg-red-50 px-3 py-2 text-xs font-bold text-red-800">
            {errorMsg}
          </div>
        )}

        {clusters.length === 0 ? (
          <div className="flex items-center gap-2 rounded-xl border-2 border-[#240747] bg-white p-5 text-sm font-bold text-emerald-800">
            <Sparkles className="h-4 w-4 text-[#F6851B]" />
            Your Lead CRM is clean — no duplicate clusters detected.
          </div>
        ) : (
          <div className="space-y-3">
            {clusters.map((cluster, idx) => {
              const primary = cluster.leads[0];
              const secondary = cluster.leads[1];
              const key = `${primary.id}-${secondary.id}`;

              return (
                <div
                  key={idx}
                  className="rounded-xl border-2 border-[#240747] bg-white p-3.5 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
                      {cluster.reason}
                    </span>
                    <button
                      type="button"
                      disabled={mergingKey === key}
                      onClick={() => void handleMergePair(primary.id, secondary.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg border-2 border-[#240747] bg-[#F6851B] px-3 py-1.5 text-xs font-black text-[#1E1926] hover:translate-y-[-1px] disabled:opacity-50"
                    >
                      {mergingKey === key ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <GitMerge className="h-3.5 w-3.5" />
                      )}
                      Merge into 1st
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {cluster.leads.slice(0, 2).map((lead, lIdx) => (
                      <div
                        key={lead.id}
                        className="rounded-lg border border-[#240747]/20 bg-[#FAF7F4] p-2.5 text-xs space-y-0.5"
                      >
                        <div className="font-black text-[#240747]">
                          {lIdx === 0 ? "Primary: " : "Duplicate: "}
                          {`${lead.first_name} ${lead.last_name || ""}`.trim()}
                        </div>
                        <div className="text-[11px] text-[#5C5266]">
                          {lead.company_name || "No company"} ·{" "}
                          {CRM_STAGE_META[lead.crm.crmStage].shortLabel}
                        </div>
                        <div className="text-[11px] text-[#1E1926]">
                          {formatLeadEmailDisplay(lead.email) || "No email"} ·{" "}
                          {lead.analysis.phone || "No phone"}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

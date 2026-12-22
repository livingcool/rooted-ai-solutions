"use client";

import React from "react";
import { Award, CalendarCheck, IndianRupee, Sparkles } from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  formatCompactInr,
  formatDealValue,
  formatLeadEmailDisplay,
  LEAD_TYPE_META,
  type CrmMetricsSummary,
} from "@/lib/leads/crm";
import type { EnrichedProspect } from "@/lib/leads/pipeline";

interface CrmConvertedTabProps {
  prospects: EnrichedProspect[];
  metrics: CrmMetricsSummary;
  onSelectLead: (lead: EnrichedProspect) => void;
}

export function CrmConvertedTab({
  prospects,
  metrics,
  onSelectLead,
}: CrmConvertedTabProps) {
  const convertedLeads = prospects.filter(
    (p) => p.crm.crmStage === "converted"
  );

  return (
    <div className="space-y-6">
      {/* Conversion KPI Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border-2 border-[#240747] bg-emerald-50 p-5 shadow-[4px_4px_0_#240747]">
          <div className="flex items-center justify-between text-xs font-black uppercase text-emerald-900">
            <span>Total Converted Accounts</span>
            <Award className="h-4 w-4" />
          </div>
          <div className="mt-2 font-display text-3xl font-black text-[#240747]">
            {metrics.convertedCount}
          </div>
          <div className="mt-1 text-xs font-semibold text-emerald-800">
            {metrics.conversionRatePercent}% overall conversion rate
          </div>
        </div>

        <div className="rounded-2xl border-2 border-[#240747] bg-[#F9EFE9] p-5 shadow-[4px_4px_0_#240747]">
          <div className="flex items-center justify-between text-xs font-black uppercase text-[#240747]">
            <span>Total Won Revenue</span>
            <IndianRupee className="h-4 w-4 text-[#F6851B]" />
          </div>
          <div className="mt-2 font-display text-3xl font-black text-[#240747]">
            {formatCompactInr(metrics.wonRevenueInr)}
          </div>
          <div className="mt-1 text-xs font-semibold text-[#5C5266]">
            Normalized INR across INR &amp; USD deals
          </div>
        </div>

        <div className="rounded-2xl border-2 border-[#240747] bg-[#FFFFFF] p-5 shadow-[4px_4px_0_#240747]">
          <div className="flex items-center justify-between text-xs font-black uppercase text-[#240747]">
            <span>Avg Conversion Cycle</span>
            <CalendarCheck className="h-4 w-4 text-[#240747]" />
          </div>
          <div className="mt-2 font-display text-3xl font-black text-[#240747]">
            {metrics.avgDaysToConvert !== null
              ? `${metrics.avgDaysToConvert} days`
              : "—"}
          </div>
          <div className="mt-1 text-xs font-semibold text-[#5C5266]">
            Enquiry date to Converted / Won
          </div>
        </div>
      </div>

      {/* Converted Table */}
      <div className="rounded-2xl border-2 border-[#240747] bg-[#FFFFFF] p-5 shadow-[5px_5px_0_#240747]">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h3 className="font-display text-lg font-black text-[#240747]">
            Converted &amp; Won Accounts ({convertedLeads.length})
          </h3>
          <div className="flex flex-wrap gap-1.5 text-[11px] font-bold">
            {(["inbound", "outbound", "referral"] as const).map((lt) => {
              const cnt = convertedLeads.filter(
                (c) => c.crm.leadType === lt
              ).length;
              return (
                <span
                  key={lt}
                  className={`rounded-full border px-2.5 py-0.5 ${LEAD_TYPE_META[lt].badgeClass}`}
                >
                  {LEAD_TYPE_META[lt].shortLabel}: {cnt}
                </span>
              );
            })}
          </div>
        </div>
        {convertedLeads.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#240747]/30 bg-[#FAF7F4] p-8 text-center text-sm text-[#5C5266]">
            No converted accounts yet. Move any qualified lead to{" "}
            <strong>Converted / Won</strong> in the Pipeline Board, Leads Table,
            or Lead Dossier and enter its deal value to track won revenue here.
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="border-b-2 border-[#240747]">
                <TableHead className="font-black text-[#240747]">Client / Company</TableHead>
                <TableHead className="font-black text-[#240747]">Lead Type</TableHead>
                <TableHead className="font-black text-[#240747]">Service Line</TableHead>
                <TableHead className="font-black text-[#240747]">Deal Value</TableHead>
                <TableHead className="font-black text-[#240747]">Owner</TableHead>
                <TableHead className="font-black text-[#240747]">Converted On</TableHead>
                <TableHead className="text-right font-black text-[#240747]">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {convertedLeads.map((lead) => {
                const displayEmail = formatLeadEmailDisplay(lead.email);
                const name =
                  [lead.first_name, lead.last_name]
                    .filter(Boolean)
                    .join(" ")
                    .trim() ||
                  displayEmail ||
                  lead.company_name ||
                  lead.analysis.phone ||
                  "Unnamed Lead";
                return (
                  <TableRow key={lead.id}>
                    <TableCell>
                      <div className="font-bold text-[#240747]">{name}</div>
                      <div className="text-xs text-[#5C5266]">
                        {lead.company_name || "—"} &middot;{" "}
                        {displayEmail || lead.analysis.phone || "No email"}
                      </div>
                    </TableCell>
                    <TableCell>
                      <span
                        className={`inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-black uppercase ${
                          LEAD_TYPE_META[lead.crm.leadType].badgeClass
                        }`}
                      >
                        {LEAD_TYPE_META[lead.crm.leadType].shortLabel}
                      </span>
                    </TableCell>
                    <TableCell className="text-xs font-semibold">
                      {lead.analysis.category}
                    </TableCell>
                    <TableCell className="font-display font-black text-emerald-800">
                      {formatDealValue(lead.crm.dealValue, lead.crm.currency)}
                    </TableCell>
                    <TableCell className="text-xs font-medium">
                      {lead.crm.owner}
                    </TableCell>
                    <TableCell className="text-xs text-[#5C5266]">
                      {lead.crm.convertedAt
                        ? new Date(lead.crm.convertedAt).toLocaleDateString(
                            "en-IN",
                            {
                              timeZone: "Asia/Kolkata",
                              day: "2-digit",
                              month: "short",
                              year: "numeric",
                            }
                          )
                        : "—"}
                    </TableCell>
                    <TableCell className="text-right">
                      <button
                        type="button"
                        onClick={() => onSelectLead(lead)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#240747] bg-[#F9EFE9] px-3 py-1 text-xs font-bold text-[#240747] hover:bg-[#F6851B]"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        Open Dossier
                      </button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </div>
    </div>
  );
}

"use client";

import React from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  XAxis,
  YAxis,
} from "recharts";
import {
  Award,
  CalendarClock,
  CheckCircle2,
  IndianRupee,
  Mail,
  PhoneCall,
  Sparkles,
  TrendingUp,
  Users,
} from "lucide-react";
import {
  ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import {
  CRM_STAGE_META,
  formatCompactInr,
  formatDealValue,
  LEAD_TYPE_META,
  type CrmMetricsSummary,
  type LeadType,
} from "@/lib/leads/crm";
import type { EnrichedProspect } from "@/lib/leads/pipeline";

interface CrmOverviewTabProps {
  metrics: CrmMetricsSummary;
  onSelectLead: (lead: EnrichedProspect) => void;
  onJumpToTab: (
    tab: "board" | "table" | "workbench" | "converted" | "logs",
    leadTypeFilter?: LeadType
  ) => void;
}

const funnelChartConfig = {
  count: { label: "Leads", color: "#240747" },
} satisfies ChartConfig;

const timelineChartConfig = {
  inbound: { label: "Inbound Leads", color: "#240747" },
  contacted: { label: "Contacted", color: "#F6851B" },
  converted: { label: "Converted", color: "#10B981" },
} satisfies ChartConfig;

const categoryChartConfig = {
  count: { label: "Leads", color: "#F6851B" },
  converted: { label: "Converted", color: "#10B981" },
} satisfies ChartConfig;

function formatShortIst(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function CrmOverviewTab({
  metrics,
  onSelectLead,
  onJumpToTab,
}: CrmOverviewTabProps) {
  const kpiCards = [
    {
      label: "Total Leads Stored",
      value: String(metrics.totalStored),
      sub: `${metrics.activeLeads} active · ${metrics.spamOrLostCount} spam/lost`,
      icon: Users,
      bg: "bg-[#F9EFE9]",
      onClick: () => onJumpToTab("table"),
    },
    {
      label: "High Priority Active",
      value: String(metrics.highPriorityCount),
      sub: `${metrics.contactedCount} contacted · ${metrics.emailsSentCount} emails sent`,
      icon: Sparkles,
      bg: "bg-[#F5E6C8]",
      onClick: () => onJumpToTab("workbench"),
    },
    {
      label: "Converted / Won",
      value: String(metrics.convertedCount),
      sub: `${metrics.conversionRatePercent}% conversion rate`,
      icon: Award,
      bg: "bg-emerald-50",
      onClick: () => onJumpToTab("converted"),
    },
    {
      label: "Active Pipeline Value",
      value: formatCompactInr(metrics.pipelineValueInr),
      sub: `Won: ${formatCompactInr(metrics.wonRevenueInr)}`,
      icon: IndianRupee,
      bg: "bg-[#FFFFFF]",
      onClick: () => onJumpToTab("board"),
    },
    {
      label: "Engaged / In Talks",
      value: String(metrics.engagedCount),
      sub:
        metrics.avgDaysToConvert !== null
          ? `Avg convert: ${metrics.avgDaysToConvert}d`
          : "Replied / Meeting / Proposal",
      icon: TrendingUp,
      bg: "bg-purple-50",
      onClick: () => onJumpToTab("board"),
    },
    {
      label: "Follow-Ups Due",
      value: String(metrics.followUpsDueCount),
      sub: "Scheduled today or overdue",
      icon: CalendarClock,
      bg: metrics.followUpsDueCount > 0 ? "bg-amber-50" : "bg-[#F0DCC8]",
      onClick: () => onJumpToTab("table"),
    },
  ];

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.label}
              type="button"
              onClick={card.onClick}
              className={`text-left rounded-2xl border-2 border-[#240747] ${card.bg} p-4 shadow-[4px_4px_0_#240747] transition hover:translate-y-[-2px]`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#5C5266]">
                  {card.label}
                </span>
                <Icon className="h-4 w-4 text-[#240747]" />
              </div>
              <div className="mt-2 font-display text-3xl font-black text-[#240747]">
                {card.value}
              </div>
              <div className="mt-1 text-[11px] font-semibold text-[#5C5266]">
                {card.sub}
              </div>
            </button>
          );
        })}
      </div>

      {/* Lead Type Segregation Strip */}
      <div className="rounded-2xl border-2 border-[#240747] bg-[#FFFFFF] p-5 shadow-[5px_5px_0_#240747]">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-black text-[#240747]">
              Leads Segregated by Type (Inbound / Outbound / Referral)
            </h3>
            <p className="text-xs text-[#5C5266]">
              Click any lead type to inspect and manage its segregated records
            </p>
          </div>
          <button
            type="button"
            onClick={() => onJumpToTab("table")}
            className="rounded-lg border border-[#240747] bg-[#F9EFE9] px-2.5 py-1 text-[11px] font-bold text-[#240747] hover:bg-[#F0DCC8]"
          >
            View All in Table &rarr;
          </button>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {metrics.leadTypeBreakdown.map((item) => {
            const meta = LEAD_TYPE_META[item.type];
            return (
              <button
                key={item.type}
                type="button"
                onClick={() => onJumpToTab("table", item.type)}
                className="text-left rounded-xl border-2 border-[#240747]/80 bg-[#FAF7F4] p-3.5 shadow-[3px_3px_0_#240747] transition hover:translate-y-[-1px] hover:bg-[#F9EFE9]"
              >
                <span
                  className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-black uppercase ${meta.badgeClass}`}
                >
                  {meta.shortLabel}
                </span>
                <div className="mt-2 font-display text-2xl font-black text-[#240747]">
                  {item.total}
                </div>
                <div className="mt-0.5 text-[11px] font-semibold text-[#5C5266]">
                  {item.active} active &middot; {item.converted} converted
                </div>
                <div className="mt-0.5 text-[11px] font-bold text-[#240747]">
                  {formatDealValue(item.valueInr, "INR")}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Analytics Charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Stage Funnel Bar Chart */}
        <div className="rounded-2xl border-2 border-[#240747] bg-[#FFFFFF] p-5 shadow-[5px_5px_0_#240747]">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="font-display text-base font-black text-[#240747]">
                CRM Pipeline Stage Funnel
              </h3>
              <p className="text-xs text-[#5C5266]">
                Lead distribution across active conversion stages
              </p>
            </div>
            <button
              type="button"
              onClick={() => onJumpToTab("board")}
              className="rounded-lg border border-[#240747] bg-[#F9EFE9] px-2.5 py-1 text-[11px] font-bold text-[#240747] hover:bg-[#F0DCC8]"
            >
              Open Board &rarr;
            </button>
          </div>
          <ChartContainer config={funnelChartConfig} className="h-[250px] w-full">
            <BarChart
              data={metrics.stageFunnel}
              margin={{ top: 8, right: 12, left: -16, bottom: 4 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#E5D9CE" />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: "#240747", fontWeight: 700 }}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fontSize: 11, fill: "#5C5266" }}
              />
              <ChartTooltip content={<ChartTooltipContent />} />
              <Bar dataKey="count" radius={[8, 8, 0, 0]}>
                {metrics.stageFunnel.map((entry) => (
                  <Cell key={entry.stage} fill={entry.fill} />
                ))}
              </Bar>
            </BarChart>
          </ChartContainer>
        </div>

        {/* Leads & Conversions Over Time */}
        <div className="rounded-2xl border-2 border-[#240747] bg-[#FFFFFF] p-5 shadow-[5px_5px_0_#240747]">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="font-display text-base font-black text-[#240747]">
                Leads vs. Contacted vs. Converted
              </h3>
              <p className="text-xs text-[#5C5266]">
                Monthly inbound trend (excluding spam/tests)
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] font-bold">
              <span className="inline-flex items-center gap-1 text-[#240747]">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#240747]" />
                Inbound
              </span>
              <span className="inline-flex items-center gap-1 text-[#240747]">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#F6851B]" />
                Contacted
              </span>
              <span className="inline-flex items-center gap-1 text-[#240747]">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#10B981]" />
                Converted
              </span>
            </div>
          </div>
          <ChartContainer
            config={timelineChartConfig}
            className="h-[250px] w-full"
          >
            <AreaChart
              data={metrics.timelineSeries}
              margin={{ top: 8, right: 12, left: -16, bottom: 4 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#E5D9CE" />
              <XAxis
                dataKey="month"
                tick={{ fontSize: 11, fill: "#240747", fontWeight: 700 }}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fontSize: 11, fill: "#5C5266" }}
              />
              <ChartTooltip content={<ChartTooltipContent />} />
              <Area
                type="monotone"
                dataKey="inbound"
                stroke="#240747"
                fill="#240747"
                fillOpacity={0.14}
                strokeWidth={2.5}
              />
              <Area
                type="monotone"
                dataKey="contacted"
                stroke="#F6851B"
                fill="#F6851B"
                fillOpacity={0.22}
                strokeWidth={2.5}
              />
              <Area
                type="monotone"
                dataKey="converted"
                stroke="#10B981"
                fill="#10B981"
                fillOpacity={0.25}
                strokeWidth={2.5}
              />
            </AreaChart>
          </ChartContainer>
        </div>
      </div>

      {/* Category Breakdown + Follow-Ups + Recent Activity */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Service Category Chart */}
        <div className="lg:col-span-5 rounded-2xl border-2 border-[#240747] bg-[#FFFFFF] p-5 shadow-[5px_5px_0_#240747]">
          <h3 className="font-display text-base font-black text-[#240747]">
            Enquiries by Service Line
          </h3>
          <p className="text-xs text-[#5C5266] mb-4">
            Volume &amp; conversions across RootedAI offerings
          </p>
          <ChartContainer
            config={categoryChartConfig}
            className="h-[230px] w-full"
          >
            <BarChart
              data={metrics.categoryBreakdown}
              layout="vertical"
              margin={{ top: 4, right: 16, left: 10, bottom: 4 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#E5D9CE" />
              <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
              <YAxis
                type="category"
                dataKey="category"
                width={150}
                tick={{ fontSize: 11, fill: "#240747", fontWeight: 600 }}
              />
              <ChartTooltip content={<ChartTooltipContent />} />
              <Bar dataKey="count" fill="#F6851B" radius={[0, 6, 6, 0]} />
              <Bar dataKey="converted" fill="#10B981" radius={[0, 6, 6, 0]} />
            </BarChart>
          </ChartContainer>
        </div>

        {/* Follow-Ups Due */}
        <div className="lg:col-span-3 rounded-2xl border-2 border-[#240747] bg-[#F9EFE9] p-5 shadow-[5px_5px_0_#240747]">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-display text-base font-black text-[#240747]">
              Follow-Ups Due
            </h3>
            <span className="rounded-full border border-[#240747] bg-[#F6851B] px-2 py-0.5 text-[11px] font-black text-[#1E1926]">
              {metrics.dueFollowUps.length}
            </span>
          </div>
          {metrics.dueFollowUps.length === 0 ? (
            <div className="rounded-xl border border-[#240747]/20 bg-[#FFFFFF] p-4 text-xs text-[#5C5266]">
              No overdue or due-today follow-ups. Set follow-up dates in any lead dossier.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[240px] overflow-y-auto pr-1">
              {metrics.dueFollowUps.map((lead) => (
                <button
                  key={lead.id}
                  type="button"
                  onClick={() => onSelectLead(lead)}
                  className="w-full text-left rounded-xl border border-[#240747] bg-[#FFFFFF] p-3 hover:bg-[#FAF7F4]"
                >
                  <div className="font-display text-xs font-black text-[#240747]">
                    {[lead.first_name, lead.last_name]
                      .filter(Boolean)
                      .join(" ")}{" "}
                    {lead.company_name ? `· ${lead.company_name}` : ""}
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-[#5C5266]">
                    <span>{CRM_STAGE_META[lead.crm.crmStage].shortLabel}</span>
                    <span className="font-bold text-rose-700">
                      Due:{" "}
                      {lead.crm.nextFollowUpAt
                        ? new Date(lead.crm.nextFollowUpAt).toLocaleDateString(
                            "en-IN"
                          )
                        : "Today"}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Recent CRM Activity Feed */}
        <div className="lg:col-span-4 rounded-2xl border-2 border-[#240747] bg-[#FFFFFF] p-5 shadow-[5px_5px_0_#240747]">
          <h3 className="font-display text-base font-black text-[#240747] mb-3">
            Recent CRM Activity
          </h3>
          {metrics.recentActivities.length === 0 ? (
            <p className="text-xs text-[#5C5266]">
              Stage transitions, sent emails, and logged notes will appear here.
            </p>
          ) : (
            <div className="space-y-2.5 max-h-[240px] overflow-y-auto pr-1">
              {metrics.recentActivities.map((act) => (
                <div
                  key={act.id}
                  className="flex items-start gap-2.5 rounded-xl border border-[#240747]/15 bg-[#FAF7F4] p-2.5 text-xs"
                >
                  {act.type === "email_sent" ? (
                    <Mail className="h-4 w-4 shrink-0 text-[#F6851B] mt-0.5" />
                  ) : act.type === "call" ? (
                    <PhoneCall className="h-4 w-4 shrink-0 text-[#240747] mt-0.5" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700 mt-0.5" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-[#240747] truncate">
                      {act.leadName}
                    </div>
                    <div className="text-[#1E1926]/85 line-clamp-2">
                      {act.summary}
                    </div>
                    <div className="mt-0.5 text-[10px] text-[#5C5266]">
                      {formatShortIst(act.timestamp)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Stage Revenue Breakdown Table */}
      <div className="rounded-2xl border-2 border-[#240747] bg-[#FFFFFF] p-5 shadow-[5px_5px_0_#240747]">
        <h3 className="font-display text-base font-black text-[#240747] mb-3">
          Pipeline Stage Summary
        </h3>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {metrics.stageFunnel.map((st) => (
            <div
              key={st.stage}
              className="rounded-xl border border-[#240747]/25 bg-[#FAF7F4] p-3"
            >
              <div className="text-[11px] font-bold uppercase text-[#5C5266]">
                {st.label}
              </div>
              <div className="mt-1 font-display text-xl font-black text-[#240747]">
                {st.count}
              </div>
              <div className="text-[11px] font-semibold text-[#240747]/80">
                {formatDealValue(st.valueInr, "INR")}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

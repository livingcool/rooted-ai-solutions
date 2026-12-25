"use client";

import React, { useMemo, useState } from "react";
import {
  ArrowUpDown,
  Download,
  FileSpreadsheet,
  GitMerge,
  Mail,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  CRM_STAGE_META,
  CRM_STAGES,
  formatDealValue,
  formatLeadEmailDisplay,
  LEAD_TYPE_META,
  LEAD_TYPES,
  type CrmStage,
  type LeadType,
} from "@/lib/leads/crm";
import type { EnrichedProspect, LeadPriority } from "@/lib/leads/pipeline";

interface CrmTableTabProps {
  prospects: EnrichedProspect[];
  leadTypeFilter: "all" | LeadType;
  onLeadTypeFilterChange: (next: "all" | LeadType) => void;
  onSelectLead: (lead: EnrichedProspect) => void;
  onOpenWorkbench: (lead: EnrichedProspect) => void;
  onOpenAddLead: () => void;
  duplicateCount?: number;
  onOpenCsvImport?: () => void;
  onOpenDuplicates?: () => void;
  onBulkEmail?: (selectedLeads: EnrichedProspect[]) => void;
  onChangeStage: (leadId: string, nextStage: CrmStage) => Promise<void>;
  onChangeLeadType: (leadId: string, nextType: LeadType) => Promise<void>;
  onChangePriority: (leadId: string, nextPriority: LeadPriority) => Promise<void>;
  onDeleteLead: (leadId: string) => Promise<void>;
  onBulkAction: (
    leadIds: string[],
    operation: "mark_spam" | "set_stage" | "set_lead_type" | "delete",
    crmStage?: CrmStage,
    leadType?: LeadType
  ) => Promise<void>;
}

type SortField = "created_at" | "dealValue" | "priority" | "name";

const PRIORITY_RANK: Record<string, number> = {
  high: 0,
  medium: 1,
  low: 2,
  spam: 3,
};

const PRIORITY_BADGE: Record<string, string> = {
  high: "bg-[#F6851B] text-[#1E1926] border-[#240747]",
  medium: "bg-[#240747] text-[#F9EFE9] border-[#240747]",
  low: "bg-[#F0DCC8] text-[#240747] border-[#240747]",
  spam: "bg-stone-200 text-stone-700 border-stone-400",
};

export function CrmTableTab({
  prospects,
  leadTypeFilter,
  onLeadTypeFilterChange,
  onSelectLead,
  onOpenWorkbench,
  onOpenAddLead,
  duplicateCount = 0,
  onOpenCsvImport,
  onOpenDuplicates,
  onBulkEmail,
  onChangeStage,
  onChangeLeadType,
  onChangePriority,
  onDeleteLead,
  onBulkAction,
}: CrmTableTabProps) {
  const [search, setSearch] = useState("");
  const [stageFilter, setStageFilter] = useState<string>("active");
  const [priorityFilter, setPriorityFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<SortField>("created_at");
  const [sortAsc, setSortAsc] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkStage, setBulkStage] = useState<CrmStage>("contacted");
  const [bulkLeadType, setBulkLeadType] = useState<LeadType>("inbound");

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = prospects.filter((p) => {
      if (leadTypeFilter !== "all" && p.crm.leadType !== leadTypeFilter) {
        return false;
      }
      if (
        stageFilter === "active" &&
        leadTypeFilter === "all" &&
        p.crm.crmStage === "spam"
      ) {
        return false;
      }
      if (
        stageFilter !== "all" &&
        stageFilter !== "active" &&
        p.crm.crmStage !== stageFilter
      ) {
        return false;
      }
      if (
        priorityFilter !== "all" &&
        p.analysis.priority !== priorityFilter
      ) {
        return false;
      }
      if (!q) return true;
      const hay = [
        p.first_name,
        p.last_name || "",
        formatLeadEmailDisplay(p.email),
        p.analysis.phone || "",
        p.company_name || "",
        p.crm.address || p.analysis.address || "",
        p.crm.designation || p.analysis.designation || "",
        p.website || "",
        p.analysis.category,
        p.analysis.requirementSummary,
        LEAD_TYPE_META[p.crm.leadType].label,
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });

    return filtered.sort((a, b) => {
      let cmp = 0;
      if (sortBy === "dealValue") {
        cmp = a.crm.dealValue - b.crm.dealValue;
      } else if (sortBy === "priority") {
        cmp =
          (PRIORITY_RANK[a.analysis.priority] ?? 3) -
          (PRIORITY_RANK[b.analysis.priority] ?? 3);
      } else if (sortBy === "name") {
        cmp = `${a.first_name} ${a.last_name || ""}`.localeCompare(
          `${b.first_name} ${b.last_name || ""}`
        );
      } else {
        cmp =
          new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      }
      return sortAsc ? cmp : -cmp;
    });
  }, [
    leadTypeFilter,
    priorityFilter,
    prospects,
    search,
    sortAsc,
    sortBy,
    stageFilter,
  ]);

  const toggleSort = (field: SortField) => {
    if (sortBy === field) {
      setSortAsc((prev) => !prev);
    } else {
      setSortBy(field);
      setSortAsc(field === "name");
    }
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === rows.length && rows.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(rows.map((r) => r.id)));
    }
  };

  const toggleRow = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const exportCsv = () => {
    const headers = [
      "Name",
      "Company",
      "Designation",
      "Email",
      "Phone",
      "Address",
      "Website",
      "Lead Type",
      "Category",
      "CRM Stage",
      "Priority",
      "Deal Value",
      "Currency",
      "Enquiry Date",
      "Follow Up",
      "Requirement",
    ];
    const csvEscape = (v: unknown) =>
      `"${String(v ?? "").replace(/"/g, '""')}"`;

    const lines = [
      headers.map(csvEscape).join(","),
      ...rows.map((r) =>
        [
          `${r.first_name} ${r.last_name || ""}`.trim(),
          r.company_name || "",
          r.crm.designation || r.analysis.designation || "",
          formatLeadEmailDisplay(r.email),
          r.analysis.phone || "",
          r.crm.address || r.analysis.address || "",
          r.website || "",
          LEAD_TYPE_META[r.crm.leadType].label,
          r.analysis.category,
          CRM_STAGE_META[r.crm.crmStage].label,
          r.analysis.priority,
          r.crm.dealValue,
          r.crm.currency,
          r.created_at,
          r.crm.nextFollowUpAt || "",
          r.analysis.requirementSummary,
        ]
          .map(csvEscape)
          .join(",")
      ),
    ];

    const blob = new Blob([lines.join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `rootedai-crm-leads-${new Date()
      .toISOString()
      .slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const runBulk = async (
    op: "mark_spam" | "set_stage" | "set_lead_type" | "delete",
    stage?: CrmStage,
    leadType?: LeadType
  ) => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    await onBulkAction(ids, op, stage, leadType);
    setSelectedIds(new Set());
  };

  return (
    <div className="space-y-4">
      {/* Lead Type Segregator Strip */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border-2 border-[#240747] bg-[#FFFFFF] p-3 shadow-[4px_4px_0_#240747]">
        <span className="text-[11px] font-black uppercase tracking-wider text-[#5C5266] mr-1">
          Segregate by Type:
        </span>
        <button
          type="button"
          onClick={() => onLeadTypeFilterChange("all")}
          className={`rounded-full border px-3 py-1 text-xs font-bold transition ${
            leadTypeFilter === "all"
              ? "border-[#240747] bg-[#240747] text-[#F9EFE9]"
              : "border-[#240747]/30 bg-[#FAF7F4] text-[#240747]"
          }`}
        >
          All ({prospects.length})
        </button>
        {LEAD_TYPES.map((lt) => {
          const meta = LEAD_TYPE_META[lt];
          const count = prospects.filter((p) => p.crm.leadType === lt).length;
          const active = leadTypeFilter === lt;
          return (
            <button
              key={lt}
              type="button"
              onClick={() => onLeadTypeFilterChange(lt)}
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

      {/* Toolbar */}
      <div className="flex flex-col gap-3 rounded-2xl border-2 border-[#240747] bg-[#FFFFFF] p-4 shadow-[4px_4px_0_#240747] lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5C5266]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, company, email..."
              className="w-full rounded-xl border-2 border-[#240747] bg-[#FAF7F4] py-2 pl-9 pr-3 text-xs font-semibold text-[#1E1926] focus:outline-none focus:ring-2 focus:ring-[#F6851B]"
            />
          </div>

          <select
            aria-label="Filter by CRM stage"
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value)}
            className="rounded-xl border-2 border-[#240747] bg-[#FAF7F4] px-3 py-2 text-xs font-bold text-[#240747]"
          >
            <option value="active">Active (Exclude Spam)</option>
            <option value="all">All Stages</option>
            {CRM_STAGES.map((st) => (
              <option key={st} value={st}>
                {CRM_STAGE_META[st].label}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by priority"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="rounded-xl border-2 border-[#240747] bg-[#FAF7F4] px-3 py-2 text-xs font-bold text-[#240747]"
          >
            <option value="all">All Priorities</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
            <option value="spam">Spam</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onOpenDuplicates && (
            <button
              type="button"
              onClick={onOpenDuplicates}
              className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#240747] bg-[#FFFFFF] px-3 py-2 text-xs font-bold text-[#240747] hover:bg-[#F9EFE9]"
            >
              <GitMerge className="h-3.5 w-3.5 text-[#F6851B]" />
              Duplicates ({duplicateCount})
            </button>
          )}
          {onOpenCsvImport && (
            <button
              type="button"
              onClick={onOpenCsvImport}
              className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#240747] bg-[#FFFFFF] px-3 py-2 text-xs font-bold text-[#240747] hover:bg-[#F9EFE9]"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-[#F6851B]" />
              Import CSV
            </button>
          )}
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#240747] bg-[#F9EFE9] px-3 py-2 text-xs font-bold text-[#240747] hover:bg-[#F0DCC8]"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV ({rows.length})
          </button>
          <button
            type="button"
            onClick={onOpenAddLead}
            className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#240747] bg-[#F6851B] px-3.5 py-2 text-xs font-black uppercase text-[#1E1926] shadow-[2px_2px_0_#240747] hover:translate-y-[-1px]"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Lead
          </button>
        </div>
      </div>

      {/* Bulk Selection Bar */}
      {selectedIds.size > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-[#240747] bg-[#F5E6C8] px-4 py-2.5 shadow-[3px_3px_0_#240747]">
          <span className="text-xs font-black text-[#240747]">
            {selectedIds.size} lead{selectedIds.size === 1 ? "" : "s"} selected
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Bulk target stage"
              value={bulkStage}
              onChange={(e) => setBulkStage(e.target.value as CrmStage)}
              className="rounded-lg border border-[#240747] bg-[#FFFFFF] px-2.5 py-1 text-xs font-bold text-[#240747]"
            >
              {CRM_STAGES.map((st) => (
                <option key={st} value={st}>
                  {CRM_STAGE_META[st].label}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => void runBulk("set_stage", bulkStage)}
              className="rounded-lg border border-[#240747] bg-[#240747] px-3 py-1 text-xs font-bold text-[#F9EFE9]"
            >
              Apply Stage
            </button>
            <select
              aria-label="Bulk target lead type"
              value={bulkLeadType}
              onChange={(e) => setBulkLeadType(e.target.value as LeadType)}
              className="rounded-lg border border-[#240747] bg-[#FFFFFF] px-2.5 py-1 text-xs font-bold text-[#240747]"
            >
              {LEAD_TYPES.map((lt) => (
                <option key={lt} value={lt}>
                  {LEAD_TYPE_META[lt].shortLabel}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => void runBulk("set_lead_type", undefined, bulkLeadType)}
              className="rounded-lg border border-[#240747] bg-[#F9EFE9] px-3 py-1 text-xs font-bold text-[#240747]"
            >
              Apply Type
            </button>
            {onBulkEmail && (
              <button
                type="button"
                onClick={() =>
                  onBulkEmail(rows.filter((r) => selectedIds.has(r.id)))
                }
                className="inline-flex items-center gap-1 rounded-lg border border-[#240747] bg-[#F6851B] px-3 py-1 text-xs font-black text-[#1E1926]"
              >
                <Mail className="h-3 w-3" />
                Bulk Email
              </button>
            )}
            <button
              type="button"
              onClick={() => void runBulk("mark_spam")}
              className="rounded-lg border border-[#240747] bg-[#FFFFFF] px-3 py-1 text-xs font-bold text-[#240747]"
            >
              Mark Spam
            </button>
            <button
              type="button"
              onClick={() => void runBulk("delete")}
              className="rounded-lg border border-red-500 bg-red-600 px-3 py-1 text-xs font-bold text-white"
            >
              Delete Selected
            </button>
          </div>
        </div>
      )}

      {/* CRM Table */}
      <div className="rounded-2xl border-2 border-[#240747] bg-[#FFFFFF] shadow-[5px_5px_0_#240747] overflow-hidden">
        <Table>
          <TableHeader className="bg-[#F9EFE9]">
            <TableRow className="border-b-2 border-[#240747]">
              <TableHead className="w-10">
                <input
                  type="checkbox"
                  aria-label="Select all visible leads"
                  checked={rows.length > 0 && selectedIds.size === rows.length}
                  onChange={toggleSelectAll}
                  className="h-4 w-4 accent-[#240747]"
                />
              </TableHead>
              <TableHead>
                <button
                  type="button"
                  onClick={() => toggleSort("name")}
                  className="inline-flex items-center gap-1 font-black text-[#240747]"
                >
                  Lead / Company
                  <ArrowUpDown className="h-3.5 w-3.5" />
                </button>
              </TableHead>
              <TableHead className="font-black text-[#240747]">
                Lead Type
              </TableHead>
              <TableHead className="font-black text-[#240747]">
                Requirement &amp; Service
              </TableHead>
              <TableHead className="font-black text-[#240747]">
                CRM Stage
              </TableHead>
              <TableHead>
                <button
                  type="button"
                  onClick={() => toggleSort("priority")}
                  className="inline-flex items-center gap-1 font-black text-[#240747]"
                >
                  Priority
                  <ArrowUpDown className="h-3.5 w-3.5" />
                </button>
              </TableHead>
              <TableHead>
                <button
                  type="button"
                  onClick={() => toggleSort("dealValue")}
                  className="inline-flex items-center gap-1 font-black text-[#240747]"
                >
                  Deal Value
                  <ArrowUpDown className="h-3.5 w-3.5" />
                </button>
              </TableHead>
              <TableHead>
                <button
                  type="button"
                  onClick={() => toggleSort("created_at")}
                  className="inline-flex items-center gap-1 font-black text-[#240747]"
                >
                  Enquiry Age
                  <ArrowUpDown className="h-3.5 w-3.5" />
                </button>
              </TableHead>
              <TableHead className="text-right font-black text-[#240747]">
                Actions
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={9}
                  className="py-10 text-center text-sm text-[#5C5266]"
                >
                  No leads match the current filters.
                </TableCell>
              </TableRow>
            ) : (
              rows.map((lead) => {
                const displayEmail = formatLeadEmailDisplay(lead.email);
                const designation =
                  lead.crm.designation || lead.analysis.designation || "";
                const address = lead.crm.address || lead.analysis.address || "";
                const name =
                  [lead.first_name, lead.last_name]
                    .filter(Boolean)
                    .join(" ")
                    .trim() ||
                  displayEmail ||
                  lead.company_name ||
                  lead.analysis.phone ||
                  "Unnamed Lead";
                const stageMeta = CRM_STAGE_META[lead.crm.crmStage];

                return (
                  <TableRow key={lead.id} className="hover:bg-[#FAF7F4]">
                    <TableCell>
                      <input
                        type="checkbox"
                        aria-label={`Select ${name}`}
                        checked={selectedIds.has(lead.id)}
                        onChange={() => toggleRow(lead.id)}
                        className="h-4 w-4 accent-[#240747]"
                      />
                    </TableCell>
                    <TableCell>
                      <button
                        type="button"
                        onClick={() => onSelectLead(lead)}
                        className="text-left group"
                      >
                        <div className="font-display font-black text-[#240747] group-hover:underline">
                          {name}
                          {designation ? (
                            <span className="ml-1.5 text-[10px] font-bold text-[#F6851B]">
                              · {designation}
                            </span>
                          ) : null}
                        </div>
                        <div className="text-xs font-semibold text-[#5C5266]">
                          {lead.company_name || "—"}
                          {address ? ` · ${address}` : ""}
                        </div>
                        <div className="text-[11px] text-[#5C5266]">
                          {displayEmail || "No email"}
                          {lead.analysis.phone
                            ? ` · ${lead.analysis.phone}`
                            : ""}
                          {lead.website ? ` · ${lead.website}` : ""}
                        </div>
                      </button>
                    </TableCell>
                    <TableCell>
                      <select
                        aria-label={`Lead type for ${name}`}
                        value={lead.crm.leadType}
                        onChange={(e) =>
                          void onChangeLeadType(
                            lead.id,
                            e.target.value as LeadType
                          )
                        }
                        className={`cursor-pointer rounded-full border px-2.5 py-1 text-[10px] font-black uppercase ${
                          LEAD_TYPE_META[lead.crm.leadType].badgeClass
                        }`}
                      >
                        {LEAD_TYPES.map((lt) => (
                          <option key={lt} value={lt}>
                            {LEAD_TYPE_META[lt].shortLabel}
                          </option>
                        ))}
                      </select>
                    </TableCell>
                    <TableCell className="max-w-[260px]">
                      <div className="text-[11px] font-bold uppercase text-[#F6851B]">
                        {lead.analysis.category}
                      </div>
                      <p className="line-clamp-2 text-xs text-[#1E1926]/85">
                        {lead.analysis.requirementSummary}
                      </p>
                      {lead.crm.crmStage === "contacted" &&
                        lead.sent_at &&
                        Date.now() - new Date(lead.sent_at).getTime() >
                          4 * 24 * 60 * 60 * 1000 && (
                          <span className="mt-1 inline-block rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                            Follow-up due (&gt;4d)
                          </span>
                        )}
                    </TableCell>
                    <TableCell>
                      <select
                        aria-label={`CRM stage for ${name}`}
                        value={lead.crm.crmStage}
                        onChange={(e) =>
                          void onChangeStage(
                            lead.id,
                            e.target.value as CrmStage
                          )
                        }
                        className={`cursor-pointer rounded-full border px-2.5 py-1 text-[11px] font-bold ${stageMeta.badgeClass}`}
                      >
                        {CRM_STAGES.map((st) => (
                          <option key={st} value={st}>
                            {CRM_STAGE_META[st].label}
                          </option>
                        ))}
                      </select>
                    </TableCell>
                    <TableCell>
                      <select
                        aria-label={`Priority for ${name}`}
                        value={lead.analysis.priority}
                        onChange={(e) =>
                          void onChangePriority(
                            lead.id,
                            e.target.value as LeadPriority
                          )
                        }
                        className={`cursor-pointer rounded-full border px-2.5 py-1 text-[10px] font-black uppercase ${
                          PRIORITY_BADGE[lead.analysis.priority] ||
                          PRIORITY_BADGE.low
                        }`}
                      >
                        <option value="high">HIGH</option>
                        <option value="medium">MEDIUM</option>
                        <option value="low">LOW</option>
                        <option value="spam">SPAM</option>
                      </select>
                    </TableCell>
                    <TableCell className="whitespace-nowrap font-display font-bold text-[#240747]">
                      {lead.crm.dealValue > 0
                        ? formatDealValue(lead.crm.dealValue, lead.crm.currency)
                        : "—"}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-xs text-[#5C5266]">
                      <div>
                        {lead.analysis.ageLabel ||
                          new Date(lead.created_at).toLocaleDateString("en-IN")}
                      </div>
                      {lead.crm.nextFollowUpAt && (
                        <div className="text-[10px] font-bold text-[#240747]">
                          Follow-up:{" "}
                          {new Date(lead.crm.nextFollowUpAt).toLocaleDateString(
                            "en-IN"
                          )}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onOpenWorkbench(lead)}
                          title="Open in Email Workbench"
                          className="rounded-lg border border-[#240747] bg-[#F9EFE9] p-1.5 text-[#240747] hover:bg-[#F6851B]"
                        >
                          <Mail className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onSelectLead(lead)}
                          title="Open CRM Dossier"
                          className="rounded-lg border border-[#240747] bg-[#240747] p-1.5 text-[#F9EFE9] hover:bg-[#F6851B] hover:text-[#1E1926]"
                        >
                          <Sparkles className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeleteLead(lead.id)}
                          title="Delete permanently"
                          className="rounded-lg border border-red-400 bg-red-50 p-1.5 text-red-700 hover:bg-red-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

"use client";

import React, { useMemo, useState } from "react";
import { AlertCircle, CheckCircle2, FileSpreadsheet, Loader2, Upload } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  CRM_STAGE_META,
  CRM_STAGES,
  LEAD_TYPE_META,
  LEAD_TYPES,
  SYNTHETIC_LEAD_EMAIL_DOMAIN,
  type CrmStage,
  type LeadType,
} from "@/lib/leads/crm";
import type { EnrichedProspect } from "@/lib/leads/pipeline";

interface ParsedCsvRow {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  companyName: string;
  designation: string;
  address: string;
  website: string;
  requirement: string;
  dealValue: number;
  currency: "INR" | "USD";
}

interface CsvImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  existingProspects: EnrichedProspect[];
  buildAuthHeaders: () => Record<string, string>;
  onImported: () => Promise<void>;
}

function parseCsvMatrix(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\r" && next === "\n") {
      row.push(cell.trim());
      rows.push(row);
      row = [];
      cell = "";
      i += 1;
    } else if (ch === "\n" || ch === "\r") {
      row.push(cell.trim());
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    rows.push(row);
  }

  return rows.filter((r) => r.some((c) => c.trim().length > 0));
}

function normalizeHeader(h: string): string {
  return h.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function mapCsvToLeadRows(rawCsv: string): ParsedCsvRow[] {
  const matrix = parseCsvMatrix(rawCsv);
  if (matrix.length < 2) return [];

  const headers = matrix[0].map(normalizeHeader);
  const idxOf = (aliases: string[]) =>
    headers.findIndex((h) => aliases.includes(h));

  const idxName = idxOf(["name", "fullname", "contactname"]);
  const idxFirst = idxOf(["firstname", "fname", "givenname"]);
  const idxLast = idxOf(["lastname", "lname", "surname"]);
  const idxEmail = idxOf(["email", "emailaddress", "workemail", "mail"]);
  const idxPhone = idxOf(["phone", "phonenumber", "mobile", "whatsapp", "tel"]);
  const idxCompany = idxOf(["company", "companyname", "organization", "org", "account"]);
  const idxDesig = idxOf(["designation", "title", "role", "jobtitle"]);
  const idxAddr = idxOf(["address", "location", "city", "country"]);
  const idxWeb = idxOf(["website", "url", "domain", "linkedin", "site"]);
  const idxReq = idxOf(["requirement", "requirements", "painpoint", "notes", "message", "challenge"]);
  const idxVal = idxOf(["dealvalue", "value", "amount", "budget"]);
  const idxCur = idxOf(["currency"]);

  const out: ParsedCsvRow[] = [];
  for (let i = 1; i < matrix.length; i++) {
    const r = matrix[i];
    const get = (idx: number) => (idx >= 0 ? (r[idx] || "").trim() : "");

    let firstName = get(idxFirst);
    let lastName = get(idxLast);
    const fullName = get(idxName);
    if (!firstName && fullName) {
      const parts = fullName.split(/\s+/);
      firstName = parts[0] || "";
      lastName = lastName || parts.slice(1).join(" ");
    }

    const rawVal = Number(get(idxVal).replace(/[^0-9.]/g, ""));
    const dealValue = Number.isFinite(rawVal) ? rawVal : 0;
    const rawCur = get(idxCur).toUpperCase();
    const currency: "INR" | "USD" = rawCur === "USD" ? "USD" : "INR";

    out.push({
      firstName,
      lastName,
      email: get(idxEmail),
      phone: get(idxPhone),
      companyName: get(idxCompany),
      designation: get(idxDesig),
      address: get(idxAddr),
      website: get(idxWeb),
      requirement: get(idxReq),
      dealValue,
      currency,
    });
  }
  return out;
}

export function CsvImportDialog({
  open,
  onOpenChange,
  existingProspects,
  buildAuthHeaders,
  onImported,
}: CsvImportDialogProps) {
  const [csvText, setCsvText] = useState("");
  const [leadType, setLeadType] = useState<LeadType>("outbound");
  const [crmStage, setCrmStage] = useState<CrmStage>("new_lead");
  const [leadSource, setLeadSource] = useState("CSV Import");
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [importing, setImporting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const parsedRows = useMemo(() => mapCsvToLeadRows(csvText), [csvText]);

  const existingEmailSet = useMemo(() => {
    const set = new Set<string>();
    for (const p of existingProspects) {
      const em = (p.email || "").trim().toLowerCase();
      if (em && !em.endsWith(SYNTHETIC_LEAD_EMAIL_DOMAIN)) set.add(em);
    }
    return set;
  }, [existingProspects]);

  const duplicateCount = useMemo(
    () =>
      parsedRows.filter(
        (r) => r.email && existingEmailSet.has(r.email.toLowerCase())
      ).length,
    [existingEmailSet, parsedRows]
  );

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMessage(null);
    setStatusMessage(null);
    const reader = new FileReader();
    reader.onload = () => {
      setCsvText(String(reader.result || ""));
    };
    reader.readAsText(file);
  };

  const handleImport = async () => {
    if (parsedRows.length === 0) return;
    setImporting(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const res = await fetch("/api/leads/import", {
        method: "POST",
        headers: buildAuthHeaders(),
        body: JSON.stringify({
          rows: parsedRows.slice(0, 300),
          leadType,
          crmStage,
          leadSource,
          skipDuplicates,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        createdCount?: number;
        skippedDuplicatesCount?: number;
      };
      if (!res.ok) throw new Error(data.error || "CSV import failed.");

      setStatusMessage(
        `Imported ${data.createdCount ?? 0} lead(s)${
          data.skippedDuplicatesCount
            ? ` · skipped ${data.skippedDuplicatesCount} duplicate(s)`
            : ""
        }.`
      );
      await onImported();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Import failed.");
    } finally {
      setImporting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto border-2 border-[#240747] bg-[#FAF7F4] text-[#1E1926] shadow-[6px_6px_0_#240747]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-display text-xl font-black text-[#240747]">
            <FileSpreadsheet className="h-5 w-5 text-[#F6851B]" />
            Import Leads from CSV
          </DialogTitle>
          <DialogDescription className="text-xs text-[#5C5266]">
            Upload a CSV or paste rows with headers like Name, Email, Phone, Company, Website, Requirement, Deal Value.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-dashed border-[#240747]/40 bg-white p-4">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border-2 border-[#240747] bg-[#F6851B] px-4 py-2 text-xs font-black uppercase text-[#1E1926] shadow-[2px_2px_0_#240747] hover:translate-y-[-1px]">
              <Upload className="h-4 w-4" />
              Choose CSV File
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>
            <span className="text-xs text-[#5C5266]">
              Or paste CSV text directly below (up to 300 rows)
            </span>
          </div>

          <textarea
            rows={5}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            placeholder={"Name,Email,Phone,Company,Website,Requirement,Deal Value\nRajesh Kumar,rajesh@acmemfg.in,+919876543210,Acme Auto,https://acmemfg.in,Surface defect camera QC,450000"}
            className="w-full rounded-xl border-2 border-[#240747] bg-white p-3 font-mono text-xs text-[#1E1926] focus:outline-none focus:ring-2 focus:ring-[#F6851B]"
          />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-[10px] font-bold uppercase text-[#5C5266] mb-1">
                Lead Type
              </label>
              <select
                value={leadType}
                onChange={(e) => setLeadType(e.target.value as LeadType)}
                className="w-full rounded-xl border-2 border-[#240747] bg-white px-3 py-2 text-xs font-bold text-[#240747]"
              >
                {LEAD_TYPES.map((lt) => (
                  <option key={lt} value={lt}>
                    {LEAD_TYPE_META[lt].label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase text-[#5C5266] mb-1">
                Initial CRM Stage
              </label>
              <select
                value={crmStage}
                onChange={(e) => setCrmStage(e.target.value as CrmStage)}
                className="w-full rounded-xl border-2 border-[#240747] bg-white px-3 py-2 text-xs font-bold text-[#240747]"
              >
                {CRM_STAGES.map((st) => (
                  <option key={st} value={st}>
                    {CRM_STAGE_META[st].label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase text-[#5C5266] mb-1">
                Source Tag
              </label>
              <input
                type="text"
                value={leadSource}
                onChange={(e) => setLeadSource(e.target.value)}
                className="w-full rounded-xl border-2 border-[#240747] bg-white px-3 py-2 text-xs font-bold text-[#240747]"
              />
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#240747]">
            <input
              type="checkbox"
              checked={skipDuplicates}
              onChange={(e) => setSkipDuplicates(e.target.checked)}
              className="h-4 w-4 accent-[#240747]"
            />
            Automatically skip rows matching existing emails or phone numbers ({duplicateCount} detected)
          </label>

          {parsedRows.length > 0 && (
            <div className="rounded-xl border-2 border-[#240747] bg-white overflow-hidden">
              <div className="bg-[#240747] px-3 py-2 text-xs font-bold text-white flex justify-between">
                <span>Preview ({parsedRows.length} rows parsed)</span>
                {duplicateCount > 0 && (
                  <span className="text-[#FFB347]">
                    {duplicateCount} existing duplicate(s)
                  </span>
                )}
              </div>
              <div className="max-h-44 overflow-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F9EFE9] text-[10px] uppercase text-[#5C5266]">
                    <tr>
                      <th className="px-2.5 py-1.5">Name</th>
                      <th className="px-2.5 py-1.5">Company</th>
                      <th className="px-2.5 py-1.5">Email</th>
                      <th className="px-2.5 py-1.5">Phone</th>
                      <th className="px-2.5 py-1.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#240747]/10">
                    {parsedRows.slice(0, 12).map((r, i) => {
                      const isDup =
                        Boolean(r.email) &&
                        existingEmailSet.has(r.email.toLowerCase());
                      return (
                        <tr key={i}>
                          <td className="px-2.5 py-1.5 font-semibold text-[#240747]">
                            {`${r.firstName} ${r.lastName}`.trim() || "—"}
                          </td>
                          <td className="px-2.5 py-1.5">{r.companyName || "—"}</td>
                          <td className="px-2.5 py-1.5">{r.email || "—"}</td>
                          <td className="px-2.5 py-1.5">{r.phone || "—"}</td>
                          <td className="px-2.5 py-1.5">
                            {isDup ? (
                              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                                Duplicate
                              </span>
                            ) : (
                              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                                Ready
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {statusMessage && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-500 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-900">
              <CheckCircle2 className="h-4 w-4" />
              {statusMessage}
            </div>
          )}
          {errorMessage && (
            <div className="flex items-center gap-2 rounded-xl border border-red-400 bg-red-50 px-3 py-2 text-xs font-bold text-red-800">
              <AlertCircle className="h-4 w-4" />
              {errorMessage}
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="rounded-xl border-2 border-[#240747] bg-white px-4 py-2 text-xs font-bold text-[#240747]"
            >
              Close
            </button>
            <button
              type="button"
              disabled={importing || parsedRows.length === 0}
              onClick={() => void handleImport()}
              className="inline-flex items-center gap-2 rounded-xl border-2 border-[#240747] bg-[#F6851B] px-5 py-2 text-xs font-black uppercase text-[#1E1926] shadow-[3px_3px_0_#240747] disabled:opacity-50"
            >
              {importing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Import {parsedRows.length} Row(s)
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

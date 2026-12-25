"use client";

import React, { useMemo, useRef, useState } from "react";
import { CheckCircle2, Loader2, Mail, Send, XCircle } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  formatLeadEmailDisplay,
  isSyntheticLeadEmail,
} from "@/lib/leads/crm";
import type { EnrichedProspect } from "@/lib/leads/pipeline";

interface BulkEmailDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  leads: EnrichedProspect[];
  buildAuthHeaders: () => Record<string, string>;
  onCompleted: () => Promise<void>;
}

function interpolateLead(tpl: string, lead: EnrichedProspect): string {
  const name =
    [lead.first_name, lead.last_name].filter(Boolean).join(" ").trim() ||
    lead.company_name ||
    "there";
  return tpl
    .replace(/\{\{\s*firstName\s*\}\}/gi, lead.first_name || name)
    .replace(/\{\{\s*name\s*\}\}/gi, name)
    .replace(/\{\{\s*company\s*\}\}/gi, lead.company_name || "your team")
    .replace(
      /\{\{\s*requirement\s*\}\}/gi,
      lead.analysis.requirementSummary || "your AI / software goals"
    );
}

export function BulkEmailDialog({
  open,
  onOpenChange,
  leads,
  buildAuthHeaders,
  onCompleted,
}: BulkEmailDialogProps) {
  const [subjectTemplate, setSubjectTemplate] = useState(
    "Following up on {{company}} — RootedAI Solutions"
  );
  const [bodyTemplate, setBodyTemplate] = useState(
    `Hi {{firstName}},\n\nHope your week is going well. I wanted to follow up regarding {{requirement}} for {{company}}.\n\nIf it makes sense, happy to walk through a brief tailored demo or architecture ideas for your team.\n\nBest regards,\nGanesh K\nRootedAI Solutions`
  );
  const [ccText, setCcText] = useState("");
  const [replyTo, setReplyTo] = useState("info@rootedai.co.in");

  const [sending, setSending] = useState(false);
  const [progress, setProgress] = useState<{
    done: number;
    total: number;
    currentName: string;
    logs: Array<{ label: string; ok: boolean }>;
  } | null>(null);
  const cancelRef = useRef(false);

  const emailableLeads = useMemo(
    () => leads.filter((l) => !isSyntheticLeadEmail(l.email)),
    [leads]
  );

  const handleSendCampaign = async () => {
    if (emailableLeads.length === 0) return;
    cancelRef.current = false;
    setSending(true);
    const parsedCc = ccText
      .split(/[,;]+/)
      .map((s) => s.trim())
      .filter((s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s));

    const logs: Array<{ label: string; ok: boolean }> = [];
    for (let i = 0; i < emailableLeads.length; i++) {
      if (cancelRef.current) break;
      const lead = emailableLeads[i];
      const displayName =
        [lead.first_name, lead.last_name].filter(Boolean).join(" ").trim() ||
        lead.email;

      setProgress({
        done: i,
        total: emailableLeads.length,
        currentName: displayName,
        logs: [...logs],
      });

      try {
        const res = await fetch("/api/leads/send", {
          method: "POST",
          headers: buildAuthHeaders(),
          body: JSON.stringify({
            leadId: lead.id,
            subject: interpolateLead(subjectTemplate, lead),
            body: interpolateLead(bodyTemplate, lead),
            cc: parsedCc,
            replyTo: replyTo.trim() || undefined,
          }),
        });
        const data = (await res.json()) as { error?: string };
        if (!res.ok) throw new Error(data.error || "Send failed");
        logs.unshift({
          label: `${displayName} (${formatLeadEmailDisplay(lead.email)}): Sent`,
          ok: true,
        });
      } catch (err) {
        logs.unshift({
          label: `${displayName}: ${
            err instanceof Error ? err.message : "Failed"
          }`,
          ok: false,
        });
      }

      setProgress({
        done: i + 1,
        total: emailableLeads.length,
        currentName: displayName,
        logs: [...logs],
      });

      if (i + 1 < emailableLeads.length) {
        await new Promise((r) => setTimeout(r, 350));
      }
    }

    setSending(false);
    await onCompleted();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto border-2 border-[#240747] bg-[#FAF7F4] text-[#1E1926] shadow-[6px_6px_0_#240747]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-display text-xl font-black text-[#240747]">
            <Mail className="h-5 w-5 text-[#F6851B]" />
            Bulk Personalized Outreach ({emailableLeads.length} valid recipient
            {emailableLeads.length === 1 ? "" : "s"})
          </DialogTitle>
          <DialogDescription className="text-xs text-[#5C5266]">
            Supports tokens: <code>{"{{firstName}}"}</code>,{" "}
            <code>{"{{name}}"}</code>, <code>{"{{company}}"}</code>,{" "}
            <code>{"{{requirement}}"}</code>. Auto-BCC includes Ganesh &amp; RootedAI Official.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          {leads.length > emailableLeads.length && (
            <div className="rounded-xl border border-amber-400 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">
              {leads.length - emailableLeads.length} selected lead(s) are phone-only and will be skipped.
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-[10px] font-bold uppercase text-[#5C5266] mb-1">
                CC (comma-separated, optional)
              </label>
              <input
                type="text"
                value={ccText}
                onChange={(e) => setCcText(e.target.value)}
                placeholder="partner@rootedai.co.in"
                className="w-full rounded-xl border-2 border-[#240747] bg-white px-3 py-2 text-xs font-semibold"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase text-[#5C5266] mb-1">
                Reply-To Email
              </label>
              <input
                type="email"
                value={replyTo}
                onChange={(e) => setReplyTo(e.target.value)}
                className="w-full rounded-xl border-2 border-[#240747] bg-white px-3 py-2 text-xs font-semibold"
              />
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase text-[#5C5266] mb-1">
              Subject Template
            </label>
            <input
              type="text"
              value={subjectTemplate}
              onChange={(e) => setSubjectTemplate(e.target.value)}
              className="w-full rounded-xl border-2 border-[#240747] bg-white px-3 py-2 text-xs font-bold"
            />
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase text-[#5C5266] mb-1">
              Body Template
            </label>
            <textarea
              rows={7}
              value={bodyTemplate}
              onChange={(e) => setBodyTemplate(e.target.value)}
              className="w-full rounded-xl border-2 border-[#240747] bg-white p-3 text-xs font-medium"
            />
          </div>

          {progress && (
            <div className="rounded-xl border-2 border-[#240747] bg-[#240747] p-3 text-white space-y-2">
              <div className="flex items-center justify-between text-xs font-bold">
                <span>
                  {sending
                    ? `Sending ${progress.done + 1}/${progress.total}: ${progress.currentName}`
                    : `Completed ${progress.done}/${progress.total}`}
                </span>
                {sending && (
                  <button
                    type="button"
                    onClick={() => {
                      cancelRef.current = true;
                    }}
                    className="rounded-full bg-red-500/25 px-2.5 py-0.5 text-[10px] text-red-200"
                  >
                    Stop
                  </button>
                )}
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full bg-[#F6851B] transition-all duration-300"
                  style={{
                    width: `${Math.round(
                      (progress.done / Math.max(1, progress.total)) * 100
                    )}%`,
                  }}
                />
              </div>
              <div className="max-h-28 overflow-y-auto space-y-1 text-[11px]">
                {progress.logs.map((l, i) => (
                  <div
                    key={i}
                    className={`flex items-center gap-1.5 ${
                      l.ok ? "text-emerald-200" : "text-red-200"
                    }`}
                  >
                    {l.ok ? (
                      <CheckCircle2 className="h-3 w-3 shrink-0" />
                    ) : (
                      <XCircle className="h-3 w-3 shrink-0" />
                    )}
                    <span className="truncate">{l.label}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={sending}
              onClick={() => onOpenChange(false)}
              className="rounded-xl border-2 border-[#240747] bg-white px-4 py-2 text-xs font-bold text-[#240747] disabled:opacity-50"
            >
              Close
            </button>
            <button
              type="button"
              disabled={sending || emailableLeads.length === 0}
              onClick={() => void handleSendCampaign()}
              className="inline-flex items-center gap-2 rounded-xl border-2 border-[#240747] bg-[#F6851B] px-5 py-2 text-xs font-black uppercase text-[#1E1926] shadow-[3px_3px_0_#240747] disabled:opacity-50"
            >
              {sending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
              Send to {emailableLeads.length} Lead(s)
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

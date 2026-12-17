"use client";

import React, { useState } from "react";
import { Loader2, Plus } from "lucide-react";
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
  type CrmStage,
  type DealCurrency,
  type LeadType,
} from "@/lib/leads/crm";
import type { LeadPriority } from "@/lib/leads/pipeline";

interface AddLeadDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreateLead: (payload: {
    firstName: string;
    lastName: string;
    email: string;
    companyName: string;
    phone: string;
    requirement: string;
    dealValue: number;
    currency: DealCurrency;
    crmStage: CrmStage;
    leadType: LeadType;
    priority: LeadPriority;
    leadSource: string;
  }) => Promise<void>;
}

export function AddLeadDialog({
  open,
  onOpenChange,
  onCreateLead,
}: AddLeadDialogProps) {
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [phone, setPhone] = useState("");
  const [requirement, setRequirement] = useState("");
  const [dealValue, setDealValue] = useState("0");
  const [currency, setCurrency] = useState<DealCurrency>("INR");
  const [crmStage, setCrmStage] = useState<CrmStage>("new_lead");
  const [leadType, setLeadType] = useState<LeadType>("inbound");
  const [priority, setPriority] = useState<LeadPriority>("high");
  const [leadSource, setLeadSource] = useState("Manual Entry");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await onCreateLead({
        firstName,
        lastName,
        email,
        companyName,
        phone,
        requirement,
        dealValue: Number(dealValue) || 0,
        currency,
        crmStage,
        leadType,
        priority,
        leadSource,
      });
      setFirstName("");
      setLastName("");
      setEmail("");
      setCompanyName("");
      setPhone("");
      setRequirement("");
      setDealValue("0");
      onOpenChange(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl border-2 border-[#240747] bg-[#FAF7F4] shadow-[8px_8px_0_#240747]">
        <DialogHeader>
          <DialogTitle className="font-display text-xl font-black text-[#240747]">
            Add New Lead to CRM
          </DialogTitle>
          <DialogDescription className="text-xs text-[#5C5266]">
            Creates the prospect in Supabase with automatic requirement analysis and reply draft.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-[11px] font-bold uppercase text-[#5C5266] mb-1">
                First Name *
              </label>
              <input
                type="text"
                required
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className="w-full rounded-xl border-2 border-[#240747] bg-[#FFFFFF] px-3 py-2 text-xs font-semibold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase text-[#5C5266] mb-1">
                Last Name
              </label>
              <input
                type="text"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                className="w-full rounded-xl border-2 border-[#240747] bg-[#FFFFFF] px-3 py-2 text-xs font-semibold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase text-[#5C5266] mb-1">
                Email *
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border-2 border-[#240747] bg-[#FFFFFF] px-3 py-2 text-xs font-semibold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase text-[#5C5266] mb-1">
                Phone
              </label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full rounded-xl border-2 border-[#240747] bg-[#FFFFFF] px-3 py-2 text-xs font-semibold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase text-[#5C5266] mb-1">
                Company Name
              </label>
              <input
                type="text"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                className="w-full rounded-xl border-2 border-[#240747] bg-[#FFFFFF] px-3 py-2 text-xs font-semibold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase text-[#5C5266] mb-1">
                Lead Type (Inbound / Outbound)
              </label>
              <select
                value={leadType}
                onChange={(e) => setLeadType(e.target.value as LeadType)}
                className="w-full rounded-xl border-2 border-[#240747] bg-[#FFFFFF] px-3 py-2 text-xs font-bold text-[#240747]"
              >
                {LEAD_TYPES.map((lt) => (
                  <option key={lt} value={lt}>
                    {LEAD_TYPE_META[lt].label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase text-[#5C5266] mb-1">
                Lead Source
              </label>
              <input
                type="text"
                value={leadSource}
                onChange={(e) => setLeadSource(e.target.value)}
                className="w-full rounded-xl border-2 border-[#240747] bg-[#FFFFFF] px-3 py-2 text-xs font-semibold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase text-[#5C5266] mb-1">
                CRM Stage
              </label>
              <select
                value={crmStage}
                onChange={(e) => setCrmStage(e.target.value as CrmStage)}
                className="w-full rounded-xl border-2 border-[#240747] bg-[#FFFFFF] px-3 py-2 text-xs font-bold text-[#240747]"
              >
                {CRM_STAGES.map((st) => (
                  <option key={st} value={st}>
                    {CRM_STAGE_META[st].label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase text-[#5C5266] mb-1">
                Priority
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as LeadPriority)}
                className="w-full rounded-xl border-2 border-[#240747] bg-[#FFFFFF] px-3 py-2 text-xs font-bold text-[#240747]"
              >
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase text-[#5C5266] mb-1">
              Estimated Deal Value
            </label>
            <div className="flex gap-2">
              <select
                aria-label="Currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value as DealCurrency)}
                className="rounded-xl border-2 border-[#240747] bg-[#FFFFFF] px-3 py-2 text-xs font-bold"
              >
                <option value="INR">INR (₹)</option>
                <option value="USD">USD ($)</option>
              </select>
              <input
                type="number"
                min={0}
                value={dealValue}
                onChange={(e) => setDealValue(e.target.value)}
                className="w-full rounded-xl border-2 border-[#240747] bg-[#FFFFFF] px-3 py-2 text-xs font-bold"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase text-[#5C5266] mb-1">
              Requirement / Enquiry Details *
            </label>
            <textarea
              required
              rows={3}
              value={requirement}
              onChange={(e) => setRequirement(e.target.value)}
              placeholder="Describe what the prospect requires..."
              className="w-full rounded-xl border-2 border-[#240747] bg-[#FFFFFF] p-3 text-xs"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="rounded-xl border-2 border-[#240747] bg-[#FFFFFF] px-4 py-2 text-xs font-bold text-[#240747]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#240747] bg-[#F6851B] px-4 py-2 text-xs font-black uppercase text-[#1E1926] shadow-[3px_3px_0_#240747] disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Plus className="h-3.5 w-3.5" />
              )}
              Create Lead
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

"use client";

import React from "react";
import { Activity, AlertCircle, CheckCircle2, ClipboardList } from "lucide-react";

const SAMPLE_DEFECT_CATEGORIES = [
  { label: "Surface Scratch", share: 38 },
  { label: "Edge Dent / Burr", share: 27 },
  { label: "Missing Part", share: 21 },
  { label: "Finish Mark", share: 14 },
];

const SAMPLE_INSPECTION_LOG = [
  { batch: "BATCH-01", component: "Metal Collar", aiStatus: "Flagged · Scratch", review: "Confirmed Defect" },
  { batch: "BATCH-01", component: "Metal Collar", aiStatus: "Pass", review: "Saved" },
  { batch: "BATCH-04", component: "Steel Bracket", aiStatus: "Review · Mark", review: "Approved by QC" },
  { batch: "BATCH-04", component: "Steel Bracket", aiStatus: "Flagged · Dent", review: "Confirmed Defect" },
];

export default function QualityAnalyticsMockup() {
  return (
    <div className="overflow-hidden rounded-[24px] border-2 border-[#240747] bg-white shadow-[6px_6px_0_#240747]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#240747] bg-[#F9EFE9] px-5 py-3.5 text-[#240747]">
        <div className="flex items-center gap-2.5">
          <Activity className="h-4 w-4 text-[#F6851B]" />
          <span className="font-display text-sm font-bold">
            Rooted Inspect · Quality Summary View
          </span>
        </div>
        <span className="rounded-full border border-[#240747] bg-[#F5E6C8] px-3 py-0.5 font-mono text-[10px] font-bold uppercase text-[#240747]">
          Sample Layout Only
        </span>
      </div>

      <div className="grid grid-cols-1 gap-6 p-6 lg:grid-cols-12">
        <div className="space-y-4 rounded-2xl border-2 border-[#240747]/15 bg-[#F9EFE9] p-5 lg:col-span-5">
          <h4 className="font-display text-sm font-bold text-[#240747]">
            Common Defect Types Found
          </h4>
          <p className="text-xs text-[#5C5266]">
            Helps quality teams see which issues show up most often across a batch.
          </p>
          <div className="space-y-3 pt-1">
            {SAMPLE_DEFECT_CATEGORIES.map((item) => (
              <div key={item.label} className="space-y-1">
                <div className="flex justify-between text-xs font-semibold text-[#240747]">
                  <span>{item.label}</span>
                  <span className="font-mono text-[#5C5266]">Sample</span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full border border-[#240747]/20 bg-white">
                  <div
                    style={{ width: `${item.share}%` }}
                    className="h-full rounded-full bg-[#F6851B]"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-4 rounded-2xl border-2 border-[#240747]/15 bg-[#F9EFE9] p-5 lg:col-span-7">
          <div className="flex items-center gap-2">
            <ClipboardList className="h-4 w-4 text-[#F6851B]" />
            <h4 className="font-display text-sm font-bold text-[#240747]">
              Recent Inspection Records
            </h4>
          </div>

          <div className="overflow-x-auto rounded-xl border border-[#240747]/20 bg-white">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#240747]/15 bg-[#F0DCC8] font-mono text-[10px] uppercase text-[#240747]">
                <tr>
                  <th className="px-3.5 py-2.5">Batch</th>
                  <th className="px-3.5 py-2.5">Part</th>
                  <th className="px-3.5 py-2.5">AI Check</th>
                  <th className="px-3.5 py-2.5">Team Decision</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#240747]/10">
                {SAMPLE_INSPECTION_LOG.map((row, idx) => (
                  <tr key={idx} className="text-[#240747]">
                    <td className="px-3.5 py-2.5 font-mono text-[11px] text-[#5C5266]">{row.batch}</td>
                    <td className="px-3.5 py-2.5 font-semibold">{row.component}</td>
                    <td className="px-3.5 py-2.5">
                      <span className="inline-flex items-center gap-1.5 font-mono text-[11px]">
                        {row.aiStatus === "Pass" ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                        ) : (
                          <AlertCircle className="h-3.5 w-3.5 text-[#F6851B]" />
                        )}
                        {row.aiStatus}
                      </span>
                    </td>
                    <td className="px-3.5 py-2.5 font-mono text-[11px] text-[#433A4D]">{row.review}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

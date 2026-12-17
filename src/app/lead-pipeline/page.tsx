import React, { Suspense } from "react";
import LeadPipelineClient from "@/components/admin/leads/LeadPipelineClient";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

export default function LeadPipelinePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#FAF7F4] pt-28 px-4 text-center font-display font-bold text-[#240747]">
          Loading Lead Pipeline Dashboard...
        </div>
      }
    >
      <LeadPipelineClient />
    </Suspense>
  );
}

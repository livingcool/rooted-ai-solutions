import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authorizeLeadRequest } from "@/lib/leads/auth";
import { syncInboundEmailsToCrm } from "@/lib/email/imap-sync";
import {
  getSupabaseAdmin,
  sendApprovalDigestEmail,
  syncAndAnalyzeLeads,
} from "@/lib/leads/pipeline";

const SyncLeadsSchema = z.object({
  sendDigest: z.boolean().optional().default(false),
  syncInboundMail: z.boolean().optional().default(true),
});

export const dynamic = "force-dynamic";
export const maxDuration = 60;
export const revalidate = 0;
export const fetchCache = "force-no-store";

export async function POST(request: NextRequest) {
  try {
    const auth = await authorizeLeadRequest(request);
    if (!auth.authorized) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const rawBody: unknown = await request.json().catch(() => ({}));
    const parsed = SyncLeadsSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    const syncResult = await syncAndAnalyzeLeads(supabase);

    let inboundSummary = null;
    if (parsed.data.syncInboundMail) {
      inboundSummary = await syncInboundEmailsToCrm(supabase);
    }

    let digestResult: {
      sentTo: string;
      draftedCount: number;
      filteredCount: number;
    } | null = null;

    if (parsed.data.sendDigest) {
      const origin =
        process.env.NEXT_PUBLIC_SITE_URL ||
        process.env.NEXT_PUBLIC_APP_URL ||
        request.nextUrl.origin;
      digestResult = await sendApprovalDigestEmail(
        supabase,
        syncResult.prospects,
        origin
      );
    }

    return NextResponse.json({
      success: true,
      backfilledCount: syncResult.backfilledCount,
      analyzedCount: syncResult.analyzedCount,
      totalProspects: syncResult.prospects.length,
      inboundSummary,
      digest: digestResult,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to sync and analyze leads";
    console.error("POST /api/leads/sync error:", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

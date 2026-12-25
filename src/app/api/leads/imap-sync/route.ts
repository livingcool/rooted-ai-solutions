import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authorizeLeadRequest } from "@/lib/leads/auth";
import { syncInboundEmailsToCrm } from "@/lib/email/imap-sync";
import { getSupabaseAdmin } from "@/lib/leads/pipeline";

const ImapSyncSchema = z.object({
  daysBack: z.number().int().min(1).max(60).optional().default(14),
  maxMessagesPerBox: z.number().int().min(5).max(80).optional().default(35),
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
    const parsed = ImapSyncSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    const summary = await syncInboundEmailsToCrm(supabase, parsed.data);

    return NextResponse.json({
      success: true,
      ...summary,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to sync inbound emails";
    console.error("POST /api/leads/imap-sync error:", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authorizeLeadRequest } from "@/lib/leads/auth";
import { GroqRateLimitError } from "@/lib/hiring/resume-analyzer";
import {
  enrichLeadFromWebsite,
  getSupabaseAdmin,
} from "@/lib/leads/pipeline";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
export const revalidate = 0;
export const fetchCache = "force-no-store";

export async function POST(
  request: NextRequest,
  context: { params: { id: string } }
) {
  try {
    const leadId = context.params.id;
    if (!z.string().uuid().safeParse(leadId).success) {
      return NextResponse.json({ error: "Invalid lead ID" }, { status: 400 });
    }

    const auth = await authorizeLeadRequest(request, leadId);
    if (!auth.authorized) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const supabase = getSupabaseAdmin();
    const prospect = await enrichLeadFromWebsite(supabase, leadId);

    return NextResponse.json({
      success: true,
      prospect,
    });
  } catch (err) {
    if (err instanceof GroqRateLimitError) {
      return NextResponse.json(
        { error: err.message, retryAfterSeconds: err.retryAfterSeconds },
        { status: 429, headers: { "Retry-After": String(err.retryAfterSeconds) } }
      );
    }
    const message =
      err instanceof Error ? err.message : "Failed to enrich lead website";
    console.error("POST /api/leads/[id]/enrich error:", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

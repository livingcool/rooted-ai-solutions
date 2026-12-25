import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authorizeLeadRequest } from "@/lib/leads/auth";
import {
  approveAndSendLeadEmail,
  getSupabaseAdmin,
} from "@/lib/leads/pipeline";

const SendLeadEmailSchema = z.object({
  leadId: z.string().uuid("Invalid lead ID"),
  subject: z.string().min(1, "Subject is required").max(300),
  body: z.string().min(5, "Email body is required").max(15000),
  correctionNotes: z.string().max(1000).optional(),
  cc: z.array(z.string().trim().email()).max(20).optional(),
  replyTo: z.string().trim().email().optional().or(z.literal("")),
});

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

export async function POST(request: NextRequest) {
  try {
    const rawBody: unknown = await request.json();
    const parsed = SendLeadEmailSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Validation failed",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const auth = await authorizeLeadRequest(request, parsed.data.leadId);
    if (!auth.authorized) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const supabase = getSupabaseAdmin();
    const result = await approveAndSendLeadEmail(supabase, parsed.data.leadId, {
      subject: parsed.data.subject,
      body: parsed.data.body,
      correctionNotes: parsed.data.correctionNotes,
      cc: parsed.data.cc,
      replyTo: parsed.data.replyTo || undefined,
    });

    return NextResponse.json({
      success: true,
      prospect: result.prospect,
      recipient: result.recipient,
      subject: result.subject,
      bcc: result.bcc,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to send lead email";
    console.error("POST /api/leads/send error:", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

import { NextRequest, NextResponse } from "next/server";
import { sendGmail } from "@/lib/email/gmail";
import { authorizeLeadRequest } from "@/lib/leads/auth";
import {
  buildBrandedHiringEmailHtml,
  SendCandidateEmailSchema,
} from "@/lib/hiring/resume-analyzer";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

export async function POST(request: NextRequest) {
  try {
    const auth = await authorizeLeadRequest(request);
    if (!auth.authorized) {
      return NextResponse.json(
        { error: "Unauthorized. Please sign in again." },
        { status: 401 }
      );
    }

    const rawBody: unknown = await request.json();
    const parsed = SendCandidateEmailSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Validation failed",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const { to, cc, subject, body, html: customHtml, jobTitle, replyTo } = parsed.data;
    const html =
      customHtml && customHtml.trim()
        ? customHtml
        : buildBrandedHiringEmailHtml({
            subject,
            body,
            jobTitle,
          });

    const result = await sendGmail({
      to,
      cc,
      subject,
      text: body,
      html,
      replyTo: replyTo || undefined,
      fromName: "RootedAI Hiring Team",
    });

    return NextResponse.json({
      success: true,
      from: result.from,
      to: result.to,
      cc: result.cc,
      bcc: result.bcc,
      messageId: result.messageId,
      sentAt: new Date().toISOString(),
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to send email.";
    console.error("POST /api/admin/hiring/send-email error:", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

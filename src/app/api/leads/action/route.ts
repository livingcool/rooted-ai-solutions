import { NextRequest, NextResponse } from "next/server";
import {
  approveAndSendLeadEmail,
  enrichProspect,
  getSupabaseAdmin,
  packDetectedTools,
  ProspectRow,
  SENDER_EMAIL,
  verifyLeadActionToken,
} from "@/lib/leads/pipeline";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

function renderHtmlPage(
  title: string,
  badge: string,
  message: string,
  dashboardHref: string,
  isError = false
): NextResponse {
  const accent = isError ? "#DC2626" : "#F6851B";
  const html = `<!DOCTYPE html>
  <html lang="en">
    <head>
      <meta charset="utf-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <title>${title} | RootedAI Lead Pipeline</title>
    </head>
    <body style="margin:0;padding:32px 16px;background:#FAF7F4;font-family:'Segoe UI',Arial,sans-serif;color:#1E1926;">
      <div style="max-width:560px;margin:40px auto;background:#FFFFFF;border:2.5px solid #240747;border-radius:18px;padding:28px;box-shadow:6px 6px 0 #240747;">
        <span style="display:inline-block;background:${accent};color:#1E1926;font-size:11px;font-weight:800;letter-spacing:0.08em;text-transform:uppercase;padding:5px 12px;border-radius:999px;">
          ${badge}
        </span>
        <h1 style="margin:14px 0 10px;font-size:24px;color:#240747;">${title}</h1>
        <p style="margin:0 0 22px;font-size:15px;line-height:1.6;color:#5C5266;">${message}</p>
        <a href="${dashboardHref}" style="display:inline-block;background:#240747;color:#F9EFE9;text-decoration:none;font-weight:700;font-size:14px;padding:11px 18px;border-radius:10px;">
          Open Lead Pipeline Dashboard &rarr;
        </a>
      </div>
    </body>
  </html>`;

  return new NextResponse(html, {
    status: isError ? 400 : 200,
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}

export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("token") || "";
  const verified = verifyLeadActionToken(token);
  const dashboardBase = `${request.nextUrl.origin}/lead-pipeline`;

  if (!verified) {
    return renderHtmlPage(
      "Invalid or Expired Action Link",
      "Auth Error",
      "This email approval link has expired or is invalid. Please open the Lead Pipeline Dashboard to review and approve this lead.",
      dashboardBase,
      true
    );
  }

  const { leadId, action } = verified;

  if (action === "correct") {
    return NextResponse.redirect(
      `${dashboardBase}?leadId=${encodeURIComponent(leadId)}&token=${encodeURIComponent(
        token
      )}`
    );
  }

  try {
    const supabase = getSupabaseAdmin();

    if (action === "skip") {
      const { data: row } = await supabase
        .from("prospects")
        .select("*")
        .eq("id", leadId)
        .single();

      if (row) {
        const enriched = enrichProspect(row as ProspectRow);
        await supabase
          .from("prospects")
          .update({
            status: "opt_out",
            detected_tools: packDetectedTools(
              enriched.tools,
              {
                ...enriched.analysis,
                isActionable: false,
              },
              {
                ...enriched.crm,
                crmStage: "spam",
              }
            ),
          })
          .eq("id", leadId);
      } else {
        await supabase
          .from("prospects")
          .update({ status: "opt_out" })
          .eq("id", leadId);
      }

      const label = row ? `${row.first_name} (${row.email})` : leadId;
      return renderHtmlPage(
        "Lead Marked as Skipped / Opt-Out",
        "Skipped",
        `${label} has been marked as opt-out and will not receive an outreach email.`,
        `${dashboardBase}?leadId=${encodeURIComponent(leadId)}`
      );
    }

    // action === "approve"
    const { data: existingRow } = await supabase
      .from("prospects")
      .select("*")
      .eq("id", leadId)
      .single();

    if (!existingRow) {
      return renderHtmlPage(
        "Lead Not Found",
        "Missing",
        "This lead record could not be found in Supabase.",
        dashboardBase,
        true
      );
    }

    const enriched = enrichProspect(existingRow as ProspectRow);
    if (enriched.status === "sent") {
      return renderHtmlPage(
        "Email Already Sent",
        "Already Sent",
        `A reply to ${enriched.email} was already sent on ${
          enriched.sent_at || "an earlier approval"
        }.`,
        `${dashboardBase}?leadId=${encodeURIComponent(leadId)}`
      );
    }

    const sent = await approveAndSendLeadEmail(supabase, leadId);
    return renderHtmlPage(
      "Approved & Email Sent!",
      "Sent via Gmail",
      `Your approved reply ("${sent.subject}") was sent from ${SENDER_EMAIL} to ${sent.recipient} and logged in Supabase.`,
      `${dashboardBase}?leadId=${encodeURIComponent(leadId)}`
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to execute lead action";
    console.error("GET /api/leads/action error:", message);
    return renderHtmlPage(
      "Action Failed",
      "Error",
      message,
      `${dashboardBase}?leadId=${encodeURIComponent(leadId)}`,
      true
    );
  }
}

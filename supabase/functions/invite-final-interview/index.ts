import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function resolveFrontendUrl(req: Request, explicitUrl?: string): string {
    const candidates = [
        explicitUrl,
        req.headers.get("origin"),
        Deno.env.get("FRONTEND_URL"),
    ];
    for (const candidate of candidates) {
        if (!candidate) continue;
        const trimmed = candidate.trim().replace(/\/+$/, "");
        if (
            trimmed.startsWith("https://") &&
            !trimmed.includes("localhost") &&
            !trimmed.includes("rooted-ai-solutions.vercel.app")
        ) {
            return trimmed;
        }
    }
    return "https://www.rootedai.co.in";
}

function escapeHtml(value: string): string {
    return value
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

serve(async (req) => {
    if (req.method === "OPTIONS") {
        return new Response("ok", { headers: corsHeaders });
    }

    try {
        const { applicationId, scheduledAt, frontendUrl: explicitFrontendUrl } = await req.json();
        if (!applicationId) throw new Error("Missing applicationId");
        if (!scheduledAt) throw new Error("Missing scheduledAt time");

        const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
        const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
        const supabaseAdmin = createClient(supabaseUrl, supabaseKey);

        // Generate Secure Access Code (8 chars alphanumeric)
        const accessPasscode = Math.random().toString(36).slice(2, 10).toUpperCase();

        // 1. Conflict Check (One Person Per Slot)
        const requestedTime = new Date(scheduledAt);
        const bufferTimeStart = new Date(requestedTime.getTime() - 45 * 60000).toISOString();
        const bufferTimeEnd = new Date(requestedTime.getTime() + 45 * 60000).toISOString();

        const { data: conflicts, error: conflictError } = await supabaseAdmin
            .from("final_interviews")
            .select("id, scheduled_at")
            .gte("scheduled_at", bufferTimeStart)
            .lte("scheduled_at", bufferTimeEnd)
            .neq("application_id", applicationId);

        if (conflictError) throw conflictError;
        if (conflicts && conflicts.length > 0) {
            throw new Error(`Slot Conflict: Another interview is already scheduled near ${scheduledAt}. Please choose a different time.`);
        }

        // 2. Fetch Application
        const { data: app, error: appError } = await supabaseAdmin
            .from("applications")
            .select("*, jobs(title)")
            .eq("id", applicationId)
            .single();

        if (appError || !app) throw new Error("Application not found");

        // 3. Create Interview Record with Credentials
        const expiresAt = new Date(requestedTime.getTime() + 90 * 60000).toISOString();

        const { data: existingInterview } = await supabaseAdmin
            .from("final_interviews")
            .select("id, interview_token")
            .eq("application_id", applicationId)
            .maybeSingle();

        let token: string;
        if (existingInterview) {
            const { data: updated, error: updateError } = await supabaseAdmin
                .from("final_interviews")
                .update({
                    scheduled_at: scheduledAt,
                    expires_at: expiresAt,
                    access_passcode: accessPasscode,
                    status: "Scheduled",
                })
                .eq("id", existingInterview.id)
                .select("interview_token")
                .single();

            if (updateError) throw updateError;
            token = updated.interview_token;
        } else {
            const { data: newInterview, error: createError } = await supabaseAdmin
                .from("final_interviews")
                .insert({
                    application_id: applicationId,
                    status: "Scheduled",
                    scheduled_at: scheduledAt,
                    expires_at: expiresAt,
                    access_passcode: accessPasscode,
                    project_questions: {
                        context: `Scheduled invite for ${app.jobs?.title}.`,
                        ai_notes: "Automated Setup with Credentials.",
                    },
                })
                .select("interview_token")
                .single();

            if (createError) throw createError;
            token = newInterview.interview_token;
        }

        // 4. Update App Status
        await supabaseAdmin
            .from("applications")
            .update({ status: "Final Interview" })
            .eq("id", applicationId);

        // 5. Send Clean Branded HTML + Plain-Text Email with Valid Login Link
        const frontendUrl = resolveFrontendUrl(req, explicitFrontendUrl);
        const loginLink = `${frontendUrl}/final-interview-login`;

        const dateOptions: Intl.DateTimeFormatOptions = {
            weekday: "long",
            year: "numeric",
            month: "long",
            day: "numeric",
            hour: "2-digit",
            minute: "2-digit",
            timeZoneName: "short",
        };
        const formattedDate = new Date(scheduledAt).toLocaleString("en-US", dateOptions);
        const jobTitle = app.jobs?.title || "Open Role";
        const candidateName = app.full_name || "Candidate";

        const emailSubject = `Final Interview Scheduled - ${jobTitle} at RootedAI`;
        const plainText = [
            `Dear ${candidateName},`,
            ``,
            `You have been selected for the Final Interview for the ${jobTitle} position at RootedAI Solutions.`,
            ``,
            `Interview Details`,
            `- Date & Time: ${formattedDate}`,
            `- Estimated Duration: 30 Minutes`,
            ``,
            `Login Credentials`,
            `- Login Page: ${loginLink}`,
            `- Login ID: ${app.email}`,
            `- Passcode: ${accessPasscode}`,
            ``,
            `Important Notes:`,
            `- This passcode is unique to you.`,
            `- Access is valid during your scheduled window (up to 90 minutes from the scheduled start).`,
            `- Please test your camera and microphone before joining.`,
            ``,
            `Best regards,`,
            `RootedAI Hiring Team`,
            `https://www.rootedai.co.in`,
        ].join("\n");

        const htmlBody = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(emailSubject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#F9EFE9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F9EFE9;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:620px;background-color:#FFFFFF;border:3px solid #240747;border-radius:16px;overflow:hidden;">
          <tr>
            <td style="background-color:#240747;padding:24px 32px;border-bottom:3px solid #240747;">
              <a href="https://www.rootedai.co.in" style="text-decoration:none;font-size:20px;font-weight:900;letter-spacing:0.04em;color:#F9EFE9;text-transform:uppercase;">
                Rooted<span style="color:#F6851B;">AI</span> Hiring
              </a>
              <div style="display:inline-block;margin-top:8px;margin-left:10px;padding:4px 10px;border-radius:6px;background:#F6851B;color:#240747;font-size:11px;font-weight:800;letter-spacing:0.08em;text-transform:uppercase;">
                ${escapeHtml(jobTitle)}
              </div>
            </td>
          </tr>
          <tr>
            <td style="padding:32px;color:#1E1926;font-size:15px;line-height:1.65;">
              <p style="margin:0 0 16px 0;">Dear <strong>${escapeHtml(candidateName)}</strong>,</p>
              <p style="margin:0 0 16px 0;">
                Congratulations! You have been selected for the <strong>Final Interview</strong> for the <strong>${escapeHtml(jobTitle)}</strong> position at RootedAI Solutions.
              </p>
              <div style="background-color:#FAF7F4;border:2px solid #240747;border-radius:12px;padding:18px 20px;margin:20px 0;">
                <p style="margin:0 0 8px 0;font-size:13px;font-weight:800;text-transform:uppercase;letter-spacing:0.06em;color:#240747;">Interview Details</p>
                <p style="margin:4px 0;"><strong>Date &amp; Time:</strong> ${escapeHtml(formattedDate)}</p>
                <p style="margin:4px 0;"><strong>Estimated Duration:</strong> 30 Minutes</p>
              </div>
              <div style="background-color:#FAF7F4;border:2px solid #240747;border-radius:12px;padding:18px 20px;margin:20px 0;">
                <p style="margin:0 0 8px 0;font-size:13px;font-weight:800;text-transform:uppercase;letter-spacing:0.06em;color:#240747;">Your Login Credentials</p>
                <p style="margin:4px 0;"><strong>Login ID:</strong> ${escapeHtml(app.email)}</p>
                <p style="margin:4px 0;"><strong>Passcode:</strong> <span style="font-family:monospace;font-size:17px;font-weight:800;color:#240747;letter-spacing:1px;">${escapeHtml(accessPasscode)}</span></p>
              </div>
              <p style="text-align:center;margin:26px 0;">
                <a href="${loginLink}" style="display:inline-block;padding:14px 28px;background-color:#240747;color:#F9EFE9;text-decoration:none;border-radius:10px;font-weight:700;font-size:14px;">
                  Open Interview Portal
                </a>
              </p>
              <p style="margin:0 0 16px 0;font-size:13px;color:#5C5266;">
                Or copy this link into your browser: <a href="${loginLink}" style="color:#240747;">${loginLink}</a>
              </p>
              <p style="margin:0 0 8px 0;font-weight:700;">Important:</p>
              <ul style="margin:0 0 16px 0;padding-left:20px;">
                <li>This passcode is unique to you.</li>
                <li>Access is available during your scheduled slot (within 90 minutes).</li>
                <li>Please verify your camera and microphone permissions beforehand.</li>
              </ul>
              <p style="margin:0;">Best regards,<br /><strong>RootedAI Hiring Team</strong></p>
            </td>
          </tr>
          <tr>
            <td style="padding:18px 32px;background-color:#FAF7F4;border-top:2px solid #F0DCC8;font-size:12px;color:#5C5266;">
              RootedAI Solutions &middot; <a href="https://www.rootedai.co.in" style="color:#240747;font-weight:700;text-decoration:none;">www.rootedai.co.in</a>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

        if (app.email) {
            const emailRes = await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/send-rejection-email`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${supabaseKey}`,
                },
                body: JSON.stringify({
                    email: app.email,
                    subject: emailSubject,
                    body: plainText,
                    text: plainText,
                    html: htmlBody,
                }),
            });
            if (!emailRes.ok) {
                const errText = await emailRes.text().catch(() => "");
                throw new Error(`Failed to send invitation email: ${errText}`);
            }
        }

        return new Response(
            JSON.stringify({ success: true, token, loginLink, message: "Invitation sent with credentials." }),
            { headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
    } catch (error: any) {
        return new Response(
            JSON.stringify({ error: error.message }),
            { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 400 }
        );
    }
});

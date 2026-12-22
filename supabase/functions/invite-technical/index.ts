import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import nodemailer from "npm:nodemailer@6.9.13";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS, PUT, DELETE",
};

interface InviteRequest {
  applicationId: string;
  projectDescription: string;
  deadline: string;
  frontendUrl?: string;
}

function resolveFrontendUrl(req: Request, explicitUrl?: string): string {
  const candidates = [explicitUrl, req.headers.get("origin"), Deno.env.get("FRONTEND_URL")];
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

const handler = async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { applicationId, projectDescription, deadline, frontendUrl }: InviteRequest = await req.json();

    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );

    const { data: app, error: appError } = await supabaseAdmin
      .from("applications")
      .select("*, jobs(title)")
      .eq("id", applicationId)
      .single();

    if (appError || !app) {
      throw new Error("Application not found");
    }

    const { error: createError } = await supabaseAdmin
      .from("technical_assessments")
      .insert({
        application_id: applicationId,
        project_description: projectDescription,
        deadline: deadline,
        status: "Pending",
      });

    if (createError) throw createError;

    const { error: updateError } = await supabaseAdmin
      .from("applications")
      .update({ status: "Technical Round" })
      .eq("id", applicationId);

    if (updateError) throw updateError;

    const gmailUser =
      Deno.env.get("SMTP_USER") ||
      Deno.env.get("TITAN_EMAIL") ||
      Deno.env.get("GMAIL_USER") ||
      "info@rootedai.co.in";
    const smtpPass =
      Deno.env.get("SMTP_PASS") ||
      Deno.env.get("TITAN_PASSWORD") ||
      Deno.env.get("GMAIL_APP_PASSWORD");
    const smtpHost =
      Deno.env.get("SMTP_HOST") ||
      (gmailUser.toLowerCase().endsWith("@gmail.com")
        ? "smtp.gmail.com"
        : "smtpout.secureserver.net");
    const smtpPort = Number(Deno.env.get("SMTP_PORT") || "465");
    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: smtpPort === 465,
      auth: {
        user: gmailUser,
        pass: smtpPass,
      },
    });

    const baseUrl = resolveFrontendUrl(req, frontendUrl);
    const loginLink = `${baseUrl}/candidate-login`;
    const formattedDeadline = new Date(deadline).toLocaleString("en-US", {
      weekday: "short",
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZoneName: "short",
    });

    const jobTitle = app.jobs?.title || "Open Role";
    const subject = `Technical Assessment: ${jobTitle} at RootedAI`;
    const plainText = [
      `Hello ${app.full_name},`,
      ``,
      `Congratulations! You have moved forward to the Technical Assessment Round for ${jobTitle} at RootedAI Solutions.`,
      ``,
      `Project Brief:`,
      projectDescription,
      ``,
      `Deadline: ${formattedDeadline}`,
      ``,
      `Login Credentials:`,
      `- Login Page: ${loginLink}`,
      `- Email: ${app.email}`,
      `- Access Code: ${app.access_code || "Use your existing access code"}`,
      ``,
      `Best regards,`,
      `RootedAI Hiring Team`,
      `https://www.rootedai.co.in`,
    ].join("\n");

    const mailOptions = {
      from: `RootedAI Hiring Team <${gmailUser}>`,
      replyTo: gmailUser,
      to: app.email,
      subject,
      text: plainText,
      html: `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(subject)}</title>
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
            </td>
          </tr>
          <tr>
            <td style="padding:32px;color:#1E1926;font-size:15px;line-height:1.65;">
              <h2 style="margin:0 0 16px 0;font-size:22px;color:#240747;">Hello ${escapeHtml(app.full_name)},</h2>
              <p style="margin:0 0 16px 0;">
                Congratulations! We are excited to invite you to the <strong>Technical Assessment Round</strong> for the <strong>${escapeHtml(jobTitle)}</strong> role.
              </p>
              <div style="background-color:#FAF7F4;padding:18px 20px;border:2px solid #240747;border-radius:12px;margin:20px 0;">
                <h3 style="margin:0 0 10px 0;color:#240747;font-size:14px;text-transform:uppercase;letter-spacing:0.06em;">Project Brief</h3>
                <p style="white-space:pre-wrap;margin:0 0 12px 0;font-size:14px;line-height:1.6;">${escapeHtml(projectDescription)}</p>
                <p style="margin:0;font-size:14px;"><strong>Deadline:</strong> ${escapeHtml(formattedDeadline)}</p>
              </div>
              <p style="margin:0 0 8px 0;font-weight:700;">Submission Requirements:</p>
              <ul style="margin:0 0 16px 0;padding-left:20px;font-size:14px;">
                <li>GitHub repository link.</li>
                <li>Short demo video (max 1 minute) explaining your solution.</li>
                <li>Answers to reflection questions (Tech stack, Process flow, Issues faced).</li>
              </ul>
              <div style="background-color:#FAF7F4;padding:18px 20px;border:2px solid #240747;border-radius:12px;margin:20px 0;">
                <p style="margin:0 0 8px 0;color:#240747;font-size:13px;font-weight:800;text-transform:uppercase;letter-spacing:0.06em;">Your Login Credentials</p>
                <p style="margin:4px 0;"><strong>Email:</strong> ${escapeHtml(app.email)}</p>
                <p style="margin:4px 0;"><strong>Access Code:</strong> <span style="font-family:monospace;font-size:17px;font-weight:800;color:#240747;letter-spacing:1px;">${escapeHtml(app.access_code || "Use your existing access code")}</span></p>
              </div>
              <p style="text-align:center;margin:24px 0;">
                <a href="${loginLink}" style="display:inline-block;padding:14px 28px;background-color:#240747;color:#F9EFE9;text-decoration:none;border-radius:10px;font-weight:700;font-size:14px;">
                  Login to Portal
                </a>
              </p>
              <p style="margin:0 0 16px 0;font-size:13px;color:#5C5266;text-align:center;">
                Or copy this link: <a href="${loginLink}" style="color:#240747;">${loginLink}</a>
              </p>
              <p style="margin:0;">Best regards,<br /><strong>RootedAI Hiring Team</strong></p>
            </td>
          </tr>
          <tr>
            <td style="padding:18px 32px;background-color:#FAF7F4;border-top:2px solid #F0DCC8;font-size:12px;color:#5C5266;text-align:center;">
              RootedAI Solutions &middot; <a href="https://www.rootedai.co.in" style="color:#240747;font-weight:700;text-decoration:none;">www.rootedai.co.in</a>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`,
    };

    await transporter.sendMail(mailOptions);

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    });
  } catch (error: any) {
    console.error("Error sending invitation:", error);
    return new Response(JSON.stringify({ error: error.message || "Internal server error" }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 500,
    });
  }
};

serve(handler);

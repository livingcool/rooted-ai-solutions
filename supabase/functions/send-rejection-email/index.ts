import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import nodemailer from "npm:nodemailer@6.9.13";

const corsHeaders = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers":
        "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, GET, OPTIONS, PUT, DELETE",
};

interface EmailRequest {
    email: string;
    subject: string;
    body: string;
    text?: string;
    html?: string;
    replyTo?: string;
}

function escapeHtml(value: string): string {
    return value
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function htmlToPlainText(html: string): string {
    return html
        .replace(/<style[\s\S]*?<\/style>/gi, " ")
        .replace(/<script[\s\S]*?<\/script>/gi, " ")
        .replace(/<br\s*\/?>/gi, "\n")
        .replace(/<\/(p|div|li|tr|h[1-6])>/gi, "\n")
        .replace(/<li[^>]*>/gi, "- ")
        .replace(/<a\s+[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, "$2 ($1)")
        .replace(/<[^>]+>/g, "")
        .replace(/&nbsp;/gi, " ")
        .replace(/&amp;/gi, "&")
        .replace(/&lt;/gi, "<")
        .replace(/&gt;/gi, ">")
        .replace(/&quot;/gi, '"')
        .replace(/&#39;/gi, "'")
        .replace(/\n{3,}/g, "\n\n")
        .trim();
}

function formatPlainBodyToHtml(subject: string, plainBody: string): string {
    // Strip markdown bold markers cleanly into <strong> while escaping unsafe HTML
    const paragraphs = plainBody
        .split(/\n{2,}/)
        .map((block) => block.trim())
        .filter(Boolean)
        .map((block) => {
            const escaped = escapeHtml(block)
                .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
                .replace(/\n/g, "<br />");
            return `<p style="margin:0 0 16px 0;font-size:15px;line-height:1.65;color:#1E1926;">${escaped}</p>`;
        })
        .join("");

    return `<!DOCTYPE html>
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
            <td style="padding:32px;">
              ${paragraphs}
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
}

const handler = async (req: Request): Promise<Response> => {
    if (req.method === "OPTIONS") {
        return new Response(null, { headers: corsHeaders });
    }

    try {
        const { email, subject, body, text, html, replyTo }: EmailRequest = await req.json();
        if (!email || !subject || (!body && !html && !text)) {
            return new Response(JSON.stringify({ error: "Missing email, subject, or body" }), {
                headers: { ...corsHeaders, "Content-Type": "application/json" },
                status: 400,
            });
        }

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

        const rawBody = String(body || "");
        const isFullHtml = Boolean(html) || /<\s*(!doctype|html|table|div|p)\b/i.test(rawBody);

        const finalHtml = html || (isFullHtml ? rawBody : formatPlainBodyToHtml(subject, rawBody));
        const finalText = text || (isFullHtml ? htmlToPlainText(finalHtml) : rawBody.replace(/\*\*([^*]+)\*\*/g, "$1"));

        const defaultBcc = [
            "ganeshkhovalan2203@gmail.com",
            "rootedaiofficial@gmail.com",
        ].filter((addr) => addr.toLowerCase() !== String(email || "").trim().toLowerCase());

        const mailOptions = {
            from: `RootedAI Hiring Team <${gmailUser}>`,
            replyTo: replyTo || gmailUser,
            to: email,
            ...(defaultBcc.length > 0 ? { bcc: defaultBcc } : {}),
            subject,
            text: finalText,
            html: finalHtml,
        };

        await transporter.sendMail(mailOptions);

        return new Response(JSON.stringify({ success: true }), {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
            status: 200,
        });
    } catch (error: any) {
        console.error("Error sending email:", error);
        return new Response(JSON.stringify({ error: error.message || "Unknown error occurred" }), {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
            status: 500,
        });
    }
};

serve(handler);

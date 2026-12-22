import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { sendGmail } from "@/lib/email/gmail";
import { OWNER_REVIEW_EMAIL, SENDER_EMAIL } from "@/lib/leads/pipeline";
import { inspectionEnquirySchema } from "@/lib/validation/contact";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  process.env.SUPABASE_URL ||
  "https://gtxbxdgnfpaxwxrgcrgz.supabase.co";

const SUPABASE_ANON_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imd0eGJ4ZGduZnBheHd4cmdjcmd6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTg4MDc0MDYsImV4cCI6MjA3NDM4MzQwNn0.cFJ2Rg1Q8OXk7YsdnZu5ytwjjrzxrBoZld87CRTJYbU";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export async function POST(request: NextRequest) {
  try {
    const rawBody: unknown = await request.json();
    const parsed = inspectionEnquirySchema.safeParse(rawBody);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Validation failed",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const data = parsed.data;

    const formattedMessage = [
      `Component Manufactured: ${data.componentManufactured}`,
      `Current Inspection Method: ${data.currentInspectionMethod}`,
      `Deployment Preference: ${data.deploymentPreference || "Not specified"}`,
      `Challenge: ${data.inspectionChallenge}`,
    ].join("\n");

    const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: false },
    });

    const { error } = await supabase.from("contact_submissions").insert([
      {
        name: data.fullName,
        email: data.businessEmail,
        phone: data.phone,
        company: data.companyName,
        business_type: data.industry,
        project_type: data.expectedRequirement,
        message: formattedMessage,
      },
    ]);

    if (error) {
      console.error("Failed to insert inspection enquiry:", error.message);
      return NextResponse.json(
        { error: `Failed to save enquiry: ${error.message}` },
        { status: 500 }
      );
    }

    const recipients = Array.from(
      new Set(
        [SENDER_EMAIL, OWNER_REVIEW_EMAIL]
          .map((r) => r.trim())
          .filter(Boolean)
      )
    );

    const subject = `New Contact Enquiry: ${data.fullName}${
      data.companyName ? ` (${data.companyName})` : ""
    }`;
    const textBody = [
      `New Inspection / Contact Enquiry`,
      ``,
      `Name: ${data.fullName}`,
      `Email: ${data.businessEmail}`,
      `Phone: ${data.phone || "N/A"}`,
      `Company: ${data.companyName || "N/A"}`,
      `Industry: ${data.industry || "N/A"}`,
      `Expected Requirement: ${data.expectedRequirement || "N/A"}`,
      ``,
      formattedMessage,
    ].join("\n");

    const htmlBody = `
      <div style="font-family:Segoe UI,Arial,sans-serif;max-width:620px;margin:0 auto;border:2px solid #240747;border-radius:14px;overflow:hidden;background:#FAF7F4;color:#1E1926;">
        <div style="background:#240747;color:#F9EFE9;padding:18px 24px;">
          <h2 style="margin:0;font-size:18px;">New Contact Enquiry — RootedAI</h2>
        </div>
        <div style="padding:20px 24px;font-size:14px;line-height:1.6;">
          <p style="margin:4px 0;"><strong>Name:</strong> ${escapeHtml(data.fullName)}</p>
          <p style="margin:4px 0;"><strong>Email:</strong> ${escapeHtml(data.businessEmail)}</p>
          <p style="margin:4px 0;"><strong>Phone:</strong> ${escapeHtml(data.phone || "N/A")}</p>
          <p style="margin:4px 0;"><strong>Company:</strong> ${escapeHtml(data.companyName || "N/A")}</p>
          <p style="margin:4px 0;"><strong>Industry:</strong> ${escapeHtml(data.industry || "N/A")}</p>
          <p style="margin:4px 0;"><strong>Requirement:</strong> ${escapeHtml(data.expectedRequirement || "N/A")}</p>
          <hr style="border:none;border-top:1px solid #24074730;margin:14px 0;" />
          <pre style="white-space:pre-wrap;font-family:inherit;margin:0;background:#FFFFFF;padding:12px;border-radius:8px;border:1px solid #24074725;">${escapeHtml(formattedMessage)}</pre>
        </div>
      </div>
    `;

    let emailSent = false;
    let emailError: string | null = null;
    try {
      for (const to of recipients) {
        await sendGmail({
          to,
          subject,
          text: textBody,
          html: htmlBody,
          replyTo: data.businessEmail,
          fromName: "RootedAI Contact Form",
        });
      }
      emailSent = true;
    } catch (mailErr) {
      emailError =
        mailErr instanceof Error ? mailErr.message : "Failed to send notification email";
      console.error("Contact notification email error:", emailError);
    }

    return NextResponse.json(
      { success: true, emailSent, ...(emailError ? { emailError } : {}) },
      { status: 201 }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unexpected server error";
    console.error("Contact API error:", message);
    return NextResponse.json(
      { error: "Unable to process enquiry at this time." },
      { status: 500 }
    );
  }
}

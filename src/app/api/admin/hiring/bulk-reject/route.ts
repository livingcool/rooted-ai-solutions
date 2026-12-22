import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { sendGmail } from "@/lib/email/gmail";
import { authorizeLeadRequest } from "@/lib/leads/auth";
import { buildBrandedHiringEmailHtml } from "@/lib/hiring/resume-analyzer";
import { getSupabaseAdmin } from "@/lib/leads/pipeline";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

const BulkRejectSchema = z.object({
  applicationIds: z
    .array(z.string().uuid("Invalid application ID"))
    .min(1, "Select at least one candidate.")
    .max(100, "Bulk reject supports up to 100 candidates per batch."),
  subjectTemplate: z.string().trim().min(1, "Subject is required").max(300),
  bodyTemplate: z
    .string()
    .trim()
    .min(10, "Email body must be at least 10 characters")
    .max(15000),
  reason: z.string().trim().max(1000).optional(),
  skipAlreadyRejected: z.boolean().optional().default(true),
  replyTo: z.string().trim().email().optional().or(z.literal("")),
  cc: z
    .union([
      z.array(z.string().trim().email("Invalid CC email address")).max(20),
      z.string().trim().max(1000),
    ])
    .optional(),
});

interface ApplicationWithJobRow {
  id: string;
  full_name: string;
  email: string;
  status: string;
  jobs: { title: string } | Array<{ title: string }> | null;
}

function resolveJobTitle(jobs: ApplicationWithJobRow["jobs"]): string {
  if (!jobs) return "the open role";
  if (Array.isArray(jobs)) return jobs[0]?.title || "the open role";
  return jobs.title || "the open role";
}

function interpolateTemplate(
  template: string,
  vars: { name: string; role: string; reason: string }
): string {
  return template
    .replace(/\{\{\s*name\s*\}\}/gi, vars.name)
    .replace(/\{\{\s*role\s*\}\}/gi, vars.role)
    .replace(/\{\{\s*reason\s*\}\}/gi, vars.reason);
}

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
    const parsed = BulkRejectSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Validation failed",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const {
      applicationIds,
      subjectTemplate,
      bodyTemplate,
      reason,
      skipAlreadyRejected,
      replyTo,
      cc,
    } = parsed.data;

    const supabase = getSupabaseAdmin();
    const { data: rows, error: fetchError } = await supabase
      .from("applications")
      .select("id, full_name, email, status, jobs(title)")
      .in("id", applicationIds);

    if (fetchError) {
      throw new Error(`Failed to fetch selected applications: ${fetchError.message}`);
    }

    const apps = (rows || []) as ApplicationWithJobRow[];
    if (apps.length === 0) {
      return NextResponse.json(
        { error: "No matching applications found." },
        { status: 404 }
      );
    }

    const defaultReason =
      reason?.trim() ||
      "we are moving forward with candidates whose qualifications more closely match our current requirements for this role";

    const results: Array<{
      id: string;
      fullName: string;
      email: string;
      outcome: "rejected_and_emailed" | "skipped_already_rejected" | "failed";
      error?: string;
    }> = [];

    for (const app of apps) {
      if (skipAlreadyRejected && app.status === "Rejected") {
        results.push({
          id: app.id,
          fullName: app.full_name,
          email: app.email,
          outcome: "skipped_already_rejected",
        });
        continue;
      }

      const roleTitle = resolveJobTitle(app.jobs);
      const vars = {
        name: app.full_name || "Candidate",
        role: roleTitle,
        reason: defaultReason,
      };
      const subject = interpolateTemplate(subjectTemplate, vars);
      const textBody = interpolateTemplate(bodyTemplate, vars);
      const htmlBody = buildBrandedHiringEmailHtml({
        subject,
        body: textBody,
        jobTitle: roleTitle,
      });

      try {
        await sendGmail({
          to: app.email,
          cc,
          subject,
          text: textBody,
          html: htmlBody,
          replyTo: replyTo || undefined,
          fromName: "RootedAI Hiring Team",
        });

        const { error: updateError } = await supabase
          .from("applications")
          .update({ status: "Rejected" })
          .eq("id", app.id);

        if (updateError) {
          throw new Error(
            `Email sent, but failed to update status: ${updateError.message}`
          );
        }

        results.push({
          id: app.id,
          fullName: app.full_name,
          email: app.email,
          outcome: "rejected_and_emailed",
        });

        // Space out SMTP sends slightly to improve deliverability and avoid rate-limiting
        await new Promise((res) => setTimeout(res, 350));
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Failed to reject candidate.";
        console.error(`Bulk reject error for ${app.email}:`, err);
        results.push({
          id: app.id,
          fullName: app.full_name,
          email: app.email,
          outcome: "failed",
          error: message,
        });
      }
    }

    const rejectedCount = results.filter(
      (r) => r.outcome === "rejected_and_emailed"
    ).length;
    const skippedCount = results.filter(
      (r) => r.outcome === "skipped_already_rejected"
    ).length;
    const failedCount = results.filter((r) => r.outcome === "failed").length;

    return NextResponse.json({
      success: failedCount === 0,
      summary: {
        totalRequested: apps.length,
        rejectedAndEmailed: rejectedCount,
        skippedAlreadyRejected: skippedCount,
        failed: failedCount,
      },
      results,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to execute bulk rejection.";
    console.error("POST /api/admin/hiring/bulk-reject error:", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

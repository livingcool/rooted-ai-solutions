import { NextRequest, NextResponse } from "next/server";
import { authorizeLeadRequest } from "@/lib/leads/auth";
import { getSupabaseAdmin } from "@/lib/leads/pipeline";
import {
  DraftCandidateEmailSchema,
  draftCandidateEmailWithAI,
  JobRecordSchema,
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
    const parsed = DraftCandidateEmailSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Validation failed",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    const { data: jobRow, error: jobError } = await supabase
      .from("jobs")
      .select(
        "id, title, description, requirements, type, location, salary_range, department, is_active"
      )
      .eq("id", parsed.data.jobId)
      .single();

    if (jobError || !jobRow) {
      return NextResponse.json(
        { error: "Selected role could not be found." },
        { status: 404 }
      );
    }

    const job = JobRecordSchema.parse(jobRow);
    const draft = await draftCandidateEmailWithAI(parsed.data, job);

    return NextResponse.json({
      success: true,
      subject: draft.subject,
      body: draft.body,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to draft email.";
    console.error("POST /api/admin/hiring/draft-email error:", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

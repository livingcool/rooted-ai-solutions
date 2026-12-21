import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authorizeLeadRequest } from "@/lib/leads/auth";
import { getSupabaseAdmin } from "@/lib/leads/pipeline";
import {
  ALLOWED_RESUME_EXTENSIONS,
  analyzeResumeForRole,
  extractResumeContent,
  findExistingApplicationByEmails,
  formatInsightFeedback,
  GroqRateLimitError,
  JobRecordSchema,
  MAX_RESUME_BYTES,
  persistScreenedApplication,
} from "@/lib/hiring/resume-analyzer";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

const AnalyzeFormFieldsSchema = z.object({
  jobId: z.string().uuid("Please select a valid role."),
});

export async function POST(request: NextRequest) {
  try {
    const auth = await authorizeLeadRequest(request);
    if (!auth.authorized) {
      return NextResponse.json(
        { error: "Unauthorized. Please sign in again." },
        { status: 401 }
      );
    }

    const formData = await request.formData();
    const rawJobId = formData.get("jobId");
    const file = formData.get("file");
    const rawAutoSave = formData.get("autoSave");
    const rawForceReplace = formData.get("forceReplace");
    const shouldAutoSave = rawAutoSave !== "false";
    const forceReplace = rawForceReplace === "true";

    const parsedFields = AnalyzeFormFieldsSchema.safeParse({
      jobId: typeof rawJobId === "string" ? rawJobId : "",
    });
    if (!parsedFields.success) {
      return NextResponse.json(
        {
          error: "Invalid role selection",
          details: parsedFields.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Please upload a resume file." },
        { status: 400 }
      );
    }

    const ext = file.name.split(".").pop()?.toLowerCase() || "";
    if (
      !ALLOWED_RESUME_EXTENSIONS.includes(
        ext as (typeof ALLOWED_RESUME_EXTENSIONS)[number]
      )
    ) {
      return NextResponse.json(
        {
          error:
            "Unsupported file format. Accepted formats: PDF, DOCX, TXT, or MD.",
        },
        { status: 400 }
      );
    }

    if (file.size <= 0 || file.size > MAX_RESUME_BYTES) {
      return NextResponse.json(
        { error: "Resume file must be between 1 byte and 8 MB." },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    const { data: jobRow, error: jobError } = await supabase
      .from("jobs")
      .select(
        "id, title, description, requirements, type, location, salary_range, department, is_active"
      )
      .eq("id", parsedFields.data.jobId)
      .single();

    if (jobError || !jobRow) {
      return NextResponse.json(
        { error: "Selected role could not be found." },
        { status: 404 }
      );
    }

    const job = JobRecordSchema.parse(jobRow);
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const extracted = await extractResumeContent(buffer, file.name);
    const meta = {
      fileName: file.name,
      fileSize: file.size,
      fileType: extracted.fileType,
      pageCount: extracted.pageCount,
      characterCount: extracted.text.length,
      extractedEmails: extracted.emails,
      textPreview: extracted.text.slice(0, 6000),
    };

    // Check for duplicate candidate before invoking LLM to save tokens and preserve existing records
    if (!forceReplace && extracted.emails.length > 0) {
      const existingApplication = await findExistingApplicationByEmails(
        job.id,
        extracted.emails
      );
      if (existingApplication) {
        return NextResponse.json({
          success: true,
          duplicateFound: true,
          existingApplication,
          job: {
            id: job.id,
            title: job.title,
            department: job.department,
            type: job.type,
            location: job.location,
          },
          storage: {
            status: "duplicate",
            applicationId: existingApplication.id,
            message: "Duplicate found; skipped AI rerun to preserve existing data.",
          },
          meta,
        });
      }
    }

    const insight = await analyzeResumeForRole(extracted, job);

    let storage: {
      status:
        | "saved"
        | "replaced"
        | "duplicate"
        | "skipped_no_email"
        | "skipped"
        | "error";
      applicationId?: string;
      storagePath?: string;
      message?: string;
    } = { status: "skipped" };

    if (shouldAutoSave || forceReplace) {
      const candidateEmail = insight.candidate.email?.trim() || "";
      const emailValid = z.string().email().safeParse(candidateEmail).success;

      if (!emailValid) {
        storage = {
          status: "skipped_no_email",
          message: "No valid email found in resume; enter email to save.",
        };
      } else {
        try {
          const profileLines = [
            insight.candidate.currentTitle
              ? `Current Title: ${insight.candidate.currentTitle}`
              : null,
            insight.candidate.yearsOfExperience
              ? `Experience: ${insight.candidate.yearsOfExperience}`
              : null,
            insight.candidate.location
              ? `Location: ${insight.candidate.location}`
              : null,
            insight.candidate.linkedinUrl
              ? `LinkedIn: ${insight.candidate.linkedinUrl}`
              : null,
            insight.candidate.githubUrl
              ? `GitHub: ${insight.candidate.githubUrl}`
              : null,
          ]
            .filter(Boolean)
            .join(" | ");

          const persistResult = await persistScreenedApplication({
            jobId: job.id,
            fullName: insight.candidate.fullName,
            email: candidateEmail,
            phone: insight.candidate.phone,
            portfolioUrl:
              insight.candidate.portfolioUrl ||
              insight.candidate.githubUrl ||
              insight.candidate.linkedinUrl,
            coverLetter: profileLines || null,
            aiScore: insight.scores.matchScore,
            aiFeedback: formatInsightFeedback(insight),
            resumeText: extracted.text,
            fileBuffer: buffer,
            fileExtension: ext,
            contentType: file.type || "application/octet-stream",
            replaceExisting: forceReplace,
          });

          if (persistResult.status === "saved") {
            storage = {
              status: "saved",
              applicationId: persistResult.applicationId,
              storagePath: persistResult.storagePath,
            };
          } else if (persistResult.status === "replaced") {
            storage = {
              status: "replaced",
              applicationId: persistResult.applicationId,
              storagePath: persistResult.storagePath,
              message: "Replaced existing application data.",
            };
          } else {
            storage = {
              status: "duplicate",
              applicationId: persistResult.applicationId,
              message: "Candidate already exists for this role.",
            };
          }
        } catch (persistErr) {
          const persistMsg =
            persistErr instanceof Error
              ? persistErr.message
              : "Failed to store application.";
          console.error("Auto-save application warning:", persistErr);
          storage = {
            status: "error",
            message: persistMsg,
          };
        }
      }
    }

    return NextResponse.json({
      success: true,
      duplicateFound: false,
      replaced: storage.status === "replaced",
      job: {
        id: job.id,
        title: job.title,
        department: job.department,
        type: job.type,
        location: job.location,
      },
      insight,
      storage,
      meta,
    });
  } catch (err) {
    if (err instanceof GroqRateLimitError) {
      return NextResponse.json(
        {
          error: err.message,
          retryAfterSeconds: err.retryAfterSeconds,
        },
        { status: 429 }
      );
    }
    const message =
      err instanceof Error ? err.message : "Failed to analyze resume.";
    console.error("POST /api/admin/hiring/analyze-resume error:", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

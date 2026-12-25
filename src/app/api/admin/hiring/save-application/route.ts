import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authorizeLeadRequest } from "@/lib/leads/auth";
import {
  ALLOWED_RESUME_EXTENSIONS,
  MAX_RESUME_BYTES,
  persistScreenedApplication,
} from "@/lib/hiring/resume-analyzer";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

const SaveApplicationPayloadSchema = z.object({
  jobId: z.string().uuid("Invalid role ID"),
  fullName: z.string().trim().min(1, "Candidate name is required").max(160),
  email: z.string().trim().email("Valid candidate email is required"),
  phone: z.string().trim().max(50).nullable().optional(),
  portfolioUrl: z.string().trim().max(500).nullable().optional(),
  coverLetter: z.string().trim().max(4000).nullable().optional(),
  aiScore: z.number().min(0).max(100),
  aiFeedback: z.string().trim().min(1).max(15000),
  resumeText: z.string().max(100000).optional(),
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
    const file = formData.get("file");
    const rawPayload = formData.get("payload");

    if (typeof rawPayload !== "string") {
      return NextResponse.json(
        { error: "Missing application metadata payload." },
        { status: 400 }
      );
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(rawPayload);
    } catch {
      return NextResponse.json(
        { error: "Malformed JSON payload." },
        { status: 400 }
      );
    }

    const parsed = SaveApplicationPayloadSchema.safeParse(parsedJson);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Validation failed",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Resume file is required to save application." },
        { status: 400 }
      );
    }

    const ext = file.name.split(".").pop()?.toLowerCase() || "";
    if (
      !ALLOWED_RESUME_EXTENSIONS.includes(
        ext as (typeof ALLOWED_RESUME_EXTENSIONS)[number]
      ) ||
      file.size <= 0 ||
      file.size > MAX_RESUME_BYTES
    ) {
      return NextResponse.json(
        { error: "Invalid resume file." },
        { status: 400 }
      );
    }

    const fileBuffer = Buffer.from(await file.arrayBuffer());
    const result = await persistScreenedApplication({
      jobId: parsed.data.jobId,
      fullName: parsed.data.fullName,
      email: parsed.data.email,
      phone: parsed.data.phone,
      portfolioUrl: parsed.data.portfolioUrl,
      coverLetter: parsed.data.coverLetter,
      aiScore: parsed.data.aiScore,
      aiFeedback: parsed.data.aiFeedback,
      resumeText: parsed.data.resumeText,
      fileBuffer,
      fileExtension: ext,
      contentType: file.type || "application/octet-stream",
    });

    if (result.status === "duplicate") {
      return NextResponse.json(
        {
          error:
            "An application for this email and role already exists in the pipeline.",
          applicationId: result.applicationId,
        },
        { status: 409 }
      );
    }

    return NextResponse.json({
      success: true,
      applicationId: result.applicationId,
      storagePath: result.storagePath,
      assignedStatus: result.assignedStatus,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to save application.";
    console.error("POST /api/admin/hiring/save-application error:", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

import { NextRequest, NextResponse } from "next/server";
import { authorizeLeadRequest } from "@/lib/leads/auth";
import { GroqRateLimitError } from "@/lib/hiring/resume-analyzer";
import {
  AgentPlanRequestSchema,
  planHiringAgentCommand,
} from "@/lib/hiring/agent";

export const runtime = "nodejs";
export const maxDuration = 60;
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
    const parsed = AgentPlanRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Validation failed",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const plan = await planHiringAgentCommand(parsed.data);

    return NextResponse.json({
      success: true,
      ...plan,
    });
  } catch (err) {
    if (err instanceof GroqRateLimitError) {
      return NextResponse.json(
        {
          error: err.message,
          retryAfterSeconds: err.retryAfterSeconds,
        },
        {
          status: 429,
          headers: { "Retry-After": String(err.retryAfterSeconds) },
        }
      );
    }
    const message =
      err instanceof Error ? err.message : "Failed to plan hiring command.";
    console.error("POST /api/admin/hiring/agent error:", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

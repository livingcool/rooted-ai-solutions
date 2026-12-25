import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authorizeLeadRequest } from "@/lib/leads/auth";
import {
  callGroqJson,
  GROQ_AGENT_MODELS,
  GroqRateLimitError,
} from "@/lib/hiring/resume-analyzer";
import {
  enrichProspect,
  getSupabaseAdmin,
  packDetectedTools,
  ProspectRow,
} from "@/lib/leads/pipeline";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

const RewriteLeadSchema = z.object({
  instructions: z
    .string()
    .min(2, "Please enter correction instructions for AI rewrite")
    .max(2000),
  currentSubject: z.string().max(300).optional(),
  currentBody: z.string().max(15000).optional(),
});

export async function POST(
  request: NextRequest,
  context: { params: { id: string } }
) {
  try {
    const leadId = context.params.id;
    if (!z.string().uuid().safeParse(leadId).success) {
      return NextResponse.json({ error: "Invalid lead ID" }, { status: 400 });
    }

    const auth = await authorizeLeadRequest(request, leadId);
    if (!auth.authorized) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const rawBody: unknown = await request.json();
    const parsed = RewriteLeadSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    const { data: existing, error: fetchErr } = await supabase
      .from("prospects")
      .select("*")
      .eq("id", leadId)
      .single();

    if (fetchErr || !existing) {
      return NextResponse.json({ error: "Lead not found" }, { status: 404 });
    }

    const enriched = enrichProspect(existing as ProspectRow);

    const rewritten = (await callGroqJson({
      model: GROQ_AGENT_MODELS[0],
      fallbackModels: GROQ_AGENT_MODELS.slice(1),
      systemPrompt:
        "You are an assistant for Ganesh K, Founder of RootedAI Solutions (industrial AI, Rooted Inspect visual inspection, computer vision, custom AI agents, and custom software engineering at https://www.rootedai.co.in, email info@rootedai.co.in). Rewrite the email draft strictly following the user's correction instructions. Keep the enquiry timing/delay calibration accurate, keep the relevant RootedAI URL and the Calendly scheduling CTA (https://calendly.com/rootedaiofficial) included, avoid markdown asterisks like **bold**, and return strict JSON with keys: subject, body.",
      userPrompt: JSON.stringify({
        prospect: {
          name: [enriched.first_name, enriched.last_name]
            .filter(Boolean)
            .join(" "),
          company: enriched.company_name,
          email: enriched.email,
          submitted: enriched.analysis.ageLabel || enriched.created_at,
          rawEnquiry: enriched.pain_point,
          relevantUrl:
            enriched.analysis.relevantUrl || "https://www.rootedai.co.in",
        },
        currentDraft: {
          subject: parsed.data.currentSubject ?? enriched.humanized_subject,
          body: parsed.data.currentBody ?? enriched.humanized_body,
        },
        correctionInstructions: parsed.data.instructions,
      }),
      maxTokens: 1400,
      functionName: "lead-email-rewrite",
      reasoningEffort: "low",
    })) as { subject?: string; body?: string };

    const nextSubject =
      (typeof rewritten.subject === "string" ? rewritten.subject.trim() : "") ||
      parsed.data.currentSubject ||
      enriched.humanized_subject ||
      "";
    const nextBody =
      (typeof rewritten.body === "string" ? rewritten.body.trim() : "") ||
      parsed.data.currentBody ||
      enriched.humanized_body ||
      "";

    const nextAnalysis = {
      ...enriched.analysis,
      correctionNotes: parsed.data.instructions,
    };

    const { data: updated, error: updErr } = await supabase
      .from("prospects")
      .update({
        humanized_subject: nextSubject,
        humanized_body: nextBody,
        detected_tools: packDetectedTools(
          enriched.tools,
          nextAnalysis,
          enriched.crm
        ),
        updated_at: new Date().toISOString(),
      })
      .eq("id", leadId)
      .select()
      .single();

    if (updErr || !updated) {
      throw new Error(
        `Failed to save rewritten draft: ${updErr?.message || "unknown"}`
      );
    }

    return NextResponse.json({
      success: true,
      prospect: enrichProspect(updated as ProspectRow),
    });
  } catch (err) {
    if (err instanceof GroqRateLimitError) {
      return NextResponse.json(
        { error: err.message, retryAfterSeconds: err.retryAfterSeconds },
        { status: 429, headers: { "Retry-After": String(err.retryAfterSeconds) } }
      );
    }
    const message =
      err instanceof Error ? err.message : "Failed to rewrite draft";
    console.error("POST /api/leads/[id]/rewrite error:", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

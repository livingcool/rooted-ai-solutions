import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authorizeLeadRequest } from "@/lib/leads/auth";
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

    const groqKey = process.env.GROQ_API_KEY;
    if (!groqKey) {
      return NextResponse.json(
        {
          error:
            "Missing GROQ_API_KEY environment variable on the server. Add GROQ_API_KEY in Vercel or run locally.",
        },
        { status: 500 }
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

    const groqRes = await fetch(
      "https://api.groq.com/openai/v1/chat/completions",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${groqKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "openai/gpt-oss-20b",
          temperature: 0.3,
          reasoning_effort: "low",
          include_reasoning: false,
          max_completion_tokens: 1500,
          response_format: { type: "json_object" },
          messages: [
            {
              role: "system",
              content:
                "You are an assistant for Ganesh K, Founder of RootedAI Solutions (industrial AI, Rooted Inspect visual inspection, computer vision, custom AI agents, and custom software engineering at https://www.rootedai.co.in, email rootedaiofficial@gmail.com). Rewrite the email draft strictly following the user's correction instructions. Keep the enquiry timing/delay calibration accurate, keep the relevant RootedAI URL and the Calendly scheduling CTA (https://calendly.com/rootedaiofficial) included, avoid markdown asterisks like **bold**, and return strict JSON with keys: subject, body.",
            },
            {
              role: "user",
              content: JSON.stringify({
                prospect: {
                  name: [enriched.first_name, enriched.last_name]
                    .filter(Boolean)
                    .join(" "),
                  company: enriched.company_name,
                  email: enriched.email,
                  submitted: enriched.analysis.ageLabel || enriched.created_at,
                  rawEnquiry: enriched.pain_point,
                  relevantUrl:
                    enriched.analysis.relevantUrl ||
                    "https://www.rootedai.co.in",
                },
                currentDraft: {
                  subject:
                    parsed.data.currentSubject ?? enriched.humanized_subject,
                  body: parsed.data.currentBody ?? enriched.humanized_body,
                },
                correctionInstructions: parsed.data.instructions,
              }),
            },
          ],
        }),
      }
    );

    if (!groqRes.ok) {
      const errTxt = await groqRes.text();
      throw new Error(`Groq rewrite failed (${groqRes.status}): ${errTxt}`);
    }

    const groqJson = (await groqRes.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const rawContent = groqJson.choices?.[0]?.message?.content;
    if (!rawContent) {
      throw new Error("Empty rewrite response from Groq.");
    }

    const rewritten = JSON.parse(rawContent) as {
      subject?: string;
      body?: string;
    };
    const nextSubject =
      rewritten.subject?.trim() ||
      parsed.data.currentSubject ||
      enriched.humanized_subject ||
      "";
    const nextBody =
      rewritten.body?.trim() ||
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
    const message =
      err instanceof Error ? err.message : "Failed to rewrite draft";
    console.error("POST /api/leads/[id]/rewrite error:", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const FALLBACK_MODELS = [
    "openai/gpt-oss-120b",
    "llama-3.3-70b-versatile",
    "openai/gpt-oss-20b",
] as const;

function normalizeRecommendation(raw: unknown): "Strong Hire" | "Hire" | "No Hire" {
    const s = String(raw ?? "").trim().toLowerCase();
    if (s.includes("strong")) return "Strong Hire";
    if (s === "hire" || (s.includes("hire") && !s.includes("no hire") && !s.includes("not"))) return "Hire";
    return "No Hire";
}

function sleep(ms: number) {
    return new Promise((res) => setTimeout(res, ms));
}

function parseRetryAfterMs(errText: string, retryHeader: string | null): number {
    if (retryHeader) {
        const parsed = Number(retryHeader);
        if (Number.isFinite(parsed) && parsed > 0) return Math.min(Math.ceil(parsed * 1000), 30000);
    }
    const secMatch = errText.match(/try again in\s+([\d.]+)s/i);
    if (secMatch?.[1]) {
        const ms = Number(secMatch[1]) * 1000;
        if (Number.isFinite(ms) && ms > 0) return Math.min(Math.ceil(ms), 30000);
    }
    return 3000;
}

serve(async (req) => {
    if (req.method === "OPTIONS") {
        return new Response("ok", { headers: corsHeaders });
    }

    try {
        const reqText = await req.text();
        let body: any;
        try {
            body = JSON.parse(reqText);
        } catch {
            throw new Error("Invalid JSON in request body");
        }

        const { interviewId } = body;
        if (!interviewId) throw new Error("Missing interviewId in request body");

        const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
        const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
        const groqKey = Deno.env.get("GROQ_API_KEY")!;
        const supabase = createClient(supabaseUrl, supabaseKey);

        const { data: session, error } = await supabase
            .from("final_interviews")
            .select("*, applications(resume_text, jobs(title, description, requirements, type))")
            .eq("id", interviewId)
            .single();

        if (error) throw new Error("DB Error: " + error.message);
        if (!session) throw new Error("No session found for ID: " + interviewId);

        if (!session.transcript) {
            return new Response(JSON.stringify({ message: "No transcript to analyze." }), {
                headers: { ...corsHeaders, "Content-Type": "application/json" },
            });
        }

        const application = session.applications;
        const jobTitle = application?.jobs?.title || "AI Engineer";
        const jobDescription = (application?.jobs?.description || "A generic role.").substring(0, 500);
        const jobRequirements = (application?.jobs?.requirements || []).join(", ");
        const experienceLevel = application?.jobs?.type || "Full-time";
        const resumeText = application?.resume_text || "No resume context available.";
        const extendedContext =
            resumeText.length > 50
                ? resumeText.substring(0, 1000).replace(/\s+/g, " ")
                : (session.project_questions?.context || "").substring(0, 500);

        const projectContext = session.project_questions?.context || "";
        const fullTranscript = session.transcript || "";
        const transcriptHistory =
            fullTranscript.length > 10000
                ? "...(older history truncated)...\n" + fullTranscript.slice(-10000)
                : fullTranscript;

        const systemPrompt = `
You are AI-Recruiter for RootedAI.
Task: Retroactively Evaluate this Candidate Interview for: ${jobTitle}.

Context:
- Role: ${jobDescription}
- Skills: ${jobRequirements}
- Type: ${experienceLevel}
- Resume: ${extendedContext}
- Project Context: ${projectContext}

Transcript:
${transcriptHistory}

INSTRUCTIONS:
Analyze the transcript above. Provide a detailed evaluation of the candidate.

OUTPUT FORMAT (JSON ONLY):
{"evaluation": {"technical_score": 0-10, "communication_score": 0-10, "behaviour_score": 0-10, "culture_fit_score": 0-10, "recommendation": "Strong Hire" | "Hire" | "No Hire", "reasoning_summary": ["bullet 1", "bullet 2"]}}
`;

        let apiResponse: any = null;
        let usedModel: string = FALLBACK_MODELS[0];
        let lastErr: unknown = null;

        for (const candidateModel of FALLBACK_MODELS) {
            usedModel = candidateModel;
            for (let attempt = 1; attempt <= 2; attempt++) {
                try {
                    const payload: Record<string, unknown> = {
                        model: candidateModel,
                        messages: [
                            { role: "system", content: systemPrompt },
                            { role: "user", content: "Generate Evaluation now." },
                        ],
                        max_completion_tokens: 1500,
                        response_format: { type: "json_object" },
                    };
                    if (candidateModel.startsWith("openai/gpt-oss")) {
                        payload.reasoning_effort = "low";
                        payload.include_reasoning = false;
                    }

                    const chatResp = await fetch("https://api.groq.com/openai/v1/chat/completions", {
                        method: "POST",
                        headers: {
                            Authorization: `Bearer ${groqKey}`,
                            "Content-Type": "application/json",
                        },
                        body: JSON.stringify(payload),
                    });

                    if (chatResp.status === 429) {
                        const errTxt = await chatResp.text().catch(() => "");
                        if (attempt === 1) {
                            await sleep(parseRetryAfterMs(errTxt, chatResp.headers.get("retry-after")));
                            continue;
                        }
                        throw new Error(`Groq Rate Limit Exceeded (${candidateModel}): ${errTxt}`);
                    }

                    if (!chatResp.ok) {
                        const errTxt = await chatResp.text().catch(() => "");
                        throw new Error(`Groq API Error (${chatResp.status}): ${errTxt}`);
                    }

                    apiResponse = await chatResp.json();
                    break;
                } catch (err) {
                    lastErr = err;
                    console.warn(`analyze-final-interview (${candidateModel}) attempt ${attempt} failed:`, err);
                }
            }
            if (apiResponse) break;
        }

        if (!apiResponse) {
            throw lastErr instanceof Error ? lastErr : new Error("All Groq models failed.");
        }

        if (apiResponse.usage) {
            const { prompt_tokens, completion_tokens, total_tokens } = apiResponse.usage;
            await supabase.from("ai_usage_logs").insert({
                provider: "groq",
                model: usedModel,
                input_tokens: prompt_tokens || 0,
                output_tokens: completion_tokens || 0,
                total_tokens: total_tokens || 0,
                function_name: "analyze-final-interview",
                status: "success",
            });
        }

        let aiResponse: any;
        try {
            const contentString = apiResponse.choices?.[0]?.message?.content;
            if (!contentString) throw new Error("No content in AI response choices");
            const cleanContent = contentString.replace(/```json\s*/gi, "").replace(/```\s*/g, "").trim();
            aiResponse = JSON.parse(cleanContent);
        } catch (e) {
            console.error("Failed to parse inner content JSON:", e);
            aiResponse = {
                evaluation: {
                    technical_score: 5,
                    communication_score: 5,
                    behaviour_score: 5,
                    culture_fit_score: 5,
                    recommendation: "No Hire",
                    reasoning_summary: ["AI output parsing failed; manual review recommended."],
                },
            };
        }

        if (!aiResponse || !aiResponse.evaluation) {
            if (aiResponse && aiResponse.technical_score !== undefined) {
                aiResponse = { evaluation: aiResponse };
            } else {
                throw new Error("AI response missing 'evaluation' key");
            }
        }

        const ev = aiResponse.evaluation;
        const normalizedRec = normalizeRecommendation(ev.recommendation);
        ev.recommendation = normalizedRec;

        const updatePayload = {
            updated_at: new Date().toISOString(),
            ai_feedback: JSON.stringify(ev),
            ai_role_fit_score:
                ((Number(ev.technical_score) || 0) +
                    (Number(ev.communication_score) || 0) +
                    (Number(ev.behaviour_score) || 0) +
                    (Number(ev.culture_fit_score) || 0)) /
                4,
            ai_recommendation: normalizedRec,
            status: "Analyzed",
        };

        const { error: updateErr } = await supabase
            .from("final_interviews")
            .update(updatePayload)
            .eq("id", session.id);

        if (updateErr) {
            throw new Error(`Failed to save evaluation: ${updateErr.message}`);
        }

        return new Response(JSON.stringify({ success: true, evaluation: ev }), {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
    } catch (error: any) {
        console.error("Critical Error:", error);
        return new Response(JSON.stringify({ error: error.message }), {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
            status: 400,
        });
    }
});

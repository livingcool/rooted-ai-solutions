import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { callGroqChatWithGate } from "../_shared/groq-client.ts";

const corsHeaders = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const FALLBACK_MODELS = [
    "openai/gpt-oss-120b",
    "llama-3.3-70b-versatile",
    "openai/gpt-oss-20b",
] as const;

const STATIC_EVALUATION_SYSTEM_PROMPT = `You are the AI Recruiter for RootedAI Solutions.
Task: Retroactively evaluate a candidate's Final Interview transcript against the role context and resume.
Analyze technical depth, communication clarity, behavioral ownership, and culture fit.

OUTPUT FORMAT (JSON ONLY):
{"evaluation": {"technical_score": 0-10, "communication_score": 0-10, "behaviour_score": 0-10, "culture_fit_score": 0-10, "recommendation": "Strong Hire" | "Hire" | "No Hire", "reasoning_summary": ["bullet 1", "bullet 2"]}}`;

function normalizeRecommendation(raw: unknown): "Strong Hire" | "Hire" | "No Hire" {
    const s = String(raw ?? "").trim().toLowerCase();
    if (s.includes("strong")) return "Strong Hire";
    if (s === "hire" || (s.includes("hire") && !s.includes("no hire") && !s.includes("not"))) return "Hire";
    return "No Hire";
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

        const userPrompt = `Role: ${jobTitle} (${experienceLevel})
Description: ${jobDescription}
Skills: ${jobRequirements}
Resume: ${extendedContext}
Project Context: ${projectContext}

Transcript:
${transcriptHistory}

Generate Evaluation now.`;

        const { data: apiResponse } = await callGroqChatWithGate({
            supabase,
            groqKey,
            models: FALLBACK_MODELS,
            messages: [
                { role: "system", content: STATIC_EVALUATION_SYSTEM_PROMPT },
                { role: "user", content: userPrompt },
            ],
            temperature: 0.1,
            maxCompletionTokens: 1500,
            responseFormat: { type: "json_object" },
            functionName: "analyze-final-interview",
        });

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

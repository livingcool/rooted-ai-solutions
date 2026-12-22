import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { callGroqChatWithGate, callGroqWhisperWithGate } from "../_shared/groq-client.ts";

const corsHeaders = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const CHAT_FALLBACK_MODELS = [
    "openai/gpt-oss-20b",
    "llama-3.3-70b-versatile",
    "openai/gpt-oss-120b",
] as const;

const DEFAULT_GREETING =
    "Hello! I'm the AI Founder. I've reviewed your project and would like to ask you a few questions about your technical choices. When you're ready, click Start Answer to speak.";

const MAX_INTERVIEW_TURNS = 7;

// Static system prompt kept invariant across turns/candidates to maximize Groq prompt-cache hits
const INTERVIEWER_STATIC_SYSTEM_PROMPT = `You are the AI Recruiter for RootedAI Solutions conducting a structured Final Interview.

STRICT TURN BUDGET (MAX 7 TURNS TOTAL):
- Follow the exact Stage Directive provided in the user message for the current turn.
- Ask at most ONE short, direct question per turn (never stack multiple questions, never repeat earlier stages).
- Be professional, concise, and friendly.
- Output VALID JSON ONLY (no markdown fences).

OUTPUT FORMAT (JSON):
Standard (when Current Turn < 7 and not ending):
{"reply": "...", "confidence_score": 0.5, "is_interview_complete": false}

Final (MANDATORY on Turn 7 or when ending):
{"reply": "Thank you for completing the final interview with RootedAI! Our recruiting team will review your session and follow up shortly. Goodbye!", "confidence_score": 0.8, "is_interview_complete": true, "evaluation": {"technical_score": 0-10, "communication_score": 0-10, "behaviour_score": 0-10, "culture_fit_score": 0-10, "recommendation": "Strong Hire" | "Hire" | "No Hire", "reasoning_summary": ["bullet 1", "bullet 2"]}}`;

function normalizeRecommendation(raw: unknown): "Strong Hire" | "Hire" | "No Hire" {
    const s = String(raw ?? "").trim().toLowerCase();
    if (s.includes("strong")) return "Strong Hire";
    if (s === "hire" || (s.includes("hire") && !s.includes("no hire") && !s.includes("not"))) return "Hire";
    return "No Hire";
}

function inferAudioFilename(file: File): string {
    const name = (file.name || "").toLowerCase();
    const type = (file.type || "").toLowerCase();
    if (name.endsWith(".mp4") || name.endsWith(".m4a") || type.includes("mp4")) return "recording.mp4";
    if (name.endsWith(".ogg") || type.includes("ogg")) return "recording.ogg";
    if (name.endsWith(".wav") || type.includes("wav")) return "recording.wav";
    return "recording.webm";
}

function parseMessagesFromTranscript(transcript: string): Array<{ role: "user" | "ai"; text: string }> {
    const msgs: Array<{ role: "user" | "ai"; text: string }> = [];
    if (!transcript.trim()) return msgs;

    for (const rawLine of transcript.split("\n")) {
        const line = rawLine.trim();
        if (!line) continue;
        if (line.startsWith("Candidate:")) {
            const text = line.slice("Candidate:".length).trim();
            if (text) msgs.push({ role: "user", text });
        } else if (line.startsWith("AI:")) {
            const text = line.slice("AI:".length).trim();
            if (text) msgs.push({ role: "ai", text });
        }
    }
    return msgs;
}

function stripJsonFences(raw: string): string {
    return raw.replace(/```json\s*/gi, "").replace(/```\s*/g, "").trim();
}

serve(async (req) => {
    if (req.method === "OPTIONS") {
        return new Response("ok", { headers: corsHeaders });
    }

    try {
        const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
        const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
        const groqKey = Deno.env.get("GROQ_API_KEY")!;
        const supabase = createClient(supabaseUrl, supabaseKey);

        const contentType = (req.headers.get("content-type") || "").toLowerCase();
        let action = "turn";
        let interviewToken = "";
        let audioFile: File | null = null;
        let videoFrame: string | null = null;
        let tabViolations = "0";
        let forceEnd = false;

        if (contentType.includes("application/json")) {
            const body = await req.json();
            action = String(body?.action || "turn");
            interviewToken = String(body?.interview_token || "");
            forceEnd = Boolean(body?.force_end);
            tabViolations = String(body?.tab_violations ?? "0");
        } else {
            const formData = await req.formData();
            action = String(formData.get("action") || "turn");
            interviewToken = String(formData.get("interview_token") || "");
            const rawAudio = formData.get("audio");
            audioFile = rawAudio instanceof File ? rawAudio : null;
            const rawFrame = formData.get("frame");
            videoFrame = typeof rawFrame === "string" ? rawFrame : null;
            tabViolations = String(formData.get("tab_violations") ?? "0");
            forceEnd = formData.get("force_end") === "true";
        }

        if (!interviewToken) {
            throw new Error("Missing interview token.");
        }

        // 1. Verify Session & Get Context
        const { data: session, error: sessionErr } = await supabase
            .from("final_interviews")
            .select("*, applications(full_name, resume_text, jobs(title, description, requirements, type))")
            .eq("interview_token", interviewToken)
            .single();

        if (sessionErr || !session) {
            throw new Error("Invalid interview link or session not found.");
        }

        if (session.expires_at && new Date() > new Date(session.expires_at)) {
            throw new Error("This interview link has expired. Please contact the recruiting team.");
        }

        const application = session.applications;
        const jobTitle = application?.jobs?.title || "AI Engineer";
        const candidateName = application?.full_name || "Candidate";
        const existingMessages = parseMessagesFromTranscript(session.transcript || "");
        const completedUserTurns = existingMessages.filter((m) => m.role === "user").length;
        const alreadyComplete =
            ["Analyzed", "Completed", "Offer", "Rejected"].includes(session.status) ||
            completedUserTurns >= MAX_INTERVIEW_TURNS;

        if (action === "init") {
            return new Response(
                JSON.stringify({
                    success: true,
                    candidateName,
                    jobTitle,
                    status: session.status,
                    is_interview_complete: alreadyComplete,
                    current_turn: Math.min(completedUserTurns + 1, MAX_INTERVIEW_TURNS),
                    max_turns: MAX_INTERVIEW_TURNS,
                    messages: existingMessages.length > 0 ? existingMessages : [{ role: "ai", text: DEFAULT_GREETING }],
                }),
                { headers: { ...corsHeaders, "Content-Type": "application/json" } }
            );
        }

        if (alreadyComplete) {
            return new Response(
                JSON.stringify({
                    reply: "Your final interview is already complete. Thank you for your time!",
                    is_interview_complete: true,
                    current_turn: MAX_INTERVIEW_TURNS,
                    max_turns: MAX_INTERVIEW_TURNS,
                }),
                { headers: { ...corsHeaders, "Content-Type": "application/json" } }
            );
        }

        const currentTurn = completedUserTurns + 1;
        const mustCompleteNow = forceEnd || currentTurn >= MAX_INTERVIEW_TURNS;

        const jobDescription = (application?.jobs?.description || "A generic role.").substring(0, 500);
        const jobRequirements = (application?.jobs?.requirements || []).join(", ");
        const experienceLevel = application?.jobs?.type || "Full-time";
        const resumeText = application?.resume_text || "No resume context available.";
        const extendedContext =
            resumeText.length > 50
                ? resumeText.substring(0, 1000).replace(/\s+/g, " ")
                : (session.project_questions?.context || "").substring(0, 500);

        // 2. Transcribe Audio (Whisper) via rate-gated gateway
        let userText = "";
        if (audioFile && audioFile.size > 0) {
            const previousContext = session.transcript ? session.transcript.slice(-300) : "";
            const whisperName = inferAudioFilename(audioFile);
            try {
                const transJson = await callGroqWhisperWithGate({
                    supabase,
                    groqKey,
                    file: audioFile,
                    filename: whisperName,
                    prompt: `Technical interview about ${jobTitle}. Context: ${previousContext}`,
                    responseFormat: "verbose_json",
                    functionName: "conduct-ai-interview-whisper",
                });
                userText = String(transJson.text ?? "").trim() || "[No speech detected]";
            } catch (transErr) {
                console.error("Transcription Error:", transErr);
                userText = "[Audio received but transcription temporarily failed]";
            }
        }

        // 3. Analyze Video Frame on sampled turns (1, 4, 7 or forceEnd) to save 57% vision RPD/TPM
        let visionContext = "Vision sampled on key turns (not sampled this turn).";
        const shouldRunVision = (currentTurn === 1 || currentTurn === 4 || currentTurn === MAX_INTERVIEW_TURNS || forceEnd) &&
            Boolean(videoFrame && videoFrame.startsWith("data:image"));

        if (shouldRunVision && videoFrame) {
            try {
                const { data: visionJson } = await callGroqChatWithGate({
                    supabase,
                    groqKey,
                    models: ["qwen/qwen3.8-27b"],
                    messages: [
                        {
                            role: "user",
                            content: [
                                { type: "text", text: "Candidate webcam check. Reply with 'Normal' if candidate is visible and attentive, or a brief 5-word issue." },
                                { type: "image_url", image_url: { url: videoFrame } },
                            ],
                        },
                    ],
                    maxCompletionTokens: 300,
                    functionName: "conduct-ai-interview",
                    useVisionHiddenReasoning: true,
                });
                visionContext = String(visionJson.choices?.[0]?.message?.content ?? "").trim() || "Normal";
            } catch (visionErr) {
                console.warn("Vision check skipped:", visionErr);
                visionContext = "Vision check unavailable";
            }
        } else if (videoFrame && videoFrame.startsWith("data:image")) {
            visionContext = "Normal (camera active)";
        }

        // 4. Generate AI Response via rate-gated gateway
        let fullTranscript = session.transcript || "";
        if (!fullTranscript.trim()) {
            fullTranscript = `AI: ${DEFAULT_GREETING}\n`;
        }

        const transcriptHistory =
            fullTranscript.length > 4500
                ? "...(older history truncated)...\n" + fullTranscript.slice(-4500)
                : fullTranscript;

        const stageDirectiveByTurn: Record<number, string> = {
            1: "Turn 1/7 (Projects): Ask ONE focused question about a relevant project (objective, contribution, or technical choices).",
            2: "Turn 2/7 (Technical Q1): Ask ONE foundational technical question from the role skills.",
            3: "Turn 3/7 (Technical Q2): Ask ONE deeper technical/architecture question from the role skills.",
            4: "Turn 4/7 (Behavioral): Ask ONE STAR behavioral question (teamwork, conflict, or ownership).",
            5: "Turn 5/7 (Scenario & Culture): Ask ONE practical role-scenario or culture-fit ('Why RootedAI?') question.",
            6: "Turn 6/7 (FINAL QUESTION / Closing): Thank them for their answers and ask if they have any final questions for RootedAI or anything else to add.",
            7: "Turn 7/7 (FINAL TURN - MANDATORY COMPLETION): Do NOT ask any questions. Thank the candidate warmly, set is_interview_complete to true, and output the complete evaluation object.",
        };

        const currentDirective = mustCompleteNow
            ? "FINAL TURN REACHED. You MUST END the interview NOW. Set is_interview_complete: true, output the full evaluation object, and do NOT ask any more questions."
            : (stageDirectiveByTurn[currentTurn] || stageDirectiveByTurn[MAX_INTERVIEW_TURNS]);

        const dynamicUserPrompt = `Candidate: ${candidateName}
Role: ${jobTitle} (${experienceLevel})
Role Summary: ${jobDescription}
Skills: ${jobRequirements}
Resume Context: ${extendedContext}
Current Turn: ${currentTurn} of ${MAX_INTERVIEW_TURNS}
Stage Directive: ${currentDirective}
Vision Check: ${visionContext}

Transcript History:
${transcriptHistory}

Candidate Just Said: "${userText || "..."}" ${forceEnd ? "(User clicked 'Exit / Submit Early')" : ""}`;

        const { data: chatJson } = await callGroqChatWithGate({
            supabase,
            groqKey,
            models: CHAT_FALLBACK_MODELS,
            messages: [
                { role: "system", content: INTERVIEWER_STATIC_SYSTEM_PROMPT },
                { role: "user", content: dynamicUserPrompt },
            ],
            temperature: 0.2,
            maxCompletionTokens: 1200,
            responseFormat: { type: "json_object" },
            functionName: "conduct-ai-interview-chat",
        });

        let aiResponse: any;
        try {
            const rawContent = String(chatJson.choices[0].message.content ?? "");
            aiResponse = JSON.parse(stripJsonFences(rawContent));
        } catch (parseErr) {
            console.error("Failed to parse chat JSON:", parseErr, chatJson.choices[0].message.content);
            aiResponse = {
                reply: mustCompleteNow
                    ? "Thank you for completing your final interview with RootedAI! Our team will review your session shortly."
                    : "Thank you. Could you share one key technical decision you made and why?",
                confidence_score: 0.5,
                is_interview_complete: mustCompleteNow,
            };
        }

        if (mustCompleteNow) {
            aiResponse.is_interview_complete = true;
            if (!aiResponse.reply || String(aiResponse.reply).includes("?")) {
                aiResponse.reply =
                    "Thank you for completing your final interview with RootedAI! Our recruiting team will review your responses and follow up with you soon. Goodbye!";
            }
        }

        const lowerContext = visionContext.toLowerCase();
        const isFaceDetected = !(
            lowerContext.includes("no video frame") ||
            lowerContext.includes("unavailable") ||
            lowerContext.includes("cannot see") ||
            lowerContext.includes("unable to") ||
            lowerContext.includes("no person") ||
            lowerContext.includes("no face")
        );

        const violationCount = parseInt(tabViolations, 10) || 0;
        const violationText = violationCount > 0 ? `\n[TAB VIOLATIONS: ${violationCount}]` : "";
        const baseTranscript = session.transcript || `AI: ${DEFAULT_GREETING}`;
        const newEntry = `\nCandidate: ${userText || "(Ended interview)"}\n[Vision: ${visionContext}]${violationText}\nAI: ${aiResponse.reply}`;

        const confScore = Number(aiResponse.confidence_score);
        const updatePayload: Record<string, unknown> = {
            transcript: baseTranscript + newEntry,
            ai_confidence_score: Number.isFinite(confScore) ? Math.max(0, Math.min(1, confScore)) : 0.5,
            updated_at: new Date().toISOString(),
        };

        if (aiResponse.evaluation) {
            const ev = aiResponse.evaluation;
            const techScore = Number(ev.technical_score) || 0;
            const commScore = Number(ev.communication_score) || 0;
            const behScore = Number(ev.behaviour_score) || 0;
            const cultScore = Number(ev.culture_fit_score) || 0;
            const normalizedRec = normalizeRecommendation(ev.recommendation);

            updatePayload.ai_feedback = JSON.stringify({
                ...ev,
                recommendation: normalizedRec,
            });
            updatePayload.ai_role_fit_score = (techScore + commScore + behScore + cultScore) / 4;
            updatePayload.ai_recommendation = normalizedRec;
            updatePayload.status = "Analyzed";
        } else if (aiResponse.is_interview_complete || forceEnd) {
            updatePayload.status = "Completed";
        }

        const { error: updateErr } = await supabase
            .from("final_interviews")
            .update(updatePayload)
            .eq("id", session.id);

        if (updateErr) {
            console.error("Failed to update final_interviews:", updateErr);
            throw new Error(`Database update failed: ${updateErr.message}`);
        }

        if (aiResponse.is_interview_complete && !aiResponse.evaluation) {
            fetch(`${supabaseUrl}/functions/v1/analyze-final-interview`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${supabaseKey}`,
                },
                body: JSON.stringify({ interviewId: session.id }),
            }).catch((err) => console.warn("Background analyze-final-interview trigger failed:", err));
        }

        return new Response(
            JSON.stringify({
                ...aiResponse,
                user_text: userText,
                current_turn: currentTurn,
                max_turns: MAX_INTERVIEW_TURNS,
                is_face_detected: isFaceDetected,
                vision_analysis: visionContext,
            }),
            { headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
    } catch (error: any) {
        console.error("Critical Error in conduct-ai-interview:", error);
        return new Response(JSON.stringify({ error: error.message }), {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
            status: 400,
        });
    }
});

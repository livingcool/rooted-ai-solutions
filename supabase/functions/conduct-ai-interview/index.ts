import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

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

        // Handle initialization / token verification check on page load
        if (action === "init") {
            const existingMessages = parseMessagesFromTranscript(session.transcript || "");
            const isComplete = ["Analyzed", "Completed", "Offer", "Rejected"].includes(session.status);
            return new Response(
                JSON.stringify({
                    success: true,
                    candidateName,
                    jobTitle,
                    status: session.status,
                    is_interview_complete: isComplete,
                    messages: existingMessages.length > 0 ? existingMessages : [{ role: "ai", text: DEFAULT_GREETING }],
                }),
                { headers: { ...corsHeaders, "Content-Type": "application/json" } }
            );
        }

        const jobDescription = (application?.jobs?.description || "A generic role.").substring(0, 500);
        const jobRequirements = (application?.jobs?.requirements || []).join(", ");
        const experienceLevel = application?.jobs?.type || "Full-time";
        const resumeText = application?.resume_text || "No resume context available.";
        const extendedContext =
            resumeText.length > 50
                ? resumeText.substring(0, 1000).replace(/\s+/g, " ")
                : (session.project_questions?.context || "").substring(0, 500);

        // 2. Transcribe Audio (Whisper) with retry
        let userText = "";
        if (audioFile && audioFile.size > 0) {
            const previousContext = session.transcript ? session.transcript.slice(-300) : "";
            const whisperName = inferAudioFilename(audioFile);

            for (let attempt = 1; attempt <= 3; attempt++) {
                const transData = new FormData();
                transData.append("file", audioFile, whisperName);
                transData.append("model", "whisper-large-v3-turbo");
                transData.append("language", "en");
                transData.append("temperature", "0");
                transData.append("prompt", `Technical interview about ${jobTitle}. Context: ${previousContext}`);

                const transResp = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
                    method: "POST",
                    headers: { Authorization: `Bearer ${groqKey}` },
                    body: transData,
                });

                if (transResp.status === 429 && attempt < 3) {
                    const errTxt = await transResp.text().catch(() => "");
                    await sleep(parseRetryAfterMs(errTxt, transResp.headers.get("retry-after")));
                    continue;
                }

                if (!transResp.ok) {
                    const errTxt = await transResp.text().catch(() => "");
                    console.error("Transcription HTTP Error:", transResp.status, errTxt);
                    userText = "[Audio received but transcription temporarily failed]";
                    break;
                }

                const transJson = await transResp.json();
                userText = String(transJson.text ?? "").trim() || "[No speech detected]";

                // Log Whisper usage
                try {
                    const approxSec = Math.max(1, Math.round(audioFile.size / 16000));
                    await supabase.from("ai_usage_logs").insert({
                        provider: "groq",
                        model: "whisper-large-v3-turbo",
                        input_tokens: approxSec,
                        output_tokens: userText.length,
                        total_tokens: approxSec + userText.length,
                        function_name: "conduct-ai-interview-whisper",
                        status: "success",
                    });
                } catch (logErr) {
                    console.warn("Whisper usage log failed:", logErr);
                }
                break;
            }
        }

        // 3. Analyze Video Frame (Qwen Vision) - Non-fatal if rate-limited
        let visionContext = "No video frame.";
        if (videoFrame && videoFrame.startsWith("data:image")) {
            try {
                const visionResp = await fetch("https://api.groq.com/openai/v1/chat/completions", {
                    method: "POST",
                    headers: {
                        Authorization: `Bearer ${groqKey}`,
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({
                        model: "qwen/qwen3.8-27b",
                        reasoning_format: "hidden",
                        max_completion_tokens: 300,
                        messages: [
                            {
                                role: "user",
                                content: [
                                    { type: "text", text: "Candidate webcam check. Reply with 'Normal' if candidate is visible and attentive, or a brief 5-word issue." },
                                    { type: "image_url", image_url: { url: videoFrame } },
                                ],
                            },
                        ],
                    }),
                });
                const visionJson = await visionResp.json();

                if (!visionResp.ok || visionJson.error) {
                    console.warn("Vision API Error:", visionJson.error || visionResp.status);
                    visionContext = "Vision check unavailable";
                } else {
                    visionContext = String(visionJson.choices?.[0]?.message?.content ?? "").trim() || "Normal";
                    if (visionJson.usage) {
                        await supabase.from("ai_usage_logs").insert({
                            provider: "groq",
                            model: "qwen/qwen3.8-27b",
                            input_tokens: visionJson.usage.prompt_tokens || 0,
                            output_tokens: visionJson.usage.completion_tokens || 0,
                            total_tokens: visionJson.usage.total_tokens || 0,
                            function_name: "conduct-ai-interview",
                            status: "success",
                        });
                    }
                }
            } catch (visionErr) {
                console.warn("Vision check skipped:", visionErr);
                visionContext = "Vision check unavailable";
            }
        }

        // 4. Generate AI Response
        let fullTranscript = session.transcript || "";
        if (!fullTranscript.trim()) {
            fullTranscript = `AI: ${DEFAULT_GREETING}\n`;
        }

        const transcriptHistory =
            fullTranscript.length > 4500
                ? "...(older history truncated)...\n" + fullTranscript.slice(-4500)
                : fullTranscript;

        const systemPrompt = `
You are AI-Recruiter for RootedAI. Interview candidate (${candidateName}) for: ${jobTitle}.
Context:
- Role: ${jobDescription}
- Skills: ${jobRequirements}
- Type: ${experienceLevel}
- Resume: ${extendedContext}
- Visual: ${visionContext}

Rules:
- Ask ONE clear, concise question at a time.
- Tailor questions to the role and candidate's previous answers.
- Be professional & friendly.
- Output JSON ONLY.

Stages (A-H):
A. Intro: (ALREADY DONE).
B. Projects: Ask about relevant project (Objective, Contribution, Outcome).
C. Technical: 3 Qs (Beginner->Advanced) from Skills.
D. Behavioral: STAR (Conflict/Teamwork).
E. Scenario: Hypothetical role challenge.
F. Culture: Why RootedAI?
G. Closing: Ask for questions, say Goodbye.
H. EVALUATION (Only when done): Output detailed scores.

CRITICAL: If the user says "Ready", "Start", or similar, MOVE IMMEDIATELY TO STAGE B (Projects). Do not repeat the greeting.

${forceEnd ? "URGENT: user has requested to END the interview immediately. You MUST output Stage H (EVALUATION) NOW based on the conversation so far. Do not ask more questions." : ""}

OUTPUT FORMAT (JSON):
Standard: {"reply": "...", "confidence_score": 0.5, "is_interview_complete": false}
Final (Stage H - Evaluation):
{"reply": "Thank you for completing the final interview! Goodbye.", "confidence_score": 0.8, "is_interview_complete": true, "evaluation": {"technical_score": 0-10, "communication_score": 0-10, "behaviour_score": 0-10, "culture_fit_score": 0-10, "recommendation": "Strong Hire" | "Hire" | "No Hire", "reasoning_summary": ["bullet 1", "bullet 2"]}}

History:
${transcriptHistory}

Candidate Input: "${userText}" ${forceEnd ? "(User clicked 'Exit / Submit Early')" : ""}
`;

        let chatJson: any = null;
        let usedChatModel: string = CHAT_FALLBACK_MODELS[0];
        let lastChatErr: unknown = null;

        for (const candidateModel of CHAT_FALLBACK_MODELS) {
            usedChatModel = candidateModel;
            for (let attempt = 1; attempt <= 2; attempt++) {
                try {
                    const payload: Record<string, unknown> = {
                        model: candidateModel,
                        messages: [
                            { role: "system", content: systemPrompt },
                            { role: "user", content: `(Candidate just said): "${userText || "..."}" \n(Vision analysis): ${visionContext}` },
                        ],
                        max_completion_tokens: 1200,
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
                        throw new Error(`429 rate limit on ${candidateModel}: ${errTxt}`);
                    }

                    if (!chatResp.ok) {
                        const errTxt = await chatResp.text().catch(() => "");
                        throw new Error(`HTTP ${chatResp.status} on ${candidateModel}: ${errTxt}`);
                    }

                    const parsed = await chatResp.json();
                    if (!parsed.choices || parsed.choices.length === 0) {
                        throw new Error("Empty choices returned");
                    }
                    chatJson = parsed;
                    break;
                } catch (err) {
                    lastChatErr = err;
                    console.warn(`Chat model ${candidateModel} attempt ${attempt} failed:`, err);
                }
            }
            if (chatJson) break;
        }

        if (!chatJson) {
            throw new Error(
                `AI Chat Generation Failed: ${lastChatErr instanceof Error ? lastChatErr.message : String(lastChatErr)}`
            );
        }

        if (chatJson.usage) {
            try {
                await supabase.from("ai_usage_logs").insert({
                    provider: "groq",
                    model: usedChatModel,
                    input_tokens: chatJson.usage.prompt_tokens || 0,
                    output_tokens: chatJson.usage.completion_tokens || 0,
                    total_tokens: chatJson.usage.total_tokens || 0,
                    function_name: "conduct-ai-interview-chat",
                    status: "success",
                });
            } catch (logErr) {
                console.warn("Chat usage log failed:", logErr);
            }
        }

        let aiResponse: any;
        try {
            const rawContent = String(chatJson.choices[0].message.content ?? "");
            aiResponse = JSON.parse(stripJsonFences(rawContent));
        } catch (parseErr) {
            console.error("Failed to parse chat JSON:", parseErr, chatJson.choices[0].message.content);
            aiResponse = {
                reply: forceEnd
                    ? "Thank you for completing your final interview. Our team will review your session shortly."
                    : "Thank you. Could you elaborate a bit more on the technical trade-offs you made in that experience?",
                confidence_score: 0.5,
                is_interview_complete: forceEnd,
            };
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

        // 5. Append to Transcript Log (Database)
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

        return new Response(
            JSON.stringify({
                ...aiResponse,
                user_text: userText,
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

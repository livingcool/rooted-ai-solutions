import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient, SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";

const CORS_HEADERS = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const CHAT_FALLBACK_MODELS = [
    "openai/gpt-oss-20b",
    "llama-3.3-70b-versatile",
    "llama-3.1-8b-instant",
    "openai/gpt-oss-120b",
] as const;

const SILENCE_HALLUCINATIONS = new Set([
    "thank you",
    "thank you.",
    "thanks",
    "thanks.",
    "thanks for watching",
    "thanks for watching.",
    "thank you for watching",
    "thank you for watching.",
    "you",
    "...",
    ".",
    "bye",
    "bye.",
]);

function envOrThrow(k: string): string {
    const v = Deno.env.get(k);
    if (!v) throw new Error(`Missing env var: ${k}`);
    return v;
}

function sleep(ms: number) {
    return new Promise((res) => setTimeout(res, ms));
}

function parseRetryAfterMs(errText: string, retryAfterHeader: string | null): number {
    if (retryAfterHeader) {
        const parsed = Number(retryAfterHeader);
        if (Number.isFinite(parsed) && parsed > 0) {
            return Math.min(Math.ceil(parsed * 1000), 45000);
        }
    }
    const minSecMatch = errText.match(/try again in\s+(\d+)m([\d.]+)s/i);
    if (minSecMatch?.[1] && minSecMatch?.[2]) {
        const ms = (Number(minSecMatch[1]) * 60 + Number(minSecMatch[2])) * 1000;
        if (Number.isFinite(ms) && ms > 0) return Math.min(Math.ceil(ms), 45000);
    }
    const secMatch = errText.match(/try again in\s+([\d.]+)s/i);
    if (secMatch?.[1]) {
        const ms = Number(secMatch[1]) * 1000;
        if (Number.isFinite(ms) && ms > 0) return Math.min(Math.ceil(ms), 45000);
    }
    return 4000;
}

class RateLimitError extends Error {
    waitMs: number;
    constructor(message: string, waitMs: number) {
        super(message);
        this.name = "RateLimitError";
        this.waitMs = waitMs;
    }
}

async function retry<T>(
    fn: () => Promise<T>,
    tries = 4,
    baseDelay = 600,
    onRetry?: (err: unknown, attempt: number) => void
): Promise<T> {
    let attempt = 0;
    let lastErr: unknown;
    while (attempt < tries) {
        try {
            return await fn();
        } catch (e) {
            lastErr = e;
            attempt++;
            if (attempt >= tries) break;
            if (onRetry) onRetry(e, attempt);
            const waitMs =
                e instanceof RateLimitError
                    ? e.waitMs + Math.random() * 400
                    : baseDelay * 2 ** (attempt - 1) + Math.random() * 250;
            await sleep(waitMs);
        }
    }
    throw lastErr;
}

function inferAudioFilename(audioPath: string, mimeType?: string): string {
    const lowerPath = audioPath.toLowerCase();
    const lowerMime = (mimeType || "").toLowerCase();
    if (lowerPath.endsWith(".mp4") || lowerPath.endsWith(".m4a") || lowerMime.includes("mp4")) {
        return "audio.mp4";
    }
    if (lowerPath.endsWith(".ogg") || lowerMime.includes("ogg")) {
        return "audio.ogg";
    }
    if (lowerPath.endsWith(".wav") || lowerMime.includes("wav")) {
        return "audio.wav";
    }
    return "audio.webm";
}

async function waitForRateGate(supabaseAdmin: SupabaseClient, gateKey: string, intervalMs = 3500): Promise<number> {
    try {
        const { data, error } = await supabaseAdmin.rpc("reserve_ai_slot", {
            p_gate_key: gateKey,
            p_interval_ms: intervalMs,
        });
        if (error) {
            console.warn("reserve_ai_slot RPC unavailable, continuing without DB gate:", error.message);
            return 0;
        }
        const waitMs = typeof data === "number" && Number.isFinite(data) ? Math.max(0, data) : 0;
        if (waitMs > 55000) {
            // Avoid Edge Function gateway timeout; leave status Pending for next drain/retry
            return waitMs;
        }
        if (waitMs > 0) {
            console.log(`AI rate gate [${gateKey}]: waiting ${waitMs}ms before calling Groq`);
            await sleep(waitMs);
        }
        return waitMs;
    } catch (err) {
        console.warn("waitForRateGate exception:", err);
        return 0;
    }
}

async function analyzeSingleInterview(params: {
    supabaseAdmin: SupabaseClient;
    groqKey: string;
    interviewId: string;
    audioUrlOverride?: string;
    questionOverride?: string;
    force?: boolean;
}) {
    const { supabaseAdmin, groqKey, interviewId, audioUrlOverride, questionOverride, force = false } = params;

    const { data: interviewData, error: interviewError } = await supabaseAdmin
        .from("interviews")
        .select("id, status, audio_url, question, application_id, applications(full_name, email, jobs(title, description))")
        .eq("id", interviewId)
        .single();

    if (interviewError || !interviewData) {
        throw new Error(`Failed to fetch interview context (${interviewId}): ${interviewError?.message ?? "not found"}`);
    }

    if (!force && ["Analyzed", "Requires Review"].includes(interviewData.status)) {
        return {
            success: true,
            interviewId,
            skipped: true,
            note: `Already processed (status=${interviewData.status})`,
        };
    }

    const rawAudioUrl = audioUrlOverride || interviewData.audio_url;
    const questionText = questionOverride || interviewData.question;

    if (!rawAudioUrl || !questionText) {
        throw new Error("Missing audio_url or question for interview");
    }

    // Reserve a paced slot so parallel background submissions don't burst Groq
    const waitedMs = await waitForRateGate(supabaseAdmin, "groq_audio_analysis", 3500);
    if (waitedMs > 55000) {
        return {
            success: true,
            interviewId,
            queued: true,
            retryAfterMs: waitedMs,
            note: "High background queue load; deferred for spaced processing.",
        };
    }

    const jobTitle = interviewData.applications?.jobs?.title ?? "Generic Role";
    const jobDesc = String(interviewData.applications?.jobs?.description ?? "").slice(0, 800);

    // Normalize audioPath
    let audioPath = String(rawAudioUrl);
    if (audioPath.startsWith("interview-recordings/")) {
        audioPath = audioPath.slice("interview-recordings/".length);
    }
    if (audioPath.startsWith("/")) {
        audioPath = audioPath.slice(1);
    }

    // Download audio
    let audioBlob: Blob | undefined;
    try {
        audioBlob = await retry(async () => {
            const TTL = 300;
            const { data: signedUrlData, error: signedUrlError } = await supabaseAdmin
                .storage
                .from("interview-recordings")
                .createSignedUrl(audioPath, TTL);

            if (signedUrlError || !signedUrlData?.signedUrl) {
                throw signedUrlError ?? new Error("Signed URL creation failed");
            }
            const res = await fetch(signedUrlData.signedUrl);
            if (!res.ok) throw new Error(`Signed URL fetch failed: ${res.status}`);
            const blob = await res.blob();
            if (!blob || blob.size === 0) throw new Error("Signed URL returned empty blob");
            return blob;
        }, 3, 400, (err, attempt) => console.warn(`Signed URL attempt ${attempt} failed:`, err));
    } catch {
        const { data, error } = await supabaseAdmin.storage.from("interview-recordings").download(audioPath);
        if (error || !data) {
            throw new Error(`Audio download fallback failed: ${error?.message ?? "no data"}`);
        }
        audioBlob = data;
    }

    if (!audioBlob || audioBlob.size < 800) {
        await supabaseAdmin
            .from("interviews")
            .update({
                transcription: "[Audio empty or too short]",
                ai_score: 0,
                communication_score: 0,
                ai_feedback: "Recording was empty or too short to evaluate. Please ask the candidate to re-record or review manually.",
                status: "Requires Review",
            })
            .eq("id", interviewId);

        return {
            success: true,
            interviewId,
            status: "Requires Review",
            note: "Audio empty or too short.",
        };
    }

    const fileNameForWhisper = inferAudioFilename(audioPath, audioBlob.type);

    // Transcribe (Groq Whisper) with rate-limit retry
    const whisperResult = await retry(async () => {
        const form = new FormData();
        form.append("file", audioBlob as Blob, fileNameForWhisper);
        form.append("model", "whisper-large-v3-turbo");
        form.append("language", "en");
        form.append("temperature", "0");
        form.append("response_format", "verbose_json");

        const res = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
            method: "POST",
            headers: { Authorization: `Bearer ${groqKey}` },
            body: form,
        });
        if (!res.ok) {
            const txt = await res.text().catch(() => "");
            if (res.status === 429) {
                throw new RateLimitError(`Whisper 429: ${txt}`, parseRetryAfterMs(txt, res.headers.get("retry-after")));
            }
            throw new Error(`Transcription failed: ${res.status} ${txt}`);
        }
        return await res.json();
    }, 4, 800, (err, attempt) => console.warn(`Transcription attempt ${attempt} failed:`, err));

    const transcription = String(whisperResult.text ?? "").trim();
    const durationSec = Number(whisperResult.duration) || Math.max(1, Math.round(audioBlob.size / 16000));
    const segments = Array.isArray(whisperResult.segments) ? whisperResult.segments : [];
    const avgNoSpeech =
        segments.length > 0
            ? segments.reduce((sum: number, s: any) => sum + (Number(s?.no_speech_prob) || 0), 0) / segments.length
            : 0;

    // Best-effort Whisper usage log
    try {
        await supabaseAdmin.from("ai_usage_logs").insert({
            provider: "groq",
            model: "whisper-large-v3-turbo",
            input_tokens: Math.round(durationSec),
            output_tokens: transcription.length,
            total_tokens: Math.round(durationSec) + transcription.length,
            function_name: "analyze-interview-whisper",
            status: "success",
        });
    } catch (e) {
        console.warn("Whisper usage log failed:", e);
    }

    const normalizedLower = transcription.toLowerCase();
    const looksLikeSilenceHallucination =
        !transcription ||
        (SILENCE_HALLUCINATIONS.has(normalizedLower) && (avgNoSpeech > 0.65 || audioBlob.size < 12000 || durationSec < 2.5));

    if (looksLikeSilenceHallucination) {
        await supabaseAdmin
            .from("interviews")
            .update({
                transcription: transcription || "[No clear speech detected]",
                ai_score: 0,
                communication_score: 0,
                ai_feedback: "No clear speech was detected in the recording (possible muted microphone or background silence). Manual review recommended.",
                status: "Requires Review",
            })
            .eq("id", interviewId);

        return {
            success: true,
            interviewId,
            status: "Requires Review",
            note: "No clear speech detected.",
        };
    }

    const prompt = [
        `You are an expert COMMUNICATION assessor. Score the candidate's spoken answer on: clarity, structure, relevance, brevity, grammar/readability, confidence, comprehension.`,
        `Job context (for role-fit only): "${jobTitle}" - "${jobDesc}..."`,
        `Question asked: "${String(questionText).slice(0, 200)}"`,
        `Candidate's transcribed answer: "${transcription.slice(0, 2500)}"`,
        `Output ONLY valid JSON with keys:`,
        `  "score": 0-100,`,
        `  "communication_score": 0-100,`,
        `  "strengths": ["short strings"],`,
        `  "weaknesses": ["short strings"],`,
        `  "feedback": "short summary under 100 words"`,
        `Return JSON only.`,
    ].join("\n");

    let aiData: any = null;
    let usedModel: string = CHAT_FALLBACK_MODELS[0];
    let lastModelErr: unknown = null;

    for (const candidateModel of CHAT_FALLBACK_MODELS) {
        usedModel = candidateModel;
        try {
            aiData = await retry(async () => {
                const payload: Record<string, unknown> = {
                    model: candidateModel,
                    messages: [
                        { role: "system", content: "You are a concise assistant that MUST output JSON only." },
                        { role: "user", content: prompt },
                    ],
                    temperature: 0.1,
                    max_completion_tokens: 600,
                    response_format: { type: "json_object" },
                };
                if (candidateModel.startsWith("openai/gpt-oss")) {
                    payload.reasoning_effort = "low";
                    payload.include_reasoning = false;
                }

                const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
                    method: "POST",
                    headers: { Authorization: `Bearer ${groqKey}`, "Content-Type": "application/json" },
                    body: JSON.stringify(payload),
                });
                if (!res.ok) {
                    const txt = await res.text().catch(() => "");
                    if (res.status === 429) {
                        throw new RateLimitError(`Groq 429 on ${candidateModel}: ${txt}`, parseRetryAfterMs(txt, res.headers.get("retry-after")));
                    }
                    throw new Error(`Groq analysis failed (${candidateModel}): ${res.status} ${txt}`);
                }
                return await res.json();
            }, 2, 700, (err, attempt) => console.warn(`Groq (${candidateModel}) attempt ${attempt} failed:`, err));
            break;
        } catch (err) {
            lastModelErr = err;
            console.warn(`Model ${candidateModel} failed, trying fallback:`, err);
        }
    }

    if (!aiData) {
        throw lastModelErr instanceof Error ? lastModelErr : new Error("All Groq models failed for interview analysis");
    }

    if (aiData.usage) {
        try {
            const u = aiData.usage;
            await supabaseAdmin.from("ai_usage_logs").insert({
                provider: "groq",
                model: usedModel,
                input_tokens: u.prompt_tokens ?? 0,
                output_tokens: u.completion_tokens ?? 0,
                total_tokens: u.total_tokens ?? 0,
                function_name: "analyze-interview-comm",
                status: "success",
            });
        } catch (e) {
            console.warn("AI usage log failed:", e);
        }
    }

    let content: any = {};
    try {
        const raw = aiData.choices?.[0]?.message?.content;
        if (typeof raw === "string") {
            const cleaned = raw.replace(/```json\s*/gi, "").replace(/```\s*/g, "").trim();
            content = JSON.parse(cleaned);
        } else {
            content = raw ?? {};
        }
    } catch (e) {
        console.warn("Failed to parse AI JSON:", e);
        content = {};
    }

    const overallScore = Number.isFinite(Number(content.score)) ? Math.max(0, Math.min(100, Math.round(Number(content.score)))) : -1;
    const commScore = Number.isFinite(Number(content.communication_score))
        ? Math.max(0, Math.min(100, Math.round(Number(content.communication_score))))
        : overallScore;
    const strengths = Array.isArray(content.strengths) ? content.strengths.slice(0, 10).map(String) : [];
    const weaknesses = Array.isArray(content.weaknesses) ? content.weaknesses.slice(0, 10).map(String) : [];
    const feedback = String(content.feedback ?? "").slice(0, 1000);

    const { error: updateError } = await supabaseAdmin
        .from("interviews")
        .update({
            transcription,
            ai_score: overallScore >= 0 ? overallScore : null,
            ai_feedback: feedback || null,
            ai_strengths: strengths.length ? strengths : null,
            ai_weaknesses: weaknesses.length ? weaknesses : null,
            communication_score: commScore >= 0 ? commScore : null,
            status: "Analyzed",
        })
        .eq("id", interviewId);

    if (updateError) throw updateError;

    // Recalculate average communication score across ALL analyzed interviews for this application
    const { data: allInterviews, error: fetchAllError } = await supabaseAdmin
        .from("interviews")
        .select("communication_score, ai_score, status")
        .eq("application_id", interviewData.application_id);

    if (!fetchAllError && allInterviews && allInterviews.length > 0) {
        const analyzedInterviews = allInterviews.filter(
            (i: any) => i.status === "Analyzed" && (Number.isFinite(i.communication_score) || Number.isFinite(i.ai_score))
        );
        if (analyzedInterviews.length > 0) {
            const avgScore =
                analyzedInterviews.reduce((sum: number, i: any) => sum + (Number(i.communication_score ?? i.ai_score) || 0), 0) /
                analyzedInterviews.length;

            await supabaseAdmin
                .from("applications")
                .update({ communication_average_score: Math.round(avgScore) })
                .eq("id", interviewData.application_id);
        }
    }

    return {
        success: true,
        interviewId,
        score: overallScore >= 0 ? overallScore : null,
        communication_score: commScore >= 0 ? commScore : null,
        transcription,
        strengths,
        weaknesses,
        feedback,
    };
}

serve(async (req) => {
    if (req.method === "OPTIONS") return new Response("ok", { headers: CORS_HEADERS });
    if (req.method !== "POST") return new Response("Method Not Allowed", { headers: CORS_HEADERS, status: 405 });

    let supabaseUrl: string;
    let supabaseKey: string;
    let groqKey: string;
    try {
        supabaseUrl = envOrThrow("SUPABASE_URL");
        supabaseKey = envOrThrow("SUPABASE_SERVICE_ROLE_KEY");
        groqKey = envOrThrow("GROQ_API_KEY");
    } catch (e: any) {
        return new Response(JSON.stringify({ error: e.message }), {
            headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
            status: 500,
        });
    }

    const supabaseAdmin: SupabaseClient = createClient(supabaseUrl, supabaseKey);

    try {
        const body = await req.json();
        const { interviewId, audioUrl, question, force, processPending, applicationId } = body ?? {};

        // Batch / Pending queue drain mode (paced sequentially via DB rate gate)
        if (processPending) {
            let pendingQuery = supabaseAdmin
                .from("interviews")
                .select("id, audio_url, question")
                .or("status.is.null,status.eq.Pending")
                .order("created_at", { ascending: true })
                .limit(15);

            if (applicationId) {
                pendingQuery = pendingQuery.eq("application_id", applicationId);
            }

            const { data: pendingRows, error: pendingErr } = await pendingQuery;
            if (pendingErr) throw pendingErr;

            const results: unknown[] = [];
            for (const row of pendingRows ?? []) {
                try {
                    const res = await analyzeSingleInterview({
                        supabaseAdmin,
                        groqKey,
                        interviewId: row.id,
                        audioUrlOverride: row.audio_url,
                        questionOverride: row.question,
                        force: false,
                    });
                    results.push(res);
                    if ((res as any)?.queued) break;
                } catch (err: any) {
                    console.error(`Pending interview ${row.id} failed:`, err);
                    results.push({ interviewId: row.id, error: err?.message || String(err) });
                }
            }

            return new Response(JSON.stringify({ success: true, processed: results.length, results }), {
                headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
            });
        }

        if (!interviewId) {
            return new Response(JSON.stringify({ error: "Missing required field: interviewId" }), {
                headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
                status: 400,
            });
        }

        const result = await analyzeSingleInterview({
            supabaseAdmin,
            groqKey,
            interviewId,
            audioUrlOverride: audioUrl,
            questionOverride: question,
            force: Boolean(force),
        });

        return new Response(JSON.stringify(result), {
            headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
        });
    } catch (error: any) {
        console.error("analyze-interview-comm error:", error);
        return new Response(JSON.stringify({ error: String(error?.message ?? error) }), {
            headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
            status: 400,
        });
    }
});

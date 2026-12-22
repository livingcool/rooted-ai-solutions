import { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";

export interface GroqModelSpec {
    rpm: number;
    rpd: number;
    tpm?: number;
    tpd?: number;
    ash?: number;
    asd?: number;
    minIntervalMs: number;
}

export const GROQ_MODEL_LIMITS: Record<string, GroqModelSpec> = {
    "openai/gpt-oss-120b": { rpm: 10, rpd: 100, tpm: 8000, tpd: 200000, minIntervalMs: 6200 },
    "openai/gpt-oss-20b": { rpm: 10, rpd: 100, tpm: 8000, tpd: 200000, minIntervalMs: 6200 },
    "qwen/qwen3.8-27b": { rpm: 10, rpd: 100, tpm: 8000, tpd: 200000, minIntervalMs: 6200 },
    "whisper-large-v3-turbo": { rpm: 10, rpd: 100, ash: 1800, asd: 7200, minIntervalMs: 6200 },
    "whisper-large-v3": { rpm: 10, rpd: 100, ash: 1800, asd: 7200, minIntervalMs: 6200 },
    "llama-3.3-70b-versatile": { rpm: 30, rpd: 1000, tpm: 12000, tpd: 100000, minIntervalMs: 2500 },
    "llama-3.1-8b-instant": { rpm: 30, rpd: 14400, tpm: 6000, tpd: 500000, minIntervalMs: 2500 },
};

export function sleep(ms: number): Promise<void> {
    return new Promise((res) => setTimeout(res, ms));
}

export function parseGroqDurationMs(raw: string | null): number | null {
    if (!raw) return null;
    const trimmed = raw.trim();
    if (!trimmed) return null;
    if (/^\d+(\.\d+)?$/.test(trimmed)) {
        return Math.ceil(Number(trimmed) * 1000);
    }
    let totalMs = 0;
    const hr = trimmed.match(/(\d+(?:\.\d+)?)h/i);
    const min = trimmed.match(/(\d+(?:\.\d+)?)m(?!s)/i);
    const sec = trimmed.match(/(\d+(?:\.\d+)?)s/i);
    const ms = trimmed.match(/(\d+(?:\.\d+)?)ms/i);
    if (hr?.[1]) totalMs += Number(hr[1]) * 3600_000;
    if (min?.[1]) totalMs += Number(min[1]) * 60_000;
    if (sec?.[1]) totalMs += Number(sec[1]) * 1000;
    if (ms?.[1]) totalMs += Number(ms[1]);
    return totalMs > 0 ? Math.ceil(totalMs) : null;
}

function parseIntHeader(headers: Headers, name: string): number | null {
    const val = headers.get(name);
    if (!val) return null;
    const num = Number(val);
    return Number.isFinite(num) ? Math.floor(num) : null;
}

export async function recordGroqRateHeaders(
    supabase: SupabaseClient,
    modelId: string,
    res: Response,
    retryAfterMs?: number | null
): Promise<void> {
    try {
        const now = Date.now();
        const resetReqMs = parseGroqDurationMs(res.headers.get("x-ratelimit-reset-requests"));
        const resetTokMs = parseGroqDurationMs(res.headers.get("x-ratelimit-reset-tokens"));

        await supabase.rpc("record_ai_rate_headers", {
            p_gate_key: `groq:${modelId}`,
            p_limit_requests: parseIntHeader(res.headers, "x-ratelimit-limit-requests"),
            p_remaining_requests: parseIntHeader(res.headers, "x-ratelimit-remaining-requests"),
            p_limit_tokens: parseIntHeader(res.headers, "x-ratelimit-limit-tokens"),
            p_remaining_tokens: parseIntHeader(res.headers, "x-ratelimit-remaining-tokens"),
            p_reset_requests_at: resetReqMs ? new Date(now + resetReqMs).toISOString() : null,
            p_reset_tokens_at: resetTokMs ? new Date(now + resetTokMs).toISOString() : null,
            p_last_status: res.status,
            p_retry_after_ms: retryAfterMs ?? null,
        });
    } catch (err) {
        console.warn(`record_ai_rate_headers skipped for ${modelId}:`, err);
    }
}

export async function reserveGroqModelSlot(
    supabase: SupabaseClient,
    modelId: string,
    estimatedTokens = 0
): Promise<{ allowed: boolean; blockedReason?: string }> {
    const spec = GROQ_MODEL_LIMITS[modelId];
    const minIntervalMs = spec?.minIntervalMs ?? 6200;

    try {
        const { data, error } = await supabase.rpc("reserve_model_slot", {
            p_gate_key: `groq:${modelId}`,
            p_interval_ms: minIntervalMs,
            p_estimated_tokens: estimatedTokens,
        });

        if (error) {
            // Fallback to basic reserve_ai_slot if new migration hasn't been applied yet
            const { data: legacyWait, error: legacyErr } = await supabase.rpc("reserve_ai_slot", {
                p_gate_key: `groq:${modelId}`,
                p_interval_ms: minIntervalMs,
            });
            if (!legacyErr && typeof legacyWait === "number" && legacyWait > 0 && legacyWait <= 20000) {
                await sleep(legacyWait);
            }
            return { allowed: true };
        }

        const row = Array.isArray(data) ? data[0] : data;
        if (!row) return { allowed: true };

        if (row.blocked_reason) {
            console.warn(`Groq gate skipped ${modelId}: ${row.blocked_reason}`);
            return { allowed: false, blockedReason: row.blocked_reason };
        }

        const waitMs = Number(row.wait_ms) || 0;
        if (waitMs > 0) {
            console.log(`Groq gate [${modelId}]: pacing for ${waitMs}ms`);
            await sleep(waitMs);
        }
        return { allowed: true };
    } catch (err) {
        console.warn(`reserveGroqModelSlot skipped for ${modelId}:`, err);
        return { allowed: true };
    }
}

export function estimateChatTokens(messages: Array<{ content: unknown }>, maxCompletion = 600): number {
    let chars = 0;
    for (const m of messages) {
        if (typeof m.content === "string") {
            chars += m.content.length;
        } else if (Array.isArray(m.content)) {
            for (const part of m.content as Array<{ type?: string; text?: string }>) {
                if (part?.type === "text" && typeof part.text === "string") chars += part.text.length;
                if (part?.type === "image_url") chars += 8200; // ~2,048 image tokens
            }
        }
    }
    return Math.ceil(chars / 4) + Math.min(maxCompletion, 1000);
}

export async function callGroqChatWithGate(params: {
    supabase: SupabaseClient;
    groqKey: string;
    models: readonly string[];
    messages: Array<{ role: string; content: unknown }>;
    temperature?: number;
    maxCompletionTokens?: number;
    responseFormat?: { type: string };
    functionName: string;
    useVisionHiddenReasoning?: boolean;
}): Promise<{ data: any; model: string }> {
    const {
        supabase,
        groqKey,
        models,
        messages,
        temperature = 0.1,
        maxCompletionTokens = 1024,
        responseFormat,
        functionName,
        useVisionHiddenReasoning = false,
    } = params;

    const estimatedTokens = estimateChatTokens(messages, maxCompletionTokens);
    let lastError: Error | null = null;

    for (const model of models) {
        const slot = await reserveGroqModelSlot(supabase, model, estimatedTokens);
        if (!slot.allowed) {
            lastError = new Error(`Model ${model} unavailable (${slot.blockedReason})`);
            continue;
        }

        for (let attempt = 1; attempt <= 2; attempt++) {
            const payload: Record<string, unknown> = {
                model,
                messages,
                temperature,
                max_completion_tokens: maxCompletionTokens,
            };
            if (responseFormat) {
                payload.response_format = responseFormat;
            }
            if (model.startsWith("openai/gpt-oss")) {
                payload.reasoning_effort = "low";
                payload.include_reasoning = false;
            } else if (useVisionHiddenReasoning || model.startsWith("qwen/")) {
                payload.reasoning_format = "hidden";
            }

            const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
                method: "POST",
                headers: {
                    Authorization: `Bearer ${groqKey}`,
                    "Content-Type": "application/json",
                },
                body: JSON.stringify(payload),
            });

            const retryAfterMs = parseGroqDurationMs(res.headers.get("retry-after"));
            await recordGroqRateHeaders(supabase, model, res, retryAfterMs);

            if (res.status === 429) {
                const errTxt = await res.text().catch(() => "");
                const waitMs = Math.min((retryAfterMs ?? 4000) + 300, 20000);
                lastError = new Error(`Groq 429 on ${model}: ${errTxt}`);
                if (attempt === 1 && waitMs <= 12000) {
                    await sleep(waitMs);
                    continue;
                }
                break; // Move to next fallback model
            }

            if (!res.ok) {
                const errTxt = await res.text().catch(() => "");
                lastError = new Error(`Groq HTTP ${res.status} on ${model}: ${errTxt}`);
                try {
                    await supabase.from("ai_usage_logs").insert({
                        provider: "groq",
                        model,
                        input_tokens: 0,
                        output_tokens: 0,
                        total_tokens: 0,
                        cached_tokens: 0,
                        function_name: functionName,
                        status: "error",
                    });
                } catch {
                    // non-fatal
                }
                break;
            }

            const json = await res.json();
            if (json.error || !json.choices?.length) {
                lastError = new Error(`Groq API error on ${model}: ${json.error?.message || "Empty choices"}`);
                break;
            }

            if (json.usage) {
                try {
                    const cached = Number(json.usage?.prompt_tokens_details?.cached_tokens ?? 0) || 0;
                    await supabase.from("ai_usage_logs").insert({
                        provider: "groq",
                        model,
                        input_tokens: json.usage.prompt_tokens ?? 0,
                        output_tokens: json.usage.completion_tokens ?? 0,
                        total_tokens: json.usage.total_tokens ?? 0,
                        cached_tokens: cached,
                        function_name: functionName,
                        status: "success",
                    });
                } catch (logErr) {
                    console.warn("ai_usage_logs insert failed:", logErr);
                }
            }

            return { data: json, model };
        }
    }

    throw lastError || new Error("All Groq models failed or reached rate limits.");
}

export async function callGroqWhisperWithGate(params: {
    supabase: SupabaseClient;
    groqKey: string;
    file: Blob;
    filename: string;
    model?: string;
    prompt?: string;
    responseFormat?: "json" | "verbose_json";
    functionName: string;
}): Promise<any> {
    const {
        supabase,
        groqKey,
        file,
        filename,
        model = "whisper-large-v3-turbo",
        prompt,
        responseFormat = "verbose_json",
        functionName,
    } = params;

    await reserveGroqModelSlot(supabase, model, 0);

    let lastErr: Error | null = null;
    for (let attempt = 1; attempt <= 3; attempt++) {
        const form = new FormData();
        form.append("file", file, filename);
        form.append("model", model);
        form.append("language", "en");
        form.append("temperature", "0");
        form.append("response_format", responseFormat);
        if (prompt) form.append("prompt", prompt);

        const res = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
            method: "POST",
            headers: { Authorization: `Bearer ${groqKey}` },
            body: form,
        });

        const retryAfterMs = parseGroqDurationMs(res.headers.get("retry-after"));
        await recordGroqRateHeaders(supabase, model, res, retryAfterMs);

        if (res.status === 429) {
            const errTxt = await res.text().catch(() => "");
            lastErr = new Error(`Whisper 429: ${errTxt}`);
            if (attempt < 3) {
                await sleep(Math.min((retryAfterMs ?? 5000) + 300, 20000));
                continue;
            }
            throw lastErr;
        }

        if (!res.ok) {
            const errTxt = await res.text().catch(() => "");
            throw new Error(`Whisper error ${res.status}: ${errTxt}`);
        }

        const json = await res.json();
        const text = String(json.text ?? "").trim();
        const durationSec = Number(json.duration) || Math.max(1, Math.round(file.size / 16000));

        try {
            await supabase.from("ai_usage_logs").insert({
                provider: "groq",
                model,
                input_tokens: Math.round(durationSec),
                output_tokens: text.length,
                total_tokens: Math.round(durationSec) + text.length,
                cached_tokens: 0,
                function_name: functionName,
                status: "success",
            });
        } catch (logErr) {
            console.warn("Whisper usage log failed:", logErr);
        }

        return json;
    }

    throw lastErr || new Error("Whisper transcription failed.");
}

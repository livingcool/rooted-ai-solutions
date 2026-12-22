import { getSupabaseAdmin } from "@/lib/supabase/server";

export interface GroqRateSpec {
  rpm: number;
  rpd: number;
  tpm: number;
  tpd: number;
  minIntervalMs: number;
}

export const GROQ_RATE_SPECS: Record<string, GroqRateSpec> = {
  "openai/gpt-oss-120b": { rpm: 10, rpd: 100, tpm: 8000, tpd: 200000, minIntervalMs: 6200 },
  "openai/gpt-oss-20b": { rpm: 10, rpd: 100, tpm: 8000, tpd: 200000, minIntervalMs: 6200 },
  "qwen/qwen3.8-27b": { rpm: 10, rpd: 100, tpm: 8000, tpd: 200000, minIntervalMs: 6200 },
  "llama-3.3-70b-versatile": { rpm: 30, rpd: 1000, tpm: 12000, tpd: 100000, minIntervalMs: 2500 },
  "llama-3.1-8b-instant": { rpm: 30, rpd: 14400, tpm: 6000, tpd: 500000, minIntervalMs: 2500 },
};

function sleep(ms: number): Promise<void> {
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

export async function reserveServerGroqSlot(
  modelId: string,
  estimatedTokens: number
): Promise<{ allowed: boolean; blockedReason?: string }> {
  const minIntervalMs = GROQ_RATE_SPECS[modelId]?.minIntervalMs ?? 6200;
  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase.rpc("reserve_model_slot", {
      p_gate_key: `groq:${modelId}`,
      p_interval_ms: minIntervalMs,
      p_estimated_tokens: estimatedTokens,
    });
    if (error) return { allowed: true };

    const row = Array.isArray(data) ? data[0] : data;
    if (!row) return { allowed: true };
    if (row.blocked_reason) {
      return { allowed: false, blockedReason: String(row.blocked_reason) };
    }
    const waitMs = Number(row.wait_ms) || 0;
    if (waitMs > 0) {
      await sleep(waitMs);
    }
    return { allowed: true };
  } catch {
    return { allowed: true };
  }
}

export async function recordServerGroqHeaders(
  modelId: string,
  res: Response,
  retryAfterMs?: number | null
): Promise<void> {
  try {
    const supabase = getSupabaseAdmin();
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
    console.warn(`recordServerGroqHeaders skipped for ${modelId}:`, err);
  }
}

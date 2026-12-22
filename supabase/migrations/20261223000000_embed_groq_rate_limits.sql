-- Embed exact Groq rate-limit telemetry (RPM, RPD, TPM, TPD, ASH, ASD, header reset windows, cached tokens)

ALTER TABLE public.ai_rate_gate
    ADD COLUMN IF NOT EXISTS limit_requests INTEGER,
    ADD COLUMN IF NOT EXISTS remaining_requests INTEGER,
    ADD COLUMN IF NOT EXISTS limit_tokens INTEGER,
    ADD COLUMN IF NOT EXISTS remaining_tokens INTEGER,
    ADD COLUMN IF NOT EXISTS reset_requests_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS reset_tokens_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS last_status INTEGER;

ALTER TABLE public.ai_usage_logs
    ADD COLUMN IF NOT EXISTS cached_tokens INTEGER NOT NULL DEFAULT 0;

-- Atomically reserve a spaced execution slot for a Groq model while respecting live header state
CREATE OR REPLACE FUNCTION public.reserve_model_slot(
    p_gate_key TEXT,
    p_interval_ms INTEGER DEFAULT 6200,
    p_estimated_tokens INTEGER DEFAULT 0
)
RETURNS TABLE(
    wait_ms INTEGER,
    blocked_reason TEXT,
    remaining_requests INTEGER,
    remaining_tokens INTEGER,
    reset_requests_at TIMESTAMPTZ,
    reset_tokens_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_now TIMESTAMPTZ := clock_timestamp();
    v_row public.ai_rate_gate%ROWTYPE;
    v_slot TIMESTAMPTZ;
    v_wait INTEGER;
BEGIN
    INSERT INTO public.ai_rate_gate (gate_key, next_available_at, updated_at)
    VALUES (p_gate_key, v_now, v_now)
    ON CONFLICT (gate_key) DO NOTHING;

    SELECT *
    INTO v_row
    FROM public.ai_rate_gate
    WHERE gate_key = p_gate_key
    FOR UPDATE;

    -- 1. Check daily RPD exhaustion from live Groq headers
    IF v_row.remaining_requests IS NOT NULL
       AND v_row.remaining_requests <= 0
       AND v_row.reset_requests_at IS NOT NULL
       AND v_row.reset_requests_at > v_now THEN
        RETURN QUERY SELECT
            0,
            'rpd_exhausted'::TEXT,
            v_row.remaining_requests,
            v_row.remaining_tokens,
            v_row.reset_requests_at,
            v_row.reset_tokens_at;
        RETURN;
    END IF;

    -- 2. Determine earliest safe timestamp considering RPM interval and live TPM reset
    v_slot := GREATEST(v_now, COALESCE(v_row.next_available_at, v_now));

    IF v_row.remaining_tokens IS NOT NULL
       AND p_estimated_tokens > 0
       AND v_row.remaining_tokens < p_estimated_tokens
       AND v_row.reset_tokens_at IS NOT NULL
       AND v_row.reset_tokens_at > v_now THEN
        v_slot := GREATEST(v_slot, v_row.reset_tokens_at);
    END IF;

    v_wait := GREATEST(0, FLOOR(EXTRACT(EPOCH FROM (v_slot - v_now)) * 1000))::INTEGER;

    -- If wait exceeds 20s, let caller rotate immediately to a healthy fallback model
    IF v_wait > 20000 THEN
        RETURN QUERY SELECT
            v_wait,
            'tpm_or_queue_busy'::TEXT,
            v_row.remaining_requests,
            v_row.remaining_tokens,
            v_row.reset_requests_at,
            v_row.reset_tokens_at;
        RETURN;
    END IF;

    UPDATE public.ai_rate_gate
    SET next_available_at = v_slot + make_interval(secs => GREATEST(p_interval_ms, 500) / 1000.0),
        updated_at = v_now
    WHERE gate_key = p_gate_key;

    RETURN QUERY SELECT
        v_wait,
        NULL::TEXT,
        v_row.remaining_requests,
        v_row.remaining_tokens,
        v_row.reset_requests_at,
        v_row.reset_tokens_at;
END;
$$;

-- Record live Groq x-ratelimit-* headers after each API call
CREATE OR REPLACE FUNCTION public.record_ai_rate_headers(
    p_gate_key TEXT,
    p_limit_requests INTEGER DEFAULT NULL,
    p_remaining_requests INTEGER DEFAULT NULL,
    p_limit_tokens INTEGER DEFAULT NULL,
    p_remaining_tokens INTEGER DEFAULT NULL,
    p_reset_requests_at TIMESTAMPTZ DEFAULT NULL,
    p_reset_tokens_at TIMESTAMPTZ DEFAULT NULL,
    p_last_status INTEGER DEFAULT NULL,
    p_retry_after_ms INTEGER DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_now TIMESTAMPTZ := clock_timestamp();
    v_next TIMESTAMPTZ := v_now;
BEGIN
    IF p_retry_after_ms IS NOT NULL AND p_retry_after_ms > 0 THEN
        v_next := v_now + make_interval(secs => LEAST(p_retry_after_ms, 60000) / 1000.0);
    ELSIF p_reset_tokens_at IS NOT NULL
          AND p_remaining_tokens IS NOT NULL
          AND p_remaining_tokens <= 500
          AND p_reset_tokens_at > v_now THEN
        v_next := p_reset_tokens_at;
    END IF;

    INSERT INTO public.ai_rate_gate (
        gate_key,
        next_available_at,
        limit_requests,
        remaining_requests,
        limit_tokens,
        remaining_tokens,
        reset_requests_at,
        reset_tokens_at,
        last_status,
        updated_at
    )
    VALUES (
        p_gate_key,
        v_next,
        p_limit_requests,
        p_remaining_requests,
        p_limit_tokens,
        p_remaining_tokens,
        p_reset_requests_at,
        p_reset_tokens_at,
        p_last_status,
        v_now
    )
    ON CONFLICT (gate_key) DO UPDATE SET
        next_available_at = GREATEST(public.ai_rate_gate.next_available_at, EXCLUDED.next_available_at),
        limit_requests = COALESCE(EXCLUDED.limit_requests, public.ai_rate_gate.limit_requests),
        remaining_requests = COALESCE(EXCLUDED.remaining_requests, public.ai_rate_gate.remaining_requests),
        limit_tokens = COALESCE(EXCLUDED.limit_tokens, public.ai_rate_gate.limit_tokens),
        remaining_tokens = COALESCE(EXCLUDED.remaining_tokens, public.ai_rate_gate.remaining_tokens),
        reset_requests_at = COALESCE(EXCLUDED.reset_requests_at, public.ai_rate_gate.reset_requests_at),
        reset_tokens_at = COALESCE(EXCLUDED.reset_tokens_at, public.ai_rate_gate.reset_tokens_at),
        last_status = COALESCE(EXCLUDED.last_status, public.ai_rate_gate.last_status),
        updated_at = v_now;
END;
$$;

-- Live daily & header-synced quota overview for Admin Intelligence dashboard
CREATE OR REPLACE FUNCTION public.get_groq_quota_status()
RETURNS TABLE(
    model_id TEXT,
    requests_today BIGINT,
    rpd_limit INTEGER,
    tokens_or_audio_today BIGINT,
    tpd_or_asd_limit INTEGER,
    cached_tokens_today BIGINT,
    live_remaining_requests INTEGER,
    live_limit_requests INTEGER,
    live_remaining_tokens INTEGER,
    live_limit_tokens INTEGER,
    reset_requests_at TIMESTAMPTZ,
    reset_tokens_at TIMESTAMPTZ,
    last_status INTEGER
)
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
    v_today DATE := CURRENT_DATE;
BEGIN
    RETURN QUERY
    WITH models AS (
        SELECT 'openai/gpt-oss-120b'::TEXT AS m_id, 100 AS d_rpd, 200000 AS d_tpd
        UNION ALL SELECT 'openai/gpt-oss-20b'::TEXT, 100, 200000
        UNION ALL SELECT 'qwen/qwen3.8-27b'::TEXT, 100, 200000
        UNION ALL SELECT 'whisper-large-v3-turbo'::TEXT, 100, 7200
    ),
    usage_agg AS (
        SELECT
            l.model AS m_id,
            COUNT(*)::BIGINT AS req_cnt,
            COALESCE(
                SUM(CASE WHEN l.model LIKE 'whisper%' THEN l.input_tokens ELSE l.total_tokens END),
                0
            )::BIGINT AS vol_cnt,
            COALESCE(SUM(l.cached_tokens), 0)::BIGINT AS cache_cnt
        FROM public.ai_usage_logs l
        WHERE DATE(l.created_at) = v_today
          AND l.status = 'success'
        GROUP BY l.model
    )
    SELECT
        models.m_id,
        COALESCE(u.req_cnt, 0)::BIGINT,
        models.d_rpd,
        COALESCE(u.vol_cnt, 0)::BIGINT,
        models.d_tpd,
        COALESCE(u.cache_cnt, 0)::BIGINT,
        g.remaining_requests,
        g.limit_requests,
        g.remaining_tokens,
        g.limit_tokens,
        g.reset_requests_at,
        g.reset_tokens_at,
        g.last_status
    FROM models
    LEFT JOIN usage_agg u ON u.m_id = models.m_id
    LEFT JOIN public.ai_rate_gate g ON g.gate_key = ('groq:' || models.m_id);
END;
$$;

-- Distributed stateless rate-limiting gate for background AI calls (e.g., Groq Whisper & LLM)
-- Ensures parallel voice assessments are paced with an appropriate interval.

CREATE TABLE IF NOT EXISTS public.ai_rate_gate (
    gate_key TEXT PRIMARY KEY,
    next_available_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Enable RLS per ERR-003/ERR-004 security invariant (service_role / SECURITY DEFINER RPC only)
ALTER TABLE public.ai_rate_gate ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins can view ai_rate_gate" ON public.ai_rate_gate;
CREATE POLICY "Admins can view ai_rate_gate"
    ON public.ai_rate_gate FOR SELECT
    USING (public.has_role(auth.uid(), 'admin'));

CREATE OR REPLACE FUNCTION public.reserve_ai_slot(
    p_gate_key TEXT,
    p_interval_ms INTEGER DEFAULT 3500
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_now TIMESTAMPTZ := clock_timestamp();
    v_last TIMESTAMPTZ;
    v_slot TIMESTAMPTZ;
    v_wait_ms INTEGER;
BEGIN
    INSERT INTO public.ai_rate_gate (gate_key, next_available_at, updated_at)
    VALUES (p_gate_key, v_now, v_now)
    ON CONFLICT (gate_key) DO NOTHING;

    SELECT next_available_at
    INTO v_last
    FROM public.ai_rate_gate
    WHERE gate_key = p_gate_key
    FOR UPDATE;

    IF v_last IS NULL OR v_last <= v_now THEN
        v_slot := v_now;
    ELSE
        v_slot := v_last;
    END IF;

    -- Advance next_available_at by p_interval_ms after v_slot so concurrent callers are spaced evenly.
    UPDATE public.ai_rate_gate
    SET next_available_at = v_slot + make_interval(secs => GREATEST(p_interval_ms, 500) / 1000.0),
        updated_at = v_now
    WHERE gate_key = p_gate_key;

    v_wait_ms := GREATEST(0, FLOOR(EXTRACT(EPOCH FROM (v_slot - v_now)) * 1000))::INTEGER;
    RETURN v_wait_ms;
END;
$$;

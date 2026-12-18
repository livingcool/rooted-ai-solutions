-- Update AI cost analysis view and daily limit checks for current Groq models
-- Preserves WITH (security_invoker = true) per ERR-004 security constraint

CREATE OR REPLACE VIEW public.ai_cost_analysis WITH (security_invoker = true) AS
SELECT 
    DATE(created_at) AS usage_date,
    provider,
    model,
    function_name,
    COUNT(*) AS api_calls,
    SUM(input_tokens) AS input_tokens,
    SUM(output_tokens) AS output_tokens,
    SUM(total_tokens) AS total_tokens,
    CASE 
        WHEN provider = 'groq' AND model = 'openai/gpt-oss-20b' THEN
            (SUM(input_tokens) * 0.17 / 1000000.0) + (SUM(output_tokens) * 0.36 / 1000000.0)
        WHEN provider = 'groq' AND model = 'openai/gpt-oss-120b' THEN
            (SUM(input_tokens) * 0.33 / 1000000.0) + (SUM(output_tokens) * 0.71 / 1000000.0)
        WHEN provider = 'groq' AND model = 'qwen/qwen3.8-27b' THEN
            (SUM(input_tokens) * 0.80 / 1000000.0) + (SUM(output_tokens) * 4.00 / 1000000.0)
        WHEN provider = 'groq' AND model = 'whisper-large-v3-turbo' THEN
            SUM(input_tokens) * 0.00001111
        WHEN provider = 'groq' AND model LIKE 'whisper%' THEN
            SUM(input_tokens) * 0.00003083
        WHEN provider = 'groq' THEN
            (SUM(input_tokens) * 0.17 / 1000000.0) + (SUM(output_tokens) * 0.36 / 1000000.0)
        ELSE 0
    END AS estimated_cost_usd
FROM public.ai_usage_logs
GROUP BY DATE(created_at), provider, model, function_name;

CREATE OR REPLACE FUNCTION public.check_daily_limits()
RETURNS TABLE(model TEXT, usage BIGINT, limit_value BIGINT, percentage NUMERIC) AS $$
DECLARE
    today DATE := CURRENT_DATE;
BEGIN
    -- GPT-OSS 20B (200K tokens/day free-tier cap)
    RETURN QUERY
    SELECT 
        'openai/gpt-oss-20b'::TEXT,
        COALESCE(SUM(total_tokens), 0)::BIGINT,
        200000::BIGINT,
        ROUND((COALESCE(SUM(total_tokens), 0) / 200000.0 * 100)::numeric, 2)
    FROM public.ai_usage_logs
    WHERE DATE(created_at) = today
      AND ai_usage_logs.model = 'openai/gpt-oss-20b';

    -- GPT-OSS 120B (200K tokens/day free-tier cap)
    RETURN QUERY
    SELECT 
        'openai/gpt-oss-120b'::TEXT,
        COALESCE(SUM(total_tokens), 0)::BIGINT,
        200000::BIGINT,
        ROUND((COALESCE(SUM(total_tokens), 0) / 200000.0 * 100)::numeric, 2)
    FROM public.ai_usage_logs
    WHERE DATE(created_at) = today
      AND ai_usage_logs.model = 'openai/gpt-oss-120b';

    -- Qwen 3.8 27B (200K tokens/day free-tier cap)
    RETURN QUERY
    SELECT 
        'qwen/qwen3.8-27b'::TEXT,
        COALESCE(SUM(total_tokens), 0)::BIGINT,
        200000::BIGINT,
        ROUND((COALESCE(SUM(total_tokens), 0) / 200000.0 * 100)::numeric, 2)
    FROM public.ai_usage_logs
    WHERE DATE(created_at) = today
      AND ai_usage_logs.model = 'qwen/qwen3.8-27b';

    -- Whisper Large V3 Turbo (7,200 audio seconds/day free-tier cap)
    RETURN QUERY
    SELECT 
        'whisper-large-v3-turbo'::TEXT,
        COALESCE(SUM(input_tokens), 0)::BIGINT,
        7200::BIGINT,
        ROUND((COALESCE(SUM(input_tokens), 0) / 7200.0 * 100)::numeric, 2)
    FROM public.ai_usage_logs
    WHERE DATE(created_at) = today
      AND ai_usage_logs.model LIKE 'whisper%';
END;
$$ LANGUAGE plpgsql;

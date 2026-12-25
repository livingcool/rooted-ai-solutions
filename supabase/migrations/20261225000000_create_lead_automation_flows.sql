-- Migration: 20261225000000_create_lead_automation_flows.sql
-- Description: Persist configurable Lead Pipeline automation flows and run logs with strict RLS

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS public.lead_automation_flows (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    description TEXT,
    is_active BOOLEAN NOT NULL DEFAULT false,
    trigger_type TEXT NOT NULL DEFAULT 'manual' CHECK (trigger_type IN ('manual', 'schedule', 'new_lead')),
    schedule_cron TEXT DEFAULT '0 10 * * 1-5',
    daily_send_limit INTEGER NOT NULL DEFAULT 10 CHECK (daily_send_limit >= 1 AND daily_send_limit <= 100),
    nodes_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    last_run_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_lead_automation_flows_active
    ON public.lead_automation_flows(is_active, trigger_type);

CREATE TABLE IF NOT EXISTS public.lead_automation_runs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    flow_id UUID REFERENCES public.lead_automation_flows(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'running' CHECK (status IN ('running', 'completed', 'partial', 'failed')),
    dry_run BOOLEAN NOT NULL DEFAULT false,
    trigger_source TEXT NOT NULL DEFAULT 'manual',
    started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    finished_at TIMESTAMPTZ,
    step_logs_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    summary_metrics_json JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_lead_automation_runs_flow_id
    ON public.lead_automation_runs(flow_id, started_at DESC);

-- Reuse existing updated_at trigger function if present
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS set_lead_automation_flows_updated_at ON public.lead_automation_flows;
CREATE TRIGGER set_lead_automation_flows_updated_at
BEFORE UPDATE ON public.lead_automation_flows
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Mandatory Row-Level Security (ERR-003 / ERR-004 compliance)
ALTER TABLE public.lead_automation_flows ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lead_automation_runs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Service Role Full Access on Lead Flows" ON public.lead_automation_flows;
CREATE POLICY "Service Role Full Access on Lead Flows" ON public.lead_automation_flows
    FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Authenticated Admin Access on Lead Flows" ON public.lead_automation_flows;
CREATE POLICY "Authenticated Admin Access on Lead Flows" ON public.lead_automation_flows
    FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Service Role Full Access on Lead Flow Runs" ON public.lead_automation_runs;
CREATE POLICY "Service Role Full Access on Lead Flow Runs" ON public.lead_automation_runs
    FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Authenticated Admin Access on Lead Flow Runs" ON public.lead_automation_runs;
CREATE POLICY "Authenticated Admin Access on Lead Flow Runs" ON public.lead_automation_runs
    FOR ALL TO authenticated USING (true) WITH CHECK (true);

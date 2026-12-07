-- Migration: 20261207000000_create_xat_dm_tables.sql
-- Description: Non-destructive schema for XAT Decision Making (2018-2024) practice module

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. dm_caselets
CREATE TABLE IF NOT EXISTS public.dm_caselets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    caselet_id TEXT UNIQUE NOT NULL,
    year INTEGER NOT NULL CHECK (year BETWEEN 2018 AND 2024),
    context_of_the_situation TEXT NOT NULL,
    structured_data JSONB NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_dm_caselets_year ON public.dm_caselets(year);

-- 2. dm_questions
CREATE TABLE IF NOT EXISTS public.dm_questions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    caselet_id TEXT NOT NULL REFERENCES public.dm_caselets(caselet_id) ON DELETE CASCADE,
    question_number INTEGER NOT NULL,
    question_type TEXT NOT NULL,
    question TEXT NOT NULL,
    statements JSONB NOT NULL DEFAULT '[]'::jsonb,
    options JSONB NOT NULL,
    given_answer CHAR(1) NOT NULL CHECK (given_answer IN ('A', 'B', 'C', 'D', 'E')),
    answer_source TEXT NOT NULL CHECK (answer_source IN ('official_key', 'model_derived')),
    valid_reason TEXT NOT NULL,
    data_quality_notes TEXT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (caselet_id, question_number)
);

CREATE INDEX IF NOT EXISTS idx_dm_questions_caselet_id ON public.dm_questions(caselet_id);
CREATE INDEX IF NOT EXISTS idx_dm_questions_question_type ON public.dm_questions(question_type);

-- 3. dm_user_attempts
CREATE TABLE IF NOT EXISTS public.dm_user_attempts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL,
    guest_id TEXT NULL,
    caselet_id TEXT NOT NULL REFERENCES public.dm_caselets(caselet_id) ON DELETE CASCADE,
    question_id UUID NOT NULL REFERENCES public.dm_questions(id) ON DELETE CASCADE,
    selected_option CHAR(1) NOT NULL CHECK (selected_option IN ('A', 'B', 'C', 'D', 'E')),
    is_correct BOOLEAN NOT NULL,
    time_spent_seconds INTEGER NOT NULL DEFAULT 0 CHECK (time_spent_seconds >= 0),
    attempted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_dm_user_attempts_user_id ON public.dm_user_attempts(user_id);
CREATE INDEX IF NOT EXISTS idx_dm_user_attempts_guest_id ON public.dm_user_attempts(guest_id);
CREATE INDEX IF NOT EXISTS idx_dm_user_attempts_caselet_id ON public.dm_user_attempts(caselet_id);
CREATE INDEX IF NOT EXISTS idx_dm_user_attempts_question_id ON public.dm_user_attempts(question_id);
CREATE INDEX IF NOT EXISTS idx_dm_user_attempts_attempted_at ON public.dm_user_attempts(attempted_at DESC);

-- Enable Row Level Security (Required by ERR-003 / ERR-004)
ALTER TABLE public.dm_caselets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dm_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dm_user_attempts ENABLE ROW LEVEL SECURITY;

-- Service Role Full Access (used by Next.js API routes & seed script)
DROP POLICY IF EXISTS "Service Role Full Access on dm_caselets" ON public.dm_caselets;
CREATE POLICY "Service Role Full Access on dm_caselets"
    ON public.dm_caselets FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Service Role Full Access on dm_questions" ON public.dm_questions;
CREATE POLICY "Service Role Full Access on dm_questions"
    ON public.dm_questions FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Service Role Full Access on dm_user_attempts" ON public.dm_user_attempts;
CREATE POLICY "Service Role Full Access on dm_user_attempts"
    ON public.dm_user_attempts FOR ALL TO service_role USING (true) WITH CHECK (true);

-- Public Read on dm_caselets (safe non-spoiler metadata & passages)
DROP POLICY IF EXISTS "Public Read on dm_caselets" ON public.dm_caselets;
CREATE POLICY "Public Read on dm_caselets"
    ON public.dm_caselets FOR SELECT TO anon, authenticated USING (true);

-- Authenticated users can read their own attempts directly if needed
DROP POLICY IF EXISTS "Users Read Own dm_user_attempts" ON public.dm_user_attempts;
CREATE POLICY "Users Read Own dm_user_attempts"
    ON public.dm_user_attempts FOR SELECT TO authenticated USING (auth.uid() = user_id);

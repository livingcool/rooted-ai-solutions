-- Migration: 20261207010000_add_dm_content_tag_and_2026_year.sql
-- Description: Allow 2026 corporate DM caselets and add content_label highlighting column

-- 1. Relax year check constraint on dm_caselets to allow 2018-2030 (including 2026)
ALTER TABLE public.dm_caselets
    DROP CONSTRAINT IF EXISTS dm_caselets_year_check;

ALTER TABLE public.dm_caselets
    ADD CONSTRAINT dm_caselets_year_check CHECK (year BETWEEN 2018 AND 2030);

-- 2. Add content_label column to dm_caselets and dm_questions for highlighting curated batches (e.g. 'content')
ALTER TABLE public.dm_caselets
    ADD COLUMN IF NOT EXISTS content_label TEXT NULL;

ALTER TABLE public.dm_questions
    ADD COLUMN IF NOT EXISTS content_label TEXT NULL;

CREATE INDEX IF NOT EXISTS idx_dm_caselets_content_label ON public.dm_caselets(content_label);
CREATE INDEX IF NOT EXISTS idx_dm_questions_content_label ON public.dm_questions(content_label);

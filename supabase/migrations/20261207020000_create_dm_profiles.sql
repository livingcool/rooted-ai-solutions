-- Migration: 20261207020000_create_dm_profiles.sql
-- Description: Dedicated per-user profiles table for isolated Decision Making progress, XP, and streaks

CREATE TABLE IF NOT EXISTS public.dm_profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    full_name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    xp INTEGER NOT NULL DEFAULT 0 CHECK (xp >= 0),
    streak_days INTEGER NOT NULL DEFAULT 0 CHECK (streak_days >= 0),
    last_practiced_date DATE NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_dm_profiles_email ON public.dm_profiles(email);

-- Reuse standard updated_at trigger function
DROP TRIGGER IF EXISTS set_dm_profiles_updated_at ON public.dm_profiles;
CREATE TRIGGER set_dm_profiles_updated_at
    BEFORE UPDATE ON public.dm_profiles
    FOR EACH ROW
    EXECUTE FUNCTION public.update_updated_at_column();

-- Enable Row Level Security (ERR-003 / ERR-004)
ALTER TABLE public.dm_profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Service Role Full Access on dm_profiles" ON public.dm_profiles;
CREATE POLICY "Service Role Full Access on dm_profiles"
    ON public.dm_profiles FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Users Read Own dm_profiles" ON public.dm_profiles;
CREATE POLICY "Users Read Own dm_profiles"
    ON public.dm_profiles FOR SELECT TO authenticated USING (auth.uid() = id);

DROP POLICY IF EXISTS "Users Insert Own dm_profiles" ON public.dm_profiles;
CREATE POLICY "Users Insert Own dm_profiles"
    ON public.dm_profiles FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "Users Update Own dm_profiles" ON public.dm_profiles;
CREATE POLICY "Users Update Own dm_profiles"
    ON public.dm_profiles FOR UPDATE TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

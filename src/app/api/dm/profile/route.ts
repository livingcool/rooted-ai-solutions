import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin, resolveOptionalUserId } from "@/lib/supabase/server";
import type { DmProfile } from "@/types/decision-making";

export const dynamic = "force-dynamic";

interface DbProfileRow {
  id: string;
  full_name: string;
  email: string;
  xp: number;
  streak_days: number;
  last_practiced_date: string | null;
  created_at: string;
}

function mapProfile(row: DbProfileRow): DmProfile {
  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    xp: row.xp,
    streakDays: row.streak_days,
    lastPracticedDate: row.last_practiced_date,
    createdAt: row.created_at,
  };
}

export async function GET(request: Request) {
  try {
    const userId = await resolveOptionalUserId(request);
    if (!userId) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const supabase = getSupabaseAdmin();
    const { data: existing, error } = await supabase
      .from("dm_profiles")
      .select("id, full_name, email, xp, streak_days, last_practiced_date, created_at")
      .eq("id", userId)
      .maybeSingle();

    if (error) {
      throw new Error(`Failed to fetch profile: ${error.message}`);
    }

    if (existing) {
      return NextResponse.json({ profile: mapProfile(existing as DbProfileRow) });
    }

    // Backfill profile if the user existed in Supabase Auth prior to dm_profiles creation
    const { data: authData, error: authErr } = await supabase.auth.admin.getUserById(userId);
    if (authErr || !authData.user) {
      return NextResponse.json({ error: "User account not found" }, { status: 404 });
    }

    const authUser = authData.user;
    const meta = (authUser.user_metadata ?? {}) as Record<string, unknown>;
    const inferredName =
      typeof meta.full_name === "string" && meta.full_name.trim().length > 0
        ? meta.full_name.trim()
        : (authUser.email ?? "Decision Maker").split("@")[0];

    const { data: inserted, error: insertErr } = await supabase
      .from("dm_profiles")
      .upsert(
        {
          id: userId,
          full_name: inferredName,
          email: (authUser.email ?? `${userId}@local.user`).toLowerCase(),
        },
        { onConflict: "id" }
      )
      .select("id, full_name, email, xp, streak_days, last_practiced_date, created_at")
      .single();

    if (insertErr) {
      throw new Error(`Failed to initialize user profile: ${insertErr.message}`);
    }

    return NextResponse.json({ profile: mapProfile(inserted as DbProfileRow) });
  } catch (err) {
    console.error("GET /api/dm/profile error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Internal server error" },
      { status: 500 }
    );
  }
}

const UpdateProfileSchema = z.object({
  fullName: z.string().trim().min(2, "Full name must be at least 2 characters").max(100),
});

export async function PATCH(request: Request) {
  try {
    const userId = await resolveOptionalUserId(request);
    if (!userId) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const rawBody: unknown = await request.json();
    const parsed = UpdateProfileSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid name" },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("dm_profiles")
      .update({ full_name: parsed.data.fullName })
      .eq("id", userId)
      .select("id, full_name, email, xp, streak_days, last_practiced_date, created_at")
      .single();

    if (error) {
      throw new Error(`Failed to update profile: ${error.message}`);
    }

    return NextResponse.json({ profile: mapProfile(data as DbProfileRow) });
  } catch (err) {
    console.error("PATCH /api/dm/profile error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Internal server error" },
      { status: 500 }
    );
  }
}

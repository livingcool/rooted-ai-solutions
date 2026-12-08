import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin, resolveOptionalUserId } from "@/lib/supabase/server";
import {
  fetchOrBackfillDmProfile,
  mapDbProfile,
  type DbProfileRow,
} from "@/lib/dm/server-queries";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const userId = await resolveOptionalUserId(request);
    if (!userId) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const profile = await fetchOrBackfillDmProfile(userId);
    if (!profile) {
      return NextResponse.json({ error: "User account not found" }, { status: 404 });
    }

    return NextResponse.json({ profile });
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

    return NextResponse.json({ profile: mapDbProfile(data as DbProfileRow) });
  } catch (err) {
    console.error("PATCH /api/dm/profile error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Internal server error" },
      { status: 500 }
    );
  }
}

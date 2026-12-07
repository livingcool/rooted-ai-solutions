import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const SignupSchema = z.object({
  fullName: z.string().trim().min(2, "Full name must be at least 2 characters").max(100),
  email: z.string().trim().email("Please enter a valid email address").max(200),
  password: z.string().min(6, "Password must be at least 6 characters").max(128),
});

export async function POST(request: Request) {
  try {
    const rawBody: unknown = await request.json();
    const parsed = SignupSchema.safeParse(rawBody);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message || "Invalid signup details",
          details: parsed.error.flatten(),
        },
        { status: 400 }
      );
    }

    const fullName = parsed.data.fullName;
    const email = parsed.data.email.toLowerCase();
    const password = parsed.data.password;

    const supabase = getSupabaseAdmin();

    // Create verified Supabase Auth user so login works immediately without email-confirmation friction
    const { data: created, error: createErr } =
      await supabase.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { full_name: fullName },
      });

    if (createErr) {
      const msg = createErr.message || "Unable to create user";
      const lower = msg.toLowerCase();
      if (lower.includes("not allowed")) {
        return NextResponse.json(
          {
            error:
              "Server configuration error ('User not allowed'): SUPABASE_SERVICE_ROLE_KEY in your hosting environment variables is missing admin permissions or set to an anon key. Update SUPABASE_SERVICE_ROLE_KEY to your sb_secret_... key and redeploy.",
          },
          { status: 500 }
        );
      }
      const isDuplicate =
        lower.includes("already") ||
        lower.includes("registered") ||
        lower.includes("exists");
      return NextResponse.json(
        {
          error: isDuplicate
            ? "An account with this email already exists. Please log in instead."
            : msg,
        },
        { status: isDuplicate ? 409 : 400 }
      );
    }

    const user = created.user;
    if (!user) {
      throw new Error("Auth user creation returned no user record.");
    }

    // Create dedicated dm_profiles row for isolated progress & XP
    const { data: profile, error: profileErr } = await supabase
      .from("dm_profiles")
      .upsert(
        {
          id: user.id,
          full_name: fullName,
          email,
        },
        { onConflict: "id" }
      )
      .select("id, full_name, email, xp, streak_days, last_practiced_date, created_at")
      .single();

    if (profileErr) {
      throw new Error(`Created auth user but failed to create profile: ${profileErr.message}`);
    }

    return NextResponse.json(
      {
        profile: {
          id: profile.id,
          fullName: profile.full_name,
          email: profile.email,
          xp: profile.xp,
          streakDays: profile.streak_days,
          lastPracticedDate: profile.last_practiced_date,
          createdAt: profile.created_at,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/dm/auth/signup error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Internal server error" },
      { status: 500 }
    );
  }
}

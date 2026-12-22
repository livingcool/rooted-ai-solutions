import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  ADMIN_COOKIE_NAME,
  signAdminSessionCookie,
  verifyAdminSessionCookie,
} from "@/lib/leads/auth";
import { getSupabaseAdmin } from "@/lib/leads/pipeline";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

const AuthRequestSchema = z.object({
  email: z.string().email().optional(),
  password: z.string().min(1).optional(),
  supabaseAccessToken: z.string().min(1).optional(),
});

export async function GET(request: NextRequest) {
  const cookieVal = request.cookies.get(ADMIN_COOKIE_NAME)?.value;
  return NextResponse.json({
    authenticated: verifyAdminSessionCookie(cookieVal),
  });
}

export async function POST(request: NextRequest) {
  try {
    const rawBody: unknown = await request.json();
    const parsed = AuthRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid request payload" },
        { status: 400 }
      );
    }

    const { email, password, supabaseAccessToken } = parsed.data;
    let verifiedEmail: string | null = null;

    if (supabaseAccessToken) {
      const supabase = getSupabaseAdmin();
      const { data, error } = await supabase.auth.getUser(supabaseAccessToken);
      if (!error && data.user?.email) {
        verifiedEmail = data.user.email;
      }
    } else if (
      email &&
      [
        (process.env.ADMIN_EMAIL || "info@rootedai.co.in").toLowerCase().trim(),
        "info@rootedai.co.in",
        "rootedaiofficial@gmail.com",
      ].includes(email.toLowerCase().trim()) &&
      password === (process.env.ADMIN_PASSWORD || "Rooted@2025")
    ) {
      verifiedEmail = email.toLowerCase().trim();
    }

    if (!verifiedEmail) {
      return NextResponse.json(
        { error: "Invalid credentials" },
        { status: 401 }
      );
    }

    const cookieVal = signAdminSessionCookie(verifiedEmail, 48);
    const res = NextResponse.json({ authenticated: true, email: verifiedEmail });
    res.cookies.set(ADMIN_COOKIE_NAME, cookieVal, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 48 * 60 * 60,
    });
    return res;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Auth error";
    console.error("Lead auth error:", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE() {
  const res = NextResponse.json({ authenticated: false });
  res.cookies.delete(ADMIN_COOKIE_NAME);
  return res;
}

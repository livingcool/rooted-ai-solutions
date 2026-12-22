import crypto from "node:crypto";
import { NextRequest } from "next/server";
import { getSupabaseAdmin, verifyLeadActionToken } from "@/lib/leads/pipeline";

export const ADMIN_COOKIE_NAME = "rooted_lead_admin";

function getCookieSecret(): string {
  const raw =
    process.env.LEAD_ACTION_SECRET ||
    `${
      process.env.SMTP_PASS ||
      process.env.TITAN_PASSWORD ||
      process.env.GMAIL_APP_PASSWORD ||
      "rootedai"
    }::${process.env.SUPABASE_SERVICE_ROLE_KEY || "admin"}`;
  return crypto.createHash("sha256").update(`cookie::${raw}`).digest("hex");
}

export function signAdminSessionCookie(email: string, ttlHours = 24): string {
  const payload = {
    email,
    exp: Date.now() + ttlHours * 60 * 60 * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  );
  const sig = crypto
    .createHmac("sha256", getCookieSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifyAdminSessionCookie(token?: string | null): boolean {
  if (!token) return false;
  try {
    const [encoded, sig] = token.split(".");
    if (!encoded || !sig) return false;
    const expected = crypto
      .createHmac("sha256", getCookieSecret())
      .update(encoded)
      .digest("base64url");
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expected);
    if (
      sigBuf.length !== expBuf.length ||
      !crypto.timingSafeEqual(sigBuf, expBuf)
    ) {
      return false;
    }
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as { exp?: number };
    return typeof parsed.exp === "number" && parsed.exp > Date.now();
  } catch (err) {
    console.error("Admin cookie verification error:", err);
    return false;
  }
}

export async function authorizeLeadRequest(
  request: NextRequest,
  targetLeadId?: string
): Promise<{ authorized: boolean; via: string }> {
  // 1. Check signed email action token (from "Correct & Approve" inbox link)
  const headerToken =
    request.headers.get("x-lead-token") ||
    request.nextUrl.searchParams.get("token");
  if (headerToken) {
    const verified = verifyLeadActionToken(headerToken);
    if (verified && (!targetLeadId || verified.leadId === targetLeadId)) {
      return { authorized: true, via: "email_token" };
    }
  }

  // 2. Check signed HttpOnly admin session cookie
  const cookieToken = request.cookies.get(ADMIN_COOKIE_NAME)?.value;
  if (verifyAdminSessionCookie(cookieToken)) {
    return { authorized: true, via: "admin_cookie" };
  }

  // 3. Check Supabase Auth Bearer JWT
  const authHeader = request.headers.get("authorization");
  if (authHeader?.startsWith("Bearer ")) {
    const jwt = authHeader.slice(7).trim();
    if (jwt) {
      try {
        const supabase = getSupabaseAdmin();
        const { data, error } = await supabase.auth.getUser(jwt);
        if (!error && data.user) {
          return { authorized: true, via: "supabase_jwt" };
        }
      } catch (err) {
        console.error("Supabase JWT auth check failed:", err);
      }
    }
  }

  return { authorized: false, via: "none" };
}

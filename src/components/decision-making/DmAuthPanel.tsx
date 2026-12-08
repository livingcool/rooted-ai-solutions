"use client";

import { useState, type FormEvent } from "react";
import {
  Award,
  Check,
  Compass,
  Edit3,
  Eye,
  EyeOff,
  Flame,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  Mail,
  ShieldCheck,
  User,
  UserPlus,
  X,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import {
  clearCachedDmSessionProfile,
  setCachedDmSessionProfile,
} from "@/lib/dm/client-storage";
import type { DmProfile } from "@/types/decision-making";

interface DmAuthPanelProps {
  onAuthenticated: (profile: DmProfile) => void;
  title?: string;
  subtitle?: string;
}

export function DmAuthPanel({
  onAuthenticated,
  title = "Executive Decision Making Lab",
  subtitle = "Sign up or log in to save your unique progress, analytics, highlights, and XP separately from other learners.",
}: DmAuthPanelProps) {
  const [mode, setMode] = useState<"signup" | "login">("signup");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchProfileWithToken = async (
    accessToken: string
  ): Promise<DmProfile> => {
    const res = await fetch("/api/dm/profile", {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
    });
    const body = (await res.json().catch(() => ({}))) as {
      profile?: DmProfile;
      error?: string;
    };
    if (!res.ok || !body.profile) {
      throw new Error(body.error || "Could not load your profile.");
    }
    return body.profile;
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMsg(null);

    const normalizedEmail = email.trim().toLowerCase();
    const trimmedName = fullName.trim();

    if (mode === "signup" && trimmedName.length < 2) {
      setErrorMsg("Please enter your full name (at least 2 characters).");
      return;
    }
    if (!normalizedEmail) {
      setErrorMsg("Please enter a valid email address.");
      return;
    }
    if (password.length < 6) {
      setErrorMsg("Password must be at least 6 characters.");
      return;
    }

    setSubmitting(true);
    try {
      if (mode === "signup") {
        const signupRes = await fetch("/api/dm/auth/signup", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fullName: trimmedName,
            email: normalizedEmail,
            password,
          }),
        });

        const signupBody = (await signupRes.json().catch(() => ({}))) as {
          profile?: DmProfile;
          error?: string;
        };

        if (!signupRes.ok) {
          throw new Error(signupBody.error || "Unable to create profile.");
        }
      }

      const { data: signInData, error: signInError } =
        await supabase.auth.signInWithPassword({
          email: normalizedEmail,
          password,
        });

      if (signInError || !signInData.session) {
        throw new Error(
          signInError?.message || "Invalid email or password. Please try again."
        );
      }

      const profile = await fetchProfileWithToken(
        signInData.session.access_token
      );
      setCachedDmSessionProfile(profile);
      onAuthenticated(profile);
    } catch (err) {
      console.error("DM authentication error:", err);
      setErrorMsg(
        err instanceof Error ? err.message : "Authentication failed."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F9EFE9] px-4 py-10 sm:py-16">
      <div className="mx-auto max-w-lg">
        <div className="rounded-2xl border-[3px] border-[#240747] bg-white shadow-[8px_8px_0_#240747] overflow-hidden">
          {/* Header */}
          <div className="bg-[#240747] px-6 py-6 text-[#F9EFE9] border-b-[3px] border-[#240747]">
            <div className="inline-flex items-center gap-2 rounded-lg border-2 border-[#F6851B] bg-[#F6851B] px-3 py-1 font-mono text-[11px] font-black uppercase tracking-widest text-[#240747] mb-3">
              <Compass size={13} /> Learner Profile Required
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-black tracking-tight leading-tight !text-[#F9EFE9]">
              {title}
            </h1>
            <p className="mt-2 font-sans text-xs sm:text-sm !text-[#F5E6C8]/90 leading-relaxed">
              {subtitle}
            </p>
          </div>

          {/* Mode Tabs */}
          <div className="grid grid-cols-2 border-b-[3px] border-[#240747] bg-[#F5E6C8]">
            <button
              type="button"
              onClick={() => {
                setMode("signup");
                setErrorMsg(null);
              }}
              className={`flex items-center justify-center gap-2 py-3.5 font-display text-sm font-extrabold uppercase tracking-wider transition-colors ${
                mode === "signup"
                  ? "bg-[#F6851B] text-[#240747]"
                  : "text-[#240747]/70 hover:bg-[#F0DCC8]"
              }`}
            >
              <UserPlus size={16} /> Sign Up
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("login");
                setErrorMsg(null);
              }}
              className={`flex items-center justify-center gap-2 py-3.5 font-display text-sm font-extrabold uppercase tracking-wider border-l-[3px] border-[#240747] transition-colors ${
                mode === "login"
                  ? "bg-[#F6851B] text-[#240747]"
                  : "text-[#240747]/70 hover:bg-[#F0DCC8]"
              }`}
            >
              <LogIn size={16} /> Log In
            </button>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            {errorMsg && (
              <div
                role="alert"
                className="rounded-xl border-2 border-rose-700 bg-rose-50 px-4 py-3 font-mono text-xs font-bold text-rose-900 space-y-2"
              >
                <div>{errorMsg}</div>
                {mode === "signup" &&
                  errorMsg.toLowerCase().includes("already exists") && (
                    <button
                      type="button"
                      onClick={() => {
                        setMode("login");
                        setErrorMsg(null);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border-2 border-[#240747] bg-[#F6851B] px-3 py-1 font-display text-[11px] font-black uppercase text-[#240747] hover:bg-[#240747] hover:text-[#F6851B] transition-colors"
                    >
                      <LogIn size={12} /> Switch to Log In
                    </button>
                  )}
              </div>
            )}

            {mode === "signup" && (
              <div className="space-y-1.5">
                <label
                  htmlFor="dm-fullname"
                  className="block font-mono text-xs font-black uppercase tracking-wider text-[#240747]"
                >
                  Full Name
                </label>
                <div className="relative">
                  <User
                    size={16}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#240747]/50"
                  />
                  <input
                    id="dm-fullname"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Aarav Sharma"
                    autoComplete="name"
                    className="w-full rounded-xl border-[2.5px] border-[#240747] bg-[#F9EFE9] pl-10 pr-4 py-2.5 font-sans text-sm font-semibold text-[#240747] placeholder:text-[#240747]/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#F6851B]"
                  />
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <label
                htmlFor="dm-email"
                className="block font-mono text-xs font-black uppercase tracking-wider text-[#240747]"
              >
                Email Address
              </label>
              <div className="relative">
                <Mail
                  size={16}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#240747]/50"
                />
                <input
                  id="dm-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                  className="w-full rounded-xl border-[2.5px] border-[#240747] bg-[#F9EFE9] pl-10 pr-4 py-2.5 font-sans text-sm font-semibold text-[#240747] placeholder:text-[#240747]/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#F6851B]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="dm-password"
                className="block font-mono text-xs font-black uppercase tracking-wider text-[#240747]"
              >
                Password
              </label>
              <div className="relative">
                <Lock
                  size={16}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#240747]/50"
                />
                <input
                  id="dm-password"
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  autoComplete={
                    mode === "signup" ? "new-password" : "current-password"
                  }
                  className="w-full rounded-xl border-[2.5px] border-[#240747] bg-[#F9EFE9] pl-10 pr-11 py-2.5 font-sans text-sm font-semibold text-[#240747] placeholder:text-[#240747]/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#F6851B]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#240747]/60 hover:text-[#240747]"
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full nb-btn nb-btn-primary py-3.5 text-sm font-black justify-center disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  {mode === "signup" ? "Creating Profile..." : "Signing In..."}
                </>
              ) : mode === "signup" ? (
                <>
                  <UserPlus size={16} /> Create Profile & Enter Lab
                </>
              ) : (
                <>
                  <LogIn size={16} /> Log In to My Progress
                </>
              )}
            </button>

            <div className="flex items-start gap-2 rounded-xl border-2 border-[#240747]/20 bg-[#F9EFE9] px-3.5 py-2.5 font-mono text-[11px] text-[#240747]/80">
              <ShieldCheck size={15} className="shrink-0 text-emerald-700 mt-0.5" />
              <span>
                Your attempts, accuracy telemetry, notes, highlights, and XP stay isolated under your unique account ID.
              </span>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

interface DmProfileBarProps {
  profile: DmProfile;
  onProfileUpdated: (updated: DmProfile) => void;
  onLoggedOut: () => void;
  compact?: boolean;
}

export function DmProfileBar({
  profile,
  onProfileUpdated,
  onLoggedOut,
  compact = false,
}: DmProfileBarProps) {
  const [editing, setEditing] = useState(false);
  const [draftName, setDraftName] = useState(profile.fullName);
  const [saving, setSaving] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const initials = profile.fullName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("") || "DM";

  const handleSaveName = async () => {
    const trimmed = draftName.trim();
    if (trimmed.length < 2) {
      setEditError("Name must be at least 2 characters.");
      return;
    }

    setSaving(true);
    setEditError(null);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) {
        throw new Error("Session expired. Please log in again.");
      }

      const res = await fetch("/api/dm/profile", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ fullName: trimmed }),
      });

      const body = (await res.json().catch(() => ({}))) as {
        profile?: DmProfile;
        error?: string;
      };
      if (!res.ok || !body.profile) {
        throw new Error(body.error || "Failed to update name.");
      }

      setCachedDmSessionProfile(body.profile);
      onProfileUpdated(body.profile);
      setEditing(false);
    } catch (err) {
      setEditError(
        err instanceof Error ? err.message : "Could not update profile."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    setSigningOut(true);
    try {
      clearCachedDmSessionProfile();
      await supabase.auth.signOut();
      onLoggedOut();
    } catch (err) {
      console.error("Sign out error:", err);
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <div
      className={`rounded-xl border-[2.5px] border-[#240747] bg-[#F9EFE9] shadow-[3px_3px_0_#240747] ${
        compact ? "px-3 py-2" : "px-4 py-3"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border-2 border-[#240747] bg-[#F6851B] font-mono text-xs font-black text-[#240747]">
            {initials}
          </div>

          <div className="min-w-0">
            {editing ? (
              <div className="flex flex-wrap items-center gap-1.5">
                <input
                  type="text"
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  className="rounded-md border-2 border-[#240747] bg-white px-2 py-1 font-sans text-xs font-bold text-[#240747] focus:outline-none"
                  aria-label="Edit display name"
                />
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSaveName()}
                  className="inline-flex items-center gap-1 rounded-md border-2 border-[#240747] bg-emerald-300 px-2 py-1 font-mono text-[11px] font-black text-[#240747] hover:bg-emerald-400 disabled:opacity-50"
                >
                  {saving ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditing(false);
                    setDraftName(profile.fullName);
                    setEditError(null);
                  }}
                  className="inline-flex items-center rounded-md border-2 border-[#240747] bg-white px-2 py-1 font-mono text-[11px] font-bold text-[#240747]"
                >
                  <X size={12} />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-1.5">
                <span className="truncate font-display text-sm font-black text-[#240747]">
                  {profile.fullName}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setDraftName(profile.fullName);
                    setEditing(true);
                  }}
                  title="Edit name"
                  aria-label="Edit display name"
                  className="text-[#240747]/50 hover:text-[#240747]"
                >
                  <Edit3 size={12} />
                </button>
              </div>
            )}
            <div className="truncate font-mono text-[11px] text-[#240747]/70">
              {profile.email}
            </div>
            {editError && (
              <div className="font-mono text-[10px] font-bold text-rose-700 mt-0.5">
                {editError}
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-lg border-2 border-[#240747] bg-[#F6851B] px-2.5 py-1 font-mono text-[11px] font-black text-[#240747]">
            <Award size={12} /> {profile.xp} XP
          </span>
          <span className="inline-flex items-center gap-1 rounded-lg border-2 border-[#240747] bg-white px-2.5 py-1 font-mono text-[11px] font-bold text-[#240747]">
            <Flame size={12} className="text-[#F6851B]" /> {profile.streakDays}d
          </span>
          <button
            type="button"
            disabled={signingOut}
            onClick={() => void handleLogout()}
            className="inline-flex items-center gap-1 rounded-lg border-2 border-[#240747] bg-white px-2.5 py-1 font-mono text-[11px] font-bold text-[#240747] hover:bg-rose-100 transition-colors disabled:opacity-50"
          >
            {signingOut ? (
              <Loader2 size={12} className="animate-spin" />
            ) : (
              <LogOut size={12} />
            )}
            Log Out
          </button>
        </div>
      </div>
    </div>
  );
}

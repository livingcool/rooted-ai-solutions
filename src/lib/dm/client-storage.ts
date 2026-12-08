"use client";

import { supabase } from "@/integrations/supabase/client";
import type { DmProfile, OptionKey } from "@/types/decision-making";

const GUEST_ID_KEY = "rooted_xat_dm_guest_id";
const XP_STORAGE_KEY = "rooted_xat_dm_xp_stats";
const SESSION_PROFILE_KEY = "rooted_dm_session_profile_v1";

export interface HighlightRange {
  start: number;
  end: number;
}

export interface CaseletDraftState {
  answers: Record<string, OptionKey>;
  eliminated: Record<string, OptionKey[]>;
  elapsedSeconds: number;
}

export interface DmXpStats {
  totalXp: number;
  streakDays: number;
  lastPracticedDate: string | null;
}

export function getOrCreateGuestId(): string {
  if (typeof window === "undefined") return "ssr-guest";
  let existing = window.localStorage.getItem(GUEST_ID_KEY);
  if (!existing) {
    existing =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? `guest_${crypto.randomUUID()}`
        : `guest_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(GUEST_ID_KEY, existing);
  }
  return existing;
}

export function getCachedDmSessionProfile(userId: string): DmProfile | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(SESSION_PROFILE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DmProfile;
    return parsed && parsed.id === userId ? parsed : null;
  } catch (err) {
    console.error("Failed to read cached DM session profile:", err);
    return null;
  }
}

export function setCachedDmSessionProfile(profile: DmProfile): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(SESSION_PROFILE_KEY, JSON.stringify(profile));
  } catch (err) {
    console.error("Failed to cache DM session profile:", err);
  }
}

export function clearCachedDmSessionProfile(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(SESSION_PROFILE_KEY);
  } catch (err) {
    console.error("Failed to clear cached DM session profile:", err);
  }
}

export async function getDmAuthHeaders(): Promise<Record<string, string>> {
  try {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (session?.access_token) {
      return { Authorization: `Bearer ${session.access_token}` };
    }
  } catch (err) {
    console.error("Failed to retrieve Supabase session for DM headers:", err);
  }
  return {};
}

function buildScopedKey(
  prefix: string,
  caseletId: string,
  userScope: string = "guest"
): string {
  const safeScope = userScope.trim() || "guest";
  return `${prefix}_${safeScope}_${caseletId}`;
}

export function getCaseletHighlights(
  caseletId: string,
  userScope: string = "guest"
): HighlightRange[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(
      buildScopedKey("dm_highlights", caseletId, userScope)
    );
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (r): r is HighlightRange =>
        typeof r === "object" &&
        r !== null &&
        typeof (r as HighlightRange).start === "number" &&
        typeof (r as HighlightRange).end === "number" &&
        (r as HighlightRange).end > (r as HighlightRange).start
    );
  } catch (err) {
    console.error("Failed to read highlights:", err);
    return [];
  }
}

export function saveCaseletHighlights(
  caseletId: string,
  ranges: HighlightRange[],
  userScope: string = "guest"
): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      buildScopedKey("dm_highlights", caseletId, userScope),
      JSON.stringify(ranges)
    );
  } catch (err) {
    console.error("Failed to save highlights:", err);
  }
}

export function getCaseletNotes(
  caseletId: string,
  userScope: string = "guest"
): string {
  if (typeof window === "undefined") return "";
  return (
    window.localStorage.getItem(
      buildScopedKey("dm_notes", caseletId, userScope)
    ) ?? ""
  );
}

export function saveCaseletNotes(
  caseletId: string,
  notes: string,
  userScope: string = "guest"
): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(
    buildScopedKey("dm_notes", caseletId, userScope),
    notes
  );
}

export function getCaseletDraft(
  caseletId: string,
  userScope: string = "guest"
): CaseletDraftState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(
      buildScopedKey("dm_draft", caseletId, userScope)
    );
    if (!raw) return null;
    return JSON.parse(raw) as CaseletDraftState;
  } catch (err) {
    console.error("Failed to parse caselet draft:", err);
    return null;
  }
}

export function saveCaseletDraft(
  caseletId: string,
  draft: CaseletDraftState,
  userScope: string = "guest"
): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      buildScopedKey("dm_draft", caseletId, userScope),
      JSON.stringify(draft)
    );
  } catch (err) {
    console.error("Failed to save caselet draft:", err);
  }
}

export function clearCaseletDraft(
  caseletId: string,
  userScope: string = "guest"
): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(buildScopedKey("dm_draft", caseletId, userScope));
}

export function getXpStats(): DmXpStats {
  if (typeof window === "undefined") {
    return { totalXp: 0, streakDays: 0, lastPracticedDate: null };
  }
  try {
    const raw = window.localStorage.getItem(XP_STORAGE_KEY);
    if (!raw) return { totalXp: 0, streakDays: 0, lastPracticedDate: null };
    return JSON.parse(raw) as DmXpStats;
  } catch (err) {
    console.error("Failed to read XP stats:", err);
    return { totalXp: 0, streakDays: 0, lastPracticedDate: null };
  }
}

export function recordCaseletXp(
  correctCount: number,
  totalCount: number
): { earnedXp: number; stats: DmXpStats } {
  const prev = getXpStats();
  const earnedXp = correctCount * 25 + (totalCount > 0 ? 15 : 0);
  const today = new Date().toISOString().slice(0, 10);

  let streakDays = prev.streakDays;
  if (prev.lastPracticedDate !== today) {
    if (prev.lastPracticedDate) {
      const prevDate = new Date(`${prev.lastPracticedDate}T00:00:00Z`);
      const currDate = new Date(`${today}T00:00:00Z`);
      const diffDays = Math.round(
        (currDate.getTime() - prevDate.getTime()) / (1000 * 60 * 60 * 24)
      );
      streakDays = diffDays === 1 ? prev.streakDays + 1 : 1;
    } else {
      streakDays = 1;
    }
  }

  const stats: DmXpStats = {
    totalXp: prev.totalXp + earnedXp,
    streakDays,
    lastPracticedDate: today,
  };

  if (typeof window !== "undefined") {
    window.localStorage.setItem(XP_STORAGE_KEY, JSON.stringify(stats));
  }

  return { earnedXp, stats };
}

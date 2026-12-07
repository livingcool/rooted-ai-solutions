"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BarChart2,
  BookOpen,
  CheckCircle2,
  Compass,
  Filter,
  GitBranch,
  Loader2,
  Play,
  RefreshCw,
  Search,
  Shuffle,
  Sparkles,
  Train,
  AlertCircle,
} from "lucide-react";
import ErrorBoundary from "@/components/ErrorBoundary";
import { AnalyticsPanel } from "@/components/decision-making/AnalyticsPanel";
import {
  DmAuthPanel,
  DmProfileBar,
} from "@/components/decision-making/DmAuthPanel";
import { supabase } from "@/integrations/supabase/client";
import { getDmAuthHeaders } from "@/lib/dm/client-storage";
import { formatDisplayCaseletCode } from "@/lib/dm/option-helpers";
import {
  DM_QUESTION_TYPES,
  type CaseletCompletionStatus,
  type DmAnalyticsSummary,
  type DmCaseletSummary,
  type DmCaseletsListResponse,
  type DmProfile,
  type DmQuestionType,
} from "@/types/decision-making";

const DEFAULT_YEARS = [2018, 2019, 2020, 2021, 2022, 2023, 2024, 2026] as const;

function DecisionMakingLobbyInner() {
  const router = useRouter();
  const [authChecking, setAuthChecking] = useState(true);
  const [profile, setProfile] = useState<DmProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [caselets, setCaselets] = useState<DmCaseletSummary[]>([]);
  const [analytics, setAnalytics] = useState<DmAnalyticsSummary | null>(null);

  // Filters
  const [selectedYear, setSelectedYear] = useState<number | "all">("all");
  const [selectedType, setSelectedType] = useState<DmQuestionType | "all">("all");
  const [selectedStatus, setSelectedStatus] = useState<
    CaseletCompletionStatus | "all"
  >("all");
  const [contentOnly, setContentOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [mockYear, setMockYear] = useState<number>(2026);
  const [analyticsOpen, setAnalyticsOpen] = useState(true);

  const availableYears = useMemo(() => {
    if (caselets.length === 0) return [...DEFAULT_YEARS];
    return Array.from(new Set(caselets.map((c) => c.year))).sort((a, b) => a - b);
  }, [caselets]);

  const contentCaseletCount = useMemo(
    () => caselets.filter((c) => c.contentLabel === "content").length,
    [caselets]
  );

  const checkSessionAndProfile = useCallback(async () => {
    setAuthChecking(true);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session?.access_token) {
        setProfile(null);
        return;
      }

      const res = await fetch("/api/dm/profile", {
        headers: { Authorization: `Bearer ${session.access_token}` },
        cache: "no-store",
      });
      if (!res.ok) {
        setProfile(null);
        return;
      }
      const body = (await res.json()) as { profile?: DmProfile };
      setProfile(body.profile ?? null);
    } catch (err) {
      console.error("Failed to verify DM session:", err);
      setProfile(null);
    } finally {
      setAuthChecking(false);
    }
  }, []);

  useEffect(() => {
    void checkSessionAndProfile();
  }, [checkSessionAndProfile]);

  const profileId = profile?.id ?? null;

  const loadData = useCallback(async () => {
    if (!profileId) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const headers = await getDmAuthHeaders();
      if (!headers.Authorization) {
        setProfile(null);
        return;
      }

      const [caseletsRes, analyticsRes, profileRes] = await Promise.all([
        fetch("/api/dm/caselets", { headers, cache: "no-store" }),
        fetch("/api/dm/analytics", { headers, cache: "no-store" }),
        fetch("/api/dm/profile", { headers, cache: "no-store" }),
      ]);

      if (caseletsRes.status === 401 || profileRes.status === 401) {
        setProfile(null);
        return;
      }

      if (!caseletsRes.ok) {
        const errBody = (await caseletsRes.json().catch(() => ({}))) as {
          error?: string;
        };
        throw new Error(errBody.error || `Failed to load caselets (${caseletsRes.status})`);
      }
      if (!analyticsRes.ok) {
        const errBody = (await analyticsRes.json().catch(() => ({}))) as {
          error?: string;
        };
        throw new Error(errBody.error || `Failed to load analytics (${analyticsRes.status})`);
      }

      const caseletsJson = (await caseletsRes.json()) as DmCaseletsListResponse;
      const analyticsJson = (await analyticsRes.json()) as DmAnalyticsSummary;
      if (profileRes.ok) {
        const profileJson = (await profileRes.json()) as { profile?: DmProfile };
        if (profileJson.profile) {
          setProfile(profileJson.profile);
        }
      }

      setCaselets(caseletsJson.caselets);
      setAnalytics(analyticsJson);
    } catch (err) {
      console.error("Error loading Decision Making hub:", err);
      setErrorMsg(
        err instanceof Error ? err.message : "Unable to load Decision Making caselets."
      );
    } finally {
      setLoading(false);
    }
  }, [profileId]);

  useEffect(() => {
    if (profileId) {
      void loadData();
    }
  }, [profileId, loadData]);

  const filteredCaselets = useMemo(() => {
    return caselets.filter((c) => {
      if (selectedYear !== "all" && c.year !== selectedYear) return false;
      if (
        selectedType !== "all" &&
        !c.questionTypes.includes(selectedType)
      ) {
        return false;
      }
      if (selectedStatus !== "all" && c.status !== selectedStatus) {
        return false;
      }
      if (contentOnly && c.contentLabel !== "content") {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const matchesId =
          c.caseletId.toLowerCase().includes(q) ||
          formatDisplayCaseletCode(c.caseletId).toLowerCase().includes(q);
        const matchesPreview = c.previewText.toLowerCase().includes(q);
        const matchesLabel = (c.contentLabel ?? "").toLowerCase().includes(q);
        if (!matchesId && !matchesPreview && !matchesLabel) return false;
      }
      return true;
    });
  }, [caselets, selectedYear, selectedType, selectedStatus, contentOnly, searchQuery]);

  const handleLaunchRandom = () => {
    const pool =
      filteredCaselets.length > 0
        ? filteredCaselets.filter((c) => c.status === "unattempted")
        : [];
    const candidates = pool.length > 0 ? pool : filteredCaselets.length > 0 ? filteredCaselets : caselets;
    if (candidates.length === 0) return;
    const pick = candidates[Math.floor(Math.random() * candidates.length)];
    router.push(`/decision-making/${pick.caseletId}`);
  };

  const handleLaunchYearMock = () => {
    const yearCaselets = caselets.filter((c) => c.year === mockYear);
    if (yearCaselets.length === 0) return;
    router.push(`/decision-making/${yearCaselets[0].caseletId}?mockYear=${mockYear}`);
  };

  if (authChecking) {
    return (
      <div className="min-h-screen bg-[#F9EFE9] px-4 py-20 flex flex-col items-center justify-center gap-4">
        <Loader2 className="h-10 w-10 animate-spin text-[#F6851B]" />
        <p className="font-mono text-xs font-bold uppercase tracking-wider text-[#240747]">
          Checking Learner Profile...
        </p>
      </div>
    );
  }

  if (!profile) {
    return (
      <DmAuthPanel
        onAuthenticated={(authenticatedProfile) => {
          setProfile(authenticatedProfile);
        }}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#F9EFE9] pb-16">
      {/* Hero Banner */}
      <div className="bg-[#240747] px-4 py-8 sm:py-10 border-b-4 border-[#240747]">
        <div className="mx-auto max-w-[1320px] flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6">
          <div className="space-y-3">
            <div className="inline-flex items-center gap-2 rounded-lg border-2 border-[#F6851B] bg-[#F6851B] px-3 py-1 font-mono text-xs font-black uppercase tracking-widest text-[#240747]">
              <Compass size={14} /> Executive Decision Making Lab (2018–2026)
            </div>
            <h1 className="font-display text-3xl sm:text-5xl font-black tracking-tight text-[#F9EFE9] leading-[1.05]">
              Think Like an <span className="text-[#F6851B]">Executive</span> Decision Maker.
            </h1>
            <p className="max-w-2xl font-sans text-sm sm:text-base text-[#F5E6C8]/90 leading-relaxed">
              {analytics?.totalCaselets ?? 61} caselets and {analytics?.totalQuestions ?? 178} questions across 8 specialized decision-making UIs—with deferred end-of-caselet reveals, distractor elimination, and structured ethical & stakeholder debriefs.
            </p>
          </div>

          {/* Quick Action Controls */}
          <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row items-stretch sm:items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handleLaunchRandom}
              disabled={caselets.length === 0}
              className="nb-btn nb-btn-primary text-xs px-5 py-3.5 disabled:opacity-50"
            >
              <Shuffle size={15} /> Random Caselet
            </button>

            <div className="flex items-center rounded-xl border-[3px] border-[#F6851B] bg-[#F9EFE9] p-1 shadow-[4px_4px_0_#F6851B]">
              <select
                value={mockYear}
                onChange={(e) => setMockYear(Number(e.target.value))}
                aria-label="Select year for Full Year Mock"
                className="bg-transparent px-2.5 py-2 font-mono text-xs font-black text-[#240747] focus:outline-none"
              >
                {availableYears.map((y) => (
                  <option key={y} value={y}>
                    {y === 2026 ? "CORP 2026" : `Set ${y}`}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleLaunchYearMock}
                disabled={caselets.length === 0}
                className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#240747] px-3.5 py-2.5 sm:py-2 font-display text-xs font-extrabold uppercase tracking-wider text-[#F9EFE9] hover:bg-[#F6851B] hover:text-[#240747] transition-colors disabled:opacity-50"
              >
                <Play size={13} /> Full Year Mock
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="mx-auto max-w-[1320px] px-4 pt-6 sm:pt-8 space-y-6 sm:space-y-8">
        <DmProfileBar
          profile={profile}
          onProfileUpdated={(updated) => setProfile(updated)}
          onLoggedOut={() => {
            setProfile(null);
            setCaselets([]);
            setAnalytics(null);
            setErrorMsg(null);
          }}
        />

        {/* Error State */}
        {errorMsg && (
          <div className="rounded-2xl border-[3px] border-rose-700 bg-rose-50 p-5 shadow-[4px_4px_0_#be123c] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <AlertCircle className="text-rose-700 shrink-0 mt-0.5" size={20} />
              <div>
                <h2 className="font-display text-base font-extrabold text-rose-900">
                  Unable to load Decision Making bank
                </h2>
                <p className="font-mono text-xs text-rose-800 mt-1">{errorMsg}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void loadData()}
              className="nb-btn bg-white text-[#240747] px-4 py-2 text-xs"
            >
              <RefreshCw size={14} /> Retry
            </button>
          </div>
        )}

        {/* Skill Progress & Analytics Panel */}
        {analytics && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setAnalyticsOpen((prev) => !prev)}
                className="inline-flex items-center gap-2 font-mono text-xs font-black uppercase tracking-wider text-[#240747] hover:text-[#F6851B]"
              >
                <BarChart2 size={15} />
                {analyticsOpen ? "Hide Skill Analytics" : "Show Skill Analytics"}
              </button>
            </div>

            {analyticsOpen && (
              <AnalyticsPanel
                analytics={analytics}
                onFilterByType={(qType) => {
                  setSelectedType((prev) => (prev === qType ? "all" : qType));
                }}
              />
            )}
          </div>
        )}

        {/* Filters Bar */}
        <div className="rounded-2xl border-[3px] border-[#240747] bg-[#F5E6C8] p-4 sm:p-5 shadow-[5px_5px_0_#240747] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 font-mono text-xs font-black uppercase tracking-wider text-[#240747]">
              <Filter size={14} className="text-[#F6851B]" />
              Filter Caselets ({filteredCaselets.length} shown)
            </div>

            {(selectedYear !== "all" ||
              selectedType !== "all" ||
              selectedStatus !== "all" ||
              contentOnly ||
              searchQuery.trim() !== "") && (
              <button
                type="button"
                onClick={() => {
                  setSelectedYear("all");
                  setSelectedType("all");
                  setSelectedStatus("all");
                  setContentOnly(false);
                  setSearchQuery("");
                }}
                className="font-mono text-xs font-bold text-[#240747] underline hover:text-[#F6851B]"
              >
                Reset All Filters
              </button>
            )}
          </div>

          {/* Year & Content Highlight Pills */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[11px] font-bold uppercase text-[#240747]/70 mr-1">
              Year / Collection:
            </span>
            <button
              type="button"
              onClick={() => {
                setSelectedYear("all");
                setContentOnly(false);
              }}
              className={`rounded-lg border-2 border-[#240747] px-3 py-1 font-mono text-xs font-bold transition-colors ${
                selectedYear === "all" && !contentOnly
                  ? "bg-[#240747] text-[#F9EFE9]"
                  : "bg-[#F9EFE9] text-[#240747] hover:bg-[#F0DCC8]"
              }`}
            >
              All Years
            </button>
            {availableYears.map((yr) => (
              <button
                key={yr}
                type="button"
                onClick={() => setSelectedYear(yr)}
                className={`rounded-lg border-2 border-[#240747] px-3 py-1 font-mono text-xs font-bold transition-colors ${
                  selectedYear === yr
                    ? "bg-[#F6851B] text-[#240747]"
                    : "bg-[#F9EFE9] text-[#240747] hover:bg-[#F0DCC8]"
                }`}
              >
                {yr}
              </button>
            ))}
            {contentCaseletCount > 0 && (
              <button
                type="button"
                onClick={() => setContentOnly((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 rounded-lg border-2 border-[#240747] px-3 py-1 font-mono text-xs font-black uppercase transition-all ${
                  contentOnly
                    ? "bg-amber-300 text-[#240747] shadow-[2px_2px_0_#240747]"
                    : "bg-amber-100 text-[#240747] hover:bg-amber-200"
                }`}
              >
                <Sparkles size={12} className="text-[#F6851B]" />
                CONTENT ({contentCaseletCount})
              </button>
            )}
          </div>

          {/* Type, Status, Search */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label
                htmlFor="dm-type-filter"
                className="block font-mono text-[10px] font-bold uppercase text-[#240747]/70 mb-1"
              >
                Question Type
              </label>
              <select
                id="dm-type-filter"
                value={selectedType}
                onChange={(e) =>
                  setSelectedType(e.target.value as DmQuestionType | "all")
                }
                className="w-full rounded-xl border-2 border-[#240747] bg-[#F9EFE9] px-3 py-2 font-sans text-sm font-semibold text-[#240747] focus:outline-none focus:ring-2 focus:ring-[#F6851B]"
              >
                <option value="all">All 8 Question Types</option>
                {DM_QUESTION_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="dm-status-filter"
                className="block font-mono text-[10px] font-bold uppercase text-[#240747]/70 mb-1"
              >
                Completion Status
              </label>
              <select
                id="dm-status-filter"
                value={selectedStatus}
                onChange={(e) =>
                  setSelectedStatus(
                    e.target.value as CaseletCompletionStatus | "all"
                  )
                }
                className="w-full rounded-xl border-2 border-[#240747] bg-[#F9EFE9] px-3 py-2 font-sans text-sm font-semibold text-[#240747] focus:outline-none focus:ring-2 focus:ring-[#F6851B]"
              >
                <option value="all">All Statuses</option>
                <option value="unattempted">Unattempted</option>
                <option value="completed">Completed (100%)</option>
                <option value="needs_review">Needs Review</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="dm-search"
                className="block font-mono text-[10px] font-bold uppercase text-[#240747]/70 mb-1"
              >
                Search Caselet or Scenario
              </label>
              <div className="relative">
                <Search
                  size={15}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-[#240747]/50"
                />
                <input
                  id="dm-search"
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="e.g. DM-2023, courier, whistleblower..."
                  className="w-full rounded-xl border-2 border-[#240747] bg-[#F9EFE9] pl-9 pr-3 py-2 font-sans text-sm text-[#240747] placeholder:text-[#240747]/40 focus:outline-none focus:ring-2 focus:ring-[#F6851B]"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Caselet Grid */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="h-60 animate-pulse rounded-2xl border-[3px] border-[#240747]/30 bg-[#F0DCC8]"
              />
            ))}
          </div>
        ) : filteredCaselets.length === 0 ? (
          <div className="rounded-2xl border-[3px] border-[#240747] bg-[#F0DCC8] p-10 text-center space-y-3">
            <Sparkles size={28} className="mx-auto text-[#F6851B]" />
            <h3 className="font-display text-xl font-black text-[#240747]">
              No caselets match your active filters
            </h3>
            <p className="font-sans text-sm text-[#240747]/75">
              Try clearing one of the filters or switching to All Years.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredCaselets.map((c) => {
              const statusBadge =
                c.status === "completed" ? (
                  <span className="inline-flex items-center gap-1 rounded-md border-2 border-[#240747] bg-emerald-300 px-2 py-0.5 font-mono text-[10px] font-black uppercase text-[#240747]">
                    <CheckCircle2 size={11} /> {c.correctCount}/{c.questionCount}
                  </span>
                ) : c.status === "needs_review" ? (
                  <span className="inline-flex items-center gap-1 rounded-md border-2 border-[#240747] bg-amber-300 px-2 py-0.5 font-mono text-[10px] font-black uppercase text-[#240747]">
                    Review ({c.correctCount}/{c.questionCount})
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-md border-2 border-[#240747]/40 bg-[#F9EFE9] px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-[#240747]/70">
                    Unattempted
                  </span>
                );

              const isContentHighlighted = c.contentLabel === "content";
              return (
                <Link
                  key={c.caseletId}
                  href={`/decision-making/${c.caseletId}`}
                  className={`group flex flex-col justify-between rounded-2xl border-[3px] p-5 transition-all hover:-translate-x-0.5 hover:-translate-y-0.5 no-underline ${
                    isContentHighlighted
                      ? "border-[#240747] bg-[#F5E6C8] ring-2 ring-[#F6851B] shadow-[6px_6px_0_#F6851B] hover:shadow-[9px_9px_0_#F6851B]"
                      : "border-[#240747] bg-[#F9EFE9] shadow-[5px_5px_0_#240747] hover:shadow-[8px_8px_0_#240747]"
                  }`}
                >
                  <div className="space-y-3">
                    {/* Top badges */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="nb-tag nb-tag-orange">{c.year}</span>
                        <span className="font-mono text-xs font-extrabold text-[#240747]">
                          {formatDisplayCaseletCode(c.caseletId)}
                        </span>
                        {isContentHighlighted && (
                          <span className="rounded-md border-2 border-[#240747] bg-amber-300 px-2 py-0.5 font-mono text-[10px] font-black uppercase tracking-wider text-[#240747]">
                            CONTENT
                          </span>
                        )}
                      </div>
                      {statusBadge}
                    </div>

                    {/* Preview text */}
                    <p className="font-sans text-sm leading-relaxed text-[#240747]/85 line-clamp-4">
                      {c.previewText}
                    </p>

                    {/* Structured Data indicator */}
                    {c.hasStructuredData && (
                      <div className="inline-flex items-center gap-1.5 rounded-lg border-2 border-[#240747] bg-[#F5E6C8] px-2.5 py-1 font-mono text-[11px] font-bold text-[#240747]">
                        {c.structuredDataKind === "timetable" ? (
                          <>
                            <Train size={13} className="text-[#F6851B]" />{" "}
                            Interactive Train Timetable
                          </>
                        ) : (
                          <>
                            <GitBranch size={13} className="text-[#F6851B]" />{" "}
                            PERT / CPM Network Diagram
                          </>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Bottom Meta */}
                  <div className="mt-4 pt-3 border-t-2 border-[#240747]/15 space-y-2.5">
                    <div className="flex flex-wrap gap-1">
                      {c.questionTypes.map((qt) => (
                        <span
                          key={qt}
                          className="rounded border border-[#240747]/40 bg-[#F0DCC8] px-2 py-0.5 font-mono text-[10px] font-bold text-[#240747]"
                        >
                          {qt}
                        </span>
                      ))}
                    </div>

                    <div className="flex items-center justify-between font-mono text-xs font-black uppercase text-[#240747] group-hover:text-[#F6851B]">
                      <span className="flex items-center gap-1">
                        <BookOpen size={13} /> {c.questionCount} Questions
                      </span>
                      <span className="inline-flex items-center gap-1">
                        Solve Caselet <ArrowRight size={14} />
                      </span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

export default function DecisionMakingLobbyPage() {
  return (
    <ErrorBoundary>
      <DecisionMakingLobbyInner />
    </ErrorBoundary>
  );
}

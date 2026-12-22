import { useEffect, useState, useCallback } from "react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { LillyLogo } from "@/components/ui/LillyLogo";
import { supabase } from "@/integrations/supabase/client";
import { Loader2, RefreshCw, Database, DollarSign, Activity, Zap, Gauge, ShieldCheck } from "lucide-react";

interface UsageLog {
    id: string;
    created_at: string;
    provider: string;
    model: string;
    input_tokens: number;
    output_tokens: number;
    total_tokens: number;
    cached_tokens?: number;
    function_name: string;
    status: string;
}

interface GroqQuotaRow {
    model_id: string;
    requests_today: number;
    rpd_limit: number;
    tokens_or_audio_today: number;
    tpd_or_asd_limit: number;
    cached_tokens_today: number;
    live_remaining_requests: number | null;
    live_limit_requests: number | null;
    live_remaining_tokens: number | null;
    live_limit_tokens: number | null;
    reset_requests_at: string | null;
    reset_tokens_at: string | null;
    last_status: number | null;
}

const MODEL_ROLE_LABELS: Record<string, string> = {
    "openai/gpt-oss-120b": "Resume Screening & Final Eval",
    "openai/gpt-oss-20b": "Final Interview Live Agent",
    "qwen/qwen3.8-27b": "Webcam Vision Check (Turn 1/4/7)",
    "whisper-large-v3-turbo": "Voice Transcription (Audio Sec)",
};

function formatTimeUntil(iso: string | null): string | null {
    if (!iso) return null;
    const diffMs = new Date(iso).getTime() - Date.now();
    if (!Number.isFinite(diffMs) || diffMs <= 0) return "Reset ready";
    const secs = Math.ceil(diffMs / 1000);
    if (secs < 60) return `${secs}s`;
    const mins = Math.floor(secs / 60);
    const remSecs = secs % 60;
    if (mins < 60) return `${mins}m ${remSecs}s`;
    const hrs = Math.floor(mins / 60);
    return `${hrs}h ${mins % 60}m`;
}

export const EnhancedTokenUsageStats = () => {
    const [logs, setLogs] = useState<UsageLog[]>([]);
    const [quotaRows, setQuotaRows] = useState<GroqQuotaRow[]>([]);
    const [loading, setLoading] = useState(true);
    const [totalCost, setTotalCost] = useState(0);
    const [whisperStats, setWhisperStats] = useState({ totalSeconds: 0, totalTranscriptions: 0 });

    const PRICING = {
        "openai/gpt-oss-20b": { input: 0.17 / 1000000, output: 0.36 / 1000000 },
        "openai/gpt-oss-120b": { input: 0.33 / 1000000, output: 0.71 / 1000000 },
        "qwen/qwen3.8-27b": { input: 0.80 / 1000000, output: 4.00 / 1000000 },
        "groq": { input: 0.17 / 1000000, output: 0.36 / 1000000 },
        "whisper": 0.00001111,
    };

    const getRatesForModel = (model: string) => {
        if (model.includes("gpt-oss-120b")) return PRICING["openai/gpt-oss-120b"];
        if (model.includes("qwen3.8-27b")) return PRICING["qwen/qwen3.8-27b"];
        if (model.includes("gpt-oss-20b")) return PRICING["openai/gpt-oss-20b"];
        return PRICING.groq;
    };

    const calculateCost = (data: UsageLog[]) => {
        let sum = 0;
        data.forEach((log) => {
            if (log.model.includes("whisper")) {
                sum += log.input_tokens * PRICING.whisper;
            } else {
                const rates = getRatesForModel(log.model);
                sum += log.input_tokens * rates.input + log.output_tokens * rates.output;
            }
        });
        setTotalCost(sum);
    };

    const calculateWhisperStats = (data: UsageLog[]) => {
        const whisperLogs = data.filter((log) => log.model.includes("whisper"));
        const totalSeconds = whisperLogs.reduce((sum, log) => sum + log.input_tokens, 0);
        setWhisperStats({
            totalSeconds,
            totalTranscriptions: whisperLogs.length,
        });
    };

    const fetchLogs = useCallback(async () => {
        setLoading(true);
        try {
            const { data, error } = await supabase
                .from("ai_usage_logs" as any)
                .select("*")
                .order("created_at", { ascending: false })
                .limit(500);

            if (error) throw error;

            const rows = ((data as any) || []) as UsageLog[];
            setLogs(rows);
            calculateCost(rows);
            calculateWhisperStats(rows);

            // Fetch live Groq quota & header telemetry
            const { data: quotaData, error: quotaErr } = await (supabase as any).rpc("get_groq_quota_status");
            if (!quotaErr && Array.isArray(quotaData)) {
                setQuotaRows(quotaData as GroqQuotaRow[]);
            }
        } catch (error: any) {
            console.error("Error fetching logs:", error);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        void fetchLogs();

        const channel = supabase
            .channel("ai-usage-logs-changes")
            .on("postgres_changes", { event: "INSERT", schema: "public", table: "ai_usage_logs" }, () => {
                void fetchLogs();
            })
            .subscribe();

        return () => {
            supabase.removeChannel(channel);
        };
    }, [fetchLogs]);

    const chat20b = quotaRows.find((q) => q.model_id === "openai/gpt-oss-20b");
    const whisperQuota = quotaRows.find((q) => q.model_id === "whisper-large-v3-turbo");
    const resume120b = quotaRows.find((q) => q.model_id === "openai/gpt-oss-120b");

    const remainingInterviewByChat = chat20b
        ? Math.min(
              Math.floor((chat20b.live_remaining_requests ?? Math.max(0, chat20b.rpd_limit - chat20b.requests_today)) / 7),
              Math.floor(Math.max(0, chat20b.tpd_or_asd_limit - chat20b.tokens_or_audio_today) / 15000)
          )
        : null;
    const remainingInterviewByWhisper = whisperQuota
        ? Math.floor((whisperQuota.live_remaining_requests ?? Math.max(0, whisperQuota.rpd_limit - whisperQuota.requests_today)) / 7)
        : null;
    const estimatedInterviewsLeftToday =
        remainingInterviewByChat !== null && remainingInterviewByWhisper !== null
            ? Math.max(0, Math.min(remainingInterviewByChat, remainingInterviewByWhisper))
            : null;
    const estimatedResumesLeftToday = resume120b
        ? Math.max(
              0,
              Math.min(
                  resume120b.live_remaining_requests ?? Math.max(0, resume120b.rpd_limit - resume120b.requests_today),
                  Math.floor(Math.max(0, resume120b.tpd_or_asd_limit - resume120b.tokens_or_audio_today) / 4000)
              )
          )
        : null;
    const totalCachedTokensToday = quotaRows.reduce((sum, r) => sum + (Number(r.cached_tokens_today) || 0), 0);

    return (
        <div className="space-y-7">
            <div className="relative overflow-hidden flex flex-col md:flex-row items-start md:items-center justify-between bg-gradient-to-br from-[#240747]/95 via-[#351162]/90 to-[#240747]/95 backdrop-blur-xl p-7 border border-white/15 shadow-[0_20px_50px_-14px_rgba(36,7,71,0.4)] rounded-3xl gap-6">
                <div className="pointer-events-none absolute -top-12 right-6 h-44 w-44 rounded-full bg-[#F6851B]/20 blur-3xl" />
                <div className="relative z-10 flex items-center gap-3.5">
                    <LillyLogo size={40} />
                    <div>
                        <h2 className="text-2xl md:text-3xl font-black uppercase tracking-tight" style={{ color: "#FFFFFF" }}>
                            AI Resource Intelligence
                        </h2>
                        <p className="text-xs font-bold uppercase tracking-widest mt-1" style={{ color: "rgba(249, 239, 233, 0.72)" }}>
                            Real-time token telemetry, Groq header limits, and capacity headroom
                        </p>
                    </div>
                </div>
                <button
                    onClick={() => void fetchLogs()}
                    disabled={loading}
                    className="relative z-10 inline-flex items-center gap-2 rounded-2xl border border-white/25 bg-white/15 px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-white backdrop-blur-md transition hover:bg-white/25 disabled:opacity-50"
                >
                    {loading ? <Loader2 className="w-4 h-4 animate-spin text-[#FFB347]" /> : <RefreshCw className="w-4 h-4 text-[#FFB347]" />}
                    Refresh Stream
                </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
                <div className="bg-white/75 backdrop-blur-xl border border-[#240747]/12 ring-1 ring-white/60 p-6 shadow-[0_14px_34px_-14px_rgba(36,7,71,0.14)] rounded-2xl transition hover:-translate-y-0.5">
                    <h4 className="text-[0.6rem] font-black uppercase tracking-widest text-[#F6851B] mb-4 flex items-center gap-2">
                        <Database className="w-3 h-3" /> Token Volume
                    </h4>
                    <div className="text-4xl font-black text-[#240747]">
                        {logs.reduce((sum, log) => sum + log.total_tokens, 0).toLocaleString()}
                    </div>
                    <p className="text-[0.6rem] font-bold text-[#240747]/50 uppercase tracking-widest mt-2">
                        {logs.length} Operations · {totalCachedTokensToday.toLocaleString()} cached today
                    </p>
                </div>

                <div className="bg-white/75 backdrop-blur-xl border border-[#240747]/12 ring-1 ring-white/60 p-6 shadow-[0_14px_34px_-14px_rgba(36,7,71,0.14)] rounded-2xl transition hover:-translate-y-0.5">
                    <h4 className="text-[0.6rem] font-black uppercase tracking-widest text-[#F6851B] mb-4 flex items-center gap-2">
                        <DollarSign className="w-3 h-3" /> Operational Cost
                    </h4>
                    <div className="text-4xl font-black text-[#240747]">
                        ${totalCost.toFixed(4)}
                    </div>
                    <p className="text-[0.6rem] font-bold text-[#240747]/50 uppercase tracking-widest mt-2">Aggregate expenditure</p>
                </div>

                <div className="bg-white/75 backdrop-blur-xl border border-[#240747]/12 ring-1 ring-white/60 p-6 shadow-[0_14px_34px_-14px_rgba(36,7,71,0.14)] rounded-2xl transition hover:-translate-y-0.5">
                    <h4 className="text-[0.6rem] font-black uppercase tracking-widest text-[#F6851B] mb-4 flex items-center gap-2">
                        <Activity className="w-3 h-3" /> Whisper Telemetry
                    </h4>
                    <div className="text-4xl font-black text-[#240747]">
                        {Math.floor(whisperStats.totalSeconds / 60)}m {whisperStats.totalSeconds % 60}s
                    </div>
                    <p className="text-[0.6rem] font-bold text-[#240747]/50 uppercase tracking-widest mt-2">
                        {whisperStats.totalTranscriptions} Voice decodes
                    </p>
                </div>

                <div className="bg-white/75 backdrop-blur-xl border border-[#240747]/12 ring-1 ring-white/60 p-6 shadow-[0_14px_34px_-14px_rgba(36,7,71,0.14)] rounded-2xl transition hover:-translate-y-0.5">
                    <h4 className="text-[0.6rem] font-black uppercase tracking-widest text-[#F6851B] mb-4 flex items-center gap-2">
                        <Zap className="w-3 h-3" /> Success Rate
                    </h4>
                    <div className="text-4xl font-black text-[#240747]">
                        {logs.length > 0 ? ((logs.filter((l) => l.status === "success").length / logs.length) * 100).toFixed(1) : 0}%
                    </div>
                    <p className="text-[0.6rem] font-bold text-[#240747]/50 uppercase tracking-widest mt-2">
                        {logs.filter((l) => l.status === "error").length} Faults detected
                    </p>
                </div>
            </div>

            {quotaRows.length > 0 && (
                <div className="bg-white/75 backdrop-blur-xl border border-[#240747]/12 ring-1 ring-white/60 shadow-[0_18px_46px_-16px_rgba(36,7,71,0.16)] rounded-3xl overflow-hidden">
                    <div className="bg-gradient-to-r from-[#240747]/95 via-[#351162]/90 to-[#240747]/95 backdrop-blur-xl p-6 border-b border-white/15 flex flex-wrap items-center justify-between gap-4">
                        <div>
                            <h3 className="text-xl font-black uppercase tracking-tight flex items-center gap-2" style={{ color: "#FFFFFF" }}>
                                <Gauge className="w-5 h-5 text-[#FFB347]" /> Live Groq Quota &amp; Daily Headroom
                            </h3>
                            <p className="text-[0.65rem] font-bold uppercase tracking-widest mt-1" style={{ color: "rgba(249, 239, 233, 0.72)" }}>
                                Enforces 10 RPM / 100 RPD / 8K TPM / 200K TPD (Whisper 7,200 ASD)
                            </p>
                        </div>
                        <div className="flex flex-wrap gap-3">
                            {estimatedInterviewsLeftToday !== null && (
                                <div className="bg-[#F6851B]/90 text-[#1E1926] border border-white/30 backdrop-blur-md px-3 py-1.5 rounded-xl text-xs font-black uppercase">
                                    ~{estimatedInterviewsLeftToday} Final Interviews Left Today
                                </div>
                            )}
                            {estimatedResumesLeftToday !== null && (
                                <div className="bg-white/90 text-[#240747] border border-white/40 backdrop-blur-md px-3 py-1.5 rounded-xl text-xs font-black uppercase">
                                    ~{estimatedResumesLeftToday} Resumes Left Today (120B)
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-5">
                        {quotaRows.map((row) => {
                            const isWhisper = row.model_id.startsWith("whisper");
                            const rpdLimit = row.live_limit_requests || row.rpd_limit || 100;
                            const rpdRemaining =
                                row.live_remaining_requests !== null
                                    ? row.live_remaining_requests
                                    : Math.max(0, rpdLimit - Number(row.requests_today || 0));
                            const rpdUsed = Math.max(0, rpdLimit - rpdRemaining);
                            const rpdPct = Math.min(100, Math.round((rpdUsed / rpdLimit) * 100));

                            const volLimit = row.tpd_or_asd_limit || (isWhisper ? 7200 : 200000);
                            const volUsed = Number(row.tokens_or_audio_today || 0);
                            const volPct = Math.min(100, Math.round((volUsed / volLimit) * 100));

                            const resetReqText = formatTimeUntil(row.reset_requests_at);
                            const resetTokText = formatTimeUntil(row.reset_tokens_at);

                            return (
                                <div key={row.model_id} className="bg-[#FAF7F4]/80 backdrop-blur-md border border-[#240747]/12 rounded-2xl p-5 space-y-4 shadow-sm">
                                    <div className="flex items-start justify-between gap-2">
                                        <div>
                                            <div className="font-black text-sm text-[#240747]">{row.model_id}</div>
                                            <div className="text-[0.65rem] font-bold uppercase tracking-wider text-[#240747]/60">
                                                {MODEL_ROLE_LABELS[row.model_id] || "Groq Model"}
                                            </div>
                                        </div>
                                        <span className={`px-2.5 py-0.5 rounded-full text-[0.6rem] font-black uppercase ${rpdPct >= 90 || volPct >= 90 ? "bg-red-500/15 text-red-800 ring-1 ring-red-500/30" : rpdPct >= 75 || volPct >= 75 ? "bg-amber-500/15 text-amber-800 ring-1 ring-amber-500/30" : "bg-emerald-500/15 text-emerald-800 ring-1 ring-emerald-500/30"}`}>
                                            {row.last_status === 429 ? "429 Cooldown" : "Healthy"}
                                        </span>
                                    </div>

                                    <div className="space-y-1.5">
                                        <div className="flex justify-between text-xs font-bold text-[#240747]">
                                            <span>Requests Today (RPD)</span>
                                            <span>{rpdUsed} / {rpdLimit} ({rpdRemaining} left)</span>
                                        </div>
                                        <div className="h-2.5 bg-white/80 border border-[#240747]/15 rounded-full overflow-hidden">
                                            <div
                                                className={`h-full rounded-full ${rpdPct >= 90 ? "bg-red-600" : rpdPct >= 75 ? "bg-amber-500" : "bg-[#240747]"}`}
                                                style={{ width: `${rpdPct}%` }}
                                            />
                                        </div>
                                    </div>

                                    <div className="space-y-1.5">
                                        <div className="flex justify-between text-xs font-bold text-[#240747]">
                                            <span>{isWhisper ? "Audio Seconds Today (ASD)" : "Tokens Today (TPD)"}</span>
                                            <span>{volUsed.toLocaleString()} / {volLimit.toLocaleString()} ({volPct}%)</span>
                                        </div>
                                        <div className="h-2.5 bg-white/80 border border-[#240747]/15 rounded-full overflow-hidden">
                                            <div
                                                className={`h-full rounded-full ${volPct >= 90 ? "bg-red-600" : volPct >= 75 ? "bg-amber-500" : "bg-[#F6851B]"}`}
                                                style={{ width: `${volPct}%` }}
                                            />
                                        </div>
                                    </div>

                                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[0.65rem] font-bold text-[#240747]/70">
                                        <span className="flex items-center gap-1">
                                            <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
                                            {row.live_remaining_tokens !== null && row.live_limit_tokens !== null
                                                ? `TPM Left: ${row.live_remaining_tokens.toLocaleString()} / ${row.live_limit_tokens.toLocaleString()}`
                                                : `Cached Today: ${Number(row.cached_tokens_today || 0).toLocaleString()}`}
                                        </span>
                                        <span>
                                            {resetTokText ? `TPM reset: ${resetTokText}` : resetReqText ? `RPD reset: ${resetReqText}` : "Header telemetry awaits next call"}
                                        </span>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}

            <div className="bg-white/75 backdrop-blur-xl border border-[#240747]/12 ring-1 ring-white/60 shadow-[0_18px_46px_-16px_rgba(36,7,71,0.16)] rounded-3xl overflow-hidden">
                <div className="bg-gradient-to-r from-[#240747]/95 via-[#351162]/90 to-[#240747]/95 backdrop-blur-xl p-6 border-b border-white/15">
                    <h3 className="text-xl font-black uppercase tracking-tight" style={{ color: "#FFFFFF" }}>Operation Logs</h3>
                    <p className="text-[0.6rem] font-bold uppercase tracking-widest mt-1" style={{ color: "rgba(249, 239, 233, 0.7)" }}>Real-time resource allocation records</p>
                </div>
                <div className="p-0">
                    {loading ? (
                        <div className="flex items-center justify-center py-24">
                            <Loader2 className="w-12 h-12 animate-spin text-[#240747]/20" />
                        </div>
                    ) : (
                        <ScrollArea className="h-[600px]">
                            <table className="w-full text-left border-collapse">
                                <thead className="sticky top-0 bg-[#F9EFE9]/90 backdrop-blur-md z-10">
                                    <tr className="border-b border-[#240747]/15">
                                        <th className="p-4 text-[0.65rem] font-black uppercase tracking-widest text-[#240747]">Timestamp</th>
                                        <th className="p-4 text-[0.65rem] font-black uppercase tracking-widest text-[#240747]">Operation</th>
                                        <th className="p-4 text-[0.65rem] font-black uppercase tracking-widest text-[#240747]">Model Unit</th>
                                        <th className="p-4 text-[0.65rem] font-black uppercase tracking-widest text-[#240747] text-right">Volume</th>
                                        <th className="p-4 text-[0.65rem] font-black uppercase tracking-widest text-[#240747] text-right">Cost</th>
                                        <th className="p-4 text-[0.65rem] font-black uppercase tracking-widest text-[#240747]">Status</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[#240747]/10">
                                    {logs.map((log) => {
                                        const rates = getRatesForModel(log.model);
                                        const cost = log.model.includes("whisper")
                                            ? log.input_tokens * PRICING.whisper
                                            : log.input_tokens * rates.input + log.output_tokens * rates.output;

                                        return (
                                            <tr key={log.id} className="hover:bg-[#F6851B]/5 transition-colors">
                                                <td className="p-4 text-[0.65rem] font-bold text-[#240747]/60">{new Date(log.created_at).toLocaleString()}</td>
                                                <td className="p-4 text-[0.7rem] font-black text-[#240747] uppercase">{log.function_name}</td>
                                                <td className="p-4">
                                                    <span className="nb-tag-orange text-[0.6rem] px-2 py-0.5">{log.model.split("/").pop()}</span>
                                                </td>
                                                <td className="p-4 text-right font-mono text-[0.7rem] font-bold">
                                                    {log.total_tokens.toLocaleString()}
                                                    {log.cached_tokens ? ` (${log.cached_tokens} cached)` : ""}
                                                </td>
                                                <td className="p-4 text-right text-green-600 font-black text-[0.7rem]">${cost.toFixed(6)}</td>
                                                <td className="p-4">
                                                    <span className={`text-[0.6rem] font-black uppercase tracking-widest ${log.status === "success" ? "text-green-600" : "text-red-600"}`}>
                                                        {log.status}
                                                    </span>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </ScrollArea>
                    )}
                </div>
            </div>
        </div>
    );
};

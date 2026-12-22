'use client';

import { useState, useRef, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";
import { Loader2, Mic, Square, Volume2 } from "lucide-react";
import { LillyLogo } from "@/components/ui/LillyLogo";
import { useToast } from "@/hooks/use-toast";

const QUESTIONS = [
    "Tell us about yourself and your background.",
    "What are your greatest professional strengths?",
    "Describe a challenging situation you faced and how you handled it.",
    "What is your biggest weakness and how are you working on it?",
    "Where do you see yourself in 5 years?",
    "Why do you want to work for RootedAI?",
    "Do you have any questions for us?"
];

const AUDIO_MIME_CANDIDATES = [
    { mime: "audio/webm;codecs=opus", ext: "webm" },
    { mime: "audio/webm", ext: "webm" },
    { mime: "audio/mp4;codecs=mp4a.40.2", ext: "mp4" },
    { mime: "audio/mp4", ext: "mp4" },
    { mime: "audio/ogg;codecs=opus", ext: "ogg" },
    { mime: "audio/ogg", ext: "ogg" },
];

function pickSupportedAudioFormat(): { mime: string; ext: string } {
    if (typeof MediaRecorder === "undefined") {
        return { mime: "audio/webm", ext: "webm" };
    }
    for (const candidate of AUDIO_MIME_CANDIDATES) {
        if (MediaRecorder.isTypeSupported(candidate.mime)) {
            return candidate;
        }
    }
    return { mime: "", ext: "webm" };
}

function getExtForMime(mime: string): string {
    const lower = mime.toLowerCase();
    if (lower.includes("mp4") || lower.includes("m4a") || lower.includes("aac")) return "mp4";
    if (lower.includes("ogg")) return "ogg";
    if (lower.includes("wav")) return "wav";
    return "webm";
}

interface PendingAnalysisItem {
    interviewId: string;
    audioUrl: string;
    question: string;
}

interface CommunicationAssessmentRunnerProps {
    completionRedirect: string;
}

export function CommunicationAssessmentRunner({
    completionRedirect,
}: CommunicationAssessmentRunnerProps) {
    const router = useRouter();
    const { toast } = useToast();

    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [application, setApplication] = useState<any>(null);
    const [applicationId, setApplicationId] = useState<string | null>(null);
    const [recording, setRecording] = useState(false);
    const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
    const [audioUrl, setAudioUrl] = useState<string | null>(null);
    const [micLevels, setMicLevels] = useState<number[]>([15, 20, 25, 20, 15]);
    const [peakLevel, setPeakLevel] = useState(0);
    const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
    const [timeLeft, setTimeLeft] = useState(60);

    const mediaRecorderRef = useRef<MediaRecorder | null>(null);
    const chunksRef = useRef<Blob[]>([]);
    const streamRef = useRef<MediaStream | null>(null);
    const audioContextRef = useRef<AudioContext | null>(null);
    const rafRef = useRef<number | null>(null);
    const analysisQueueRef = useRef<PendingAnalysisItem[]>([]);
    const queueRunningRef = useRef(false);
    const audioUrlRef = useRef<string | null>(null);

    useEffect(() => {
        audioUrlRef.current = audioUrl;
    }, [audioUrl]);

    const cleanupAudioResources = useCallback(() => {
        if (rafRef.current !== null) {
            cancelAnimationFrame(rafRef.current);
            rafRef.current = null;
        }
        if (audioContextRef.current) {
            audioContextRef.current.close().catch(() => {});
            audioContextRef.current = null;
        }
        if (streamRef.current) {
            streamRef.current.getTracks().forEach((track) => track.stop());
            streamRef.current = null;
        }
    }, []);

    useEffect(() => {
        return () => {
            cleanupAudioResources();
            if (audioUrlRef.current) {
                URL.revokeObjectURL(audioUrlRef.current);
            }
        };
    }, [cleanupAudioResources]);

    useEffect(() => {
        const id = sessionStorage.getItem("candidateId");
        if (!id) {
            router.push("/candidate-login");
            return;
        }
        setApplicationId(id);
    }, [router]);

    const fetchApplication = useCallback(async (id: string) => {
        try {
            const { data, error } = await supabase
                .from("applications" as any)
                .select("*, jobs(title)")
                .eq("id", id)
                .single();

            if (error) throw error;

            const allowedStatuses = ["Applied", "Interview Sent", "Invited to Interview"];
            if (!allowedStatuses.includes((data as any).status)) {
                router.push("/candidate-status");
                return;
            }

            // Resume-safe: skip questions already answered so refreshes do not duplicate Q1
            const { data: existingInterviews } = await supabase
                .from("interviews" as any)
                .select("question")
                .eq("application_id", id);

            if (existingInterviews && existingInterviews.length > 0) {
                const answered = new Set(
                    existingInterviews.map((row: any) => String(row.question || "").trim())
                );
                const nextIndex = QUESTIONS.findIndex((q) => !answered.has(q));
                if (nextIndex === -1) {
                    await supabase
                        .from("applications" as any)
                        .update({ status: "Communication Round Completed" })
                        .eq("id", id);
                    router.push(completionRedirect);
                    return;
                }
                setCurrentQuestionIndex(nextIndex);
            }

            setApplication(data);
        } catch (error) {
            console.error("Error fetching application:", error);
            toast({
                title: "Error",
                description: "Failed to load interview details.",
                variant: "destructive",
            });
        } finally {
            setLoading(false);
        }
    }, [completionRedirect, router, toast]);

    useEffect(() => {
        if (applicationId) {
            fetchApplication(applicationId);
        }
    }, [applicationId, fetchApplication]);

    const stopRecording = useCallback(() => {
        const recorder = mediaRecorderRef.current;
        if (recorder && recorder.state !== "inactive") {
            try {
                recorder.requestData();
            } catch {
                // requestData may throw on some browsers right before stop
            }
            recorder.stop();
        }
        setRecording(false);
    }, []);

    useEffect(() => {
        let interval: NodeJS.Timeout | undefined;
        if (recording && timeLeft > 0) {
            interval = setInterval(() => {
                setTimeLeft((prev) => prev - 1);
            }, 1000);
        } else if (timeLeft === 0 && recording) {
            stopRecording();
        }
        return () => {
            if (interval) clearInterval(interval);
        };
    }, [recording, timeLeft, stopRecording]);

    const drainClientQueue = useCallback(async () => {
        if (queueRunningRef.current) return;
        queueRunningRef.current = true;
        try {
            while (analysisQueueRef.current.length > 0) {
                const item = analysisQueueRef.current.shift();
                if (!item) continue;
                try {
                    const { error } = await supabase.functions.invoke("analyze-interview", {
                        body: item,
                    });
                    if (error) {
                        console.error("Background analyze-interview error:", error);
                    }
                } catch (err) {
                    console.error("Background analyze-interview invoke failed:", err);
                }
                if (analysisQueueRef.current.length > 0) {
                    await new Promise((res) => setTimeout(res, 3500));
                }
            }
        } finally {
            queueRunningRef.current = false;
        }
    }, []);

    const startRecording = async () => {
        try {
            if (audioUrl) {
                URL.revokeObjectURL(audioUrl);
                setAudioUrl(null);
            }
            setAudioBlob(null);
            setPeakLevel(0);

            const stream = await navigator.mediaDevices.getUserMedia({
                audio: {
                    echoCancellation: true,
                    noiseSuppression: true,
                    autoGainControl: true,
                },
            });
            streamRef.current = stream;

            const chosen = pickSupportedAudioFormat();
            const recorderOptions = chosen.mime ? { mimeType: chosen.mime } : undefined;
            const recorder = new MediaRecorder(stream, recorderOptions);
            mediaRecorderRef.current = recorder;
            chunksRef.current = [];

            // Live mic level meter
            try {
                const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
                if (AudioCtx) {
                    const ctx = new AudioCtx();
                    audioContextRef.current = ctx;
                    const source = ctx.createMediaStreamSource(stream);
                    const analyser = ctx.createAnalyser();
                    analyser.fftSize = 64;
                    source.connect(analyser);
                    const dataArray = new Uint8Array(analyser.frequencyBinCount);

                    const updateLevels = () => {
                        analyser.getByteFrequencyData(dataArray);
                        const slice = Array.from(dataArray.slice(0, 5));
                        const maxVal = Math.max(...slice, 0);
                        setPeakLevel((prev) => Math.max(prev, maxVal));
                        setMicLevels(slice.map((v) => Math.max(12, Math.min(100, Math.round((v / 255) * 100)))));
                        rafRef.current = requestAnimationFrame(updateLevels);
                    };
                    rafRef.current = requestAnimationFrame(updateLevels);
                }
            } catch {
                // Non-critical if Web Audio visualizer unavailable
            }

            recorder.ondataavailable = (e) => {
                if (e.data && e.data.size > 0) {
                    chunksRef.current.push(e.data);
                }
            };

            recorder.onstop = () => {
                const actualMime = recorder.mimeType || chosen.mime || chunksRef.current[0]?.type || "audio/webm";
                const blob = new Blob(chunksRef.current, { type: actualMime });
                cleanupAudioResources();

                if (blob.size < 512) {
                    toast({
                        title: "Recording Too Short or Empty",
                        description: "No audio was captured. Please check your microphone and record your answer again.",
                        variant: "destructive",
                    });
                    setAudioBlob(null);
                    setAudioUrl(null);
                    return;
                }

                const objectUrl = URL.createObjectURL(blob);
                setAudioBlob(blob);
                setAudioUrl(objectUrl);
            };

            recorder.start(250);
            setRecording(true);
            setTimeLeft(60);
        } catch (error) {
            console.error("Error accessing microphone:", error);
            cleanupAudioResources();
            toast({
                title: "Microphone Error",
                description: "Could not access microphone. Please grant permission and try again.",
                variant: "destructive",
            });
        }
    };

    const handleRetake = () => {
        if (audioUrl) {
            URL.revokeObjectURL(audioUrl);
        }
        setAudioUrl(null);
        setAudioBlob(null);
        setPeakLevel(0);
    };

    const handleNext = async () => {
        if (!audioBlob || !applicationId) return;
        if (audioBlob.size < 512) {
            toast({
                title: "Invalid Recording",
                description: "Your recording appears empty. Please record again.",
                variant: "destructive",
            });
            return;
        }

        setSubmitting(true);
        try {
            const ext = getExtForMime(audioBlob.type);
            const fileName = `${applicationId}/${Date.now()}_q${currentQuestionIndex + 1}.${ext}`;
            const { error: uploadError } = await supabase.storage
                .from("interview-recordings")
                .upload(fileName, audioBlob, {
                    contentType: audioBlob.type || "audio/webm",
                    upsert: false,
                });

            if (uploadError) throw uploadError;

            const questionText = QUESTIONS[currentQuestionIndex];
            const { data, error: dbError } = await supabase
                .from("interviews" as any)
                .insert({
                    application_id: applicationId,
                    question: questionText,
                    audio_url: fileName,
                    ai_score: 0,
                    ai_feedback: "AI analysis pending...",
                    status: "Pending",
                })
                .select()
                .single();

            if (dbError) throw dbError;

            analysisQueueRef.current.push({
                interviewId: (data as any).id,
                audioUrl: fileName,
                question: questionText,
            });
            void drainClientQueue();

            if (audioUrl) {
                URL.revokeObjectURL(audioUrl);
            }
            setAudioBlob(null);
            setAudioUrl(null);
            setPeakLevel(0);

            if (currentQuestionIndex < QUESTIONS.length - 1) {
                toast({
                    title: "Answer Saved",
                    description: "Proceeding to next question...",
                });
                setCurrentQuestionIndex((prev) => prev + 1);
                setTimeLeft(60);
            } else {
                // Ensure status is updated and kick off server-side queue drain for any remaining pending rows
                await supabase
                    .from("applications" as any)
                    .update({ status: "Communication Round Completed" })
                    .eq("id", applicationId);

                await supabase.functions
                    .invoke("analyze-interview", {
                        body: {
                            applicationId,
                            processPending: true,
                        },
                    })
                    .catch((err) => console.error("Final pending queue trigger error:", err));

                toast({
                    title: "Assessment Complete",
                    description: "Thank you for completing the interview! Your answers are being evaluated.",
                });
                router.push(completionRedirect);
            }
        } catch (error: any) {
            console.error("Error saving answer:", error);
            toast({
                title: "Error",
                description: error?.message || "Failed to save answer. Please try again.",
                variant: "destructive",
            });
        } finally {
            setSubmitting(false);
        }
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center min-h-screen bg-black text-white">
                <Loader2 className="w-8 h-8 animate-spin" />
            </div>
        );
    }

    if (!application) return null;

    const formatTime = (seconds: number) => {
        const mins = Math.floor(seconds / 60);
        const secs = seconds % 60;
        return `${mins}:${secs.toString().padStart(2, "0")}`;
    };

    return (
        <div className="min-h-screen bg-[#0D061A] text-white flex flex-col items-center justify-center p-4 relative overflow-hidden">
            <div className="absolute inset-0 z-0 pointer-events-none">
                <div className="absolute top-0 left-0 w-96 h-96 bg-[#240747]/70 rounded-full blur-3xl transform -translate-x-1/2 -translate-y-1/2" />
                <div className="absolute bottom-0 right-0 w-96 h-96 bg-[#F6851B]/20 rounded-full blur-3xl transform translate-x-1/2 translate-y-1/2" />
            </div>

            <div className="z-10 w-full max-w-2xl space-y-8">
                <div className="text-center space-y-2">
                    <div className="inline-flex items-center gap-2 px-3.5 py-1.5 bg-white/10 border border-white/20 backdrop-blur-md rounded-full text-xs tracking-widest uppercase text-white/80 mb-3">
                        <LillyLogo size={16} variant="bare" />
                        AI Communication Assessment
                    </div>
                    <h1 className="text-4xl font-bold tracking-tight" style={{ color: "#FFFFFF" }}>
                        Question {currentQuestionIndex + 1} of {QUESTIONS.length}
                    </h1>
                    <div className="h-1.5 w-full bg-white/10 rounded-full mt-6 overflow-hidden">
                        <div
                            className="h-full bg-gradient-to-r from-[#F6851B] to-[#FFB347] transition-all duration-500 ease-out"
                            style={{ width: `${((currentQuestionIndex + 1) / QUESTIONS.length) * 100}%` }}
                        />
                    </div>
                </div>

                <Card className="bg-white/[0.07] border border-white/15 backdrop-blur-xl ring-1 ring-white/10 shadow-[0_24px_60px_rgba(0,0,0,0.45)] rounded-3xl">
                    <CardContent className="p-8 text-center space-y-8">
                        <div className="space-y-4">
                            <h2 className="text-2xl font-medium leading-relaxed" style={{ color: "#FFFFFF" }}>
                                &ldquo;{QUESTIONS[currentQuestionIndex]}&rdquo;
                            </h2>
                            <p className="text-white/60 text-sm">
                                Please record your answer clearly. You have 60 seconds.
                            </p>
                        </div>

                        <div className="flex flex-col justify-center items-center min-h-[6rem] gap-3">
                            {recording ? (
                                <div className="space-y-3">
                                    <div className="flex items-center gap-2 justify-center">
                                        <div className="w-3 h-3 bg-red-500 rounded-full animate-pulse" />
                                        <span className="font-mono text-2xl font-bold">{formatTime(timeLeft)}</span>
                                    </div>
                                    <div className="flex gap-1.5 items-end h-8 justify-center">
                                        {micLevels.map((lvl, i) => (
                                            <div
                                                key={i}
                                                className="w-1.5 bg-emerald-400 rounded-full transition-all duration-75"
                                                style={{ height: `${lvl}%` }}
                                            />
                                        ))}
                                    </div>
                                    {peakLevel < 5 && (
                                        <p className="text-xs text-amber-400 flex items-center justify-center gap-1">
                                            <Volume2 className="w-3.5 h-3.5" /> Speak closer to your mic — low audio detected
                                        </p>
                                    )}
                                </div>
                            ) : audioUrl ? (
                                <div className="w-full max-w-md space-y-2">
                                    <audio controls src={audioUrl} className="w-full" />
                                    <p className="text-xs text-white/50">
                                        Preview your recording before submitting.
                                    </p>
                                </div>
                            ) : (
                                <div className="text-white/20 font-mono text-xl">01:00</div>
                            )}
                        </div>

                        <div className="flex justify-center gap-4">
                            {!recording && !audioUrl && (
                                <Button
                                    size="lg"
                                    className="bg-white text-black hover:bg-white/90 rounded-full px-8"
                                    onClick={startRecording}
                                >
                                    <Mic className="w-4 h-4 mr-2" />
                                    Start Recording
                                </Button>
                            )}

                            {recording && (
                                <Button
                                    size="lg"
                                    variant="destructive"
                                    className="rounded-full px-8"
                                    onClick={stopRecording}
                                >
                                    <Square className="w-4 h-4 mr-2" />
                                    Stop Recording
                                </Button>
                            )}

                            {audioUrl && (
                                <div className="flex gap-4">
                                    <Button
                                        variant="outline"
                                        className="border-white/20 hover:bg-white/10 text-white rounded-full"
                                        onClick={handleRetake}
                                        disabled={submitting}
                                    >
                                        Retake
                                    </Button>
                                    <Button
                                        className="bg-white text-black hover:bg-white/90 rounded-full px-8"
                                        onClick={handleNext}
                                        disabled={submitting}
                                    >
                                        {submitting ? (
                                            <Loader2 className="w-4 h-4 animate-spin" />
                                        ) : currentQuestionIndex === QUESTIONS.length - 1 ? (
                                            "Submit Assessment"
                                        ) : (
                                            "Next Question"
                                        )}
                                    </Button>
                                </div>
                            )}
                        </div>
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}

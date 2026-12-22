'use client';

import React, { useState, useRef, useEffect, useCallback, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import Webcam from 'react-webcam';
import {
    Mic,
    MicOff,
    Video,
    VideoOff,
    MessageSquare,
    Clock,
    LogOut,
    Volume2,
    AlertTriangle,
    CheckCircle2,
    Loader2,
} from 'lucide-react';
import RootedLogo from '@/components/ui/RootedLogo';
import { LillyLogo } from '@/components/ui/LillyLogo';
import { supabase } from '@/integrations/supabase/client';

const AUDIO_MIME_CANDIDATES = [
    { mime: 'audio/webm;codecs=opus', ext: 'webm' },
    { mime: 'audio/webm', ext: 'webm' },
    { mime: 'audio/mp4;codecs=mp4a.40.2', ext: 'mp4' },
    { mime: 'audio/mp4', ext: 'mp4' },
    { mime: 'audio/ogg;codecs=opus', ext: 'ogg' },
    { mime: 'audio/ogg', ext: 'ogg' },
];

function getExtForMime(mime: string): string {
    const lower = mime.toLowerCase();
    if (lower.includes('mp4') || lower.includes('m4a') || lower.includes('aac')) return 'mp4';
    if (lower.includes('ogg')) return 'ogg';
    if (lower.includes('wav')) return 'wav';
    return 'webm';
}

function AIInterviewContent() {
    const searchParams = useSearchParams();
    const router = useRouter();
    const token = searchParams.get('token');

    const [initializing, setInitializing] = useState(true);
    const [tokenError, setTokenError] = useState<string | null>(null);
    const [candidateName, setCandidateName] = useState('');
    const [jobTitle, setJobTitle] = useState('');
    const [status, setStatus] = useState('Verifying interview session...');
    const [isRecording, setIsRecording] = useState(false);
    const [messages, setMessages] = useState<{ role: 'user' | 'ai'; text: string }[]>([]);
    const [aiThinking, setAiThinking] = useState(false);
    const [isInterviewComplete, setIsInterviewComplete] = useState(false);
    const [turnCount, setTurnCount] = useState(1);
    const [maxTurns, setMaxTurns] = useState(7);
    const [timeLeft, setTimeLeft] = useState(90);
    const [tabViolations, setTabViolations] = useState(0);

    // Real hardware status for Camera & Microphone
    const [cameraReady, setCameraReady] = useState(false);
    const [cameraError, setCameraError] = useState<string | null>(null);
    const [micReady, setMicReady] = useState<boolean | null>(null);
    const [micError, setMicError] = useState<string | null>(null);
    const [micLevels, setMicLevels] = useState<number[]>([15, 20, 25, 20, 15]);

    const mediaRecorderRef = useRef<MediaRecorder | null>(null);
    const streamRef = useRef<MediaStream | null>(null);
    const audioContextRef = useRef<AudioContext | null>(null);
    const rafRef = useRef<number | null>(null);
    const webcamRef = useRef<Webcam>(null);
    const messagesEndRef = useRef<HTMLDivElement>(null);

    const MAX_ANSWER_TIME = 90;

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

    const speakText = useCallback((text: string) => {
        if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
        try {
            window.speechSynthesis.cancel();
            const utterance = new SpeechSynthesisUtterance(text);
            const voices = window.speechSynthesis.getVoices();
            const preferred = voices.find(
                (v) =>
                    v.name.includes('Zira') ||
                    v.name.includes('Google US English') ||
                    v.name.includes('Samantha') ||
                    v.lang.startsWith('en')
            );
            if (preferred) utterance.voice = preferred;
            window.speechSynthesis.speak(utterance);
        } catch {
            // Non-fatal if speechSynthesis unavailable
        }
    }, []);

    // Verify token & check microphone permission on mount
    useEffect(() => {
        let cancelled = false;

        async function initSession() {
            if (!token) {
                setTokenError('No interview token provided. Please sign in from the Final Interview Login page.');
                setInitializing(false);
                return;
            }

            try {
                const { data, error } = await supabase.functions.invoke('conduct-ai-interview', {
                    body: { action: 'init', interview_token: token },
                });

                if (error) {
                    let msg = error.message || 'Invalid or expired interview link.';
                    if (typeof (error as any).context?.json === 'function') {
                        try {
                            const errBody = await (error as any).context.json();
                            if (errBody?.error) msg = errBody.error;
                        } catch {
                            // ignore
                        }
                    }
                    throw new Error(msg);
                }

                if (data?.error) throw new Error(data.error);
                if (cancelled) return;

                setCandidateName(data.candidateName || '');
                setJobTitle(data.jobTitle || '');
                const initialMsgs = Array.isArray(data.messages) && data.messages.length > 0
                    ? data.messages
                    : [{ role: 'ai' as const, text: "Hello! I'm the AI Founder. Let's begin when you're ready." }];
                setMessages(initialMsgs);
                const serverMax = Number(data.max_turns) || 7;
                setMaxTurns(serverMax);
                setTurnCount(Math.min(Number(data.current_turn) || Math.max(1, initialMsgs.filter((m: any) => m.role === 'user').length + 1), serverMax));

                if (data.is_interview_complete) {
                    setIsInterviewComplete(true);
                    setStatus('Interview Complete. Thank you!');
                } else {
                    setStatus("Ready. Click 'Start Answer' to speak.");
                    speakText(initialMsgs[initialMsgs.length - 1].text);
                }
            } catch (err: any) {
                if (!cancelled) {
                    setTokenError(err?.message || 'Unable to verify interview session.');
                }
            } finally {
                if (!cancelled) {
                    setInitializing(false);
                }
            }
        }

        // Probe mic access early so permissions prompt appears before recording
        async function probeMicrophone() {
            try {
                const micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
                micStream.getTracks().forEach((t) => t.stop());
                if (!cancelled) {
                    setMicReady(true);
                    setMicError(null);
                }
            } catch {
                if (!cancelled) {
                    setMicReady(false);
                    setMicError('Microphone permission is required for the interview.');
                }
            }
        }

        void initSession();
        void probeMicrophone();

        return () => {
            cancelled = true;
            cleanupAudioResources();
            if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
                window.speechSynthesis.cancel();
            }
        };
    }, [token, cleanupAudioResources, speakText]);

    useEffect(() => {
        const handleVisibilityChange = () => {
            if (document.hidden && !isInterviewComplete && !tokenError) {
                setTabViolations((prev) => prev + 1);
            }
        };

        document.addEventListener('visibilitychange', handleVisibilityChange);

        const loadVoices = () => {
            if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
                window.speechSynthesis.getVoices();
            }
        };
        loadVoices();
        if (typeof window !== 'undefined' && 'speechSynthesis' in window && window.speechSynthesis.onvoiceschanged !== undefined) {
            window.speechSynthesis.onvoiceschanged = loadVoices;
        }

        return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
    }, [isInterviewComplete, tokenError]);

    const stopRecording = useCallback(() => {
        const recorder = mediaRecorderRef.current;
        if (recorder && recorder.state !== 'inactive') {
            try {
                recorder.requestData();
            } catch {
                // ignore
            }
            recorder.stop();
        }
        setIsRecording(false);
        setStatus('Processing your response...');
    }, []);

    useEffect(() => {
        let interval: NodeJS.Timeout | undefined;
        if (isRecording && timeLeft > 0) {
            interval = setInterval(() => {
                setTimeLeft((prev) => prev - 1);
            }, 1000);
        } else if (timeLeft === 0 && isRecording) {
            stopRecording();
        }
        return () => {
            if (interval) clearInterval(interval);
        };
    }, [isRecording, timeLeft, stopRecording]);

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages, aiThinking]);

    const handleSubmission = async (audioBlob: Blob) => {
        setAiThinking(true);
        const imageSrc = cameraReady ? webcamRef.current?.getScreenshot() : null;
        const ext = getExtForMime(audioBlob.type);

        const formData = new FormData();
        formData.append('interview_token', token || '');
        formData.append('audio', audioBlob, `recording.${ext}`);
        formData.append('tab_violations', tabViolations.toString());
        if (imageSrc) formData.append('frame', imageSrc);

        try {
            const { data, error } = await supabase.functions.invoke('conduct-ai-interview', {
                body: formData,
            });

            if (error) {
                let msg = error.message || 'AI Processing Failed';
                if (typeof (error as any).context?.json === 'function') {
                    try {
                        const errBody = await (error as any).context.json();
                        if (errBody?.error) msg = errBody.error;
                    } catch {
                        // ignore
                    }
                }
                throw new Error(msg);
            }

            if (data?.error) throw new Error(data.error);

            const userReplyText = data.user_text && !String(data.user_text).startsWith('[')
                ? data.user_text
                : data.user_text || '(Audio Response)';

            setMessages((prev) => [
                ...prev,
                { role: 'user', text: userReplyText },
                { role: 'ai', text: data.reply },
            ]);

            const serverMax = Number(data.max_turns) || maxTurns;
            setMaxTurns(serverMax);
            const nextTurn = Number(data.current_turn) ? Number(data.current_turn) + (data.is_interview_complete ? 0 : 1) : turnCount + 1;
            setTurnCount(Math.min(nextTurn, serverMax));
            speakText(data.reply);

            if (data.is_interview_complete || (Number(data.current_turn) >= serverMax)) {
                setStatus('Interview Complete. Thank you!');
                setIsInterviewComplete(true);
            } else {
                setStatus("Your turn. Click 'Start Answer' when ready.");
            }
        } catch (error: any) {
            setStatus(`Error: ${error?.message || 'Failed to submit response. Please try again.'}`);
        } finally {
            setAiThinking(false);
        }
    };

    const startRecording = async () => {
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
            window.speechSynthesis.cancel();
        }

        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                audio: {
                    echoCancellation: true,
                    noiseSuppression: true,
                    autoGainControl: true,
                },
            });
            streamRef.current = stream;
            setMicReady(true);
            setMicError(null);

            const chosen = AUDIO_MIME_CANDIDATES.find((c) => MediaRecorder.isTypeSupported(c.mime));
            const options = chosen ? { mimeType: chosen.mime } : undefined;
            const mediaRecorder = new MediaRecorder(stream, options);
            mediaRecorderRef.current = mediaRecorder;
            const chunks: Blob[] = [];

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
                        setMicLevels(slice.map((v) => Math.max(12, Math.min(100, Math.round((v / 255) * 100)))));
                        rafRef.current = requestAnimationFrame(updateLevels);
                    };
                    rafRef.current = requestAnimationFrame(updateLevels);
                }
            } catch {
                // Non-critical
            }

            mediaRecorder.ondataavailable = (e) => {
                if (e.data && e.data.size > 0) chunks.push(e.data);
            };

            mediaRecorder.onstop = () => {
                const actualType = mediaRecorder.mimeType || chosen?.mime || chunks[0]?.type || 'audio/webm';
                const audioBlob = new Blob(chunks, { type: actualType });
                cleanupAudioResources();

                if (audioBlob.size >= 512) {
                    void handleSubmission(audioBlob);
                } else {
                    setStatus('No audio captured. Please check your microphone and try again.');
                    setIsRecording(false);
                }
            };

            mediaRecorder.start(500);
            setTimeLeft(MAX_ANSWER_TIME);
            setIsRecording(true);
            setStatus('Recording... Speak clearly.');
        } catch (err: any) {
            console.error('Mic Error:', err);
            cleanupAudioResources();
            setMicReady(false);
            setMicError('Could not access microphone. Please allow microphone access.');
            setStatus('Error: Could not access microphone.');
            setIsRecording(false);
        }
    };

    const finishEarly = async () => {
        if (!confirm('Are you sure you want to end and submit the interview now?')) return;
        setStatus('Generating final evaluation...');
        setAiThinking(true);
        const formData = new FormData();
        formData.append('interview_token', token || '');
        formData.append('force_end', 'true');
        formData.append('tab_violations', tabViolations.toString());

        try {
            const { data } = await supabase.functions.invoke('conduct-ai-interview', {
                body: formData,
            });
            if (data?.reply) {
                setMessages((prev) => [...prev, { role: 'ai', text: data.reply }]);
            }
            setIsInterviewComplete(true);
            setStatus('Interview Complete. Thank you!');
        } catch {
            router.push('/');
        } finally {
            setAiThinking(false);
        }
    };

    if (initializing) {
        return (
            <div className="min-h-screen bg-black text-white flex flex-col items-center justify-center gap-4">
                <Loader2 className="w-8 h-8 animate-spin text-white" />
                <p className="text-sm text-zinc-400">Verifying interview session...</p>
            </div>
        );
    }

    if (tokenError) {
        return (
            <div className="min-h-screen bg-black text-white flex flex-col items-center justify-center p-6">
                <div className="max-w-md w-full bg-zinc-900 border border-zinc-800 rounded-2xl p-8 text-center space-y-4">
                    <AlertTriangle className="w-12 h-12 text-amber-400 mx-auto" />
                    <h1 className="text-xl font-bold">Unable to Join Interview</h1>
                    <p className="text-sm text-zinc-400">{tokenError}</p>
                    <Link
                        href="/final-interview-login"
                        className="inline-block bg-white text-black font-bold px-6 py-3 rounded-xl hover:bg-zinc-200 transition"
                    >
                        Back to Final Interview Login
                    </Link>
                </div>
            </div>
        );
    }

    const progressPercentage = Math.min((turnCount / maxTurns) * 100, 100);

    return (
        <div className="relative min-h-screen md:h-screen bg-[#0D061A] text-white flex flex-col font-sans md:overflow-hidden">
            <div className="pointer-events-none absolute inset-0 overflow-hidden">
                <div className="absolute -top-32 -left-24 h-96 w-96 rounded-full bg-[#240747]/70 blur-3xl" />
                <div className="absolute top-1/3 right-0 h-80 w-80 rounded-full bg-[#F6851B]/15 blur-3xl" />
                <div className="absolute bottom-0 left-1/3 h-72 w-72 rounded-full bg-[#6D28D9]/20 blur-3xl" />
            </div>

            <div className="relative z-10 p-4 border-b border-white/10 flex justify-between items-center bg-[#140A26]/70 backdrop-blur-xl shrink-0">
                <Link href="/" className="flex items-center gap-3">
                    <RootedLogo size={28} showText={false} variant="dark" />
                    <div>
                        <span className="font-semibold text-lg tracking-tight text-white">Interview Portal</span>
                        {jobTitle && <span className="hidden sm:inline text-xs text-white/60 ml-3">{jobTitle}{candidateName ? ` · ${candidateName}` : ''}</span>}
                    </div>
                </Link>
                <button
                    onClick={finishEarly}
                    disabled={aiThinking || isInterviewComplete}
                    className="rounded-xl border border-white/15 bg-white/5 px-3.5 py-1.5 text-white/80 hover:bg-white/10 hover:text-white flex items-center gap-2 text-sm backdrop-blur-md transition-colors disabled:opacity-40"
                >
                    <LogOut size={16} /> Exit / Submit Early
                </button>
            </div>

            <div className="relative z-10 w-full bg-white/10 h-1 shrink-0">
                <div className="bg-gradient-to-r from-[#F6851B] to-[#FFB347] h-full transition-all duration-500" style={{ width: `${progressPercentage}%` }}></div>
            </div>

            <div className="relative z-10 flex-1 flex flex-col md:flex-row p-4 md:p-6 gap-6 max-w-7xl mx-auto w-full md:overflow-hidden">
                <div className="flex-1 flex flex-col gap-6 md:h-full md:overflow-y-auto">
                    <div className="relative rounded-3xl overflow-hidden border border-white/15 bg-white/5 shadow-[0_20px_50px_rgba(0,0,0,0.45)] backdrop-blur-xl aspect-video group shrink-0">
                        <Webcam
                            ref={webcamRef}
                            audio={false}
                            mirrored
                            screenshotFormat="image/jpeg"
                            videoConstraints={{ facingMode: 'user', width: 640, height: 360 }}
                            onUserMedia={() => {
                                setCameraReady(true);
                                setCameraError(null);
                            }}
                            onUserMediaError={() => {
                                setCameraReady(false);
                                setCameraError('Camera access blocked or unavailable. Please enable your camera.');
                            }}
                            className="w-full h-full object-cover opacity-90 group-hover:opacity-100 transition-opacity"
                        />
                        {cameraError && (
                            <div className="absolute inset-0 bg-zinc-950/90 flex flex-col items-center justify-center p-6 text-center gap-2">
                                <VideoOff className="w-8 h-8 text-red-400" />
                                <p className="text-sm text-red-300 font-medium">{cameraError}</p>
                            </div>
                        )}
                        <div className="absolute top-4 left-4 flex flex-wrap gap-2">
                            <div className="bg-black/70 backdrop-blur px-3 py-1 rounded-full text-xs text-white flex items-center gap-2 border border-white/10">
                                <div className={`w-2 h-2 rounded-full ${cameraReady ? 'bg-green-500 animate-pulse' : 'bg-red-500'}`}></div>
                                {cameraReady ? (
                                    <span className="flex items-center gap-1"><Video size={12} /> Camera Active</span>
                                ) : (
                                    <span>Camera Off</span>
                                )}
                            </div>
                            <div className="bg-black/70 backdrop-blur px-3 py-1 rounded-full text-xs text-white flex items-center gap-2 border border-white/10">
                                <div className={`w-2 h-2 rounded-full ${micReady ? 'bg-green-500' : micReady === false ? 'bg-red-500' : 'bg-amber-400'}`}></div>
                                {micReady ? (
                                    <span className="flex items-center gap-1"><CheckCircle2 size={12} /> Mic Ready</span>
                                ) : micReady === false ? (
                                    <span>Mic Blocked</span>
                                ) : (
                                    <span>Checking Mic...</span>
                                )}
                            </div>
                        </div>
                    </div>

                    <div className="relative overflow-hidden bg-white/[0.06] p-6 md:p-8 rounded-3xl border border-white/15 flex flex-col items-center justify-center gap-4 shadow-[0_20px_50px_rgba(0,0,0,0.4)] backdrop-blur-xl ring-1 ring-white/10 shrink-0">
                        <div className="pointer-events-none absolute -top-12 right-12 h-36 w-36 rounded-full bg-[#F6851B]/15 blur-2xl" />
                        <div className="text-center z-10 flex flex-col items-center gap-2">
                            <LillyLogo size={42} />
                            <h2 className="text-2xl font-bold mb-0.5" style={{ color: "#FFFFFF" }}>AI Founder Agent</h2>
                            <p className="text-white/70 text-sm">{status}</p>
                            {micError && <p className="text-red-400 text-xs mt-1">{micError}</p>}
                            {tabViolations > 0 && (
                                <p className="text-amber-400 text-xs mt-1">
                                    Warning: Tab Switch Detected ({tabViolations})
                                </p>
                            )}
                        </div>

                        {isRecording && (
                            <div className="flex gap-1.5 items-end h-7 justify-center">
                                {micLevels.map((lvl, i) => (
                                    <div
                                        key={i}
                                        className="w-1.5 bg-emerald-400 rounded-full transition-all duration-75"
                                        style={{ height: `${lvl}%` }}
                                    />
                                ))}
                            </div>
                        )}

                        <div className="flex items-center gap-6 z-10 w-full justify-center mt-2">
                            {!isInterviewComplete ? (
                                !isRecording ? (
                                    <button
                                        onClick={startRecording}
                                        disabled={aiThinking}
                                        className="flex items-center gap-3 bg-white text-black hover:bg-zinc-200 px-8 py-4 rounded-full font-bold text-lg transition-all transform hover:scale-105 shadow-lg shadow-white/10 disabled:opacity-50 disabled:scale-100"
                                    >
                                        <Mic size={24} /> {aiThinking ? 'Analyzing...' : 'Start Answer'}
                                    </button>
                                ) : (
                                    <div className="flex flex-col items-center gap-4">
                                        <button
                                            onClick={stopRecording}
                                            className="flex items-center gap-3 bg-red-600 hover:bg-red-500 text-white px-8 py-4 rounded-full font-bold text-lg transition-all transform hover:scale-105 shadow-lg shadow-red-500/20"
                                        >
                                            <MicOff size={24} /> Stop &amp; Send
                                        </button>
                                        <div className="flex items-center gap-2 text-red-400 font-mono text-sm">
                                            <Clock size={14} /> {timeLeft}s
                                        </div>
                                    </div>
                                )
                            ) : (
                                <button
                                    onClick={() => router.push('/')}
                                    className="flex items-center gap-3 bg-green-500 hover:bg-green-400 text-black px-8 py-4 rounded-full font-bold text-lg transition-all transform hover:scale-105 shadow-lg shadow-green-500/20"
                                >
                                    Assessment Complete · Return Home
                                </button>
                            )}
                        </div>
                    </div>
                </div>

                <div className="w-full md:w-[400px] bg-white/[0.06] rounded-3xl border border-white/15 flex flex-col shadow-[0_20px_50px_rgba(0,0,0,0.4)] backdrop-blur-xl ring-1 ring-white/10 h-[500px] md:h-full overflow-hidden">
                    <div className="p-4 border-b border-white/10 font-medium flex items-center justify-between text-white/85 bg-white/[0.04] rounded-t-3xl shrink-0">
                        <div className="flex items-center gap-2">
                            <MessageSquare size={18} className="text-[#FFB347]" /> Transcript
                        </div>
                        <span className="text-xs text-white/60">Question {turnCount}/{maxTurns}</span>
                    </div>

                    <div className="flex-1 overflow-y-auto p-4 space-y-6">
                        {messages.map((msg, idx) => (
                            <div key={idx} className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
                                <div className="flex items-center gap-2 mb-1 px-1">
                                    <span className="text-xs text-white/60 flex items-center gap-1.5">
                                        {msg.role === 'ai' && <LillyLogo size={14} animated={false} variant="bare" />}
                                        {msg.role === 'user' ? 'You' : 'AI Agent'}
                                    </span>
                                    {msg.role === 'ai' && (
                                        <button
                                            type="button"
                                            onClick={() => speakText(msg.text)}
                                            className="text-white/50 hover:text-white transition-colors"
                                            title="Replay AI voice"
                                        >
                                            <Volume2 size={12} />
                                        </button>
                                    )}
                                </div>
                                <div
                                    className={`max-w-[85%] p-4 rounded-2xl text-sm leading-relaxed backdrop-blur-md shadow-sm ${
                                        msg.role === 'user'
                                            ? 'bg-gradient-to-br from-[#F6851B]/25 to-[#FFB347]/15 text-white border border-[#F6851B]/35 rounded-br-none'
                                            : 'bg-white/10 text-white/90 border border-white/15 rounded-bl-none'
                                    }`}
                                >
                                    {msg.text}
                                </div>
                            </div>
                        ))}
                        {aiThinking && (
                            <div className="flex justify-start">
                                <div className="bg-white/10 border border-white/15 backdrop-blur-md text-white/80 px-4 py-2 rounded-full text-xs flex items-center gap-2">
                                    <Loader2 className="w-3 h-3 animate-spin text-[#FFB347]" /> AI is processing...
                                </div>
                            </div>
                        )}
                        <div ref={messagesEndRef} />
                    </div>
                </div>
            </div>
        </div>
    );
}

export default function AIInterviewPage() {
    return (
        <Suspense fallback={<div className="min-h-screen bg-black text-white flex items-center justify-center">Loading...</div>}>
            <AIInterviewContent />
        </Suspense>
    );
}

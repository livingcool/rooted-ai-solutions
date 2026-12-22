import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { supabase } from "@/integrations/supabase/client";
import { extractCandidateLocation, JobApplication } from "@/types/hiring";
import { Loader2, Brain, Globe, FileText, CheckCircle, XCircle, MoreVertical, MoveRight, Check, X, RefreshCcw, Briefcase, MapPin } from "lucide-react";
import { LillyLogo } from "@/components/ui/LillyLogo";
import { useToast } from "@/hooks/use-toast";
import { getStatusColor } from "@/utils/adminUtils";
import { Textarea } from "@/components/ui/textarea";

interface CandidateDetailDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    selectedApp: JobApplication | null;
    setSelectedApp: (app: JobApplication | null) => void;
    fetchData: () => void;
}

export const CandidateDetailDialog = ({
    open,
    onOpenChange,
    selectedApp,
    setSelectedApp,
    fetchData
}: CandidateDetailDialogProps) => {
    const { toast } = useToast();
    const [activeTab, setActiveTab] = useState("resume");
    const [loading, setLoading] = useState(false);

    // Reject Dialog State
    const [isRejectOpen, setIsRejectOpen] = useState(false);
    const [rejectionReason, setRejectionReason] = useState("");
    const [rejectionEmail, setRejectionEmail] = useState({ subject: "", body: "" });
    const [generatingRejection, setGeneratingRejection] = useState(false);

    // Final Invite State
    const [isFinalInviteOpen, setIsFinalInviteOpen] = useState(false);
    const [finalScheduledAt, setFinalScheduledAt] = useState("");

    const handleFinalInvite = async () => {
        if (!finalScheduledAt) {
            toast({ title: "Error", description: "Please select a date and time.", variant: "destructive" });
            return;
        }
        setLoading(true);
        try {
            const { data, error } = await supabase.functions.invoke('invite-final-interview', {
                body: {
                    applicationId: selectedApp?.id,
                    scheduledAt: new Date(finalScheduledAt).toISOString(),
                    frontendUrl: typeof window !== 'undefined' ? window.location.origin : undefined,
                }
            });
            if (error) throw error;
            if (data?.error) throw new Error(data.error);

            toast({ title: "Success", description: "Interview Scheduled & Candidate Invited!" });
            setIsFinalInviteOpen(false);
            if (selectedApp) setSelectedApp({ ...selectedApp, status: 'Final Interview' });
            fetchData();
        } catch (error: any) {
            console.error("Error inviting candidate:", error);
            toast({ title: "Scheduling Failed", description: error.message || "Failed to invite.", variant: "destructive" });
        } finally {
            setLoading(false);
        }
    };

    // Status Logic for Stepper
    const getStepStatus = (stepId: string) => {
        if (!selectedApp) return 'Pending';
        const finalInterviews = (selectedApp as any).final_interviews || [];
        const hasAnalyzedFinal = finalInterviews.some((int: any) =>
            ['Analyzed', 'Completed', 'Offer', 'Rejected'].includes(int.status)
        );

        switch (stepId) {
            case 'resume':
                return 'Completed';
            case 'final':
                if (hasAnalyzedFinal || selectedApp.status === 'Offer Sent' || selectedApp.status === 'Hired') {
                    return 'Completed';
                }
                if (selectedApp.status === 'Final Interview' || finalInterviews.length > 0) {
                    return 'In Progress';
                }
                return 'Pending';
            default:
                return 'Pending';
        }
    };

    const handleGenerateRejection = async () => {
        if (!selectedApp) return;
        setGeneratingRejection(true);
        try {
            const jobTitle = (selectedApp as any).jobs?.title || "the role";
            const { data, error } = await supabase.functions.invoke('generate-rejection', {
                body: {
                    candidateName: selectedApp.full_name,
                    jobTitle,
                    reason: rejectionReason,
                    stage: selectedApp.status
                }
            });
            if (error) throw error;
            if (data?.error) throw new Error(data.error);
            setRejectionEmail({ subject: data.subject, body: data.body });
        } catch (error: any) {
            console.error("Error generating rejection:", error);
            toast({ title: "Error", description: error.message || "Failed to generate email.", variant: "destructive" });
        } finally {
            setGeneratingRejection(false);
        }
    };

    const sendCandidateHiringEmail = async (payload: {
        to: string;
        subject: string;
        body: string;
        html?: string;
        candidateName?: string;
        jobTitle?: string;
    }) => {
        const headers: Record<string, string> = { "Content-Type": "application/json" };
        const { data: { session } } = await supabase.auth.getSession();
        if (session?.access_token) {
            headers["Authorization"] = `Bearer ${session.access_token}`;
        }
        const res = await fetch("/api/admin/hiring/send-email", {
            method: "POST",
            headers,
            credentials: "include",
            body: JSON.stringify(payload),
        });
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        if (!res.ok) {
            throw new Error(data.error || "Failed to send email.");
        }
    };

    const handleConfirmRejection = async () => {
        if (!selectedApp) return;
        setLoading(true);
        try {
            const jobTitle = (selectedApp as any).jobs?.title || undefined;
            await sendCandidateHiringEmail({
                to: selectedApp.email,
                subject: rejectionEmail.subject || "Application Update",
                body: rejectionEmail.body || "Thank you for applying to RootedAI. After careful review, we have decided to move forward with other candidates at this time.",
                candidateName: selectedApp.full_name,
                jobTitle,
            });

            await supabase
                .from('applications' as any)
                .update({ status: 'Rejected' })
                .eq('id', selectedApp.id);

            toast({ title: "Rejection Sent", description: "Candidate has been notified." });
            setIsRejectOpen(false);
            fetchData();
            setSelectedApp(null);
        } catch (error: any) {
            console.error("Error rejecting:", error);
            toast({ title: "Error", description: error.message || "Failed to reject candidate.", variant: "destructive" });
        } finally {
            setLoading(false);
        }
    };

    // Final Interview - Admin Approval Handler
    const handleMakeOffer = async () => {
        if (!selectedApp) return;
        if (!confirm("Make job offer to this candidate?")) return;
        setLoading(true);
        try {
            const candidateName = selectedApp.full_name || "Candidate";
            const jobTitle = (selectedApp as any).jobs?.title || "[Job Title]";

            const emailSubject = `Job Offer - ${jobTitle} at RootedAI`;
            const plainBody = `Dear ${candidateName},\n\nWe are thrilled to extend an offer for the ${jobTitle} position at RootedAI Solutions.\n\nWhat's Next:\n- Our HR team will contact you within 24 hours with offer details\n- You will receive the formal offer letter via email\n- We will discuss compensation, benefits, and start date\n\nYour performance throughout the hiring process was outstanding, and we look forward to welcoming you to our team.\n\nBest regards,\nRootedAI Hiring Team`;
            const emailHtml = `<!DOCTYPE html><html><head><style>body{font-family:Arial,sans-serif;line-height:1.6;color:#1E1926;background:#F9EFE9;margin:0;padding:20px}.container{max-width:600px;margin:0 auto;background:#FFFFFF;border:3px solid #240747;border-radius:12px;overflow:hidden}.header{background:#240747;color:#F9EFE9;padding:24px 30px}.content{padding:30px}.highlight{background:#FAF7F4;padding:18px;border-left:4px solid #F6851B;margin:20px 0}.footer{text-align:center;padding:18px;background:#FAF7F4;border-top:2px solid #F0DCC8;color:#5C5266;font-size:12px}</style></head><body><div class="container"><div class="header"><h2 style="margin:0;">Rooted<span style="color:#F6851B;">AI</span> Hiring</h2></div><div class="content"><p>Dear <strong>${candidateName}</strong>,</p><p>We are thrilled to extend an offer for the <strong>${jobTitle}</strong> position at RootedAI Solutions.</p><div class="highlight"><p style="margin-top:0;"><strong>What's Next:</strong></p><ul style="margin-bottom:0;"><li>Our HR team will contact you within 24 hours with offer details</li><li>You will receive the formal offer letter via email</li><li>We will discuss compensation, benefits, and start date</li></ul></div><p>Your performance throughout the hiring process was outstanding, and we look forward to welcoming you to our team.</p><p>Best regards,<br><strong>RootedAI Hiring Team</strong></p></div><div class="footer"><p style="margin:0;">RootedAI Solutions &middot; www.rootedai.co.in</p></div></div></body></html>`;

            await sendCandidateHiringEmail({
                to: selectedApp.email,
                subject: emailSubject,
                body: plainBody,
                html: emailHtml,
                candidateName,
                jobTitle,
            });

            await supabase.from('applications' as any).update({ status: 'Offer Sent' }).eq('id', selectedApp.id);

            toast({ title: "Success", description: "Job offer sent!" });
            fetchData();
        } catch (err: any) {
            toast({ title: "Error", description: err.message, variant: "destructive" });
        } finally {
            setLoading(false);
        }
    };

    const handleRejectAfterFinal = async () => {
        if (!selectedApp) return;
        if (!confirm("Reject candidate after final interview?")) return;
        setLoading(true);
        try {
            const candidateName = selectedApp.full_name || "Candidate";
            const jobTitle = (selectedApp as any).jobs?.title || "[Job Title]";

            const emailSubject = `Update on Your Application - ${jobTitle}`;
            const plainBody = `Dear ${candidateName},\n\nThank you for taking the time to complete the final interview for the ${jobTitle} position at RootedAI.\n\nAfter thorough consideration, we have decided to proceed with another candidate for this role.\n\nWe were impressed by your skills and experience, and we encourage you to apply for future positions that align with your background.\n\nThank you again for your interest in RootedAI, and we wish you continued success.\n\nBest regards,\nRootedAI Recruiting Team`;
            const emailHtml = `<!DOCTYPE html><html><head><style>body{font-family:Arial,sans-serif;line-height:1.6;color:#333}.container{max-width:600px;margin:0 auto;padding:20px}.header{background:#4a5568;color:white;padding:30px;text-align:center;border-radius:10px 10px 0 0}.content{background:#f9f9f9;padding:30px;border-radius:0 0 10px 10px}.footer{text-align:center;margin-top:30px;color:#666;font-size:12px}</style></head><body><div class="container"><div class="header"><h1>Application Update</h1></div><div class="content"><p>Dear <strong>${candidateName}</strong>,</p><p>Thank you for taking the time to complete the final interview for the <strong>${jobTitle}</strong> position at RootedAI.</p><p>After thorough consideration, we have decided to proceed with another candidate for this role.</p><p>We were impressed by your skills and experience, and we encourage you to apply for future positions that align with your background.</p><p>Thank you again for your interest in RootedAI, and we wish you continued success.</p><p>Best regards,<br><strong>RootedAI Recruiting Team</strong></p></div><div class="footer"><p>This is an automated message from RootedAI Solutions.</p></div></div></body></html>`;

            await sendCandidateHiringEmail({
                to: selectedApp.email,
                subject: emailSubject,
                body: plainBody,
                html: emailHtml,
                candidateName,
                jobTitle,
            });

            await supabase.from('applications' as any).update({ status: 'Rejected' }).eq('id', selectedApp.id);

            toast({ title: "Success", description: "Candidate rejected!" });
            fetchData();
        } catch (err: any) {
            toast({ title: "Error", description: err.message, variant: "destructive" });
        } finally {
            setLoading(false);
        }
    };

    const [resumeUrl, setResumeUrl] = useState("");

    useEffect(() => {
        setActiveTab("resume");
    }, [selectedApp?.id]);

    useEffect(() => {
        const fetchResumeUrl = async () => {
            if (selectedApp?.resume_url) {
                if (selectedApp.resume_url.startsWith('http')) {
                    setResumeUrl(selectedApp.resume_url);
                } else {
                    const { data, error } = await supabase.storage.from('resumes').createSignedUrl(selectedApp.resume_url, 3600); // 1 hour expiry
                    if (data?.signedUrl) {
                        setResumeUrl(data.signedUrl);
                    } else {
                        console.error("Error creating signed URL:", error);
                    }
                }
            } else {
                setResumeUrl("");
            }
        };
        fetchResumeUrl();
    }, [selectedApp]);


    if (!selectedApp) return null;

    return (
        <>
            <Dialog open={open} onOpenChange={onOpenChange}>
                <DialogContent className="bg-[#F9EFE9] border-4 border-[#240747] p-0 overflow-hidden max-w-5xl max-h-[90vh] flex flex-col shadow-[16px_16px_0_#240747] rounded-3xl [&>button]:text-[#F9EFE9] [&>button]:opacity-90 [&>button:hover]:opacity-100">
                    <div className="nb-tile-inverted p-8 border-b-4 border-[#240747] rounded-none shadow-none">
                        <DialogHeader>
                            <DialogTitle className="text-3xl font-black text-[#F9EFE9] uppercase tracking-tight">Candidate Profile: {selectedApp.full_name}</DialogTitle>
                            <DialogDescription className="text-[#F9EFE9]/75 text-xs font-bold uppercase tracking-widest mt-1">
                                Tactical performance analysis and operational assessment.
                            </DialogDescription>
                        </DialogHeader>
                    </div>
                    <div className="flex-1 overflow-y-auto p-6 md:p-8 min-h-0">
                        <div className="space-y-8">
                            {/* Header Section */}
                            <div className="flex justify-between items-start">
                                <div>
                                    <h3 className="text-4xl font-black text-[#240747]">{selectedApp.full_name}</h3>
                                    <div className="flex flex-wrap items-center gap-4 mt-2 text-[#240747]/60 font-bold">
                                        <span className="flex items-center gap-2"><Globe size={14} className="text-[#F6851B]" /> {selectedApp.email}</span>
                                        {selectedApp.phone && (
                                            <>
                                                <span>•</span>
                                                <span className="flex items-center gap-2"><Briefcase size={14} className="text-[#F6851B]" /> {selectedApp.phone}</span>
                                            </>
                                        )}
                                        {(() => {
                                            const loc = extractCandidateLocation(selectedApp);
                                            return loc ? (
                                                <>
                                                    <span>•</span>
                                                    <span className="flex items-center gap-2 text-[#240747]"><MapPin size={14} className="text-[#F6851B]" /> {loc}</span>
                                                </>
                                            ) : null;
                                        })()}
                                    </div>
                                    <div className="flex flex-col items-start gap-3 mt-4">
                                        <span className={selectedApp.status === 'AI Assessed' ? "ai-glossy-badge text-xs px-4 py-1.5" : "nb-tag-orange text-sm px-4 py-1"}>
                                            {selectedApp.status}
                                        </span>
                                    </div>
                                </div>

                                <div className="flex flex-col items-end gap-2">
                                    {/* Admin Super Powers Dropdown */}
                                    <DropdownMenu>
                                        <DropdownMenuTrigger asChild>
                                            <Button variant="outline" className="border-2 border-[#240747] bg-white text-[#240747] hover:bg-[#F0DCC8] shadow-[3px_3px_0_#240747] font-bold gap-2">
                                                Manage Application <MoreVertical className="w-4 h-4" />
                                            </Button>
                                        </DropdownMenuTrigger>
                                        <DropdownMenuContent align="end" className="bg-white border-2 border-[#240747] text-[#240747] min-w-[220px] shadow-[4px_4px_0_#240747]">
                                            <DropdownMenuLabel>Move Candidate To...</DropdownMenuLabel>
                                            <DropdownMenuSeparator className="bg-[#240747]/15" />

                                            <DropdownMenuItem onClick={() => setIsFinalInviteOpen(true)} className="cursor-pointer hover:bg-[#F9EFE9] focus:bg-[#F9EFE9] gap-2">
                                                <MoveRight className="w-4 h-4 text-emerald-600" />
                                                <span>Schedule Final Interview</span>
                                            </DropdownMenuItem>

                                            <DropdownMenuSeparator className="bg-[#240747]/15" />
                                            <DropdownMenuLabel>Actions</DropdownMenuLabel>

                                            <DropdownMenuItem onClick={handleMakeOffer} className="cursor-pointer hover:bg-[#F9EFE9] focus:bg-[#F9EFE9] gap-2">
                                                <Check className="w-4 h-4 text-emerald-600" />
                                                <span>Make Job Offer</span>
                                            </DropdownMenuItem>

                                            <DropdownMenuItem onClick={() => setIsRejectOpen(true)} className="cursor-pointer hover:bg-red-50 focus:bg-red-50 gap-2 text-red-600">
                                                <X className="w-4 h-4" />
                                                <span>Reject Candidate</span>
                                            </DropdownMenuItem>

                                            {selectedApp.status === 'Rejected' && (
                                                <DropdownMenuItem
                                                    onClick={async () => {
                                                        const { error } = await supabase.from('applications' as any).update({ status: 'Applied' }).eq('id', selectedApp.id);
                                                        if (!error) {
                                                            toast({ title: "Success", description: "Candidate restored to Applied status" });
                                                            setSelectedApp({ ...selectedApp, status: 'Applied' });
                                                            fetchData();
                                                        }
                                                    }}
                                                    className="cursor-pointer hover:bg-[#F9EFE9] focus:bg-[#F9EFE9] gap-2"
                                                >
                                                    <RefreshCcw className="w-4 h-4" />
                                                    <span>Restore to Applied</span>
                                                </DropdownMenuItem>
                                            )}
                                        </DropdownMenuContent>
                                    </DropdownMenu>

                                    {/* Final Invite Dialog (Custom) */}
                                    <Dialog open={isFinalInviteOpen} onOpenChange={setIsFinalInviteOpen}>
                                        <DialogContent className="bg-[#F9EFE9] border-4 border-[#240747] text-[#240747] shadow-[10px_10px_0_#240747] rounded-2xl">
                                            <DialogHeader>
                                                <DialogTitle className="text-xl font-black text-[#240747]">Schedule Final Interview</DialogTitle>
                                                <DialogDescription className="text-[#240747]/70 font-medium">
                                                    Select a strict time slot. The system will check for conflicts.
                                                </DialogDescription>
                                            </DialogHeader>
                                            <div className="py-4 space-y-4">
                                                <div className="space-y-2">
                                                    <label className="text-sm font-bold text-[#240747]">Interview Date & Time</label>
                                                    <input
                                                        type="datetime-local"
                                                        className="w-full bg-white border-2 border-[#240747] rounded-xl px-3 py-2 text-[#240747] font-medium focus:outline-none focus:ring-2 focus:ring-[#F6851B]"
                                                        value={finalScheduledAt}
                                                        onChange={(e) => setFinalScheduledAt(e.target.value)}
                                                    />
                                                </div>
                                                <Button
                                                    onClick={handleFinalInvite}
                                                    disabled={loading}
                                                    className="w-full bg-[#240747] hover:bg-[#240747]/90 text-[#F9EFE9] font-bold"
                                                >
                                                    {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Send Invitation"}
                                                </Button>
                                            </div>
                                        </DialogContent>
                                    </Dialog>
                                </div>
                            </div>

                            {/* Metrics Grid */}
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                                <div className="bg-white border-4 border-[#240747] p-6 shadow-[8px_8px_0_#240747] rounded-2xl">
                                    <h4 className="text-[0.6rem] font-black uppercase tracking-widest text-[#F6851B] mb-4">Resume Integrity</h4>
                                    <div className="flex items-end justify-between">
                                        <div className="text-4xl font-black text-[#240747]">{selectedApp.ai_score || 0}%</div>
                                        <div className={`text-xs font-black uppercase tracking-widest ${selectedApp.ai_score && selectedApp.ai_score >= 80 ? 'text-green-600' : 'text-orange-500'}`}>
                                            {selectedApp.ai_score && selectedApp.ai_score >= 80 ? 'Optimal' : 'Standard'}
                                        </div>
                                    </div>
                                    <div className="h-4 bg-[#240747]/5 border-2 border-[#240747] rounded-full mt-4 overflow-hidden">
                                        <div className={`h-full ${selectedApp.ai_score && selectedApp.ai_score >= 80 ? 'bg-[#F6851B]' : 'bg-[#240747]'}`} style={{ width: `${selectedApp.ai_score || 0}%` }} />
                                    </div>
                                </div>

                                <div className="bg-white border-4 border-[#240747] p-6 shadow-[8px_8px_0_#240747] rounded-2xl">
                                    <h4 className="text-[0.6rem] font-black uppercase tracking-widest text-[#F6851B] mb-4">Final Interview Fit</h4>
                                    {(() => {
                                        const finals = ((selectedApp as any).final_interviews || []) as any[];
                                        const latestFinal = finals[0];
                                        const rawFit = latestFinal?.ai_role_fit_score;
                                        const pct = Number.isFinite(Number(rawFit)) && Number(rawFit) > 0
                                            ? Math.min(100, Math.round(Number(rawFit) * 10))
                                            : 0;
                                        return (
                                            <>
                                                <div className="flex items-end justify-between">
                                                    <div className="text-4xl font-black text-[#240747]">{pct > 0 ? `${pct}%` : 'N/A'}</div>
                                                    {pct > 0 && <div className={`text-xs font-black uppercase tracking-widest ${pct >= 80 ? 'text-green-600' : 'text-orange-500'}`}>{pct >= 80 ? 'Optimal' : 'Standard'}</div>}
                                                </div>
                                                <div className="h-4 bg-[#240747]/5 border-2 border-[#240747] rounded-full mt-4 overflow-hidden">
                                                    <div className={`h-full ${pct >= 80 ? 'bg-[#F6851B]' : 'bg-[#240747]/40'}`} style={{ width: `${pct}%` }} />
                                                </div>
                                            </>
                                        );
                                    })()}
                                </div>

                                <div className="bg-white border-4 border-[#240747] p-6 shadow-[8px_8px_0_#240747] rounded-2xl">
                                    <h4 className="text-[0.6rem] font-black uppercase tracking-widest text-[#F6851B] mb-4">Deployment Log</h4>
                                    <div className="space-y-3 text-xs font-bold text-[#240747]">
                                        <div className="flex justify-between border-b border-[#240747]/10 pb-2">
                                            <span className="opacity-50 uppercase tracking-widest">Applied</span>
                                            <span>{new Date(selectedApp.created_at).toLocaleDateString()}</span>
                                        </div>
                                        {((selectedApp as any).final_interviews?.[0]?.scheduled_at) && (
                                            <div className="flex justify-between">
                                                <span className="opacity-50 uppercase tracking-widest">Final Slot</span>
                                                <span>
                                                    {new Date((selectedApp as any).final_interviews[0].scheduled_at).toLocaleDateString()}
                                                </span>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>

                            {/* Stepper */}
                            <div className="flex justify-around items-center relative mb-8 px-4">
                                <div className="absolute left-12 right-12 top-4 h-0.5 bg-[#240747]/20 -z-0" />
                                {[
                                    { id: 'resume', label: 'Resume Screening', status: 'Completed' },
                                    { id: 'final', label: 'Final Interview', status: getStepStatus('final') }
                                ].map((step, idx) => (
                                    <div key={step.id} className="relative z-10 flex flex-col items-center gap-2 cursor-pointer group" onClick={() => setActiveTab(step.id)}>
                                        <div className={`w-8 h-8 rounded-full flex items-center justify-center border-2 font-bold transition-all duration-300 ${step.status === 'Completed' ? 'bg-emerald-600 border-emerald-700 text-white' : step.status === 'In Progress' ? 'bg-[#F6851B] border-[#240747] text-[#240747] animate-pulse' : 'bg-white border-[#240747]/40 text-[#240747] group-hover:border-[#240747]'}`}>
                                            {step.status === 'Completed' ? '✓' : idx + 1}
                                        </div>
                                        <span className={`text-xs font-bold ${step.status === 'Completed' ? 'text-emerald-700' : step.status === 'In Progress' ? 'text-[#9E4000]' : 'text-[#240747]/75 group-hover:text-[#240747]'}`}>{step.label}</span>
                                    </div>
                                ))}
                            </div>

                            {/* Tabs */}
                            <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
                                <TabsList className="bg-white border-2 border-[#240747] w-full justify-start rounded-xl p-1 h-auto flex-wrap gap-1">
                                    <TabsTrigger value="resume" className="text-[#240747]/75 font-bold data-[state=active]:bg-[#240747] data-[state=active]:text-[#F9EFE9] rounded-lg">Resume & Profile</TabsTrigger>
                                    <TabsTrigger value="final" className="text-[#240747]/75 font-bold data-[state=active]:bg-[#240747] data-[state=active]:text-[#F9EFE9] rounded-lg">Final Interview</TabsTrigger>
                                </TabsList>

                                <TabsContent value="resume" className="mt-4">
                                    <div className="flex flex-col gap-4">
                                        <div className="bg-white p-4 rounded-2xl border-2 border-[#240747] shadow-[4px_4px_0_#240747] h-[500px] flex flex-col gap-2">
                                            {resumeUrl ? (
                                                <>
                                                    <div className="flex justify-between items-center text-xs font-bold text-[#240747]/70">
                                                        <span>Resume Preview</span>
                                                        <a
                                                            href={resumeUrl}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            className="text-[#9E4000] hover:underline"
                                                        >
                                                            Open in New Tab ↗
                                                        </a>
                                                    </div>
                                                    <iframe src={resumeUrl} title="Candidate Resume" className="w-full flex-1 rounded-lg border border-[#240747]/15" />
                                                </>
                                            ) : (
                                                <div className="flex items-center justify-center h-full text-[#240747]/60 font-medium flex-col gap-2">
                                                    <FileText className="w-8 h-8" />
                                                    <span>No Resume Uploaded</span>
                                                </div>
                                            )}
                                        </div>

                                        <div className="relative overflow-hidden bg-white/75 backdrop-blur-xl p-5 rounded-2xl border border-[#240747]/12 ring-1 ring-white/60 shadow-[0_14px_34px_-14px_rgba(36,7,71,0.16)] space-y-3">
                                            <div className="pointer-events-none absolute -top-10 right-6 h-32 w-32 rounded-full bg-[#F6851B]/12 blur-2xl" />
                                            <div className="relative z-10 flex justify-between items-center">
                                                <h4 className="font-black text-[#240747] flex items-center gap-2">
                                                    <LillyLogo size={20} variant="bare" />
                                                    AI Resume Analysis
                                                </h4>
                                                <button
                                                    type="button"
                                                    className="ai-glossy-btn h-8 px-3 rounded-lg text-xs font-bold disabled:opacity-60"
                                                    disabled={loading}
                                                    onClick={async () => {
                                                        if (!confirm("Re-run the entire AI analysis process for this candidate?")) return;
                                                        setLoading(true);
                                                        try {
                                                            const { error } = await supabase.functions.invoke('analyze-application', {
                                                                body: { applicationId: selectedApp.id },
                                                                method: 'POST'
                                                            });
                                                            if (error) throw error;
                                                            toast({ title: "Analysis Restarted", description: "The AI is re-evaluating the candidate." });
                                                            fetchData();
                                                        } catch (err: any) {
                                                            toast({ title: "Error", description: err.message, variant: "destructive" });
                                                        } finally {
                                                            setLoading(false);
                                                        }
                                                    }}
                                                >
                                                    {loading ? <Loader2 className="w-3 h-3 animate-spin text-[#FFB347]" /> : <RefreshCcw className="w-3 h-3 text-[#FFB347]" />} Re-run AI Analysis
                                                </button>
                                            </div>
                                            {selectedApp.ai_score && (
                                                <div className="flex items-center gap-2 mb-2">
                                                    <div className="text-sm font-bold text-[#240747]/70">Match Score:</div>
                                                    <div className={`font-black ${selectedApp.ai_score >= 80 ? 'text-emerald-700' : 'text-[#9E4000]'}`}>{selectedApp.ai_score}/100</div>
                                                </div>
                                            )}
                                            {selectedApp.ai_feedback ? (
                                                <div className="relative z-10 bg-[#FAF7F4]/80 backdrop-blur-md border border-[#240747]/12 p-4 rounded-xl text-sm text-[#240747] whitespace-pre-wrap">
                                                    {selectedApp.ai_feedback}
                                                </div>
                                            ) : (
                                                <div className="text-[#240747]/60 italic text-sm">No feedback text generated.</div>
                                            )}
                                        </div>

                                    </div>
                                </TabsContent>

                                <TabsContent value="final" className="mt-4 space-y-4">
                                    {/* Admin Controls for Final Interview */}
                                    {selectedApp.status === 'Final Interview' && ((selectedApp as any).final_interviews || []).some((int: any) => int.status === 'Analyzed') && (
                                        <Card className="bg-white border-2 border-[#240747] shadow-[4px_4px_0_#240747]">
                                            <CardContent className="p-4">
                                                <div className="flex items-center justify-between">
                                                    <div>
                                                        <div className="text-sm font-bold text-[#240747] mb-1">Final Interview Complete</div>
                                                        <div className="text-xs text-[#240747]/70">Make hiring decision</div>
                                                    </div>
                                                    <div className="flex gap-2">
                                                        <Button size="sm" onClick={handleMakeOffer} disabled={loading} className="bg-emerald-600 hover:bg-emerald-700 text-white">
                                                            {loading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <CheckCircle className="w-4 h-4 mr-2" />}
                                                            Make Job Offer
                                                        </Button>
                                                        <Button size="sm" onClick={handleRejectAfterFinal} disabled={loading} variant="destructive">
                                                            {loading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <XCircle className="w-4 h-4 mr-2" />}
                                                            Reject
                                                        </Button>
                                                    </div>
                                                </div>
                                            </CardContent>
                                        </Card>
                                    )}
                                    {((selectedApp as any).final_interviews || []).length === 0 ? (
                                        <div className="text-center py-12 text-[#240747]/70 font-medium bg-white rounded-2xl border-2 border-[#240747] space-y-4">
                                            <Brain className="w-8 h-8 mx-auto opacity-60" />
                                            <p>No final interview scheduled yet.</p>
                                            <Button
                                                size="sm"
                                                onClick={() => setIsFinalInviteOpen(true)}
                                                className="bg-[#240747] hover:bg-[#240747]/90 text-[#F9EFE9] font-bold"
                                            >
                                                Schedule Final Interview
                                            </Button>
                                        </div>
                                    ) : (
                                        ((selectedApp as any).final_interviews || []).map((interview: any, i: number) => (
                                            <Card key={i} className="bg-white/75 backdrop-blur-xl border border-[#240747]/12 ring-1 ring-white/60 shadow-[0_14px_34px_-14px_rgba(36,7,71,0.16)] rounded-2xl text-[#240747]">
                                                <CardHeader className="flex flex-row items-center justify-between">
                                                    <CardTitle className="text-[#240747] flex items-center gap-2">
                                                        <LillyLogo size={20} variant="bare" />
                                                        Interview Session
                                                    </CardTitle>
                                                    <div className="flex gap-2 items-center">
                                                        <button
                                                            type="button"
                                                            className="ai-glossy-btn h-8 px-3 rounded-lg font-bold text-xs disabled:opacity-60"
                                                            disabled={loading}
                                                            onClick={async (e) => {
                                                                e.stopPropagation();
                                                                if (!confirm("Re-run AI Analysis for this Final Interview?")) return;
                                                                setLoading(true);
                                                                try {
                                                                    const { error } = await supabase.functions.invoke('analyze-final-interview', {
                                                                        body: { interviewId: interview.id },
                                                                        method: 'POST'
                                                                    });
                                                                    if (error) throw error;
                                                                    toast({ title: "Analysis Queued/Completed", description: "Refreshed result." });
                                                                    fetchData();
                                                                } catch (err: any) {
                                                                    toast({ title: "Error", description: err.message, variant: "destructive" });
                                                                } finally {
                                                                    setLoading(false);
                                                                }
                                                            }}
                                                        >
                                                            {loading ? <Loader2 className="w-3 h-3 animate-spin text-[#FFB347]" /> : <LillyLogo size={14} variant="bare" />} Retry AI
                                                        </button>
                                                        <Badge variant="outline" className={`${getStatusColor(interview.status)}`}>{interview.status}</Badge>
                                                    </div>
                                                </CardHeader>
                                                <CardContent className="space-y-6">
                                                    {interview.status === 'Analyzed' || interview.status === 'Offer' || interview.status === 'Rejected' ? (
                                                        <>
                                                            {/* Scores Grid */}
                                                            <div className="grid grid-cols-2 gap-4">
                                                                <div className="bg-[#FAF7F4]/80 backdrop-blur-md p-4 rounded-xl border border-[#240747]/12 text-center">
                                                                    <div className="text-sm font-bold text-[#240747]/70 mb-1">Confidence Score</div>
                                                                    <div className="text-3xl font-black text-blue-700">{((interview.ai_confidence_score || 0) * 100).toFixed(0)}%</div>
                                                                </div>
                                                                <div className="bg-[#FAF7F4]/80 backdrop-blur-md p-4 rounded-xl border border-[#240747]/12 text-center">
                                                                    <div className="text-sm font-bold text-[#240747]/70 mb-1">Role Fit</div>
                                                                    <div className="text-3xl font-black text-purple-700">{(interview.ai_role_fit_score || 0).toFixed(1)}/10</div>
                                                                </div>
                                                            </div>

                                                            {/* Report Generation */}
                                                            <div className="flex justify-end mb-2">
                                                                <Button
                                                                    size="sm"
                                                                    variant="outline"
                                                                    className="border-2 border-[#240747] text-[#240747] hover:bg-[#F0DCC8] bg-white font-bold"
                                                                    onClick={() => {
                                                                        const reportContent = [
                                                                            `ROOTED AI - CANDIDATE HIRING REPORT`,
                                                                            `===================================`,
                                                                            `Candidate: ${selectedApp.full_name}`,
                                                                            `Email: ${selectedApp.email}`,
                                                                            `Role: ${selectedApp.jobs?.title || 'N/A'}`,
                                                                            `Date: ${new Date().toLocaleDateString()}`,
                                                                            `\n--- SCORES ---`,
                                                                            `Type: ${interview.ai_recommendation}`,
                                                                            `Confidence: ${((interview.ai_confidence_score || 0) * 100).toFixed(1)}%`,
                                                                            `Role Fit: ${(interview.ai_role_fit_score || 0).toFixed(1)}/10`,
                                                                            `\n--- AI FEEDBACK ---`,
                                                                            interview.ai_feedback || "No feedback generated.",
                                                                            `\n--- TRANSCRIPT EXCERPT ---`,
                                                                            (interview.transcript || "").slice(0, 2000) + "..."
                                                                        ].join("\n");

                                                                        const blob = new Blob([reportContent], { type: 'text/plain' });
                                                                        const url = window.URL.createObjectURL(blob);
                                                                        const a = document.createElement('a');
                                                                        a.href = url;
                                                                        a.download = `${selectedApp.full_name.replace(/\s+/g, '_')}_Hiring_Report.txt`;
                                                                        document.body.appendChild(a);
                                                                        a.click();
                                                                        window.URL.revokeObjectURL(url);
                                                                        document.body.removeChild(a);
                                                                    }}
                                                                >
                                                                    <FileText className="w-4 h-4 mr-2" /> Generate Hiring Report
                                                                </Button>
                                                            </div>

                                                            {/* Recommendation */}
                                                            <div className="flex items-center justify-between bg-[#FAF7F4]/80 backdrop-blur-md p-4 rounded-xl border border-[#240747]/12">
                                                                <span className="font-bold text-[#240747]">AI Recommendation</span>
                                                                <Badge className={`${interview.ai_recommendation === 'Strong Hire' || interview.ai_recommendation === 'Hire' ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'} border-0 text-lg py-1 px-4`}>
                                                                    {interview.ai_recommendation || 'N/A'}
                                                                </Badge>
                                                            </div>

                                                            {/* Feedback */}
                                                            <div className="space-y-2">
                                                                <h4 className="text-sm font-bold text-[#240747]/70">AI Feedback</h4>
                                                                <div className="bg-[#FAF7F4]/80 backdrop-blur-md border border-[#240747]/12 p-4 rounded-xl text-sm text-[#240747] whitespace-pre-wrap">
                                                                    {(() => {
                                                                        if (!interview.ai_feedback) return "No feedback generated.";
                                                                        try {
                                                                            const parsed = JSON.parse(interview.ai_feedback);
                                                                            if (parsed && typeof parsed === 'object') {
                                                                                const lines = [
                                                                                    parsed.technical_score !== undefined ? `Technical: ${parsed.technical_score}/10` : null,
                                                                                    parsed.communication_score !== undefined ? `Communication: ${parsed.communication_score}/10` : null,
                                                                                    parsed.behaviour_score !== undefined ? `Behavior: ${parsed.behaviour_score}/10` : null,
                                                                                    parsed.culture_fit_score !== undefined ? `Culture Fit: ${parsed.culture_fit_score}/10` : null,
                                                                                ].filter(Boolean);
                                                                                const summary = Array.isArray(parsed.reasoning_summary)
                                                                                    ? parsed.reasoning_summary.map((item: unknown) => `• ${String(item)}`).join("\n")
                                                                                    : parsed.reasoning_summary
                                                                                        ? String(parsed.reasoning_summary)
                                                                                        : "";
                                                                                return `${lines.join("  |  ")}${summary ? `\n\n${summary}` : ""}` || interview.ai_feedback;
                                                                            }
                                                                        } catch {
                                                                            // Plain text feedback
                                                                        }
                                                                        return interview.ai_feedback;
                                                                    })()}
                                                                </div>
                                                            </div>

                                                            {/* Transcript */}
                                                            {interview.transcript && (
                                                                <div className="space-y-2">
                                                                    <h4 className="text-sm font-bold text-[#240747]/70">Transcript</h4>
                                                                    <div className="bg-[#F9EFE9] border border-[#240747]/20 p-4 rounded-xl text-xs text-[#240747]/80 font-mono h-[200px] overflow-y-auto whitespace-pre-wrap">
                                                                        {interview.transcript}
                                                                    </div>
                                                                </div>
                                                            )}
                                                        </>
                                                    ) : (
                                                        <div className="text-center py-8 text-[#240747]/60 font-medium">
                                                            <Loader2 className="w-6 h-6 mx-auto mb-2 animate-spin text-[#F6851B]" />
                                                            Interview is {interview.status}... Waiting for completion and analysis.
                                                        </div>
                                                    )}
                                                </CardContent>
                                            </Card>
                                        ))
                                    )}
                                </TabsContent>
                            </Tabs>
                        </div>
                    </div>
                </DialogContent>
            </Dialog>

            {/* Reject Dialog */}

            <Dialog open={isRejectOpen} onOpenChange={setIsRejectOpen}>
                <DialogContent className="bg-[#F9EFE9] border-4 border-[#240747] text-[#240747] max-w-lg shadow-[10px_10px_0_#240747] rounded-2xl">
                    <DialogHeader>
                        <DialogTitle className="text-2xl font-black text-[#240747]">Reject Candidate</DialogTitle>
                        <DialogDescription className="text-[#240747]/70 font-medium">
                            Generate a polite rejection email and update status.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4 py-4">
                        <div className="space-y-2">
                            <label className="text-sm font-bold text-[#240747]">Reason (Optional)</label>
                            <Textarea
                                className="flex min-h-[80px] w-full rounded-xl border-2 border-[#240747] bg-white px-3 py-2 text-sm text-[#240747] placeholder:text-[#240747]/40 focus:outline-none focus:ring-2 focus:ring-[#F6851B]"
                                placeholder="e.g. Not enough experience with React..."
                                value={rejectionReason}
                                onChange={(e) => setRejectionReason(e.target.value)}
                            />
                        </div>

                        <button
                            type="button"
                            className="ai-glossy-btn w-full py-2.5 px-4 rounded-xl text-sm font-bold disabled:opacity-60"
                            onClick={handleGenerateRejection}
                            disabled={generatingRejection}
                        >
                            {generatingRejection ? <Loader2 className="w-4 h-4 animate-spin text-[#FFB347]" /> : <LillyLogo size={18} variant="bare" />}
                            Generate Rejection Email with AI
                        </button>

                        {rejectionEmail.body && (
                            <div className="space-y-2 bg-white/80 backdrop-blur-md p-4 rounded-xl border border-[#240747]/15 shadow-sm">
                                <div className="text-sm font-bold text-[#240747]">Subject: {rejectionEmail.subject}</div>
                                <div className="text-sm text-[#240747]/80 whitespace-pre-wrap">{rejectionEmail.body}</div>
                            </div>
                        )}

                        <div className="flex gap-3 pt-2">
                            <Button variant="ghost" className="flex-1 border-2 border-[#240747] bg-white text-[#240747] hover:bg-[#F0DCC8] font-bold" onClick={() => setIsRejectOpen(false)}>Cancel</Button>
                            <Button
                                className="flex-1 bg-red-600 hover:bg-red-700 text-white font-bold border-2 border-[#240747]"
                                onClick={handleConfirmRejection}
                                disabled={loading}
                            >
                                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Confirm Rejection"}
                            </Button>
                        </div>
                    </div>
                </DialogContent>
            </Dialog>
        </>
    );
};

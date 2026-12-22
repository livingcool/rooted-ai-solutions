'use client';

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import ReactMarkdown from 'react-markdown';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { Job, JobApplication } from "@/types/hiring";
import { Loader2, Sparkles, LogOut, FileText, Briefcase, Plus, Users, Mail, FileSearch } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";

// Imported Components
import { CandidateDetailDialog } from "@/components/admin/dashboard/CandidateDetailDialog";
import {
    JobApplicationsTable,
    type ExternalTableFilterCommand,
} from "@/components/admin/dashboard/JobApplicationsTable";
import { HiringAgentCopilot } from "@/components/admin/dashboard/HiringAgentCopilot";
import { JobPostingsList } from "@/components/admin/dashboard/JobPostingsList";
import { JobPostingDialog } from "@/components/admin/dashboard/JobPostingDialog";
import { EnhancedTokenUsageStats } from "@/components/admin/dashboard/EnhancedTokenUsageStats";
import { ResumeScreenerPanel } from "@/components/admin/dashboard/ResumeScreenerPanel";
import ErrorBoundary from "@/components/ErrorBoundary";
import RootedLogo from "@/components/ui/RootedLogo";
import { LillyLogo } from "@/components/ui/LillyLogo";
import type { UiCommand } from "@/lib/hiring/agent";

export default function AdminHiringDashboardPage() {
    const { toast } = useToast();
    const router = useRouter();
    const db = supabase as unknown as SupabaseClient;

    // State
    const [jobs, setJobs] = useState<Job[]>([]);
    const [applications, setApplications] = useState<JobApplication[]>([]);
    const [selectedApp, setSelectedApp] = useState<JobApplication | null>(null);
    const [isPostJobOpen, setIsPostJobOpen] = useState(false);
    const [loading, setLoading] = useState(true);
    const [enhancing, setEnhancing] = useState(false);
    const [editingJob, setEditingJob] = useState<Job | null>(null);
    const [activeDashboardTab, setActiveDashboardTab] = useState("applications");
    const [selectedScreenerJobId, setSelectedScreenerJobId] = useState<string>("");
    const [isCopilotOpen, setIsCopilotOpen] = useState(false);
    const [externalFilterCommand, setExternalFilterCommand] =
        useState<ExternalTableFilterCommand | null>(null);

    const [newJob, setNewJob] = useState({
        title: "",
        description: "",
        requirements: "",
        type: "Full-time",
        location: "Remote",
        salary_range: "",
        department: "Engineering"
    });

    // Report State
    const [isReportOpen, setIsReportOpen] = useState(false);
    const [hiringReport, setHiringReport] = useState("");
    const [isGeneratingReport, setIsGeneratingReport] = useState(false);

    const checkUser = useCallback(async () => {
        const { data: { session } } = await supabase.auth.getSession();
        const demoAccess = localStorage.getItem("demo_access");
        
        if (!session && !demoAccess) {
            router.push("/login");
        }
    }, [router]);

    const handleLogout = async () => {
        await supabase.auth.signOut();
        localStorage.removeItem("demo_access");
        router.push("/login");
    };

    const fetchData = useCallback(async () => {
        try {
            const { data: jobsData, error: jobsError } = await db
                .from('jobs')
                .select('*')
                .order('created_at', { ascending: false });

            if (jobsError) throw jobsError;
            setJobs((jobsData || []) as unknown as Job[]);

            const { data: appsData, error: appsError } = await db
                .from('applications')
                .select('*, jobs(id, title, description, technical_problem_statement), interviews(*), technical_assessments(*), final_interviews(*)')
                .order('created_at', { ascending: false });

            if (appsError) throw appsError;
            setApplications((appsData || []) as unknown as JobApplication[]);

        } catch (error: unknown) {
            console.error('Error fetching data:', error);
            toast({
                title: "Error",
                description: "Failed to fetch dashboard data.",
                variant: "destructive",
            });
        } finally {
            setLoading(false);
        }
    }, [db, toast]);

    useEffect(() => {
        void checkUser();
        void fetchData();
    }, [checkUser, fetchData]);

    // Sync selectedApp when applications list updates
    useEffect(() => {
        setSelectedApp((prev) => {
            if (!prev) return null;
            const updatedApp = applications.find(app => app.id === prev.id);
            if (updatedApp && JSON.stringify(updatedApp) !== JSON.stringify(prev)) {
                return updatedApp;
            }
            return prev;
        });
    }, [applications]);

    const handleUpdateJob = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editingJob) return;
        setLoading(true);
        try {
            const { error } = await db
                .from('jobs')
                .update({
                    title: newJob.title,
                    description: newJob.description,
                    requirements: newJob.requirements.split(/[,\n]/).map(r => r.trim()).filter(r => r.length > 0),
                    type: newJob.type,
                    location: newJob.location,
                    salary_range: newJob.salary_range,
                    department: newJob.department
                })
                .eq('id', editingJob.id);

            if (error) throw error;

            toast({ title: "Success", description: "Job updated successfully!" });
            setIsPostJobOpen(false);
            setEditingJob(null);
            fetchData();
            setNewJob({ title: "", description: "", requirements: "", type: "Full-time", location: "Remote", salary_range: "", department: "Engineering" });
        } catch (error: unknown) {
            console.error("Error updating job:", error);
            toast({ title: "Error", description: "Failed to update job.", variant: "destructive" });
        } finally {
            setLoading(false);
        }
    };

    const handlePostJob = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        try {
            const { error } = await db
                .from('jobs')
                .insert({
                    title: newJob.title,
                    description: newJob.description,
                    requirements: newJob.requirements.split(/[,\n]/).map(r => r.trim()).filter(r => r.length > 0),
                    type: newJob.type,
                    location: newJob.location,
                    salary_range: newJob.salary_range,
                    department: newJob.department,
                    is_active: true
                });

            if (error) throw error;

            toast({ title: "Success", description: "Job posted successfully!" });
            setIsPostJobOpen(false);
            fetchData();
            setNewJob({ title: "", description: "", requirements: "", type: "Full-time", location: "Remote", salary_range: "", department: "Engineering" });
        } catch (error: unknown) {
            console.error("Error posting job:", error);
            toast({ title: "Error", description: "Failed to post job.", variant: "destructive" });
        } finally {
            setLoading(false);
        }
    };

    const handleEnhanceDescription = async () => {
        if (!newJob.title || !newJob.description) {
            toast({ title: "Missing Information", description: "Please enter a Job Title and a rough Description first.", variant: "destructive" });
            return;
        }

        setEnhancing(true);
        try {
            const { data, error } = await supabase.functions.invoke('enhance-job-description', {
                body: {
                    title: newJob.title,
                    description: newJob.description,
                    requirements: newJob.requirements
                }
            });

            if (error) throw error;
            if (data?.error) throw new Error(data.error);

            setNewJob(prev => ({
                ...prev,
                description: data.enhanced_description,
                requirements: data.recommended_requirements
            }));

            toast({ title: "AI Enhancement Complete", description: "Job description and requirements have been polished." });
        } catch (error: unknown) {
            console.error("Error enhancing description:", error);
            toast({ title: "Error", description: "Failed to enhance description.", variant: "destructive" });
        } finally {
            setEnhancing(false);
        }
    };

    const handleCloseJob = async (jobId: string) => {
        setLoading(true);
        try {
            const { error } = await db.from('jobs').update({ is_active: false }).eq('id', jobId);
            if (error) throw error;
            toast({ title: "Success", description: "Job closed successfully!" });
            fetchData();
        } catch (error: unknown) {
            console.error("Error closing job:", error);
            toast({ title: "Error", description: "Failed to close job.", variant: "destructive" });
        } finally {
            setLoading(false);
        }
    };

    const handleDeleteJob = async (jobId: string) => {
        if (!confirm("Are you sure you want to delete this job? This action cannot be undone.")) return;
        setLoading(true);
        try {
            const { error } = await db.from('jobs').delete().eq('id', jobId);
            if (error) throw error;
            toast({ title: "Success", description: "Job deleted successfully!" });
            fetchData();
        } catch (error: unknown) {
            console.error("Error deleting job:", error);
            toast({ title: "Error", description: "Failed to delete job.", variant: "destructive" });
        } finally {
            setLoading(false);
        }
    };

    const handleDeleteApplication = async (appId: string) => {
        if (!confirm("Are you sure you want to delete this application? This action cannot be undone and will remove all associated data (Resume, Videos, Interviews).")) return;
        setLoading(true);
        try {
            const { error } = await supabase.functions.invoke('delete-application', {
                body: { applicationId: appId }
            });

            if (error) throw error;

            toast({ title: "Success", description: "Application and all data deleted successfully!" });
            setSelectedApp(null);
            fetchData();
        } catch (error: unknown) {
            const msg = error instanceof Error ? error.message : "Failed to delete application.";
            console.error("Error deleting application:", error);
            toast({ title: "Error", description: msg, variant: "destructive" });
        } finally {
            setLoading(false);
        }
    };

    const handleGenerateReport = async () => {
        setIsGeneratingReport(true);
        setIsReportOpen(true);
        setHiringReport("");
        try {
            const { data, error } = await supabase.functions.invoke('generate-hiring-report');
            if (error) throw error;
            setHiringReport(data.report);
        } catch (error: unknown) {
            const msg = error instanceof Error ? error.message : "Failed to generate report.";
            console.error("Error generating report:", error);
            setHiringReport("**Error generating report.** Please try again.");
            toast({ title: "Error", description: msg, variant: "destructive" });
        } finally {
            setIsGeneratingReport(false);
        }
    };

    const handleOpenCandidateById = (appId: string) => {
        const match = applications.find((a) => a.id === appId);
        if (match) {
            setSelectedApp(match);
        }
    };

    const handleApplyCopilotUiCommand = (cmd: UiCommand) => {
        if (cmd.tab) {
            setActiveDashboardTab(cmd.tab);
        }
        if (
            cmd.search !== undefined ||
            cmd.roleFilter !== undefined ||
            cmd.statusFilter !== undefined ||
            cmd.scorePreset !== undefined
        ) {
            setActiveDashboardTab("applications");
            setExternalFilterCommand({
                search: cmd.search,
                roleFilter: cmd.roleFilter,
                statusFilter: cmd.statusFilter,
                scorePreset: cmd.scorePreset,
                nonce: Date.now(),
            });
        }
        if (cmd.openCandidateId) {
            handleOpenCandidateById(cmd.openCandidateId);
        }
    };

    if (loading && jobs.length === 0 && applications.length === 0) {
        return (
            <div className="min-h-screen bg-[#F9EFE9] flex items-center justify-center">
                <div className="flex flex-col items-center gap-4">
                    <div className="w-12 h-12 border-4 border-[#240747] border-t-[#F6851B] rounded-full animate-spin"></div>
                    <span className="font-mono text-xs font-bold uppercase tracking-widest text-[#240747]">Initializing Ops...</span>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-[#F9EFE9] text-[#240747] p-8">
            <div className="max-w-7xl mx-auto space-y-12">
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-8 nb-tile-inverted p-8 border-4 border-[#240747] shadow-[8px_8px_0_#F6851B] rounded-3xl">
                    <div className="space-y-2">
                        <div className="flex items-center gap-3">
                            <RootedLogo size={36} showText={false} variant="dark" />
                            <h1 className="text-4xl font-black tracking-tight text-[#F9EFE9]">Hiring Dashboard</h1>
                            <span className="nb-tag-orange text-[0.6rem]">v3.0 Secure</span>
                        </div>
                        <p className="text-[#F9EFE9]/60 font-medium italic">Manage tactical roles, intelligence applications, and AI mission reports.</p>
                    </div>
                    <div className="flex flex-wrap gap-4">
                        <button
                            onClick={() => setIsCopilotOpen(true)}
                            className="inline-flex items-center gap-2 rounded-2xl border border-white/25 bg-gradient-to-r from-[#240747]/80 via-[#381068]/75 to-[#F6851B]/30 px-4 py-2.5 text-sm font-bold text-[#F9EFE9] shadow-[0_10px_28px_-6px_rgba(246,133,27,0.45)] backdrop-blur-xl ring-1 ring-[#F6851B]/45 transition hover:-translate-y-0.5 hover:ring-[#FFB347]"
                        >
                            <LillyLogo size={20} variant="bare" />
                            AI Agent Lilly (⌘K)
                        </button>
                        <Link
                            href="/lead-pipeline"
                            className="nb-btn nb-btn-ghost border-[#F6851B]/60 text-[#F6851B] hover:bg-[#F6851B]/10"
                        >
                            <Mail className="w-4 h-4 mr-2" />
                            Lead Pipeline
                        </Link>
                        <button 
                            onClick={handleGenerateReport} 
                            disabled={isGeneratingReport}
                            className="nb-btn nb-btn-ghost"
                        >
                            {isGeneratingReport ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <FileText className="w-4 h-4 mr-2" />}
                            AI Mission Report
                        </button>
                        <button 
                            onClick={() => {
                                setEditingJob(null);
                                setIsPostJobOpen(true);
                            }} 
                            className="nb-btn nb-btn-primary"
                        >
                            <Plus className="w-4 h-4 mr-2" />
                            New Operation
                        </button>
                        <button 
                            onClick={handleLogout} 
                            className="nb-btn nb-btn-ghost border-red-600/30 text-red-600 hover:bg-red-50"
                        >
                            <LogOut className="w-4 h-4 mr-2" />
                            Sign Out
                        </button>
                    </div>
                </div>

                <Tabs value={activeDashboardTab} onValueChange={setActiveDashboardTab} className="w-full space-y-8">
                    <TabsList className="bg-transparent border-b-4 border-[#240747] w-full justify-start rounded-none h-auto p-0 gap-4 md:gap-8 flex-wrap">
                        <TabsTrigger 
                            value="applications" 
                            className="data-[state=active]:bg-[#240747] data-[state=active]:text-[#F9EFE9] border-t-4 border-x-4 border-transparent data-[state=active]:border-[#240747] rounded-t-2xl px-8 py-4 font-black uppercase tracking-widest text-[0.7rem] transition-all"
                        >
                            <Users className="w-4 h-4 mr-2" />
                            Applications
                        </TabsTrigger>
                        <TabsTrigger 
                            value="screener" 
                            className="data-[state=active]:bg-[#240747] data-[state=active]:text-[#F9EFE9] border-t-4 border-x-4 border-transparent data-[state=active]:border-[#240747] rounded-t-2xl px-8 py-4 font-black uppercase tracking-widest text-[0.7rem] transition-all"
                        >
                            <FileSearch className="w-4 h-4 mr-2" />
                            Resume Screener
                        </TabsTrigger>
                        <TabsTrigger 
                            value="jobs" 
                            className="data-[state=active]:bg-[#240747] data-[state=active]:text-[#F9EFE9] border-t-4 border-x-4 border-transparent data-[state=active]:border-[#240747] rounded-t-2xl px-8 py-4 font-black uppercase tracking-widest text-[0.7rem] transition-all"
                        >
                            <Briefcase className="w-4 h-4 mr-2" />
                            Operations
                        </TabsTrigger>
                        <TabsTrigger 
                            value="usage" 
                            className="data-[state=active]:bg-[#240747] data-[state=active]:text-[#F9EFE9] border-t-4 border-x-4 border-transparent data-[state=active]:border-[#240747] rounded-t-2xl px-8 py-4 font-black uppercase tracking-widest text-[0.7rem] transition-all"
                        >
                            <Sparkles className="w-4 h-4 mr-2" />
                            Intelligence
                        </TabsTrigger>
                    </TabsList>

                    <TabsContent value="applications" className="mt-0 focus-visible:outline-none">
                        <div className="bg-white border-4 border-[#240747] shadow-[12px_12px_0_#240747] rounded-3xl overflow-hidden">
                            <div className="nb-tile-inverted p-6 border-b-4 border-[#240747] rounded-none">
                                <h3 className="text-xl font-black text-[#F9EFE9]">Incoming Talent Feed</h3>
                                <p className="text-[#F9EFE9]/40 text-xs font-bold uppercase tracking-widest mt-1">Reviewing mission applicants.</p>
                            </div>
                            <div className="p-8">
                                <JobApplicationsTable
                                    applications={applications}
                                    setSelectedApp={setSelectedApp}
                                    handleDeleteApplication={handleDeleteApplication}
                                    jobs={jobs}
                                    onRefresh={fetchData}
                                    externalFilterCommand={externalFilterCommand}
                                />
                            </div>
                        </div>
                    </TabsContent>

                    <TabsContent value="screener" className="mt-0 focus-visible:outline-none">
                        <ErrorBoundary>
                            <ResumeScreenerPanel
                                jobs={jobs}
                                selectedJobId={selectedScreenerJobId}
                                onSelectJobId={setSelectedScreenerJobId}
                                onApplicationSaved={fetchData}
                            />
                        </ErrorBoundary>
                    </TabsContent>

                    <TabsContent value="jobs" className="mt-0 focus-visible:outline-none">
                        <div className="bg-white border-4 border-[#240747] shadow-[12px_12px_0_#240747] rounded-3xl overflow-hidden">
                            <div className="nb-tile-inverted p-6 border-b-4 border-[#240747] rounded-none">
                                <h3 className="text-xl font-black text-[#F9EFE9]">Active Mission Control</h3>
                                <p className="text-[#F9EFE9]/40 text-xs font-bold uppercase tracking-widest mt-1">Deploying new operational roles.</p>
                            </div>
                            <div className="p-8">
                                <JobPostingsList
                                    jobs={jobs}
                                    setEditingJob={setEditingJob}
                                    setNewJob={setNewJob}
                                    setIsPostJobOpen={setIsPostJobOpen}
                                    handleCloseJob={handleCloseJob}
                                    handleDeleteJob={handleDeleteJob}
                                    onScreenResume={(jobId) => {
                                        setSelectedScreenerJobId(jobId);
                                        setActiveDashboardTab("screener");
                                    }}
                                />
                            </div>
                        </div>
                    </TabsContent>

                    <TabsContent value="usage" className="mt-0 focus-visible:outline-none">
                        <div className="relative overflow-hidden rounded-3xl border border-[#240747]/12 bg-white/75 p-8 shadow-[0_24px_60px_-16px_rgba(36,7,71,0.16)] backdrop-blur-xl ring-1 ring-white/60">
                            <div className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-[#F6851B]/10 blur-3xl" />
                            <div className="pointer-events-none absolute -bottom-24 -left-24 h-64 w-64 rounded-full bg-[#240747]/10 blur-3xl" />
                            <div className="relative z-10">
                                <EnhancedTokenUsageStats />
                            </div>
                        </div>
                    </TabsContent>
                </Tabs>
            </div>

            <JobPostingDialog
                open={isPostJobOpen}
                onOpenChange={setIsPostJobOpen}
                editingJob={editingJob}
                newJob={newJob}
                setNewJob={setNewJob}
                handleUpdateJob={handleUpdateJob}
                handlePostJob={handlePostJob}
                handleEnhanceDescription={handleEnhanceDescription}
                enhancing={enhancing}
            />

            <CandidateDetailDialog
                open={!!selectedApp}
                onOpenChange={(open) => !open && setSelectedApp(null)}
                selectedApp={selectedApp}
                setSelectedApp={setSelectedApp}
                fetchData={fetchData}
            />

            <Dialog open={isReportOpen} onOpenChange={setIsReportOpen}>
                <DialogContent className="bg-[#FAF7F4]/90 backdrop-blur-2xl border border-[#240747]/15 p-0 overflow-hidden max-w-4xl h-[85vh] flex flex-col shadow-[0_28px_80px_-16px_rgba(36,7,71,0.38)] ring-1 ring-white/60 rounded-3xl">
                    <div className="relative overflow-hidden bg-gradient-to-r from-[#240747]/95 via-[#351162]/90 to-[#240747]/95 backdrop-blur-xl p-8 border-b border-white/15">
                        <div className="pointer-events-none absolute -top-12 right-8 h-40 w-40 rounded-full bg-[#F6851B]/25 blur-2xl" />
                        <DialogHeader className="relative z-10">
                            <DialogTitle className="text-3xl font-black uppercase tracking-tight flex items-center gap-3" style={{ color: "#FFFFFF" }}>
                                <LillyLogo size={36} /> AI Mission Intelligence
                            </DialogTitle>
                            <DialogDescription className="text-xs font-bold uppercase tracking-widest mt-1" style={{ color: "rgba(249, 239, 233, 0.72)" }}>
                                Tactical candidate assessment and operational ranking.
                            </DialogDescription>
                        </DialogHeader>
                    </div>
                    <div className="flex-1 overflow-hidden p-8 flex flex-col gap-6">
                        <ScrollArea className="flex-1 bg-white/80 backdrop-blur-xl border border-[#240747]/12 p-8 rounded-2xl shadow-[0_14px_34px_-12px_rgba(36,7,71,0.14)] ring-1 ring-white/70 overflow-y-auto">
                            {hiringReport ? (
                                <div className="prose prose-lg max-w-none prose-headings:text-[#240747] prose-headings:font-black prose-p:text-[#240747]/80 prose-p:font-medium prose-strong:text-[#F6851B]">
                                    <ReactMarkdown>{hiringReport}</ReactMarkdown>
                                </div>
                            ) : (
                                <div className="flex flex-col items-center justify-center h-full gap-6">
                                    <LillyLogo size={56} />
                                    <div className="text-center space-y-2">
                                        <p className="font-black text-xl text-[#240747] uppercase tracking-tight">Synthesizing Intelligence...</p>
                                        <p className="text-[#240747]/50 text-[0.65rem] font-bold uppercase tracking-[0.2em]">Analyzing operational performance and candidate fit.</p>
                                    </div>
                                </div>
                            )}
                        </ScrollArea>
                        <div className="flex justify-end pt-2">
                            <button onClick={() => setIsReportOpen(false)} className="rounded-xl bg-[#240747] px-8 py-3 text-sm font-bold text-white shadow-lg shadow-[#240747]/20 transition hover:bg-[#351162]">
                                Acknowledge Brief
                            </button>
                        </div>
                    </div>
                </DialogContent>
            </Dialog>
            <HiringAgentCopilot
                open={isCopilotOpen}
                onOpenChange={setIsCopilotOpen}
                jobs={jobs}
                applications={applications}
                activeJobId={selectedScreenerJobId}
                onApplyUiCommand={handleApplyCopilotUiCommand}
                onOpenCandidate={handleOpenCandidateById}
                onRefresh={fetchData}
            />

            {!isCopilotOpen && (
                <button
                    type="button"
                    onClick={() => setIsCopilotOpen(true)}
                    className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2.5 rounded-full border border-white/20 bg-gradient-to-r from-[#240747]/88 to-[#3B126E]/88 px-4 py-2 text-xs font-extrabold tracking-wide text-white shadow-[0_14px_34px_rgba(36,7,71,0.38)] backdrop-blur-xl ring-1 ring-[#F6851B]/55 transition hover:scale-105 hover:ring-[#FFB347]"
                >
                    <LillyLogo size={24} variant="bare" />
                    <span>Ask Lilly (⌘K)</span>
                </button>
            )}
        </div>
    );
}

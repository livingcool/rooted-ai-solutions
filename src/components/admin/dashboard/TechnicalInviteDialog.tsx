import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Loader2, Sparkles } from "lucide-react";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";

interface TechnicalInviteDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    projectDescription: string;
    setProjectDescription: (value: string) => void;
    technicalDeadline: string;
    setTechnicalDeadline: (value: string) => void;
    handleTechnicalInvite: () => void;
    loading: boolean;
    generatedProjects: any[];
    setGeneratedProjects: (projects: any[]) => void;
    isGeneratingProjects: boolean;
    handleGenerateProjects: () => void;
    customFeedback: string;
    setCustomFeedback: (value: string) => void;
    handleSelectProject: (project: any) => void;
}

export const TechnicalInviteDialog = ({
    open,
    onOpenChange,
    projectDescription,
    setProjectDescription,
    technicalDeadline,
    setTechnicalDeadline,
    handleTechnicalInvite,
    loading,
    generatedProjects,
    setGeneratedProjects,
    isGeneratingProjects,
    handleGenerateProjects,
    customFeedback,
    setCustomFeedback,
    handleSelectProject
}: TechnicalInviteDialogProps) => {
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="bg-[#F9EFE9] border-4 border-[#240747] text-[#240747] max-w-lg shadow-[10px_10px_0_#240747] rounded-2xl">
                <DialogHeader>
                    <DialogTitle className="text-2xl font-black text-[#240747]">Invite to Technical Round</DialogTitle>
                    <DialogDescription className="text-[#240747]/70 font-medium">
                        Send the technical project brief and set a deadline.
                    </DialogDescription>
                </DialogHeader>
                <div className="space-y-4 py-4">
                    {!projectDescription && generatedProjects.length === 0 && (
                        <div className="text-center py-8 space-y-4">
                            <p className="text-[#240747]/70 font-medium">No standardized project found for this role.</p>

                            <div className="space-y-2 text-left">
                                <Label className="font-bold text-[#240747]">Custom Requirements / Feedback (Optional)</Label>
                                <Textarea
                                    placeholder="e.g., Focus on B2B SaaS, Make it a Fintech app..."
                                    value={customFeedback}
                                    onChange={(e) => setCustomFeedback(e.target.value)}
                                    className="bg-white border-2 border-[#240747] text-[#240747] placeholder:text-[#240747]/40"
                                />
                            </div>

                            <Button
                                variant="outline"
                                className="border-2 border-[#240747] bg-white hover:bg-[#F0DCC8] text-[#240747] font-bold w-full shadow-[3px_3px_0_#240747]"
                                onClick={handleGenerateProjects}
                                disabled={isGeneratingProjects}
                            >
                                {isGeneratingProjects ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Sparkles className="w-4 h-4 mr-2 text-[#F6851B]" />}
                                Generate Startup-Style Projects
                            </Button>
                        </div>
                    )}

                    {generatedProjects.length > 0 && (
                        <div className="space-y-4">
                            <Label className="font-bold text-[#240747]">Select a Project to Standardize</Label>
                            <div className="grid gap-4 max-h-[500px] overflow-y-auto pr-2">
                                {generatedProjects.map((project, idx) => (
                                    <div key={idx} className="bg-white p-4 rounded-xl border-2 border-[#240747] transition-colors">
                                        <div className="flex justify-between items-start mb-4">
                                            <h4 className="font-bold text-[#240747] text-lg">{project.title}</h4>
                                            <Button size="sm" variant="secondary" className="border border-[#240747]" onClick={() => handleSelectProject(project)}>Select & Standardize</Button>
                                        </div>

                                        <div className="space-y-3 text-sm text-[#240747]/80 bg-[#F9EFE9] p-3 rounded-lg border border-[#240747]/15">
                                            <p className="font-semibold text-[#9E4000]">{project.startup_analysis.verdict}</p>

                                            <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                                                <div><span className="text-[#240747]/60 font-semibold">Willingness to Pay:</span> <br />{project.startup_analysis.willingness_to_pay}</div>
                                                <div><span className="text-[#240747]/60 font-semibold">Market Demand:</span> <br />{project.startup_analysis.market_demand}</div>
                                                <div><span className="text-[#240747]/60 font-semibold">Time to Value:</span> <br />{project.startup_analysis.time_to_value}</div>
                                                <div><span className="text-[#240747]/60 font-semibold">Feasibility:</span> <br />{project.startup_analysis.feasibility}</div>
                                                <div><span className="text-[#240747]/60 font-semibold">Moat:</span> <br />{project.startup_analysis.moat}</div>
                                                <div><span className="text-[#240747]/60 font-semibold">Defensibility:</span> <br />{project.startup_analysis.defensibility}</div>
                                                <div><span className="text-[#240747]/60 font-semibold">Monetization:</span> <br />{project.startup_analysis.monetization}</div>
                                                <div><span className="text-[#240747]/60 font-semibold">Retention:</span> <br />{project.startup_analysis.retention}</div>
                                                <div><span className="text-[#240747]/60 font-semibold">ROI:</span> <br />{project.startup_analysis.roi}</div>
                                                <div><span className="text-[#240747]/60 font-semibold">Why AI?:</span> <br />{project.startup_analysis.why_ai}</div>
                                                <div className="col-span-2"><span className="text-[#240747]/60 font-semibold">ICP & Pricing:</span> <br />{project.startup_analysis.icp_pricing}</div>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                            <Button variant="ghost" size="sm" onClick={() => setGeneratedProjects([])} className="w-full text-[#240747]/70 hover:text-[#240747]">
                                Discard & Try Again
                            </Button>
                        </div>
                    )}

                    {projectDescription && (
                        <>
                            <div className="space-y-2">
                                <Label className="font-bold text-[#240747]">Project Description</Label>
                                <Textarea
                                    className="min-h-[150px] bg-white border-2 border-[#240747] text-[#240747]"
                                    placeholder="Describe the technical task..."
                                    value={projectDescription}
                                    onChange={(e) => setProjectDescription(e.target.value)}
                                />
                            </div>
                            <div className="space-y-2">
                                <Label className="font-bold text-[#240747]">Deadline</Label>
                                <Input
                                    type="datetime-local"
                                    className="bg-white border-2 border-[#240747] text-[#240747]"
                                    value={technicalDeadline}
                                    onChange={(e) => setTechnicalDeadline(e.target.value)}
                                />
                            </div>
                            <Button
                                className="w-full bg-[#240747] text-[#F9EFE9] hover:bg-[#240747]/90 font-bold"
                                onClick={handleTechnicalInvite}
                                disabled={loading}
                            >
                                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Send Invitation"}
                            </Button>
                        </>
                    )}
                </div>
            </DialogContent>
        </Dialog>
    );
};

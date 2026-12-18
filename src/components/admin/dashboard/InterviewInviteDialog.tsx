import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Loader2 } from "lucide-react";

interface InterviewInviteDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    deadline: string;
    setDeadline: (value: string) => void;
    handleInvite: () => void;
    loading: boolean;
}

export const InterviewInviteDialog = ({
    open,
    onOpenChange,
    deadline,
    setDeadline,
    handleInvite,
    loading
}: InterviewInviteDialogProps) => {
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="bg-[#F9EFE9] border-4 border-[#240747] text-[#240747] max-w-sm shadow-[10px_10px_0_#240747] rounded-2xl">
                <DialogHeader>
                    <DialogTitle className="text-xl font-black text-[#240747]">Invite to Interview</DialogTitle>
                    <DialogDescription className="text-[#240747]/70 font-medium">
                        Set a deadline for the communication assessment.
                    </DialogDescription>
                </DialogHeader>
                <div className="space-y-4 py-4">
                    <div className="space-y-2">
                        <label className="text-sm font-bold text-[#240747]">Deadline</label>
                        <input
                            type="datetime-local"
                            className="flex h-10 w-full rounded-xl border-2 border-[#240747] bg-white px-3 py-2 text-sm text-[#240747] font-medium placeholder:text-[#240747]/40 focus:outline-none focus:ring-2 focus:ring-[#F6851B]"
                            value={deadline}
                            onChange={(e) => setDeadline(e.target.value)}
                        />
                    </div>
                    <Button
                        className="w-full bg-[#240747] text-[#F9EFE9] hover:bg-[#240747]/90 font-bold"
                        onClick={handleInvite}
                        disabled={loading}
                    >
                        {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Confirm & Send Invitation"}
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    );
};

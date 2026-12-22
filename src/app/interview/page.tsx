'use client';

import { CommunicationAssessmentRunner } from "@/components/hiring/CommunicationAssessmentRunner";

export default function InterviewPage() {
    return <CommunicationAssessmentRunner completionRedirect="/candidate-status" />;
}

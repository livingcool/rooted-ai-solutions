'use client';

import { CommunicationAssessmentRunner } from "@/components/hiring/CommunicationAssessmentRunner";

export default function AssessmentPage() {
    return <CommunicationAssessmentRunner completionRedirect="/candidate-status" />;
}

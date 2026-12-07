import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "XAT Decision Making Lab (2018–2024)",
  description:
    "Interactive XAT Decision Making practice workbench with 51 real caselets, 148 questions, question-type-specific layouts, and XLRI-style ethical & practical reasoning debriefs.",
  alternates: {
    canonical: "/decision-making",
  },
};

export default function DecisionMakingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}

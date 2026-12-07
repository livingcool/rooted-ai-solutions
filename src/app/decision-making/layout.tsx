import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Decision Making Lab (2018–2026)",
  description:
    "Interactive Decision Making practice workbench with 61 real-world business & ethics caselets, 178 questions, question-type-specific layouts, and structured ethical & practical reasoning debriefs.",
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

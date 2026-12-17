import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Lead Pipeline Dashboard",
  description:
    "RootedAI Lead Pipeline Dashboard for prospect requirement analysis, reply draft approval, and outreach tracking.",
  robots: { index: false, follow: false },
};

export default function LeadPipelineLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}

import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "How We Work | Feasibility, Pilot & Deployment Process",
  description:
    "RootedAI's six-stage industrial AI engagement model: Discovery, Feasibility Assessment, Pilot Development, Validation, Deployment, and Continuous Improvement.",
  alternates: {
    canonical: "/how-we-work",
  },
};

export default function HowWeWorkLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}

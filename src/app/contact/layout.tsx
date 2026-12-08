import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Contact RootedAI | Discuss Your Inspection Challenge",
  description:
    "Contact RootedAI to discuss visual quality inspection, feasibility assessments, and computer vision pilot projects for manufacturing.",
  alternates: {
    canonical: "/contact",
  },
};

export default function ContactLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}

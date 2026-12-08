import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "AI Inspection Demonstrations | RootedAI",
  description:
    "Explore RootedAI's visual inspection demonstrations and prototypes across surface defect detection, metal components, plastic molding, and assembly verification.",
  alternates: {
    canonical: "/demonstrations",
  },
};

export default function DemonstrationsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}

import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "About RootedAI | Industrial AI & Computer Vision Company",
  description:
    "RootedAI builds machine learning, computer vision, and industrial software systems that help manufacturers modernize visual quality inspection.",
  alternates: {
    canonical: "/about",
  },
};

export default function AboutLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}

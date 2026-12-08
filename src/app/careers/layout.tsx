import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Careers at RootedAI | Industrial AI & Computer Vision",
  description:
    "Join RootedAI to build practical computer vision quality inspection systems for manufacturing companies across India.",
  alternates: {
    canonical: "/careers",
  },
};

export default function CareersLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}

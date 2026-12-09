import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Insights | AI Visual Quality Inspection for Manufacturing | RootedAI",
  description:
    "Practical guides for factory owners and quality managers on camera-based defect detection, visual inspection feasibility, and modernizing quality control.",
  alternates: {
    canonical: "/blog",
  },
};

export default function BlogLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}

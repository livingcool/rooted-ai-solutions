import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Manufacturing Industries | AI Visual Quality Inspection",
  description:
    "AI visual quality inspection for automotive components, metal fabrication, precision machining, plastic manufacturing, and electronics assembly in India.",
  alternates: {
    canonical: "/industries/manufacturing",
  },
};

export default function ManufacturingIndustriesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}

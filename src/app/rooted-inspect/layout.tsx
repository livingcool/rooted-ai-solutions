import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Rooted Inspect | AI-Powered Visual Quality Inspection",
  description:
    "Rooted Inspect is a configurable AI visual quality inspection solution designed to help manufacturers detect visual defects, review flagged parts, and track quality trends.",
  alternates: {
    canonical: "/rooted-inspect",
  },
};

export default function RootedInspectLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}

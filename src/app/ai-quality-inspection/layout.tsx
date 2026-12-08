import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "AI-Powered Quality Inspection Services",
  description:
    "Automated visual inspection, custom defect detection models, component classification, and inspection dashboards built for manufacturing quality-control teams.",
  alternates: {
    canonical: "/ai-quality-inspection",
  },
};

export default function AIQualityInspectionLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}

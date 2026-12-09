import { Metadata } from "next";

export const metadata: Metadata = {
  title: "AI Visual Inspection & Computer Vision Solutions",
  robots: {
    index: false,
    follow: false,
  },
  alternates: {
    canonical: "/ai-quality-inspection",
  },
};

export default function ServicesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}

import { Metadata } from "next";

export const metadata: Metadata = {
  title: "AI Inspection Demonstrations",
  robots: {
    index: false,
    follow: false,
  },
  alternates: {
    canonical: "/demonstrations",
  },
};

export default function CaseStudiesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}

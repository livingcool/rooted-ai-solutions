import { Metadata } from "next";

export const metadata: Metadata = {
  title: "How We Work — Engagement & Pilot Models",
  robots: {
    index: false,
    follow: false,
  },
  alternates: {
    canonical: "/how-we-work",
  },
};

export default function PricingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}

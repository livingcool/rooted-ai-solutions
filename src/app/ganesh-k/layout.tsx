import type { Metadata, Viewport } from "next";
import { Instrument_Serif } from "next/font/google";

const instrumentSerif = Instrument_Serif({
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
  display: "swap",
  variable: "--font-serif",
});

export const metadata: Metadata = {
  title: "Ganesh K — Applied AI & Edge Systems Engineer · Strategy Consultant",
  description:
    "Executive portfolio of Ganesh K: Co-Founder at RootedAI, Mechatronics & Applied AI Engineer, and Enterprise Strategy Consultant.",
  robots: {
    index: false,
    follow: false,
    nocache: true,
    googleBot: {
      index: false,
      follow: false,
      noimageindex: true,
    },
  },
};

export const viewport: Viewport = {
  themeColor: "#F9F9F7",
};

export default function GaneshPortfolioLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <div className={instrumentSerif.variable}>{children}</div>;
}

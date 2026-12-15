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
  title: {
    absolute: "Ganesh Khovalan — Applied AI, Edge Systems & Strategy",
  },
  description:
    "Founder at RootedAI & Mechatronics Engineer. Bridging Edge AI systems, product delivery, and business strategy.",
  alternates: {
    canonical: "/ganesh-k",
  },
  openGraph: {
    title: "Ganesh Khovalan — Applied AI, Edge Systems & Strategy",
    description:
      "Founder at RootedAI & Mechatronics Engineer. Bridging Edge AI systems, product delivery, and business strategy.",
    url: "https://www.rootedai.co.in/ganesh-k",
    siteName: "Ganesh Khovalan",
    images: [
      {
        url: "/images/rooted-logo-og.png",
        width: 256,
        height: 256,
        alt: "RootedAI Logo",
      },
    ],
    locale: "en_IN",
    type: "profile",
  },
  twitter: {
    card: "summary",
    title: "Ganesh Khovalan — Applied AI, Edge Systems & Strategy",
    description:
      "Founder at RootedAI & Mechatronics Engineer. Bridging Edge AI systems, product delivery, and business strategy.",
    images: ["/images/rooted-logo-og.png"],
  },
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

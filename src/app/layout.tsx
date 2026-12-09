import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans, Space_Grotesk, JetBrains_Mono } from "next/font/google";
import "../index.css";
import { Providers } from "./providers";
import Navigation from "@/components/Navigation";
import Footer from "@/components/sections/Footer";
import TrackingScripts from "@/components/analytics/TrackingScripts";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-sans",
});

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-display",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-mono",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://www.rootedai.co.in"),
  title: {
    default: "RootedAI | Industrial AI & Computer Vision for Manufacturing Quality Inspection",
    template: "%s | RootedAI",
  },
  description:
    "RootedAI is an industrial AI and computer vision engineering company building visual quality inspection systems, custom defect detection models, and Rooted Inspect for manufacturers in India.",
  keywords: [
    "AI Quality Inspection",
    "AI Visual Inspection",
    "Computer Vision for Manufacturing",
    "AI Defect Detection",
    "Automated Visual Inspection",
    "Machine Learning for Manufacturing",
    "Computer Vision Development Company India",
    "Custom Defect Detection Models",
    "Industrial Computer Vision",
    "AI Quality Control Systems",
    "Rooted Inspect",
    "RootedAI",
  ],
  manifest: "/manifest.json",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: "RootedAI | Making Manufacturing Quality Intelligent",
    description:
      "Computer vision and machine learning solutions built for real-world manufacturing and visual quality inspection across India.",
    url: "https://www.rootedai.co.in",
    siteName: "RootedAI",
    images: [{ url: "/og-image.png", width: 1200, height: 630, alt: "RootedAI Industrial Computer Vision" }],
    locale: "en_IN",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "RootedAI | Making Manufacturing Quality Intelligent",
    description:
      "AI-powered visual quality inspection and custom computer vision engineering for manufacturing operations.",
    images: ["/og-image.png"],
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "48x48" },
      { url: "/icons/favicon-16x16.png", sizes: "16x16", type: "image/png" },
      { url: "/icons/favicon-32x32.png", sizes: "32x32", type: "image/png" },
      { url: "/icons/icon-192x192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512x512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      { url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": "https://www.rootedai.co.in/#organization",
      "name": "RootedAI",
      "alternateName": "Rooted AI Solutions",
      "url": "https://www.rootedai.co.in",
      "logo": "https://www.rootedai.co.in/icons/icon-512x512.png",
      "slogan": "Making Manufacturing Quality Intelligent.",
      "description":
        "Industrial AI and computer vision engineering company helping manufacturers in Hosur and across India detect surface scratches, dents, cracks, and missing components using smart camera systems and Rooted Inspect.",
      "knowsAbout": [
        "AI Visual Quality Inspection",
        "Computer Vision for Manufacturing",
        "Automated Defect Detection",
        "Surface Scratch and Dent Inspection",
        "Assembly Verification",
        "Rooted Inspect",
      ],
      "address": {
        "@type": "PostalAddress",
        "addressLocality": "Hosur",
        "addressRegion": "Tamil Nadu",
        "addressCountry": "IN",
      },
      "sameAs": [
        "https://www.linkedin.com/company/rootdai",
        "https://github.com/rootedai",
        "https://x.com/rootedai2025",
      ],
      "contactPoint": {
        "@type": "ContactPoint",
        "telephone": "+91-7904168521",
        "contactType": "sales",
        "email": "info@rootedai.co.in",
        "areaServed": ["IN"],
        "availableLanguage": "en",
      },
    },
    {
      "@type": "WebSite",
      "@id": "https://www.rootedai.co.in/#website",
      "url": "https://www.rootedai.co.in",
      "name": "RootedAI",
      "publisher": { "@id": "https://www.rootedai.co.in/#organization" },
      "description":
        "AI-powered visual quality inspection, custom computer vision defect detection, and Rooted Inspect for manufacturing operations.",
    },
    {
      "@type": "SiteNavigationElement",
      "@id": "https://www.rootedai.co.in/#site-navigation",
      "name": [
        "Rooted Inspect",
        "AI Visual Inspection",
        "Custom Computer Vision",
        "Manufacturing Industries",
        "How We Work",
        "Discuss Your Inspection Challenge",
      ],
      "url": [
        "https://www.rootedai.co.in/rooted-inspect",
        "https://www.rootedai.co.in/ai-quality-inspection",
        "https://www.rootedai.co.in/computer-vision-development",
        "https://www.rootedai.co.in/industries/manufacturing",
        "https://www.rootedai.co.in/how-we-work",
        "https://www.rootedai.co.in/contact",
      ],
    },
  ],
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  themeColor: "#F9EFE9",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        <link rel="ai-actions" href="/ai-actions.json" />
        <link rel="alternate" type="text/plain" href="/llms.txt" title="AI-Friendly Context" />
      </head>
      <body
        className={`${plusJakartaSans.variable} ${spaceGrotesk.variable} ${jetbrainsMono.variable} antialiased`}
      >
        <TrackingScripts />
        <Providers>
          <Navigation />
          <main>{children}</main>
          <Footer />
        </Providers>
      </body>
    </html>
  );
}

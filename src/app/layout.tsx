import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans, Space_Grotesk, JetBrains_Mono } from "next/font/google";
import "../index.css";
import { Providers } from "./providers";
import Navigation from "@/components/Navigation";
import Footer from "@/components/sections/Footer";
import TrackingScripts from "@/components/analytics/TrackingScripts";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
});

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-display",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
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
      "url": "https://www.rootedai.co.in",
      "address": {
        "@type": "PostalAddress",
        "addressLocality": "Hosur",
        "addressRegion": "Tamil Nadu",
        "addressCountry": "IN"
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
        "Industrial AI, Machine Learning & Computer Vision Solutions for Manufacturing Quality Inspection.",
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
        {/* Google tag (gtag.js) */}
        <script async src="https://www.googletagmanager.com/gtag/js?id=G-NH3TQYDJ02" />
        <script
          dangerouslySetInnerHTML={{
            __html: `window.dataLayer = window.dataLayer || [];
  function gtag(){dataLayer.push(arguments);}
  gtag('js', new Date());
  gtag('config', 'G-NH3TQYDJ02');`,
          }}
        />
        {/* End Google tag */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        <link rel="ai-actions" href="/ai-actions.json" />
        <link rel="alternate" type="text/plain" href="/llms.txt" title="AI-Friendly Context" />
        {/* Google Tag Manager */}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
              new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
              j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
              'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
              })(window,document,'script','dataLayer','GTM-NFJ9DNNQ');`,
          }}
        />
        {/* End Google Tag Manager */}
      </head>
      <body
        className={`${plusJakartaSans.variable} ${spaceGrotesk.variable} ${jetbrainsMono.variable} antialiased`}
      >
        {/* Google Tag Manager (noscript) */}
        <noscript>
          <iframe
            src="https://www.googletagmanager.com/ns.html?id=GTM-NFJ9DNNQ"
            height="0"
            width="0"
            style={{ display: 'none', visibility: 'hidden' }}
          />
        </noscript>
        {/* End Google Tag Manager (noscript) */}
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

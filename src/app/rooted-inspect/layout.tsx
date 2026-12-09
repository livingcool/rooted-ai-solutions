import type { Metadata } from "next";
import { PRODUCT_FAQS } from "@/data/industrialData";

export const metadata: Metadata = {
  title: "Rooted Inspect | AI Visual Quality Inspection Software",
  description:
    "Rooted Inspect is an AI-powered visual inspection solution designed to help manufacturers detect scratches, dents, cracks, and missing components.",
  alternates: {
    canonical: "/rooted-inspect",
  },
};

const softwareJsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "SoftwareApplication",
      name: "Rooted Inspect",
      applicationCategory: "BusinessApplication",
      operatingSystem: "Linux, Windows, Edge Devices",
      description:
        "Configurable AI-powered visual quality inspection software built to help manufacturing teams detect visual defects and review product quality.",
      creator: {
        "@type": "Organization",
        name: "RootedAI",
        url: "https://www.rootedai.co.in",
      },
    },
    {
      "@type": "FAQPage",
      mainEntity: PRODUCT_FAQS.map((item) => ({
        "@type": "Question",
        name: item.q,
        acceptedAnswer: {
          "@type": "Answer",
          text: item.a,
        },
      })),
    },
  ],
};

export default function RootedInspectLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(softwareJsonLd) }}
      />
      {children}
    </>
  );
}

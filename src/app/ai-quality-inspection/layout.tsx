import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "AI Visual Quality Inspection Services | RootedAI",
  description:
    "Camera-based AI visual inspection, defect detection, and assembly verification systems built for manufacturing factories in Hosur and remotely across India.",
  alternates: {
    canonical: "/ai-quality-inspection",
  },
};

const serviceJsonLd = {
  "@context": "https://schema.org",
  "@type": "Service",
  name: "AI Visual Quality Inspection",
  provider: {
    "@type": "Organization",
    name: "RootedAI",
    url: "https://www.rootedai.co.in",
  },
  areaServed: [
    { "@type": "City", name: "Hosur" },
    { "@type": "Country", name: "India" },
  ],
  serviceType: "Industrial AI Visual Quality Inspection",
  description:
    "Custom camera-based AI visual inspection systems for spotting scratches, dents, cracks, missing components, and assembly errors in manufacturing.",
};

export default function AIQualityInspectionLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(serviceJsonLd) }}
      />
      {children}
    </>
  );
}

import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Custom Computer Vision Development for Manufacturing | RootedAI",
  description:
    "Custom defect detection, image classification, object detection, segmentation, and anomaly detection built around real factory inspection needs.",
  alternates: {
    canonical: "/computer-vision-development",
  },
};

const serviceJsonLd = {
  "@context": "https://schema.org",
  "@type": "Service",
  name: "Custom Computer Vision Development",
  provider: {
    "@type": "Organization",
    name: "RootedAI",
    url: "https://www.rootedai.co.in",
  },
  areaServed: [
    { "@type": "City", name: "Hosur" },
    { "@type": "Country", name: "India" },
  ],
  serviceType: "Computer Vision & Defect Detection Engineering",
  description:
    "Custom computer vision models built for manufacturing defect detection, surface inspection, and assembly verification.",
};

export default function ComputerVisionLayout({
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

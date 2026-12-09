import { Metadata } from "next";
import { notFound } from "next/navigation";
import { LOCATION_DETAILS } from "@/data/locations";
import LocationDetailClient from "./LocationDetailClient";

interface Props {
  params: { city: string };
}

export async function generateStaticParams() {
  return [{ city: "hosur" }];
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const citySlug = params.city.toLowerCase();
  const detail = LOCATION_DETAILS[citySlug];
  if (!detail) return {};

  return {
    title: `AI Visual Inspection & Computer Vision in ${detail.city} | RootedAI`,
    description: `${detail.tagline} Helping ${detail.city} and remote manufacturers detect scratches, dents, cracks, and missing parts automatically.`,
    alternates: {
      canonical: `/locations/${citySlug}`,
    },
  };
}

export default function Page({ params }: Props) {
  const citySlug = params.city.toLowerCase();
  const detail = LOCATION_DETAILS[citySlug];
  if (!detail) {
    notFound();
  }

  const localBusinessJsonLd = {
    "@context": "https://schema.org",
    "@type": "ProfessionalService",
    name: "RootedAI",
    url: `https://www.rootedai.co.in/locations/${citySlug}`,
    email: "info@rootedai.co.in",
    telephone: "+91-7904168521",
    areaServed: [
      { "@type": "City", name: "Hosur" },
      { "@type": "Country", name: "India" },
    ],
    address: {
      "@type": "PostalAddress",
      addressLocality: "Hosur",
      addressRegion: "Tamil Nadu",
      addressCountry: "IN",
    },
    description:
      "AI-powered visual quality inspection and custom computer vision solutions for manufacturing plants in Hosur and remotely across India.",
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(localBusinessJsonLd) }}
      />
      <LocationDetailClient detail={detail} />
    </>
  );
}

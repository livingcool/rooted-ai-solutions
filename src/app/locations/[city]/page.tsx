import { Metadata } from "next";
import { notFound } from "next/navigation";
import { LOCATION_DETAILS } from "@/data/locations";
import LocationDetailClient from "./LocationDetailClient";

interface Props {
  params: { city: string };
}

export async function generateStaticParams() {
  return Object.keys(LOCATION_DETAILS).map((city) => ({ city }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const citySlug = params.city.toLowerCase();
  const detail = LOCATION_DETAILS[citySlug];
  if (!detail) return {};

  return {
    title: `AI Visual Inspection, Software & ML Engineering in ${detail.city}`,
    description: `${detail.tagline} Custom computer vision, AI agents, machine learning models, and software development for ${detail.city} companies.`,
    keywords: [
      `AI Visual Inspection ${detail.city}`,
      `Computer Vision Company ${detail.city}`,
      `Machine Learning Development ${detail.city}`,
      `Custom AI Software ${detail.city}`,
      "RootedAI",
    ],
    alternates: {
      canonical: `/locations/${citySlug}`,
    },
    openGraph: {
      title: `AI Visual Inspection & Custom ML Software in ${detail.city} | RootedAI`,
      description: detail.tagline,
      url: `https://www.rootedai.co.in/locations/${citySlug}`,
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
    name: `RootedAI — ${detail.city}`,
    url: `https://www.rootedai.co.in/locations/${citySlug}`,
    email: "info@rootedai.co.in",
    telephone: "+91-7904168521",
    areaServed: [
      { "@type": "City", name: detail.city },
      { "@type": "Country", name: "India" },
    ],
    address: {
      "@type": "PostalAddress",
      addressLocality: detail.city,
      addressRegion: detail.state,
      addressCountry: "IN",
    },
    description: detail.body,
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

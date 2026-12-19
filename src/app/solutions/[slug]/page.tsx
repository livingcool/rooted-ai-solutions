import { Metadata } from "next";
import { notFound } from "next/navigation";
import { getSolutionBySlug, PROBLEM_SOLUTIONS } from "@/data/problemSolutions";
import SolutionDetailClient from "./SolutionDetailClient";

interface Props {
  params: { slug: string };
}

export async function generateStaticParams() {
  return PROBLEM_SOLUTIONS.map((s) => ({ slug: s.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const solution = getSolutionBySlug(params.slug);
  if (!solution) return {};

  return {
    title: solution.metaTitle,
    description: solution.metaDescription,
    keywords: [...solution.keywords, "RootedAI"],
    alternates: {
      canonical: `/solutions/${solution.slug}`,
    },
    openGraph: {
      title: `${solution.metaTitle} | RootedAI`,
      description: solution.metaDescription,
      url: `https://www.rootedai.co.in/solutions/${solution.slug}`,
      type: "article",
    },
  };
}

export default function SolutionDetailPage({ params }: Props) {
  const solution = getSolutionBySlug(params.slug);
  if (!solution) {
    notFound();
  }

  const serviceJsonLd = {
    "@context": "https://schema.org",
    "@type": "Service",
    name: solution.title,
    description: solution.metaDescription,
    provider: {
      "@type": "Organization",
      name: "RootedAI",
      url: "https://www.rootedai.co.in",
    },
    areaServed: ["IN", "Global"],
    url: `https://www.rootedai.co.in/solutions/${solution.slug}`,
    serviceType: solution.track,
  };

  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: solution.faqs.map((f) => ({
      "@type": "Question",
      name: f.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: f.answer,
      },
    })),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(serviceJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />
      <SolutionDetailClient solution={solution} />
    </>
  );
}

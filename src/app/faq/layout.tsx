import { Metadata } from "next";
import { PRODUCT_FAQS } from "@/data/industrialData";

export const metadata: Metadata = {
  title: "FAQ | AI Visual Inspection for Manufacturing | RootedAI",
  description:
    "Answers to common questions about RootedAI, Rooted Inspect, camera feasibility, human-in-the-loop quality review, and starting a factory pilot.",
  alternates: {
    canonical: "/faq",
  },
};

const faqJsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: [
    ...PRODUCT_FAQS,
    {
      q: "Which manufacturing industries do you work with?",
      a: "We work with automotive component makers, CNC machining shops, plastic manufacturers, metal fabricators, and industrial component plants.",
    },
    {
      q: "How do we get started?",
      a: "Send us a short note through our Contact page telling us what you make and what defects you want to catch. We'll discuss your parts and check sample feasibility first.",
    },
  ].map((item) => ({
    "@type": "Question",
    name: item.q,
    acceptedAnswer: {
      "@type": "Answer",
      text: item.a,
    },
  })),
};

export default function FAQLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />
      {children}
    </>
  );
}

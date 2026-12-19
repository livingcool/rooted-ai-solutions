import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Enterprise AI, Custom Software, ML & Visual Inspection Services",
  description:
    "RootedAI delivers custom machine learning models, autonomous AI agents, CRM/ERP workflow automation, AI-native web/MVP software, NLP/RAG systems, predictive analytics, and industrial computer vision.",
  alternates: {
    canonical: "/services",
  },
  openGraph: {
    title: "Enterprise AI, Software & Machine Learning Services | RootedAI",
    description:
      "Production AI agents, custom ML models, predictive analytics, and full-stack software engineering.",
    url: "https://www.rootedai.co.in/services",
  },
};

export default function ServicesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}

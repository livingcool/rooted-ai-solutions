import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Custom Machine Learning Model Development (MLaaS)",
  description:
    "Custom machine learning models built for healthcare, FinTech, robotics, manufacturing, and education—deployed with active drift monitoring and retraining pipelines.",
  alternates: {
    canonical: "/services/mlaas",
  },
  openGraph: {
    title: "Custom ML Model Development | RootedAI",
    description:
      "Tailored ML models built for real-world data, deployed with active drift monitoring and retraining pipelines.",
    url: "https://www.rootedai.co.in/services/mlaas",
  },
};

export default function MlaasLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}

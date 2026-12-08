import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Machine Learning Solutions for Manufacturing",
  description:
    "Custom machine learning models, dataset annotation, model evaluation, and optimization built for industrial quality control and inspection workflows.",
  alternates: {
    canonical: "/machine-learning-solutions",
  },
};

export default function MachineLearningLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}

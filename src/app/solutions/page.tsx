import { Metadata } from "next";
import SolutionsClient from "./SolutionsClient";

export const metadata: Metadata = {
  title: "Problem-Led AI, Software, ML & Visual Inspection Solutions",
  description:
    "Explore how RootedAI solves real business and engineering problems—from FinTech fraud ML, CRM/ERP AI chatbots, and custom AI-native MVPs to gear grinding and CNC defect inspection.",
  keywords: [
    "AI fraud detection development",
    "AI chatbot CRM ERP integration",
    "custom AI MVP development",
    "gear grinding defect inspection",
    "CNC scratch defect detection",
    "enterprise RAG document intelligence",
    "RootedAI solutions",
  ],
  alternates: {
    canonical: "/solutions",
  },
  openGraph: {
    title: "Solutions for Software, ML & Industrial AI | RootedAI",
    description:
      "Problem-specific engineering solutions across Applied ML, Custom Software, AI Agents, and Industrial Computer Vision.",
    url: "https://www.rootedai.co.in/solutions",
  },
};

export default function SolutionsPage() {
  return <SolutionsClient />;
}

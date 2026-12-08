import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "AI Integration & Industrial Deployment",
  description:
    "Industrial dashboards, camera integration, APIs, edge and on-premise deployment, and ongoing model monitoring for manufacturing AI systems.",
  alternates: {
    canonical: "/ai-integration-deployment",
  },
};

export default function AIIntegrationLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}

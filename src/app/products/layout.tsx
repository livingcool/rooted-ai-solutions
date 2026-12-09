import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Rooted Inspect — AI Visual Quality Inspection",
  robots: {
    index: false,
    follow: false,
  },
  alternates: {
    canonical: "/rooted-inspect",
  },
};

export default function ProductsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}

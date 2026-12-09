import { Metadata } from "next";

export const metadata: Metadata = {
  title: "About RootedAI",
  robots: {
    index: false,
    follow: false,
  },
  alternates: {
    canonical: "/about",
  },
};

export default function CompanyProfileLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}

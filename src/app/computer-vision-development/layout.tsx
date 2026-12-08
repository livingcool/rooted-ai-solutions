import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Custom Computer Vision Development for Manufacturing",
  description:
    "Custom defect detection, image classification, object detection, segmentation, and anomaly detection built around real manufacturing inspection challenges.",
  alternates: {
    canonical: "/computer-vision-development",
  },
};

export default function ComputerVisionLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}

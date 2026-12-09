import { Metadata } from "next";
import LocationsClient from "./LocationsClient";

export const metadata: Metadata = {
  title: "Locations | Hosur & Remote Industrial AI Operations | RootedAI",
  description:
    "RootedAI operates in Hosur, Tamil Nadu and remotely across India, building AI visual quality inspection and computer vision solutions for factories.",
  alternates: {
    canonical: "/locations",
  },
};

export default function LocationsPage() {
  return <LocationsClient />;
}

export interface LocationDetail {
  city: string;
  state: string;
  tagline: string;
  headline: string;
  body: string;
  industries: string[];
  contacts: { label: string; value: string }[];
  bg: string;
}

export const LOCATION_DETAILS: Record<string, LocationDetail> = {
  hosur: {
    city: "Hosur",
    state: "Tamil Nadu (On-site & Remote)",
    tagline: "AI visual inspection and computer vision engineering in Hosur & Remote.",
    headline:
      "Helping Hosur and remote manufacturing plants automate visual quality inspection",
    body: "RootedAI operates from Hosur, Tamil Nadu and works remotely with manufacturing teams across India. We partner with automotive component suppliers, CNC machining shops, plastic injection molders, and metal fabrication plants to build camera-based inspection systems that spot scratches, dents, cracks, and missing parts.",
    industries: [
      "Automotive Components",
      "CNC Machining",
      "Plastic Injection Moulding",
      "Metal Fabrication & Stamping",
      "Industrial Components",
    ],
    contacts: [
      { label: "Operations", value: "Hosur, Tamil Nadu & Remote (India)" },
      { label: "Email", value: "info@rootedai.co.in" },
      { label: "Phone / WhatsApp", value: "+91 79041 68521" },
    ],
    bg: "#F9EFE9",
  },
};

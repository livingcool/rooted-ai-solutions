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
  bangalore: {
    city: "Bengaluru",
    state: "Karnataka",
    tagline: "Industrial AI & computer vision for Bengaluru manufacturing.",
    headline:
      "Visual quality inspection and custom ML for precision manufacturing around Bengaluru",
    body: "From Peenya and Bommasandra to Jigani and surrounding industrial estates, manufacturers around Bengaluru face strict quality expectations across automotive, electronics, and precision engineering. RootedAI partners with plant teams to evaluate and build computer vision inspection workflows tailored to real shop-floor constraints.",
    industries: [
      "Precision Engineering",
      "Automotive Components",
      "Electronics & Electrical Assembly",
      "Industrial Equipment Manufacturing",
    ],
    contacts: [
      { label: "Region", value: "Bengaluru Industrial Corridor, Karnataka" },
      { label: "Email", value: "info@rootedai.co.in" },
      { label: "Phone", value: "+91 79041 68521" },
    ],
    bg: "#F6F5F0",
  },
  coimbatore: {
    city: "Coimbatore",
    state: "Tamil Nadu",
    tagline: "Practical visual inspection for Coimbatore engineering & foundries.",
    headline:
      "Supporting Coimbatore's precision machining, casting, and industrial suppliers",
    body: "Coimbatore's manufacturing ecosystem spans CNC machining, pump and motor components, castings, and specialized industrial parts. We work with quality-control managers and plant heads to bring structured visual defect detection and inspection reporting onto practical shop-floor workflows.",
    industries: [
      "Metal Fabrication & Machining",
      "Castings & Pump Components",
      "Automotive Sub-Assemblies",
      "SME Manufacturing",
    ],
    contacts: [
      { label: "Region", value: "Coimbatore Industrial Cluster, Tamil Nadu" },
      { label: "Email", value: "info@rootedai.co.in" },
      { label: "Phone", value: "+91 79041 68521" },
    ],
    bg: "#ECEAE2",
  },
  chennai: {
    city: "Chennai",
    state: "Tamil Nadu",
    tagline: "Computer vision for Chennai's automotive & electronics corridors.",
    headline:
      "Serving automotive, metal, and electronics manufacturers across Chennai",
    body: "From Ambattur and Sriperumbudur to Oragadam, Chennai is a major hub for automotive suppliers, metal fabricators, and electronics assembly plants. RootedAI helps manufacturers evaluate visual inspection feasibility and deploy task-specific computer vision solutions.",
    industries: [
      "Automotive Components",
      "Electronics Manufacturing",
      "Metal Fabrication",
      "Plastic Component Molding",
    ],
    contacts: [
      { label: "Region", value: "Chennai Industrial Belt, Tamil Nadu" },
      { label: "Email", value: "info@rootedai.co.in" },
      { label: "Phone", value: "+91 79041 68521" },
    ],
    bg: "#F6F5F0",
  },
  hosur: {
    city: "Hosur",
    state: "Tamil Nadu",
    tagline: "AI visual inspection for the Hosur manufacturing corridor.",
    headline:
      "Supporting automotive, EV, metal, and polymer suppliers in Hosur",
    body: "Hosur's industrial belt hosts high-volume automotive component makers, precision machining units, plastic molders, and electrical manufacturers. RootedAI collaborates with local quality and production teams to pilot AI-assisted visual inspection and structured quality tracking.",
    industries: [
      "Automotive & EV Components",
      "Precision Machining",
      "Plastic Component Manufacturing",
      "Metal Fabrication",
    ],
    contacts: [
      { label: "Region", value: "Hosur Industrial Cluster, Tamil Nadu" },
      { label: "Email", value: "info@rootedai.co.in" },
      { label: "Phone", value: "+91 79041 68521" },
    ],
    bg: "#ECEAE2",
  },
};

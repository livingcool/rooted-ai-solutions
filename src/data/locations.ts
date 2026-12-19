export interface LocationDetail {
  city: string;
  state: string;
  tagline: string;
  headline: string;
  body: string;
  industries: string[];
  softwareCapabilities: string[];
  contacts: { label: string; value: string }[];
  bg: string;
}

export const LOCATION_DETAILS: Record<string, LocationDetail> = {
  hosur: {
    city: "Hosur",
    state: "Tamil Nadu (On-site & Remote)",
    tagline:
      "AI visual inspection, custom software, and machine learning engineering in Hosur & Remote.",
    headline:
      "Helping Hosur manufacturing plants and businesses automate visual inspection & software workflows",
    body: "RootedAI operates from Hosur, Tamil Nadu and partners with manufacturing plants and growing businesses across India. On the shop floor, we help automotive component suppliers, CNC machining shops, plastic injection molders, and metal fabrication plants spot scratches, dents, cracks, and missing parts. On the software & ML side, we build custom AI agents, CRM/ERP automations, and scalable web platforms.",
    industries: [
      "Automotive Components & EV",
      "CNC Machining & Gear Manufacturing",
      "Plastic Injection Moulding",
      "Metal Fabrication & Stamping",
      "Custom Software & ERP Automation",
    ],
    softwareCapabilities: [
      "Rooted Inspect Camera Quality Control",
      "AI Chatbots & CRM / ERP Integration",
      "Custom ML Models & Predictive Analytics",
      "AI-Native Web & Internal Operations Portals",
    ],
    contacts: [
      { label: "Operations", value: "Hosur, Tamil Nadu & Remote (India)" },
      { label: "Email", value: "info@rootedai.co.in" },
      { label: "Phone / WhatsApp", value: "+91 79041 68521" },
    ],
    bg: "#F9EFE9",
  },
  coimbatore: {
    city: "Coimbatore",
    state: "Tamil Nadu (On-site Support & Remote)",
    tagline:
      "Automated gear grinding defect inspection, foundry/CNC vision QC, and custom ML software for Coimbatore.",
    headline:
      "Industrial computer vision and applied ML solutions for Coimbatore precision manufacturing",
    body: "Coimbatore's precision engineering ecosystem—spanning windpower gears, pumps, motors, castings, valves, and textile machinery—relies on consistent quality control. RootedAI builds custom camera inspection setups for grinding burns, surface scratches, and casting defects, alongside predictive quality analytics and ERP-connected AI workflows.",
    industries: [
      "Gear & Transmission Manufacturing",
      "Pumps, Motors & Foundry Castings",
      "Precision CNC & Turned Components",
      "Textile & Industrial Machinery",
      "Enterprise Software & Predictive Maintenance",
    ],
    softwareCapabilities: [
      "Grinding Defect & Surface Burn Detection",
      "Custom Computer Vision & Edge Deployment",
      "Predictive Maintenance & Quality Analytics",
      "AI Workflow & ERP Reporting Automation",
    ],
    contacts: [
      { label: "Coverage", value: "Coimbatore Industrial Belt (Peelamedu, Kurichi, Sidco)" },
      { label: "Email", value: "info@rootedai.co.in" },
      { label: "Phone / WhatsApp", value: "+91 79041 68521" },
    ],
    bg: "#F0DCC8",
  },
  chennai: {
    city: "Chennai",
    state: "Tamil Nadu (Sriperumbudur, Oragadam & SaaS Hub)",
    tagline:
      "AI quality inspection for Chennai's automotive corridor plus enterprise AI agents, SaaS MVPs, and ML engineering.",
    headline:
      "Computer vision for Chennai automotive plants and custom AI/ML software for enterprise teams",
    body: "RootedAI supports OEM tier-1 suppliers across Sriperumbudur, Oragadam, and Ambattur with automated optical quality inspection, while partnering with Chennai SaaS, FinTech, and logistics teams to build custom machine learning models, private RAG document intelligence, and production web platforms.",
    industries: [
      "Tier-1 Automotive & EV Suppliers",
      "Electronics & PCB Assembly",
      "Enterprise SaaS & FinTech Platforms",
      "Logistics & Supply Chain Automation",
      "Heavy Engineering & Sheet Metal",
    ],
    softwareCapabilities: [
      "Assembly Verification & Missing-Part Vision",
      "AI-Native SaaS MVP & Full-Stack Engineering",
      "Document Intelligence & Private Knowledge RAG",
      "Real-Time Anomaly & Fraud Risk Scoring",
    ],
    contacts: [
      { label: "Coverage", value: "Chennai, Oragadam, Sriperumbudur & Ambattur" },
      { label: "Email", value: "info@rootedai.co.in" },
      { label: "Phone / WhatsApp", value: "+91 79041 68521" },
    ],
    bg: "#F9EFE9",
  },
  bengaluru: {
    city: "Bengaluru",
    state: "Karnataka (Tech Corridor & Peenya Industrial Area)",
    tagline:
      "Custom ML engineering, AI agents, FinTech risk platforms, and Peenya factory visual inspection in Bengaluru.",
    headline:
      "Applied machine learning, AI software engineering, and computer vision for Bengaluru companies",
    body: "For Bengaluru startups, FinTechs, and enterprise product teams, RootedAI acts as an engineering partner for custom ML pipelines, LLM agents integrated with CRMs/ERPs, and high-throughput web MVPs. For Peenya, Bommasandra, and Electronic City manufacturers, we deploy calibrated visual inspection stations.",
    industries: [
      "FinTech, Risk Scoring & Fraud Detection",
      "B2B SaaS & AI-Native Startups",
      "Precision Aerospace & Peenya CNC Shops",
      "Healthcare & Clinical Workflow AI",
      "Robotics & Machine Perception",
    ],
    softwareCapabilities: [
      "Custom ML Model Training & Drift Monitoring",
      "Autonomous AI Agents & Tool-Use Workflows",
      "FinTech Fraud Detection & Behavioral Scoring",
      "High-Velocity MVP & Platform Engineering",
    ],
    contacts: [
      { label: "Coverage", value: "Bengaluru (Electronic City, Peenya, Bommasandra, HSR)" },
      { label: "Email", value: "info@rootedai.co.in" },
      { label: "Phone / WhatsApp", value: "+91 79041 68521" },
    ],
    bg: "#F5E6C8",
  },
  pune: {
    city: "Pune",
    state: "Maharashtra (Chakan, Pimpri-Chinchwad & IT Parks)",
    tagline:
      "Automated visual inspection for Pune auto plants and custom ML / predictive analytics software.",
    headline:
      "Automating defect inspection and predictive ML workflows for Pune manufacturers and tech teams",
    body: "Across Chakan, Bhosari, Talegaon, and Pimpri-Chinchwad, RootedAI helps automotive, forging, and sheet-metal plants catch surface defects before dispatch. We also build predictive maintenance pipelines, ERP workflow automations, and custom software platforms for Pune enterprises.",
    industries: [
      "Automotive & EV Powertrain Components",
      "Forging, Casting & Sheet-Metal Stamping",
      "Industrial Robotics & Automation",
      "Enterprise IT & Manufacturing SaaS",
      "Predictive Maintenance & Analytics",
    ],
    softwareCapabilities: [
      "Reflective Metal & Forging Defect Vision",
      "Predictive Equipment & Quality Forecasting",
      "ERP / MES Data Pipelines & Dashboards",
      "Custom AI Agents for Procurement & Ops",
    ],
    contacts: [
      { label: "Coverage", value: "Pune, Chakan, Pimpri-Chinchwad & Talegaon" },
      { label: "Email", value: "info@rootedai.co.in" },
      { label: "Phone / WhatsApp", value: "+91 79041 68521" },
    ],
    bg: "#F0DCC8",
  },
  hyderabad: {
    city: "Hyderabad",
    state: "Telangana (Pharma, FinTech & Industrial Hubs)",
    tagline:
      "Custom machine learning, healthcare/pharma AI, FinTech software, and visual inspection in Hyderabad.",
    headline:
      "Applied AI, custom software engineering, and automated inspection for Hyderabad organizations",
    body: "RootedAI works with Hyderabad technology, pharma, healthcare, and industrial teams to engineer production ML models, compliant document-intelligence RAG systems, FinTech/tokenized asset platforms, and camera-based packaging and component inspection.",
    industries: [
      "Pharma Packaging & Visual Verification",
      "Healthcare & Clinical Workflow Systems",
      "FinTech & Tokenized Investment Platforms",
      "Enterprise NLP & Compliance Automation",
      "Aerospace & Precision Fabrication",
    ],
    softwareCapabilities: [
      "Contract & SOP Document Intelligence (RAG)",
      "Secure FinTech & Tokenized Platform MVPs",
      "AI Guardrails, Compliance & Anomaly Monitoring",
      "Automated Label & Packaging Inspection",
    ],
    contacts: [
      { label: "Coverage", value: "Hyderabad (HITEC City, Jeedimetla, Patancheru)" },
      { label: "Email", value: "info@rootedai.co.in" },
      { label: "Phone / WhatsApp", value: "+91 79041 68521" },
    ],
    bg: "#F9EFE9",
  },
  ahmedabad: {
    city: "Ahmedabad",
    state: "Gujarat (Sanand, Vatva & Industrial Corridors)",
    tagline:
      "AI defect detection for Gujarat manufacturing plants plus custom CRM/ERP chatbots and web software.",
    headline:
      "Practical computer vision and business automation for Ahmedabad and Gujarat industries",
    body: "Serving Sanand, Vatva, Changodar, and Gujarat's manufacturing corridors, RootedAI builds high-speed camera inspection for molded plastics, bearings, automotive parts, and packaging—alongside AI chatbots integrated with CRM/ERP platforms for B2B distributors and exporters.",
    industries: [
      "Plastic Moulding & Extrusion",
      "Bearings, Gears & Auto Ancillaries",
      "Packaging & Consumer Goods",
      "B2B Manufacturing & Export CRM/ERP",
      "Chemicals & Process Automation",
    ],
    softwareCapabilities: [
      "Backlit Flash & Mold Defect Inspection",
      "WhatsApp & Web AI Agents Linked to ERP",
      "Custom B2B Portals & Order Automation",
      "Demand Forecasting & Inventory ML",
    ],
    contacts: [
      { label: "Coverage", value: "Ahmedabad, Sanand, Vatva & Gujarat Belt" },
      { label: "Email", value: "info@rootedai.co.in" },
      { label: "Phone / WhatsApp", value: "+91 79041 68521" },
    ],
    bg: "#F5E6C8",
  },
};

export type EngineLens = "all" | "strategy" | "engineering";

export interface ProofStat {
  id: string;
  value: string;
  label: string;
  lens: Exclude<EngineLens, "all">;
}

export interface EngineCapability {
  id: Exclude<EngineLens, "all">;
  code: string;
  title: string;
  subtitle: string;
  philosophyLead: string;
  philosophyBody: string;
  pillars: string[];
  signalOutput: string;
}

export interface PipelineStage {
  id: string;
  step: string;
  layer: string;
  title: string;
  lens: Exclude<EngineLens, "all">;
  description: string;
  artifacts: string[];
}

export interface JourneyMilestone {
  id: string;
  role: string;
  organization: string;
  period: string;
  location: string;
  lens: EngineLens;
  headline: string;
  summary: string;
  highlights: string[];
  lessonOrImpact: string;
}

export interface VerificationStep {
  step: string;
  title: string;
  detail: string;
}

export interface CaseStudy {
  id: string;
  code: string;
  title: string;
  clientOrVenture: string;
  tag: string;
  lens: Exclude<EngineLens, "all">;
  secondaryLens?: Exclude<EngineLens, "all">;
  metricBadge: string;
  summary: string;
  imagePlaceholder?: "edge-inspection" | "taatom-verification";
  verificationSteps?: VerificationStep[];
  problem: string;
  approach: string[];
  outcome: string;
  deliverables: string[];
  stackOrFrameworks: string[];
}

export interface DocSmithStep {
  id: string;
  label: string;
  status: string;
  codeDiff: string;
  docUpdate: string;
  explanation: string;
}

export interface CortexEvent {
  id: string;
  timestamp: string;
  positionPct: number;
  tag: string;
  title: string;
  transcriptSnippet: string;
  confidence: string;
}

export interface CredentialItem {
  id: string;
  category: "EDUCATION" | "AWARD" | "RECOGNITION" | "LEARNING";
  title: string;
  issuer: string;
  meta: string;
}

export const PORTFOLIO_ASSETS = {
  portraitImage: "/images/ganesh-portrait.jpg",
  portraitAlt:
    "Ganesh Khovalan — Applied AI & Edge Systems Engineer and Strategy Consultant",
  edgeInspectionImage: "",
  resumePdfUrl: "",
};

export const PORTFOLIO_PROFILE = {
  monogram: "GANESH K.",
  fullName: "Ganesh Khovalan",
  shortName: "Ganesh K",
  roleTitle:
    "Founder, Strategy & Operations · Applied AI & Edge Systems Engineer",
  statusBadge: "AVAILABLE FOR CORPORATE ROLES & STRATEGIC ADVISORY",
  heroHeadlinePrefix: "Bridging",
  heroHeadlineAccentOne: "Edge AI",
  heroHeadlineMiddle: "Engineering and",
  heroHeadlineAccentTwo: "Business Strategy.",
  heroSubheadline:
    "Founder at RootedAI and Mechatronics Engineer with 2.5+ years across startups and EV engineering. I build practical AI and hardware-connected systems while leading client discovery, operations, and product delivery.",
  location: "Hosur, Tamil Nadu, India (Open to Global / Remote / Hybrid)",
  shortLocation: "Hosur, India",
  email: "ganeshkhovalan2203@gmail.com",
  phone: "+91 79041 68521",
  phoneRaw: "7904168521",
  phoneHref: "tel:+917904168521",
  linkedinDisplay: "linkedin.com/in/ganeshkhovalan",
  linkedinUrl: "https://www.linkedin.com/in/ganeshkhovalan",
};

export const HERO_PROOF_STATS: ProofStat[] = [
  {
    id: "leadership",
    value: "2.5+ Yrs",
    label: "Startup & Operations Leadership",
    lens: "strategy",
  },
  {
    id: "ais-prep",
    value: "50% Faster",
    label: "EV Validation & AIS Prep",
    lens: "strategy",
  },
  {
    id: "accuracy",
    value: "+35%",
    label: "Fine-Tuned LLM Accuracy",
    lens: "engineering",
  },
];

export const NAV_LINKS = [
  { label: "About", href: "#about" },
  { label: "Ventures", href: "#ventures" },
  { label: "Case Studies", href: "#case-studies" },
  { label: "Engineering", href: "#engineering" },
  { label: "Contact", href: "#contact" },
];

export const DUAL_ENGINE_CAPABILITIES: EngineCapability[] = [
  {
    id: "strategy",
    code: "01 / BUSINESS & STRATEGY",
    title: "Strategy, Operations & Client Delivery",
    subtitle: "DISCOVERY · COMMERCIAL OPS · EXECUTION",
    philosophyLead: "Understand the customer before building.",
    philosophyBody:
      "Clear, research-backed decisions over guesswork—turning messy business requirements into clear proposals, reliable supplier networks, and on-time product launches.",
    pillars: [
      "Market Research & Business Models",
      "Client Discovery & Proposals",
      "Contracts & AI-Assisted Workflows",
      "Partner & Supplier Evaluation",
      "Product Delivery Coordination",
      "Inventory & Process Improvement (Tally)",
    ],
    signalOutput: "FASTER TURNAROUND & RELIABLE DELIVERY",
  },
  {
    id: "engineering",
    code: "02 / AI & EMBEDDED",
    title: "AI, Machine Learning & Hardware Systems",
    subtitle: "SENSORS · EDGE VISION · APPLIED AI",
    philosophyLead: "From hardware sensors to cloud apps.",
    philosophyBody:
      "Building AI systems that actually work in the real world—whether inspecting manufactured parts on a factory line, verifying travel check-in photos, or testing EV motors and batteries.",
    pillars: [
      "AI Visual Quality Inspection",
      "Small Vision Models & Geo-Verification",
      "LLM Fine-Tuning & AI Agents",
      "TinyML & Microcontrollers",
      "EV Battery & Motor Testing SOPs",
      "Python, FastAPI, Docker & SQL",
    ],
    signalOutput: "PRACTICAL AI & HARDWARE-READY SYSTEMS",
  },
];

export const SILICON_TO_BOARDROOM_PIPELINE: PipelineStage[] = [
  {
    id: "silicon",
    step: "STEP 01",
    layer: "HARDWARE & TESTING",
    title: "Sensors, Motors & Test Rigs",
    lens: "engineering",
    description:
      "Hands-on validation with EV batteries, motors, microcontrollers, and factory camera stations.",
    artifacts: ["Testing SOPs", "CAN / Telemetry", "Embedded C"],
  },
  {
    id: "edge-ml",
    step: "STEP 02",
    layer: "EDGE & COMPACT AI",
    title: "Visual Inspection & Small Models",
    lens: "engineering",
    description:
      "Compact vision models that inspect factory parts on-site or verify authentic location photos on mobile.",
    artifacts: ["Edge Vision", "TinyML", "Photo Verification"],
  },
  {
    id: "cloud-ai",
    step: "STEP 03",
    layer: "CLOUD AI & APPS",
    title: "Fine-Tuned LLMs & Backend APIs",
    lens: "engineering",
    description:
      "Reliable automation workflows, fine-tuned language models (+35% accuracy), and mobile/web backends.",
    artifacts: ["Python / FastAPI", "AI Agents", "Payment APIs"],
  },
  {
    id: "boardroom",
    step: "STEP 04",
    layer: "BUSINESS OUTCOME",
    title: "Discovery, Proposals & Delivery",
    lens: "strategy",
    description:
      "Clear scoping, faster turnaround (-25% contract cycle time), and shipping full products in weeks.",
    artifacts: ["Client Discovery", "SLA Proposals", "On-Time Launch"],
  },
];

export const JOURNEY_MILESTONES: JourneyMilestone[] = [
  {
    id: "rootedai",
    role: "Founder, Strategy & Operations",
    organization: "RootedAI",
    period: "2024 – Present",
    location: "Hosur, India",
    lens: "all",
    headline:
      "AI Automation Consultancy, Visual Quality Inspection & Product Delivery",
    summary:
      "Building workflow automation and digital products for business clients—reducing manual work through practical AI, leading the manufacturing visual inspection product, and coordinating client discovery to launch.",
    highlights: [
      "Closed initial client engagements, establishing early commercial traction.",
      "Delivered TAATOM's Android & iOS travel app in two months, coordinating discovery, proposals, agreements, testing, and team execution.",
      "Introduced AI-assisted client-handling and contract workflows, cutting turnaround time by 25%.",
      "Leading development of RootedAI's automated visual quality inspection solution for manufacturing.",
    ],
    lessonOrImpact:
      "Owning both the client room and the technical build keeps products simple, fast, and useful.",
  },
  {
    id: "bishop-rook",
    role: "Co-Founder, Trading & Supply Operations",
    organization: "Bishop & Rook",
    period: "2024",
    location: "Coimbatore, India",
    lens: "strategy",
    headline: "Multi-Commodity Sourcing, Supplier Evaluation & Supply Logistics",
    summary:
      "Co-founded a trading venture handling everyday goods including coconut, milk, pepper, and sunflower oil—focused on reliable local sourcing, supplier coordination, and quality checks.",
    highlights: [
      "Managed sourcing across multiple goods while balancing supplier availability and daily demand.",
      "Evaluated suppliers and logistics partners on cost, delivery reliability, and product quality.",
      "Coordinated purchasing and dispatch decisions to keep stock consistently available.",
    ],
    lessonOrImpact:
      "Real-world supply chains reward clear supplier benchmarks and tight operational discipline.",
  },
  {
    id: "easwara-agro",
    role: "Freelance Operations Consultant",
    organization: "Easwara Agro & Engineering Agencies",
    period: "2024",
    location: "Coimbatore, India",
    lens: "strategy",
    headline: "Inventory Structuring & Standardized Tally Stock Tracking",
    summary:
      "Helped a mechanical and electronic parts retail supplier organize fragmented stock records into a clear, repeatable inventory system.",
    highlights: [
      "Grouped mechanical and electronic components into a logical inventory structure.",
      "Built a Tally-based stock-management format recording item details and live quantities.",
      "Standardized stock tracking so staff could quickly check parts and plan reorders.",
    ],
    lessonOrImpact:
      "Simple, well-structured tools beat complicated software when teams need daily clarity.",
  },
  {
    id: "raiden",
    role: "Founder, Strategy & Partnerships",
    organization: "Raiden Enterprises",
    period: "2023 – 2024",
    location: "Coimbatore, India",
    lens: "strategy",
    headline:
      "Lithium-Ion Battery Recycling Venture & Proof-of-Concept Funding",
    summary:
      "Founded an early-stage venture exploring lithium-ion battery recycling and recovery of valuable battery materials—focused on market validation, recovery pathways, and proof-of-concept funding.",
    highlights: [
      "Researched market demand, recycling pathways, competitor activity, and incubator eligibility.",
      "Built the business model and investor pitch deck shaping the venture's funding case and direction.",
      "Coordinated strategic collaborations and secured proof-of-concept funding.",
    ],
    lessonOrImpact:
      "Taught me how to validate unit economics early and build an evidence-backed funding case.",
  },
  {
    id: "konwert",
    role: "Testing & Validation Engineer",
    organization: "Konwert India Motors",
    period: "2023 – 2024",
    location: "Coimbatore, India",
    lens: "engineering",
    headline: "EV Retrofit Component Validation & AIS Certification Readiness",
    summary:
      "Worked on electric three-wheeler retrofits—standardizing battery and motor testing, analyzing telemetry data, and streamlining regulatory AIS certification readiness.",
    highlights: [
      "Created long-term component testing plans and SOPs to standardize EV validation.",
      "Ran battery and motor tests, logged findings, and turned failure cases into fixes.",
      "Structured AIS certification test plans and documentation, cutting preparation time by 50%.",
    ],
    lessonOrImpact:
      "Built deep discipline around structured testing, hardware telemetry, and safety compliance.",
  },
];

export const CASE_STUDIES: CaseStudy[] = [
  {
    id: "rootedai-inspection",
    code: "CS-01",
    title: "RootedAI — AI Visual Quality Inspection for Manufacturing",
    clientOrVenture: "RootedAI Flagship Product",
    tag: "Product & Edge AI",
    lens: "engineering",
    secondaryLens: "strategy",
    metricBadge: "AUTOMATED LINE CHECKS",
    summary:
      "Product strategy and edge computer vision system that spots surface defects on factory parts automatically—without slowing down the line.",
    imagePlaceholder: "edge-inspection",
    problem:
      "Factory teams often rely on tired manual inspectors to spot scratches, dents, or missing parts—leading to missed defects and no digital record of quality trends.",
    approach: [
      "Visited manufacturing floors in Hosur to study lighting, part speed, and operator workflow.",
      "Designed a compact camera-and-edge station that plugs into existing workflows without complex IT setup.",
      "Built fast visual defect detection paired with a simple pass/fail log for plant supervisors.",
    ],
    outcome:
      "Delivered a practical, line-ready visual inspection product built for consistent defect detection and zero manual intervention.",
    deliverables: [
      "Product Strategy & Station Design",
      "Edge Computer Vision Pipeline",
      "Defect Logging & Analytics",
      "Factory Pilot Playbook",
    ],
    stackOrFrameworks: ["Computer Vision", "Edge AI", "Python", "Industrial Optics"],
  },
  {
    id: "taatom-app-verification",
    code: "CS-02",
    title: "TAATOM — Travel App Launch & Small-Model Photo Verification",
    clientOrVenture: "TAATOM (Android & iOS)",
    tag: "App Delivery & Applied AI",
    lens: "engineering",
    secondaryLens: "strategy",
    metricBadge: "SHIPPED IN 2 MONTHS",
    summary:
      "Delivered TAATOM's Android and iOS app in two months—and built a lightweight verification model that checks whether a traveler's uploaded photo is genuine and actually matches their tagged location before auto-approving.",
    imagePlaceholder: "taatom-verification",
    verificationSteps: [
      {
        step: "01",
        title: "EXIF & GPS Check",
        detail:
          "Reads camera metadata, capture time, and GPS coordinates to catch old gallery uploads or mismatched tags.",
      },
      {
        step: "02",
        title: "Small Vision Scene Match",
        detail:
          "A compact vision model compares visual cues (landmarks, terrain, signage, lighting) against the claimed location.",
      },
      {
        step: "03",
        title: "Tamper Screening & Auto-Accept",
        detail:
          "Flags screenshots or edited photos and instantly auto-approves genuine check-ins with high match confidence.",
      },
    ],
    problem:
      "TAATOM needed to launch its cross-platform mobile app fast while preventing travelers from gaming location check-ins with fake, recycled, or off-location photos—without paying for slow, expensive human moderation on every upload.",
    approach: [
      "Coordinated client discovery, proposals, agreements, QA testing, and engineering execution to ship both Android and iOS apps in 2 months.",
      "Built a lightweight verification pipeline combining EXIF/GPS freshness checks with a small vision model that scores whether the image scene matches the tagged place.",
      "Added authenticity screening to filter out screenshots and tampered uploads, auto-accepting verified check-ins in real time.",
    ],
    outcome:
      "Launched TAATOM's Android & iOS apps on schedule in two months with automated, trustworthy location-photo verification running at low inference cost.",
    deliverables: [
      "Android & iOS App Delivery (2 Months)",
      "Lightweight Photo + Geo Verification Model",
      "Auto-Approval & Moderation Thresholds",
      "Client Agreements & QA Testing",
    ],
    stackOrFrameworks: [
      "Small Vision Models",
      "EXIF & Geo-Verification",
      "Android / iOS Delivery",
      "Product Coordination",
    ],
  },
  {
    id: "ecommerce-llm-pipeline",
    code: "CS-03",
    title: "E-Commerce LLM Automation & Payment Pipeline",
    clientOrVenture: "Production Client Deployment",
    tag: "Applied AI",
    lens: "engineering",
    metricBadge: "+35% DOMAIN ACCURACY",
    summary:
      "Curated custom training data, fine-tuned a language model for 35% higher domain accuracy, and connected a live payment API from idea to production.",
    problem:
      "Generic AI models gave wrong product answers and couldn't reliably guide customers from product questions straight into a real payment checkout.",
    approach: [
      "Collected real customer queries and built a clean training dataset covering catalog rules and edge cases.",
      "Fine-tuned the language model and tested it against the baseline model on real domain tasks.",
      "Connected live payment APIs with strict input checks so orders complete safely.",
    ],
    outcome:
      "Improved domain answer accuracy by 35% and launched an end-to-end automated shopping and payment flow.",
    deliverables: [
      "Custom Training Dataset",
      "Fine-Tuned LLM (+35% Accuracy)",
      "Live Payment API Integration",
    ],
    stackOrFrameworks: ["LLM Fine-Tuning", "Python", "FastAPI", "Payment APIs"],
  },
  {
    id: "konwert-ais-validation",
    code: "CS-04",
    title: "Konwert India Motors — EV Validation & AIS Certification",
    clientOrVenture: "Konwert India Motors",
    tag: "EV Systems & Process",
    lens: "engineering",
    secondaryLens: "strategy",
    metricBadge: "50% FASTER AIS PREP",
    summary:
      "Standardized battery and motor testing SOPs for electric three-wheeler retrofits, cutting AIS certification preparation time in half.",
    problem:
      "Converting conventional autos to electric required repeatable battery/motor testing and strict AIS regulatory documentation—which previously took too long and lacked standard procedures.",
    approach: [
      "Wrote long-term component-testing plans and clear SOPs for validation teams.",
      "Executed battery and motor test runs, logged failure patterns, and mapped corrective engineering fixes.",
      "Organized AIS certification test evidence and documentation into a repeatable workflow.",
    ],
    outcome:
      "Reduced AIS certification preparation time by 50% and standardized electric vehicle production readiness.",
    deliverables: [
      "Battery & Motor Testing SOPs",
      "Failure Analysis & Corrective Logs",
      "AIS Certification Readiness Package",
    ],
    stackOrFrameworks: ["EV Powertrain Testing", "SOP Design", "AIS Compliance", "Telemetry"],
  },
  {
    id: "raiden-battery-venture",
    code: "CS-05",
    title: "Raiden Enterprises — Battery Recycling Venture & Strategy",
    clientOrVenture: "Raiden Enterprises",
    tag: "Venture & Strategy",
    lens: "strategy",
    metricBadge: "POC FUNDING SECURED",
    summary:
      "Built the business model, recycling market research, and investor pitch deck for an early-stage lithium-ion battery recycling venture, securing proof-of-concept funding.",
    problem:
      "Launching a battery recycling venture required proving commercial demand, viable material recovery routes, and incubator/investor readiness from scratch.",
    approach: [
      "Researched market demand, battery material recovery pathways, competitors, and incubator programs.",
      "Crafted the business model and investor pitch deck defining the venture's strategy.",
      "Built strategic partnerships and pitched successfully for proof-of-concept support.",
    ],
    outcome:
      "Secured proof-of-concept funding and established a clear commercial validation roadmap.",
    deliverables: [
      "Market & Recovery Pathway Research",
      "Business Model & Investor Pitch Deck",
      "Proof-of-Concept Funding Case",
    ],
    stackOrFrameworks: ["Market Validation", "Business Modeling", "Investor Strategy", "Partnerships"],
  },
  {
    id: "operations-supply-consulting",
    code: "CS-06",
    title: "Supply Chain & Tally Inventory Restructuring",
    clientOrVenture: "Bishop & Rook · Easwara Agro",
    tag: "Operations Consulting",
    lens: "strategy",
    metricBadge: "CLEAR STOCK & SOURCING",
    summary:
      "Evaluated multi-good suppliers and logistics for Bishop & Rook, and built a standardized Tally inventory system for Easwara Agro & Engineering Agencies.",
    problem:
      "Both trading and retail component businesses struggled with fragmented stock visibility, inconsistent supplier reliability, and slow manual replenishment checks.",
    approach: [
      "Compared suppliers and logistics partners across cost, reliability, and product quality for daily traded goods.",
      "Categorized mechanical and electronic parts into a structured inventory hierarchy.",
      "Created a standardized Tally stock-management format so teams could track live quantities effortlessly.",
    ],
    outcome:
      "Delivered consistent supply availability and clear, repeatable stock tracking for daily purchasing decisions.",
    deliverables: [
      "Supplier & Logistics Evaluation Matrix",
      "Component Inventory Taxonomy",
      "Tally Stock-Management Format",
    ],
    stackOrFrameworks: ["Supplier Evaluation", "Inventory Management", "Tally", "Process Improvement"],
  },
];

export const DOCSMITH_SIMULATION_STEPS: DocSmithStep[] = [
  {
    id: "commit",
    label: "1. Code Changed",
    status: "DIFF DETECTED",
    codeDiff: `// api/inspection.ts\n- export const MAX_TIMEOUT_MS = 30000;\n+ export const MAX_TIMEOUT_MS = 10000;\n+ export const RETRY_LIMIT = 2;`,
    docUpdate: `## Inspection API Limits\n- Request Timeout: \`30s\`  <-- OUTDATED\n- Retries: Not documented`,
    explanation:
      "DocSmith reads the incoming commit diff and flags every changed constant, parameter, or API behavior.",
  },
  {
    id: "search",
    label: "2. Docs Matched",
    status: "DRIFT FOUND",
    codeDiff: `Matched symbol: MAX_TIMEOUT_MS\nSemantic score: 0.94 -> docs/api-limits.md (Line 14)`,
    docUpdate: `Found stale section in docs/api-limits.md:\n"Requests wait up to 30 seconds before timing out."`,
    explanation:
      "Vector search locates the exact documentation paragraph affected by the code change—even across large repos.",
  },
  {
    id: "critique",
    label: "3. Self-Check",
    status: "VERIFIED BY CRITIC",
    codeDiff: `Critic check:\n[PASS] Timeout updated from 30s -> 10s\n[PASS] Added RETRY_LIMIT = 2`,
    docUpdate: `No hallucinated flags. Only facts directly present in the commit diff are approved.`,
    explanation:
      "Before touching any file, a critique step double-checks that every proposed doc edit matches the actual code.",
  },
  {
    id: "patch",
    label: "4. PR Patch Ready",
    status: "PATCH EMITTED",
    codeDiff: `Ready for 1-click PR approval.\n0 manual doc edits needed.`,
    docUpdate: `## Inspection API Limits\n- Request Timeout: \`10s\` (updated)\n- Retry Limit: \`2\` attempts on transient failure`,
    explanation:
      "Outputs a clean, minimal documentation patch ready for review alongside the pull request.",
  },
];

export const CORTEX_EVENTS: CortexEvent[] = [
  {
    id: "ev-1",
    timestamp: "00:14:22",
    positionPct: 18,
    tag: "VISUAL EVENT",
    title: "Surface scratch detected on housing batch #4",
    transcriptSnippet:
      "\"Line 2 camera flagged hairline mark near mounting bore—auto-routed to check bin.\"",
    confidence: "98.4%",
  },
  {
    id: "ev-2",
    timestamp: "00:48:05",
    positionPct: 52,
    tag: "SPOKEN NOTE",
    title: "Supervisor adjusts fixture lighting angle",
    transcriptSnippet:
      "\"Lowered side LED bar by 15 degrees to eliminate glare on brushed aluminum.\"",
    confidence: "96.1%",
  },
  {
    id: "ev-3",
    timestamp: "01:12:40",
    positionPct: 84,
    tag: "QA SIGN-OFF",
    title: "Shift quality calibration verified",
    transcriptSnippet:
      "\"Zero false rejects across 400 test units; batch cleared for dispatch.\"",
    confidence: "99.2%",
  },
];

export const CREDENTIALS: CredentialItem[] = [
  {
    id: "edu-skcet",
    category: "EDUCATION",
    title: "B.E. in Mechatronics Engineering",
    issuer: "Sri Krishna College of Engineering and Technology, Coimbatore",
    meta: "2021–2025 · E-KART INNOVATION AWARD · FOOTBALL 3RD PLACE",
  },
  {
    id: "award-isnee",
    category: "AWARD",
    title: "Innovation Award Winner — E-Kart Competition",
    issuer: "Organized by ISNEE Sports",
    meta: "TEAM LEAD · NATIONAL COMPETITION",
  },
  {
    id: "recog-campuscrew",
    category: "RECOGNITION",
    title: "Speaker, Hackathon Jury & CampusCrew 100K Honor",
    issuer: "500+ Attendee Event · CampusCrew Milestone Honor Certificate",
    meta: "SPEAKER & JURY",
  },
  {
    id: "cert-ai-2025",
    category: "LEARNING",
    title: "Google 5-Day AI Agents Intensive & DeepLearning.AI",
    issuer: "Google (2025) · Building Systems with the ChatGPT API (2025)",
    meta: "VERIFIED TRACKS",
  },
];

export const RESUME_DATA = {
  name: "GANESH KHOVALAN",
  contactLine:
    "Hosur, Tamil Nadu | +91 79041 68521 | ganeshkhovalan2203@gmail.com | linkedin.com/in/ganeshkhovalan",
  education: {
    period: "2021–2025",
    school: "SRI KRISHNA COLLEGE OF ENGINEERING AND TECHNOLOGY",
    location: "Coimbatore, India",
    degree: "B.E. in Mechatronics Engineering",
    bullets: [
      "Led E-Kart team to win an Innovation Award in a competition organized by ISNEE Sports.",
      "Captained the college football team and secured 3rd place in CM Trophy.",
      "Coordinated Roborg Event as a Volunteer, a college technical event.",
    ],
  },
  experience: [
    {
      period: "2024–Present",
      company: "ROOTEDAI",
      location: "Hosur, India",
      description:
        "AI automation consultancy building workflow solutions and digital products for business clients. Focuses on reducing manual work and improving operating efficiency through automation.",
      role: "Founder, Strategy & Operations",
      bullets: [
        "Closed two initial client engagements, establishing early commercial traction.",
        "Delivered TAATOM's Android/iOS app in two months; coordinated client discovery, proposals, agreements, testing, and team execution.",
        "Introduced AI-assisted client-handling and contract workflows, reducing turnaround time by 25%.",
      ],
    },
    {
      period: "2023–2024",
      company: "RAIDEN ENTERPRISES",
      location: "Coimbatore, India",
      description:
        "Early-stage venture exploring lithium-ion battery recycling and recovery of valuable battery materials. Focused on market validation, recovery pathways, and proof-of-concept funding.",
      role: "Founder, Strategy & Partnerships",
      bullets: [
        "Researched market demand, recycling pathways, competitor activity, and incubator/investment-program eligibility.",
        "Built the business model and investor pitch deck, shaping the venture's funding case and strategic direction.",
        "Coordinated strategic collaborations and secured proof-of-concept funding.",
      ],
    },
    {
      period: "2023–2024",
      company: "KONWERT INDIA MOTORS",
      location: "Coimbatore, India",
      description:
        "Electric three-wheeler retrofit company converting conventional vehicles to electric. Supports component validation, manufacturing readiness, and testing processes.",
      role: "Testing & Validation Engineer",
      bullets: [
        "Developed long-term component-testing plans and SOPs to standardize electric-auto validation and production readiness.",
        "Executed battery and motor test runs, documented findings, and translated failures into corrective actions.",
        "Structured AIS certification preparation through test plans and documentation, helping reduce preparation time by 50%.",
      ],
    },
    {
      period: "2024",
      company: "BISHOP & ROOK",
      location: "Coimbatore, India",
      description:
        "Trading venture handling everyday goods such as coconut, milk, pepper, and sunflower oil. Relies on local sourcing, supplier coordination, and product-quality checks.",
      role: "Co-founder, Trading & Supply Operations",
      bullets: [
        "Managed sourcing for multiple goods while balancing supplier availability and day-to-day operating needs.",
        "Compared suppliers and logistics options based on cost, reliability, and product quality.",
        "Coordinated purchasing and supply decisions to support consistent availability of traded goods.",
      ],
    },
    {
      period: "2024",
      company: "EASWARA AGRO & ENGINEERING AGENCIES",
      location: "Coimbatore, India",
      description:
        "Retail shop supplying mechanical and electronic components for repairs, projects, and parts requirements. Inventory spans multiple component types that benefit from organized stock records.",
      role: "Freelance Operations Consultant",
      bullets: [
        "Organized mechanical and electronic parts into a clearer inventory structure.",
        "Created a Tally-based stock-management format to record item details and quantities.",
        "Standardized stock tracking to improve item visibility and support stock checks and replenishment decisions.",
      ],
    },
  ],
  achievements: [
    "Served as a speaker and hackathon jury at an event with 500+ attendees; received the CampusCrew 100K Milestone Honor Certificate.",
  ],
  skills: {
    business:
      "Market research, business models, investor materials, partnerships, client discovery, supplier evaluation, process improvement, inventory management (Tally).",
    technical:
      "Battery and motor validation, testing SOPs, AIS certification preparation, AI workflow automation, edge computer vision, LLM fine-tuning, product delivery coordination.",
    learning:
      "Google 5-Day AI Agents Intensive (2025); Building Systems with the ChatGPT API, DeepLearning.AI (2025).",
  },
};

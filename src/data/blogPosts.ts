export interface BlogPost {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  cover_image?: string;
  coverImage?: string;
  published_at?: string;
  date?: string;
  read_time?: string;
  readTime?: string;
  author: string;
  author_role?: string;
  author_linkedin?: string;
  category: string;
  content: string;
  cta_title?: string;
  cta_description?: string;
  cta_button_text?: string;
  cta_link?: string;
}

export const blogPosts: BlogPost[] = [
  {
    id: "visual-inspection-manual-vs-ai",
    slug: "manual-visual-inspection-vs-ai-camera-inspection-in-manufacturing",
    title: "Manual Visual Inspection vs. AI Camera Inspection in Manufacturing",
    excerpt:
      "Why factories are pairing quality inspectors with camera-based AI screening to spot scratches, dents, and missing parts more consistently across shifts.",
    cover_image: "/og-image.png",
    published_at: "2026-12-01T09:00:00.000Z",
    date: "2026-12-01",
    read_time: "5 min read",
    readTime: "5 min read",
    author: "RootedAI Engineering",
    author_role: "Computer Vision Team",
    category: "Visual Inspection",
    content: `
      <p class="text-lg leading-relaxed mb-6">In many manufacturing plants, finished or semi-finished parts are still checked one by one by human inspectors. While experienced operators know their products deeply, long shifts, repetitive checks, and changing factory lighting make it hard to catch every small defect consistently.</p>
      <h2 class="text-2xl font-bold mt-8 mb-4">Where Manual Checking Struggles</h2>
      <p class="mb-5">Fine scratches on machined steel, small dents on stamped brackets, or a missing screw on an assembly can easily slip past when hundreds or thousands of parts pass a station each shift. Even when defects are caught, paper tally sheets rarely show photos or clear patterns over time.</p>
      <h2 class="text-2xl font-bold mt-8 mb-4">How Cameras and AI Assist Quality Teams</h2>
      <p class="mb-5">An AI visual inspection system does not replace quality managers or experienced inspectors. Instead, a camera takes a clear photo of each part, highlights suspected problem areas on screen, and lets your team verify or override flagged parts quickly.</p>
      <h2 class="text-2xl font-bold mt-8 mb-4">Starting Practically with a Pilot</h2>
      <p class="mb-5">The safest way to evaluate camera inspection is to start with one part family and clearly defined defect types, test real samples under proper lighting, and review results with your quality team before scaling.</p>
    `,
    cta_title: "Have a Visual Inspection Bottleneck?",
    cta_description:
      "Tell us what components you make and what defects your team checks today.",
    cta_button_text: "Discuss Your Inspection Needs",
    cta_link: "/contact",
  },
  {
    id: "suitability-ai-defect-detection",
    slug: "how-to-know-if-your-product-is-suitable-for-ai-defect-detection",
    title: "How to Know If Your Product Is Suitable for AI Defect Detection",
    excerpt:
      "A plain-English checklist of what determines whether a camera and AI model can reliably spot defects on your machined, molded, or assembled parts.",
    cover_image: "/og-image.png",
    published_at: "2026-12-03T09:00:00.000Z",
    date: "2026-12-03",
    read_time: "4 min read",
    readTime: "4 min read",
    author: "RootedAI Engineering",
    author_role: "Computer Vision Team",
    category: "Feasibility Guide",
    content: `
      <p class="text-lg leading-relaxed mb-6">Not every manufacturing defect can be detected using the same camera or AI model. Before building any software, checking feasibility saves time and prevents unrealistic expectations.</p>
      <h2 class="text-2xl font-bold mt-8 mb-4">1. Can the Defect Be Seen Clearly in a Photo?</h2>
      <p class="mb-5">If a defect is clearly visible under proper camera resolution and lighting without physically touching or cutting the part, computer vision is usually a good candidate.</p>
      <h2 class="text-2xl font-bold mt-8 mb-4">2. Lighting and Surface Reflections</h2>
      <p class="mb-5">Shiny CNC-machined steel and dark plastic moldings behave very differently under factory lights. Proper camera angles and controlled LED lighting often matter just as much as the AI model itself.</p>
      <h2 class="text-2xl font-bold mt-8 mb-4">3. Sample Availability and Review Rules</h2>
      <p class="mb-5">Having real examples of both acceptable parts and defective parts lets engineering teams test detection behavior honestly and tune when a part should be marked Pass, Review, or Defect.</p>
    `,
    cta_title: "Check Sample Feasibility",
    cta_description:
      "Share your part type and inspection challenge with our team in Hosur or remotely.",
    cta_button_text: "Request Feasibility Discussion",
    cta_link: "/contact",
  },
  {
    id: "spotting-scratches-dents-missing-parts",
    slug: "using-cameras-and-ai-to-spot-scratches-dents-and-missing-parts",
    title: "Using Cameras and AI to Spot Scratches, Dents, and Missing Parts",
    excerpt:
      "How automotive, CNC machining, plastic moulding, and metal fabrication plants apply task-specific visual checks at the inspection station.",
    cover_image: "/og-image.png",
    published_at: "2026-12-05T09:00:00.000Z",
    date: "2026-12-05",
    read_time: "5 min read",
    readTime: "5 min read",
    author: "RootedAI Engineering",
    author_role: "Computer Vision Team",
    category: "Applications",
    content: `
      <p class="text-lg leading-relaxed mb-6">Manufacturers rarely face just one type of quality issue. Depending on the process, inspection stations typically look for surface damage, missing components, or assembly alignment errors.</p>
      <h2 class="text-2xl font-bold mt-8 mb-4">Surface Scratches, Dents &amp; Cracks</h2>
      <p class="mb-5">On machined metal parts and stamped brackets, directional lighting brings out scratches, edge burrs, and dents so visual inspection software can highlight the exact defect location.</p>
      <h2 class="text-2xl font-bold mt-8 mb-4">Missing Components &amp; Assembly Verification</h2>
      <p class="mb-5">For multi-part assemblies, overhead cameras verify that every required screw, clip, seal, or fastener is present and fitted properly before the unit moves to packing.</p>
      <h2 class="text-2xl font-bold mt-8 mb-4">Turning Checks Into Quality Records</h2>
      <p class="mb-5">Storing flagged images alongside pass/defect logs gives plant and quality managers clear visibility into recurring defect patterns across batches.</p>
    `,
    cta_title: "Explore Rooted Inspect",
    cta_description:
      "See how Rooted Inspect organizes camera capture, defect highlights, and human review.",
    cta_button_text: "Explore Rooted Inspect",
    cta_link: "/rooted-inspect",
  },
  {
    id: "fintech-fraud-detection-risk-scoring",
    slug: "how-to-build-real-time-ai-fraud-detection-and-risk-scoring-in-fintech",
    title: "How to Build Real-Time AI Fraud Detection & Behavioral Risk Scoring in FinTech",
    excerpt:
      "Combining deterministic rules, streaming behavioral ML features, and explainable investigation queues for sub-100ms transaction risk scoring.",
    cover_image: "/og-image.png",
    published_at: "2026-12-10T09:00:00.000Z",
    date: "2026-12-10",
    read_time: "6 min read",
    readTime: "6 min read",
    author: "RootedAI Engineering",
    author_role: "Applied ML Team",
    category: "Software & ML",
    content: `
      <p class="text-lg leading-relaxed mb-6">Financial and digital-asset platforms cannot rely on static threshold rules alone. Modern fraud adapts quickly—requiring low-latency behavioral ML models paired with transparent compliance audit trails.</p>
      <h2 class="text-2xl font-bold mt-8 mb-4">Hybrid Rules + Machine Learning</h2>
      <p class="mb-5">Start with deterministic policy rules for hard blocks (sanctions, velocity caps, impossible travel) and layer calibrated ML risk scores to catch subtle coordinated behavior without blocking legitimate customers.</p>
      <h2 class="text-2xl font-bold mt-8 mb-4">Cold-Start Without Massive Fraud Labels</h2>
      <p class="mb-5">Even before months of labeled chargebacks exist, unsupervised anomaly detection and analyst review queues generate clean training feedback loops.</p>
      <h2 class="text-2xl font-bold mt-8 mb-4">Explainability for Compliance &amp; Ops</h2>
      <p class="mb-5">Every flagged transaction should expose clear reason codes and risk drivers so investigators resolve cases in seconds.</p>
    `,
    cta_title: "Building a FinTech or Risk ML System?",
    cta_description:
      "Review our blueprint for real-time fraud detection, scoring APIs, and verification workflows.",
    cta_button_text: "View Fraud ML Solution",
    cta_link: "/solutions/ai-fraud-detection-risk-scoring",
  },
  {
    id: "ai-chatbots-crm-erp-integration",
    slug: "integrating-autonomous-ai-agents-directly-with-crm-and-erp",
    title: "Integrating Autonomous AI Agents Directly with Your CRM, ERP, and WhatsApp",
    excerpt:
      "Why standalone FAQ chatbots fail—and how tool-calling AI agents sync leads, check inventory, and automate customer operations safely.",
    cover_image: "/og-image.png",
    published_at: "2026-12-12T09:00:00.000Z",
    date: "2026-12-12",
    read_time: "5 min read",
    readTime: "5 min read",
    author: "RootedAI Engineering",
    author_role: "AI Systems Team",
    category: "AI Agents",
    content: `
      <p class="text-lg leading-relaxed mb-6">Businesses rarely want another disconnected chat widget. What saves hours every day is an AI agent connected directly to Zoho, HubSpot, Odoo, SAP, or custom PostgreSQL tables.</p>
      <h2 class="text-2xl font-bold mt-8 mb-4">Read and Write with Strict Validation</h2>
      <p class="mb-5">Instead of guessing stock counts or order statuses from static text, tool-calling agents query verified APIs using Zod-validated schemas and log structured lead records straight into your CRM.</p>
      <h2 class="text-2xl font-bold mt-8 mb-4">Guardrails &amp; Human Escalation</h2>
      <p class="mb-5">Any refund request, custom quote, or low-confidence query escalates immediately to your team with a concise transcript summary.</p>
    `,
    cta_title: "Connect AI Agents to Your CRM or ERP",
    cta_description:
      "Explore our architecture for two-way CRM/ERP AI chatbots and WhatsApp automation.",
    cta_button_text: "View CRM/ERP AI Blueprint",
    cta_link: "/solutions/ai-chatbot-crm-erp-integration",
  },
  {
    id: "ai-native-mvp-architecture-checklist",
    slug: "from-technical-roadmap-to-production-ai-mvp-architecture-checklist",
    title: "From Technical Roadmap to Production AI MVP: Architecture Checklist for Founders",
    excerpt:
      "How to turn a product concept and roadmap into a secure, scalable Next.js, PostgreSQL, and applied-ML MVP without accumulating agency technical debt.",
    cover_image: "/og-image.png",
    published_at: "2026-12-14T09:00:00.000Z",
    date: "2026-12-14",
    read_time: "5 min read",
    readTime: "5 min read",
    author: "RootedAI Engineering",
    author_role: "Full-Stack & AI Team",
    category: "Software & ML",
    content: `
      <p class="text-lg leading-relaxed mb-6">Shipping an MVP for FinTech, real estate, B2B SaaS, or enterprise operations requires getting authentication, database Row-Level Security (RLS), API boundaries, and AI latency right from week one.</p>
      <h2 class="text-2xl font-bold mt-8 mb-4">1. Strict Data Boundaries &amp; RLS</h2>
      <p class="mb-5">Every API endpoint should validate payloads at the boundary and enforce database-level access rules so investor, patient, or customer records stay isolated.</p>
      <h2 class="text-2xl font-bold mt-8 mb-4">2. Lean AI Integration</h2>
      <p class="mb-5">Embed AI where it measurably cuts manual steps—document parsing, risk scoring, lead triage, or semantic search—with deterministic fallbacks.</p>
    `,
    cta_title: "Have a Roadmap Ready to Build?",
    cta_description:
      "Share your project overview with our engineering team to scope architecture and milestones.",
    cta_button_text: "View AI MVP Solution",
    cta_link: "/solutions/custom-ai-native-mvp-development",
  },
  {
    id: "private-enterprise-rag-document-intelligence",
    slug: "private-enterprise-rag-vs-generic-chatbots-document-intelligence",
    title: "Private Enterprise RAG vs. Generic Chatbots for Contracts, SOPs, and Manuals",
    excerpt:
      "How layout-aware document parsing, hybrid search, and source citations make LLM knowledge bases reliable for industrial and compliance teams.",
    cover_image: "/og-image.png",
    published_at: "2026-12-16T09:00:00.000Z",
    date: "2026-12-16",
    read_time: "5 min read",
    readTime: "5 min read",
    author: "RootedAI Engineering",
    author_role: "NLP & RAG Team",
    category: "Software & ML",
    content: `
      <p class="text-lg leading-relaxed mb-6">Standard chatbots fail on technical manuals, procurement quotes, and multi-column PDFs because naive text splitting destroys tables and part specifications.</p>
      <h2 class="text-2xl font-bold mt-8 mb-4">Hybrid Retrieval + Page-Level Citations</h2>
      <p class="mb-5">Pairing dense embeddings with exact keyword/SKU matching ensures engineers and compliance leads get exact answers linked back to the source page.</p>
      <h2 class="text-2xl font-bold mt-8 mb-4">Zero Data Leakage</h2>
      <p class="mb-5">Private deployments keep proprietary drawings, SOPs, and vendor contracts inside your own controlled infrastructure.</p>
    `,
    cta_title: "Automate Document & SOP Search",
    cta_description:
      "See how RootedAI deploys citation-backed RAG and structured PDF extraction.",
    cta_button_text: "View Document AI Blueprint",
    cta_link: "/solutions/enterprise-rag-document-intelligence",
  },
];

export interface ProblemSolution {
  slug: string;
  track: "Software & ML" | "Industrial Vision";
  eyebrow: string;
  title: string;
  metaTitle: string;
  metaDescription: string;
  keywords: string[];
  summary: string;
  problemStatement: string;
  whyGenericFails: string;
  architectureSteps: Array<{
    title: string;
    detail: string;
  }>;
  deliverables: string[];
  industries: string[];
  relatedServiceHref: string;
  relatedServiceLabel: string;
  faqs: Array<{
    question: string;
    answer: string;
  }>;
}

export const PROBLEM_SOLUTIONS: ProblemSolution[] = [
  {
    slug: "ai-fraud-detection-risk-scoring",
    track: "Software & ML",
    eyebrow: "FinTech & Risk ML",
    title: "AI Fraud Detection & Real-Time Transaction Risk Scoring",
    metaTitle: "AI FinTech Fraud Detection & Real-Time Risk Scoring Systems",
    metaDescription:
      "Build custom AI-powered fraud detection, behavioral anomaly scoring, rule engines, and investigation dashboards for FinTech and financial platforms.",
    keywords: [
      "AI fraud detection platform development",
      "real-time transaction risk scoring ML",
      "FinTech behavioral anomaly detection",
      "fraud detection engineering partner India",
    ],
    summary:
      "Real-time transaction risk scoring combining deterministic fraud rules, behavioral machine learning models, and explainable investigation workflows.",
    problemStatement:
      "Growing FinTech, payment, and lending platforms face evolving fraud patterns—account takeovers, synthetic identities, velocity abuse, and coordinated collusion—that static threshold rules miss while generating high false-positive friction for legitimate users.",
    whyGenericFails:
      "Off-the-shelf black-box fraud APIs lack domain-specific feature engineering for your transaction flow, cannot explain risk flags to compliance officers, and offer limited control over latency or custom verification rules.",
    architectureSteps: [
      {
        title: "Streaming Feature & Rule Pipeline",
        detail:
          "Compute real-time velocity, device, geo, and graph features alongside configurable deterministic business rules in milliseconds.",
      },
      {
        title: "Behavioral ML Risk Scoring",
        detail:
          "Train gradient-boosted and anomaly-detection models calibrated to catch subtle suspicious patterns while minimizing false declines.",
      },
      {
        title: "Explainable Investigation & Audit Trail",
        detail:
          "Give compliance and fraud analysts reason codes, case queues, alert thresholds, and optional cryptographic/audit verification logs.",
      },
    ],
    deliverables: [
      "Low-latency risk scoring API & feature pipeline",
      "Hybrid ML + deterministic fraud rule engine",
      "Analyst investigation dashboard with reason codes",
      "Drift monitoring & retraining workflow",
    ],
    industries: ["FinTech & Payments", "NBFCs & Digital Lending", "Crypto & Tokenized Assets", "B2B Marketplaces"],
    relatedServiceHref: "/services/predictive-analytics",
    relatedServiceLabel: "Explore Predictive Analytics",
    faqs: [
      {
        question: "Can you build fraud detection even if we have limited historical fraud labels?",
        answer:
          "Yes. We combine domain-driven deterministic rules and unsupervised anomaly detection for cold-start launch, then transition smoothly into supervised ML as verified analyst decisions accumulate.",
      },
      {
        question: "How fast does real-time transaction scoring run?",
        answer:
          "Scoring APIs are engineered for sub-100ms inference with pre-computed streaming velocity features so checkout or transfer UX is never blocked.",
      },
    ],
  },
  {
    slug: "ai-chatbot-crm-erp-integration",
    track: "Software & ML",
    eyebrow: "Autonomous AI Agents",
    title: "AI Chatbots & Agents Integrated Directly with CRM & ERP",
    metaTitle: "Integrated AI Chatbot for CRM & ERP Automation",
    metaDescription:
      "Custom AI chatbots and autonomous agents connected directly to your CRM, ERP, WhatsApp, and databases to qualify leads, update orders, and automate support.",
    keywords: [
      "AI chatbot CRM ERP integration",
      "custom AI agent development India",
      "WhatsApp AI chatbot connected to ERP",
      "enterprise workflow AI automation",
    ],
    summary:
      "Turn passive chat widgets into action-taking AI agents that read and write live records in your CRM, ERP, ticketing, and inventory systems.",
    problemStatement:
      "Most chatbots only answer static FAQs. Support, sales, and operations teams still manually copy lead details into CRMs, look up order statuses in ERPs, raise tickets, and chase follow-ups across disconnected tools.",
    whyGenericFails:
      "No-code chatbot builders break down on multi-step business logic, hallucinate policy/pricing answers without strict guardrails, and rarely support secure two-way ERP/database tool calls.",
    architectureSteps: [
      {
        title: "Grounded Knowledge & Policy Guardrails",
        detail:
          "Index your product catalog, pricing rules, and SOPs with strict citation and schema validation to prevent hallucinated promises.",
      },
      {
        title: "Two-Way CRM / ERP Tool Execution",
        detail:
          "Connect securely to HubSpot, Zoho, Odoo, SAP, Salesforce, PostgreSQL, or custom REST APIs to create leads, check stock, and log tickets.",
      },
      {
        title: "Human-in-the-Loop Escalation",
        detail:
          "Route high-value deals, sensitive complaints, or low-confidence edge cases straight to your team with full conversation context.",
      },
    ],
    deliverables: [
      "Omnichannel AI agent (Web, WhatsApp, Email)",
      "Secure two-way CRM / ERP / DB API connectors",
      "Admin monitoring, transcript logs & escalation controls",
      "Output guardrails & automated evaluation suite",
    ],
    industries: ["B2B Distribution & Manufacturing", "E-Commerce & Retail", "Real Estate & Services", "SaaS Support"],
    relatedServiceHref: "/services/ai-agents",
    relatedServiceLabel: "Explore AI Agents",
    faqs: [
      {
        question: "Which CRMs and ERPs can the AI agent integrate with?",
        answer:
          "We integrate with Zoho, HubSpot, Salesforce, Odoo, SAP, MS Dynamics, Supabase/PostgreSQL, and custom internal APIs.",
      },
      {
        question: "How do you stop the chatbot from inventing prices or commitments?",
        answer:
          "All pricing, inventory, and status responses are fetched dynamically from verified database/ERP tool calls, reinforced by output validation guardrails.",
      },
    ],
  },
  {
    slug: "custom-ai-native-mvp-development",
    track: "Software & ML",
    eyebrow: "AI-Native Software & MVPs",
    title: "Custom AI-Native MVP & Full-Stack Platform Engineering",
    metaTitle: "Custom AI-Native MVP & Web Platform Development Partner",
    metaDescription:
      "Turn your product overview and technical roadmap into a production-ready AI-native MVP, SaaS platform, or digital investment portal with RootedAI.",
    keywords: [
      "AI-native MVP development company",
      "custom SaaS platform engineering India",
      "technical partner for startup MVP",
      "Next.js Supabase AI application development",
    ],
    summary:
      "Go from product roadmap to a secure, scalable production MVP—combining modern full-stack web engineering with embedded AI intelligence.",
    problemStatement:
      "Founders and product leaders with a validated concept and roadmap struggle to find a single engineering partner who can ship clean full-stack architecture, secure authentication/data boundaries, and real AI capabilities without bloated agency timelines.",
    whyGenericFails:
      "Traditional outsourcing shops bolt AI onto fragile templates, skip strict validation and database security, and leave teams with technical debt that stalls fundraising or enterprise onboarding.",
    architectureSteps: [
      {
        title: "Roadmap & Architecture Scoping",
        detail:
          "Translate your product overview into clear data schemas, API boundaries, security rules, and week-by-week milestone deliverables.",
      },
      {
        title: "Full-Stack & AI Core Build",
        detail:
          "Ship responsive Next.js/React interfaces, PostgreSQL/Supabase backends, role-based access control, and integrated LLM/ML workflows.",
      },
      {
        title: "Hardening, Analytics & Handover",
        detail:
          "Deliver automated validation, audit logs, deployment pipelines, and clean documentation ready for scale.",
      },
    ],
    deliverables: [
      "Production Next.js / TypeScript web application",
      "Relational database schema with strict RLS security",
      "Integrated AI/ML workflows, billing, or investor portals",
      "CI/CD deployment & complete source handover",
    ],
    industries: ["FinTech & Real-Estate Platforms", "B2B SaaS", "EdTech & Assessment Platforms", "Healthcare Operations"],
    relatedServiceHref: "/services/web-solutions",
    relatedServiceLabel: "Explore Custom Software",
    faqs: [
      {
        question: "Can you work from our existing technical roadmap or PRD?",
        answer:
          "Yes. Share your project overview or roadmap and we map out the MVP architecture, milestone schedule, and tech stack before writing code.",
      },
      {
        question: "Do we retain full ownership of the codebase and IP?",
        answer:
          "100%. Every repository, database migration, and trained model artifact belongs entirely to your organization.",
      },
    ],
  },
  {
    slug: "enterprise-rag-document-intelligence",
    track: "Software & ML",
    eyebrow: "NLP & Knowledge AI",
    title: "Enterprise Document Intelligence, Contract NLP & Private RAG",
    metaTitle: "Enterprise Document Intelligence, Contract NLP & Private RAG Systems",
    metaDescription:
      "Extract structured data from contracts, invoices, SOPs, and engineering manuals with citation-backed private RAG and NLP pipelines.",
    keywords: [
      "private RAG knowledge base development",
      "document intelligence AI extraction",
      "contract analysis NLP pipeline",
      "enterprise LLM document search India",
    ],
    summary:
      "Turn unstructured PDFs, contracts, SOPs, purchase orders, and technical manuals into structured database records and citation-backed Q&A.",
    problemStatement:
      "Operations, legal, procurement, and engineering teams waste hours hunting through hundreds of PDFs, vendor quotes, compliance SOPs, and email threads—or manually keying line items into ERPs.",
    whyGenericFails:
      "Uploading sensitive files to public consumer chat tools creates data leakage risks, while naive vector search drops table structures, specs, and source citations.",
    architectureSteps: [
      {
        title: "Layout-Aware Parsing & Chunking",
        detail:
          "Extract tables, clauses, part numbers, and metadata accurately from scanned PDFs, invoices, and multi-column technical docs.",
      },
      {
        title: "Hybrid Semantic + Keyword Retrieval",
        detail:
          "Combine vector embeddings with exact SKU/clause matching and role-based document permissions.",
      },
      {
        title: "Structured Extraction & Cited Answers",
        detail:
          "Output strict JSON directly into your ERP/database or deliver Q&A responses with page-level source citations.",
      },
    ],
    deliverables: [
      "Automated PDF/document ingestion & OCR pipeline",
      "Permission-aware hybrid RAG search & Q&A interface",
      "Structured JSON extraction into ERP / CRM",
      "Accuracy evaluation benchmark on your real documents",
    ],
    industries: ["Manufacturing & Procurement", "Legal & Compliance", "Healthcare & Clinical Ops", "Logistics & Trade"],
    relatedServiceHref: "/services/nlp-systems",
    relatedServiceLabel: "Explore NLP Systems",
    faqs: [
      {
        question: "Can this run privately without training public AI models on our data?",
        answer:
          "Yes. We deploy with zero-retention enterprise endpoints or self-hosted open-weight models inside your private cloud or on-premise servers.",
      },
    ],
  },
  {
    slug: "predictive-maintenance-demand-forecasting",
    track: "Software & ML",
    eyebrow: "Predictive Analytics",
    title: "Predictive Maintenance, Quality & Demand Forecasting ML",
    metaTitle: "Predictive Maintenance & Demand Forecasting ML Pipelines",
    metaDescription:
      "Forecast machine failures, batch quality rejections, and inventory demand weeks ahead using custom machine learning pipelines built on your operational data.",
    keywords: [
      "predictive maintenance machine learning India",
      "manufacturing demand forecasting ML",
      "quality yield prediction AI",
      "time-series forecasting software engineering",
    ],
    summary:
      "Use your historical machine logs, ERP orders, and inspection records to forecast equipment failures, yield drops, and demand spikes before they hurt margins.",
    problemStatement:
      "Unplanned machine downtime, surprise scrap batches, and inventory stockouts happen because warning signals sit buried across disconnected SCADA logs, maintenance sheets, and ERP history.",
    whyGenericFails:
      "Static BI dashboards only show what already went wrong yesterday—they do not alert maintenance or planning teams before the threshold breaks.",
    architectureSteps: [
      {
        title: "Data Audit & Signal Discovery",
        detail:
          "Clean and align historical sensor, downtime, batch-reject, or sales time-series logs to test genuine predictability.",
      },
      {
        title: "Custom Forecasting & Anomaly Models",
        detail:
          "Train interpretable gradient-boosted and time-series models tuned to your exact lead times and operational constraints.",
      },
      {
        title: "Actionable Alerts & Planning Dashboards",
        detail:
          "Trigger automated Slack/email/ERP alerts and confidence intervals so planners and maintenance leads can act early.",
      },
    ],
    deliverables: [
      "Data feasibility & signal-validation report",
      "Production forecasting / anomaly detection ML pipeline",
      "Operational alerts & KPI dashboard",
      "Automated drift tracking & scheduled retraining",
    ],
    industries: ["Manufacturing & CNC Plants", "Supply Chain & Warehousing", "Energy & Utilities", "B2B Distribution"],
    relatedServiceHref: "/services/predictive-analytics",
    relatedServiceLabel: "Explore Predictive Analytics",
    faqs: [
      {
        question: "How much historical data do we need to start?",
        answer:
          "Typically 6–12 months of operational logs or order history is enough for an initial feasibility check. We verify predictive signal on your data before committing to full rollout.",
      },
    ],
  },
  {
    slug: "custom-ml-model-development-deployment",
    track: "Software & ML",
    eyebrow: "Custom ML & MLOps",
    title: "Custom Machine Learning Model Development & Edge / Cloud MLOps",
    metaTitle: "Custom Machine Learning Model Development & Deployment (MLaaS)",
    metaDescription:
      "End-to-end custom ML model training, dataset curation, evaluation, optimization, and production cloud or edge deployment with drift monitoring.",
    keywords: [
      "custom machine learning model development",
      "MLOps deployment partner India",
      "fine-tune ML model for production",
      "edge AI model optimization",
    ],
    summary:
      "From dataset labeling and model architecture selection to quantized edge inference or auto-scaling cloud APIs with drift monitoring.",
    problemStatement:
      "Teams often have domain data and a clear ML goal—classification, scoring, forecasting, vision, or NLP—but prototype notebooks fail in production due to latency, data drift, or edge hardware limits.",
    whyGenericFails:
      "Research-grade notebooks rarely survive real-world noisy inputs, schema shifts, or strict CPU/GPU memory budgets.",
    architectureSteps: [
      {
        title: "Dataset Strategy & Labeling Specs",
        detail:
          "Structure clean train/validation/test splits that mirror real production edge cases and prevent data leakage.",
      },
      {
        title: "Baseline-First Model Engineering",
        detail:
          "Benchmark lean, fast baselines before scaling complexity, optimizing strictly for production precision, recall, and latency.",
      },
      {
        title: "Deployment, Monitoring & Retraining",
        detail:
          "Package into ONNX/TensorRT edge runtimes or containerized cloud APIs with automated telemetry and retraining loops.",
      },
    ],
    deliverables: [
      "Curated dataset & reproducible training pipeline",
      "Benchmarked model artifacts (ONNX / PyTorch / API)",
      "Production inference service & monitoring dashboard",
      "Human-in-the-loop feedback & retraining workflow",
    ],
    industries: ["Healthcare & Diagnostics", "Robotics & Automation", "EdTech & Assessments", "Industrial & FinTech"],
    relatedServiceHref: "/services/mlaas",
    relatedServiceLabel: "Explore Custom ML (MLaaS)",
    faqs: [
      {
        question: "Can you optimize models to run locally without cloud GPU costs?",
        answer:
          "Yes. We routinely distill, prune, and quantize models to ONNX or TensorRT so they run reliably on on-premise industrial PCs or modest cloud CPUs.",
      },
    ],
  },
  {
    slug: "gear-grinding-defect-inspection",
    track: "Industrial Vision",
    eyebrow: "Precision Gear Vision QC",
    title: "Automated AI Visual Inspection for Gear Grinding Defects",
    metaTitle: "AI Visual Inspection for Gear Grinding Defects, Burns & Cracks",
    metaDescription:
      "Replace manual gear inspection with Rooted Inspect: controlled multi-angle optics and AI defect detection for grinding burns, micro-cracks, chatter, and surface blemishes.",
    keywords: [
      "gear grinding defect detection AI",
      "automated gear visual inspection system",
      "grinding burn surface crack computer vision",
      "Rooted Inspect precision gears",
    ],
    summary:
      "Detect subtle grinding defects, chatter marks, burns, nicks, and surface cracks on reflective machined gears consistently across shifts.",
    problemStatement:
      "Precision gears have reflective machined surfaces where fine grinding burns, micro-cracks, and tooth-edge nicks are hard to spot reliably under manual visual inspection across long shifts.",
    whyGenericFails:
      "Standard overhead factory cameras get blinded by metallic glare and miss low-contrast surface anomalies without calibrated multi-angle illumination.",
    architectureSteps: [
      {
        title: "Glare-Controlled Optical Capture",
        detail:
          "Use tuned dome/angled dark-field lighting and high-resolution industrial cameras to make micro-defects stand out on machined steel.",
      },
      {
        title: "Gear-Specific Defect Models",
        detail:
          "Train custom computer vision segmentation and anomaly models on your good and defective gear samples.",
      },
      {
        title: "Operator Review & Traceability",
        detail:
          "Highlight suspected defects directly on screen in Rooted Inspect for rapid operator verification and batch quality logs.",
      },
    ],
    deliverables: [
      "Optical lighting & camera feasibility report on sample gears",
      "Custom defect detection model tuned to your tolerances",
      "Rooted Inspect operator station software",
      "Full image & defect audit history per batch",
    ],
    industries: ["Gear & Transmission Plants", "Windpower Drivetrains", "Automotive Powertrain", "Precision Machining"],
    relatedServiceHref: "/rooted-inspect",
    relatedServiceLabel: "Explore Rooted Inspect",
    faqs: [
      {
        question: "How do we start without disrupting our grinding line?",
        answer:
          "Send us sample good and defective gear images—or ship a small batch of sample gears—for a non-disruptive AI Inspection Feasibility Assessment first.",
      },
    ],
  },
  {
    slug: "cnc-surface-scratch-dent-inspection",
    track: "Industrial Vision",
    eyebrow: "Machined Metal Vision QC",
    title: "CNC Machined Component Scratch, Dent & Burr Inspection",
    metaTitle: "AI Camera Inspection for CNC Machined Scratches, Dents & Burrs",
    metaDescription:
      "Automated camera quality inspection for CNC turned and milled aluminum, steel, and brass components—spotting scratches, dents, burrs, and missing threads.",
    keywords: [
      "CNC surface defect detection AI",
      "machined metal scratch inspection camera",
      "automated visual inspection CNC parts",
      "EV aluminum housing defect inspection",
    ],
    summary:
      "Consistent camera-based screening for CNC aluminum and steel parts—catching surface scratches, tool marks, dents, burrs, and missing features.",
    problemStatement:
      "High-volume CNC machine shops lose margins to customer rejections when fine tool-mark scratches, handling dents, or un-chamfered burrs escape quick manual checks.",
    whyGenericFails:
      "Fixed pixel-threshold vision rules trigger constant false rejects whenever coolant residue or ambient lighting varies slightly.",
    architectureSteps: [
      {
        title: "Repeatable Fixture & Lighting",
        detail:
          "Stabilize part presentation and illumination so surface texture and edge burrs remain consistent frame-to-frame.",
      },
      {
        title: "AI Surface & Feature Verification",
        detail:
          "Detect cosmetic scratches/dents alongside missing holes, threads, or chamfers in one pass.",
      },
      {
        title: "Pass/Fail Station & PLC Signals",
        detail:
          "Display clear bounding-box annotations to operators and optionally trigger PLC diverter gates.",
      },
    ],
    deliverables: [
      "Feasibility benchmark on your CNC part samples",
      "Calibrated vision station architecture & BOM",
      "Rooted Inspect UI with operator override logging",
      "Shift-wise defect pareto analytics",
    ],
    industries: ["CNC Machine Shops", "EV Aluminum Housings", "Automotive Brackets & Shafts", "Aerospace & Defense"],
    relatedServiceHref: "/demonstrations",
    relatedServiceLabel: "View Live Demonstrations",
    faqs: [
      {
        question: "Does it handle slight oil or coolant sheen on parts?",
        answer:
          "Yes—models trained on realistic shop-floor samples paired with polarized/diffused optics distinguish harmless surface sheen from real scratches or dents.",
      },
    ],
  },
  {
    slug: "molded-gasket-plastic-defect-detection",
    track: "Industrial Vision",
    eyebrow: "Moulded Parts Vision QC",
    title: "Molded Rubber Gasket & Plastic Flash / Tear Inspection",
    metaTitle: "Backlit AI Inspection for Molded Rubber Gaskets & Plastic Parts",
    metaDescription:
      "Automated backlit optical inspection for molded rubber gaskets, O-rings, and injection-molded plastics—detecting flash, short-shots, tears, and profile deviations.",
    keywords: [
      "rubber gasket flash detection AI",
      "plastic injection molding visual inspection",
      "backlit O-ring defect inspection camera",
      "short shot flash computer vision",
    ],
    summary:
      "High-contrast backlit camera inspection to catch edge flash, short-shots, pinholes, tears, and dimensional distortion on molded rubber and plastic parts.",
    problemStatement:
      "Inspecting hundreds of flexible black rubber gaskets or small molded plastic parts manually causes severe eye strain, letting thin flash or edge tears reach assembly lines.",
    whyGenericFails:
      "Flexible parts shift slightly in orientation, breaking brittle template-matching tools.",
    architectureSteps: [
      {
        title: "High-Contrast Backlighting",
        detail:
          "Silhouette every inner and outer profile crisply against calibrated telecentric or collimated backlights.",
      },
      {
        title: "Rotation-Invariant AI Inspection",
        detail:
          "Spot flash, burrs, nicks, and short-shots regardless of part rotation on the inspection tray or belt.",
      },
      {
        title: "Automated Lot Reporting",
        detail:
          "Log defect counts per mold cavity so tooling wear is caught immediately.",
      },
    ],
    deliverables: [
      "Backlit optical test report on your molded parts",
      "Rotation-invariant defect segmentation model",
      "Rooted Inspect review & cavity-tracking log",
      "Deployment guide for conveyor or rotary glass table",
    ],
    industries: ["Rubber Seals & Gaskets", "Plastic Injection Moulding", "Medical Disposables", "Consumer Packaging"],
    relatedServiceHref: "/ai-quality-inspection",
    relatedServiceLabel: "Explore Visual Inspection",
    faqs: [
      {
        question: "Can it detect defects on dark black rubber parts?",
        answer:
          "Yes. Backlit illumination creates sharp silhouette contrast for edge flash and tears, while low-angle top lighting highlights surface voids.",
      },
    ],
  },
  {
    slug: "vision-guided-paint-coating-automation",
    track: "Industrial Vision",
    eyebrow: "Machine Perception",
    title: "Machine Perception & Vision Guidance for Paint / Coating Automation",
    metaTitle: "Computer Vision & Machine Perception for Automated Paint & Coating",
    metaDescription:
      "Custom machine perception systems for automated wall/surface painting and industrial coating—detecting boundaries, masking zones, surface coverage, and PLC/robot guidance.",
    keywords: [
      "paint machine automation computer vision",
      "machine perception spray guidance AI",
      "automated coating coverage inspection",
      "vision guided robotics India",
    ],
    summary:
      "Combine depth/RGB machine perception with motion controllers to detect surface boundaries, avoid no-spray openings, and verify coating uniformity.",
    problemStatement:
      "Automating painting or coating in construction, real estate, and manufacturing fails when surfaces vary in width, contain windows/openings, or need real-time coverage verification.",
    whyGenericFails:
      "Blind pre-programmed spray paths over-spray openings and miss uneven surface textures without live optical feedback.",
    architectureSteps: [
      {
        title: "Surface & Boundary Perception",
        detail:
          "Segment target paintable regions, edges, and exclusion zones (windows, fixtures, edges) in real time.",
      },
      {
        title: "Motion & Nozzle Controller Integration",
        detail:
          "Translate 2D/3D spatial masks into clean coordinates and spray triggers for your gantry, rail, or robotic arm.",
      },
      {
        title: "Post-Coat Uniformity Inspection",
        detail:
          "Flag missed patches, drips, or uneven coverage immediately after each pass.",
      },
    ],
    deliverables: [
      "Hardware & camera/depth-sensor selection spec",
      "Real-time surface segmentation & boundary model",
      "ROS / PLC / motion-controller API bridge",
      "Field-tested prototype validation",
    ],
    industries: ["Construction & Real Estate Automation", "Industrial Coating Lines", "Robotics OEMs", "SPM Builders"],
    relatedServiceHref: "/computer-vision-development",
    relatedServiceLabel: "Explore Custom Vision",
    faqs: [
      {
        question: "Can this integrate with our existing gantry or robotic arm?",
        answer:
          "Yes. We output clean spatial coordinates and trigger signals over standard industrial protocols (Modbus, TCP/IP, ROS, or REST) tailored to your controller.",
      },
    ],
  },
];

export function getSolutionBySlug(slug: string): ProblemSolution | undefined {
  return PROBLEM_SOLUTIONS.find(
    (s) => s.slug.toLowerCase() === slug.toLowerCase()
  );
}

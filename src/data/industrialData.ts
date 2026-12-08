export interface ProblemCard {
  id: string;
  code: string;
  title: string;
  challenge: string;
  howCvHelps: string;
}

export interface WorkflowStep {
  step: string;
  title: string;
  summary: string;
  cvRole: string;
}

export interface ServiceDivision {
  id: string;
  code: string;
  title: string;
  href: string;
  shortDesc: string;
  detailedDesc: string;
  capabilities: string[];
  note?: string;
}

export interface IndustryProfile {
  id: string;
  name: string;
  shortName: string;
  summary: string;
  components: string[];
  inspectionExamples: string[];
  currentChallenges: string;
  aiApplication: string;
  exampleWorkflow: string;
  deploymentRequirements: string[];
}

export interface DemonstrationItem {
  id: string;
  title: string;
  category: string;
  status: "Working Demonstration" | "Experimental Prototype" | "Configurable Solution";
  summary: string;
  whatItInspects: string;
  defectTags: string[];
  limitationsNote: string;
  mode: "scratch" | "metal" | "plastic" | "assembly";
}

export const INSPECTION_PROBLEMS: ProblemCard[] = [
  {
    id: "manual",
    code: "01",
    title: "Manual Inspection",
    challenge:
      "Human inspectors spend considerable time checking high-volume parts individually on the shop floor.",
    howCvHelps:
      "Computer vision performs rapid initial screening at the inspection station, assisting operators by flagging suspect parts for review rather than replacing human judgment.",
  },
  {
    id: "inconsistent",
    code: "02",
    title: "Inconsistent Inspection",
    challenge:
      "Visual inspection outcomes naturally vary across shifts, fatigue levels, lighting shifts, and operator experience.",
    howCvHelps:
      "Calibrated camera setups and trained vision models apply consistent visual criteria to every captured frame under controlled illumination.",
  },
  {
    id: "unnoticed",
    code: "03",
    title: "Defects Going Unnoticed",
    challenge:
      "Fine surface scratches, missing features, or subtle assembly anomalies can escape quick manual checks and move downstream.",
    howCvHelps:
      "High-resolution optical capture combined with task-specific defect models highlights suspected anomalies directly on screen for timely verification.",
  },
  {
    id: "visibility",
    code: "04",
    title: "Limited Quality Visibility",
    challenge:
      "Paper logs and ad-hoc rejection bins make it difficult to analyze recurring defect patterns across batches or lines.",
    howCvHelps:
      "Rooted Inspect logs inspection images, defect classifications, and operator overrides into structured reports that support root-cause quality reviews.",
  },
];

export const ROOTED_INSPECT_WORKFLOW: WorkflowStep[] = [
  {
    step: "STEP 01",
    title: "Image Capture",
    summary: "A camera captures product images at the inspection station.",
    cvRole:
      "Controlled lighting, trigger synchronization, and fixed optics ensure repeatable image framing for each component.",
  },
  {
    step: "STEP 02",
    title: "AI Analysis",
    summary: "A computer vision model processes the images.",
    cvRole:
      "Preprocessing normalizes orientation and exposure before custom-trained classification, detection, or anomaly models evaluate the part.",
  },
  {
    step: "STEP 03",
    title: "Defect Identification",
    summary:
      "The system identifies suspected defects and displays relevant visual annotations.",
    cvRole:
      "Bounding boxes, segmentation masks, or region highlights pinpoint where the visual anomaly was observed.",
  },
  {
    step: "STEP 04",
    title: "Inspection Review",
    summary:
      "The inspector can verify or override the AI result where required.",
    cvRole:
      "Human-in-the-loop review keeps quality teams in control while capturing operator overrides to refine future model iterations.",
  },
  {
    step: "STEP 05",
    title: "Quality Reporting",
    summary:
      "Inspection results are stored and presented through a dashboard or reporting interface.",
    cvRole:
      "Structured inspection records track pass/flag history, defect categories, and batch trends for quality engineering decisions.",
  },
];

export const ROOTED_INSPECT_CAPABILITIES = [
  "Surface defect detection",
  "Scratch and dent identification",
  "Crack detection",
  "Missing component detection",
  "Assembly verification",
  "Product appearance inspection",
  "Component classification",
  "Visual anomaly detection",
  "Inspection result classification",
  "Quality inspection reporting",
  "Historical inspection data analysis",
];

export const ROOTED_INSPECT_BENEFITS = [
  "More consistent visual inspection across shifts",
  "Reduced repetitive manual screening effort",
  "Faster identification of defined visual defects",
  "Better inspection documentation and image traceability",
  "Improved visibility into recurring quality issues",
  "Data-supported quality engineering decisions",
  "Potential reduction in costly rework and downstream rejections",
];

export const SUITABILITY_FACTORS = [
  {
    title: "Visibility of the Defect",
    detail:
      "The defect must be optically observable at the inspection angle and camera resolution required for your part geometry.",
  },
  {
    title: "Product Consistency",
    detail:
      "Part finish, tolerances, and presentation orientation determine whether standard classification or anomaly models are appropriate.",
  },
  {
    title: "Image Quality & Optics",
    detail:
      "Camera resolution, lens focal length, working distance, and motion blur directly affect what features can be reliably distinguished.",
  },
  {
    title: "Lighting Conditions",
    detail:
      "Reflective metals, dark plastics, and textured castings require controlled illumination to isolate surface defects from ambient glare.",
  },
  {
    title: "Availability of Defect Examples",
    detail:
      "Representative sample images of acceptable parts and known defect types help establish realistic feasibility benchmarks.",
  },
  {
    title: "Inspection Speed Requirements",
    detail:
      "Cycle time per component determines compute hardware sizing, camera frame rate, and edge vs. workstation deployment.",
  },
  {
    title: "Required Accuracy & Acceptable Error Rates",
    detail:
      "False-reject tolerance and missed-defect thresholds define confidence tuning and human-review escalation rules.",
  },
];

export const CORE_SERVICES: ServiceDivision[] = [
  {
    id: "ai-quality-inspection",
    code: "SERVICE 01",
    title: "AI-Powered Quality Inspection",
    href: "/ai-quality-inspection",
    shortDesc:
      "Flagship visual inspection systems, custom defect detection, inspection dashboards, and camera workflow integration built for factory quality-control teams.",
    detailedDesc:
      "Our primary focus is helping manufacturers modernize visual quality control. We design practical inspection workflows combining optics, trained defect models, operator review interfaces, and structured quality reporting.",
    capabilities: [
      "Automated visual inspection",
      "Custom defect detection models",
      "Component classification",
      "Image-based anomaly detection",
      "Product appearance inspection",
      "Inspection dashboard development",
      "Quality reporting systems",
      "Camera and inspection workflow integration",
    ],
  },
  {
    id: "computer-vision-ml",
    code: "SERVICE 02",
    title: "Custom Computer Vision & Machine Learning",
    href: "/computer-vision-development",
    shortDesc:
      "Targeted vision and ML model engineering — from dataset annotation and fine-tuning to evaluation and optimization tailored to your part data.",
    detailedDesc:
      "The appropriate AI technique depends on the specific inspection problem, part variability, and available sample data. Not every problem requires building a new model from scratch — we select the leanest, most reliable modeling strategy.",
    capabilities: [
      "Custom computer vision model development",
      "Image classification & object detection",
      "Image segmentation & anomaly detection",
      "Custom machine learning models",
      "Model training and fine-tuning",
      "Dataset preparation and annotation",
      "Model evaluation and optimization",
      "Industrial image-processing systems",
    ],
  },
  {
    id: "ai-integration-deployment",
    code: "SERVICE 03",
    title: "AI Integration & Deployment",
    href: "/ai-integration-deployment",
    shortDesc:
      "Industrial software engineering that connects vision models with cameras, dashboards, APIs, edge hardware, and ongoing monitoring.",
    detailedDesc:
      "A machine learning model only creates value when it runs reliably inside your production workflow. We engineer the supporting applications, camera interfaces, edge or on-premise deployments, and post-deployment monitoring.",
    capabilities: [
      "AI-powered inspection applications",
      "Industrial quality dashboards",
      "Model integration with existing software",
      "Camera and imaging-system integration",
      "API development & production data integration",
      "Suitable edge-device deployment",
      "Cloud or on-premise deployment",
      "AI model monitoring, maintenance & improvement",
    ],
  },
];

export const INDUSTRIES_DATA: IndustryProfile[] = [
  {
    id: "automotive",
    name: "Automotive Components",
    shortName: "Automotive",
    summary:
      "Visual inspection of machined components, castings, fasteners, and sub-assemblies across Tier-1 and Tier-2 suppliers.",
    components: [
      "CNC-machined shafts, gears, and housings",
      "Die-cast aluminum & iron castings",
      "Fasteners, threads, and stamped brackets",
      "Rubber seals and sub-assembly modules",
    ],
    inspectionExamples: [
      "Surface porosity, burrs, and machining marks on castings",
      "Missing chamfers, damaged threads, or incorrect part orientation",
      "Fastener presence and sub-assembly completeness verification",
    ],
    currentChallenges:
      "High production volumes and shiny or oil-coated metallic surfaces make manual visual inspection fatiguing and inconsistent across shifts.",
    aiApplication:
      "Dedicated station vision models trained on specific part families with controlled lighting to flag surface flaws and missing assembly features for operator confirmation.",
    exampleWorkflow:
      "Part placed on fixture -> Multi-angle camera capture -> Defect segmentation & feature check -> Operator review UI -> Batch quality log.",
    deploymentRequirements: [
      "Glare-controlled dome or bar illumination for metallic surfaces",
      "Consistent part fixture or indexed conveyor positioning",
      "Feasibility validation on representative good and defective samples",
    ],
  },
  {
    id: "metal",
    name: "Metal & Fabrication",
    shortName: "Metal & Fabrication",
    summary:
      "Inspection of surface scratches, cracks, dents, weld appearance, and finish uniformity on fabricated and machined parts.",
    components: [
      "Sheet metal panels and enclosures",
      "Precision milled and turned steel components",
      "Welded brackets and structural joints",
      "Coated and anodized metal parts",
    ],
    inspectionExamples: [
      "Surface scratch, dent, and gouge detection",
      "Visible crack and edge-burr identification",
      "External weld bead appearance consistency checks",
    ],
    currentChallenges:
      "Directional brushing, specular reflections, and varying part sizes can mask fine scratches or surface cracks under standard factory lighting.",
    aiApplication:
      "High-contrast directional lighting paired with custom surface-defect detection and anomaly models calibrated to the material finish.",
    exampleWorkflow:
      "Sheet/part passes under line or area-scan camera -> Surface normalization -> Scratch/dent bounding boxes -> Inspector verification -> Rejection summary.",
    deploymentRequirements: [
      "Directional or dark-field illumination matched to surface finish",
      "Clear definition of acceptable cosmetic marks vs. functional defects",
      "On-premise workstation or industrial edge inference unit",
    ],
  },
  {
    id: "plastic",
    name: "Plastic Manufacturing",
    shortName: "Plastic Manufacturing",
    summary:
      "Inspection of molding defects, surface irregularities, missing features, flash, and product appearance on polymer parts.",
    components: [
      "Injection-molded caps, housings, and enclosures",
      "Automotive interior trim and clips",
      "Industrial connectors and technical polymers",
      "Extruded or thermoformed industrial components",
    ],
    inspectionExamples: [
      "Short shots, sink marks, and excess flash detection",
      "Missing clips, holes, or molded features",
      "Color or surface contamination anomalies on visible faces",
    ],
    currentChallenges:
      "Dark or translucent polymers often show low visual contrast for molding defects, and multi-cavity molds require tracking cavity-specific defect patterns.",
    aiApplication:
      "Custom object detection and segmentation tuned to molding defects, optionally paired with cavity/batch tagging for rapid mold maintenance alerts.",
    exampleWorkflow:
      "Ejected/indexed part capture -> Multi-region inspection -> Flash/short-shot classification -> Operator confirmation -> Cavity defect trend log.",
    deploymentRequirements: [
      "Backlighting or diffused illumination tailored to polymer opacity",
      "Clean sample set covering normal mold variation across cavities",
      "Integration with operator review station near molding press or packing line",
    ],
  },
  {
    id: "electronics",
    name: "Electronics & Electrical",
    shortName: "Electronics",
    summary:
      "Inspection of missing components, assembly anomalies, solder appearance, and component placement where supported by the imaging setup.",
    components: [
      "Populated PCB assemblies (PCBA)",
      "Switchgear, relays, and terminal blocks",
      "Wiring harnesses and connector headers",
      "Industrial sensor and control housings",
    ],
    inspectionExamples: [
      "Missing, skewed, or incorrect component presence checks",
      "Visible solder joint appearance and polarity orientation checks",
      "Connector pin alignment and housing assembly verification",
    ],
    currentChallenges:
      "Dense layouts, small component footprints, and reflective solder surfaces require high optical magnification and strict alignment.",
    aiApplication:
      "Reference-based comparison and component-level classification models engineered specifically for the target board or electrical assembly geometry.",
    exampleWorkflow:
      "Board/assembly positioned in fixture -> High-res overhead capture -> Component presence & placement check -> Flagged region zoom for operator -> Inspection record.",
    deploymentRequirements: [
      "High-resolution camera and telecentric or macro lens configuration",
      "ESD-safe inspection station enclosure and uniform diffused lighting",
      "Note: Separate models are configured per product family/board layout",
    ],
  },
];

export const APPROACH_STEPS = [
  {
    step: "01",
    title: "Understand the Inspection Problem",
    desc: "We study your component, defect definitions, current QC bottlenecks, line speed, and acceptance criteria.",
    deliverable: "Inspection Scope & Defect Definition Brief",
  },
  {
    step: "02",
    title: "Evaluate Product Images and Data",
    desc: "We inspect sample images (or capture test frames) to verify defect visibility, lighting needs, and technical feasibility.",
    deliverable: "Feasibility Assessment & Imaging Recommendations",
  },
  {
    step: "03",
    title: "Develop the Appropriate AI Model",
    desc: "We curate and annotate datasets, select the right vision architecture, and train/tune models for your defined defects.",
    deliverable: "Trained Prototype Model & Evaluation Metrics",
  },
  {
    step: "04",
    title: "Validate Through a Pilot",
    desc: "We test the inspection workflow under agreed evaluation conditions with your quality team reviewing real outputs.",
    deliverable: "Pilot Validation Report & Performance Baseline",
  },
  {
    step: "05",
    title: "Integrate and Improve",
    desc: "Once validated, we integrate with your station hardware, operator UI, and reporting tools, then monitor and refine with new data.",
    deliverable: "Production Deployment & Ongoing Maintenance Plan",
  },
];

export const HOW_WE_WORK_STAGES = [
  {
    step: "STEP 01",
    title: "Discovery",
    desc: "Understand your manufacturing process, component variations, defect types, throughput expectations, and quality-control workflow.",
    outputs: ["Component & defect checklist", "Operational constraint mapping", "Station environment review"],
  },
  {
    step: "STEP 02",
    title: "Feasibility Assessment",
    desc: "Review representative product images, defect examples, optical/lighting requirements, and inspection conditions before committing to full build.",
    outputs: ["Defect visibility verification", "Lighting & camera guidance", "Clear go / scope-adjustment decision"],
  },
  {
    step: "STEP 03",
    title: "Pilot Development",
    desc: "Build a focused AI inspection prototype for an agreed component and defined defect scope using curated and annotated sample data.",
    outputs: ["Annotated dataset foundation", "Task-specific computer vision model", "Prototype review interface"],
  },
  {
    step: "STEP 04",
    title: "Validation",
    desc: "Evaluate model and workflow behavior under agreed testing conditions using measurable precision/recall and false-flag metrics.",
    outputs: ["Confusion matrix & error review", "Operator override workflow check", "Feasibility sign-off"],
  },
  {
    step: "STEP 05",
    title: "Deployment",
    desc: "Integrate the validated inspection system into the target edge workstation, on-premise server, camera rig, and reporting dashboard.",
    outputs: ["Production software & APIs", "Camera & trigger integration", "Operator training documentation"],
  },
  {
    step: "STEP 06",
    title: "Continuous Improvement",
    desc: "Monitor live inspection performance, manage model drift, and retrain when justified by new product revisions or newly observed defect modes.",
    outputs: ["Model performance monitoring", "Periodic dataset updates", "Ongoing engineering support"],
  },
];

export const ENGAGEMENT_OPTIONS = [
  {
    title: "AI Inspection Assessment",
    badge: "Starting Point",
    summary:
      "Understand the inspection problem, evaluate sample product images, assess lighting/camera requirements, and confirm technical feasibility.",
    idealFor: "Manufacturers evaluating whether computer vision fits a specific component and defect set.",
  },
  {
    title: "AI Pilot Project",
    badge: "Scoped Validation",
    summary:
      "Develop and evaluate a focused AI inspection solution for an agreed component family and defined defect categories under controlled test conditions.",
    idealFor: "Quality and production teams ready to validate detection behavior before plant-wide rollout.",
  },
  {
    title: "Production Implementation",
    badge: "Shop-Floor Integration",
    summary:
      "Integrate the validated inspection model, camera pipeline, operator review interface, and quality reporting into your manufacturing environment.",
    idealFor: "Facilities transitioning a validated pilot into a live inspection station.",
  },
  {
    title: "Managed AI Support",
    badge: "Ongoing Operations",
    summary:
      "Recurring model monitoring, maintenance, evaluation against new production batches, and targeted model updates when justified by new data.",
    idealFor: "Plants seeking long-term reliability and continuous improvement of deployed vision systems.",
  },
];

export const WHY_ROOTEDAI_POINTS = [
  {
    title: "Business-Focused AI Engineering",
    desc: "We align every model and interface with quality-control decisions, rejection visibility, and plant operational realities.",
  },
  {
    title: "Custom Computer Vision Development",
    desc: "Models are configured and trained around your specific components, surface finishes, and defect definitions.",
  },
  {
    title: "Manufacturing-Oriented Applications",
    desc: "Built for real shop-floor conditions across automotive, metal fabrication, plastics, and electronics manufacturing.",
  },
  {
    title: "Practical Software Integration",
    desc: "We engineer the inspection UI, camera pipelines, APIs, and reporting layers needed to make AI usable by operators.",
  },
  {
    title: "Configurable Inspection Solutions",
    desc: "Rooted Inspect adapts to station requirements rather than forcing rigid, one-size-fits-all inspection assumptions.",
  },
  {
    title: "Transparent Model Evaluation",
    desc: "We share clear validation metrics, boundary conditions, and error characteristics without inflated accuracy claims.",
  },
  {
    title: "Ongoing Technical Support",
    desc: "Dedicated support for monitoring, threshold tuning, and model updates as production lines evolve.",
  },
];

export const DEMONSTRATIONS: DemonstrationItem[] = [
  {
    id: "demo-surface",
    title: "Surface Defect Detection",
    category: "Machined & Coated Surfaces",
    status: "Working Demonstration",
    summary:
      "Demonstrates visual localization of linear scratches and surface abrasions on planar and cylindrical industrial finishes.",
    whatItInspects: "Surface scratches, scuff marks, and finish discontinuities.",
    defectTags: ["Linear Scratch", "Surface Abrasion", "Finish Anomaly"],
    limitationsNote:
      "Requires controlled directional lighting to separate real scratches from machining texture or ambient glare.",
    mode: "scratch",
  },
  {
    id: "demo-metal",
    title: "Metal Component Inspection",
    category: "Automotive & Precision Engineering",
    status: "Working Demonstration",
    summary:
      "Demonstrates inspection of CNC-machined steel components for edge dents, burrs, and visible surface pitting.",
    whatItInspects: "Edge dents, chamfer irregularities, and surface pits on metallic parts.",
    defectTags: ["Edge Dent", "Surface Pit", "Burr Region"],
    limitationsNote:
      "Reflective surfaces and oil films require calibrated illumination and consistent fixture orientation.",
    mode: "metal",
  },
  {
    id: "demo-plastic",
    title: "Plastic Product Defect Identification",
    category: "Injection-Molded Components",
    status: "Experimental Prototype",
    summary:
      "Prototype workflow exploring detection of molding flash, short-shot edges, and surface blemishes on dark polymer housings.",
    whatItInspects: "Mold flash along parting lines, incomplete fills, and surface marks.",
    defectTags: ["Parting Flash", "Short Shot", "Surface Blemish"],
    limitationsNote:
      "Currently evaluated as an experimental prototype; multi-cavity part variations require dedicated sample collection.",
    mode: "plastic",
  },
  {
    id: "demo-assembly",
    title: "Component Presence Verification",
    category: "Assembly & Electronics Verification",
    status: "Working Demonstration",
    summary:
      "Demonstrates region-of-interest checks to verify whether expected fasteners, clips, or mounted sub-components are present.",
    whatItInspects: "Missing fasteners, absent clips, and assembly completeness.",
    defectTags: ["Missing Fastener", "Presence Check", "Alignment Zone"],
    limitationsNote:
      "Requires fixed camera framing and clear line-of-sight to each verified assembly feature.",
    mode: "assembly",
  },
];

export const PRODUCT_FAQS = [
  {
    q: "Is Rooted Inspect a plug-and-play system that works out of the box on any part?",
    a: "No. Rooted Inspect is a configurable AI visual inspection solution currently in active development and demonstration. Every component, surface material, defect category, and lighting environment is different, so each deployment begins with a technical feasibility assessment.",
  },
  {
    q: "Does AI inspection completely replace our quality-control inspectors?",
    a: "No. Rooted Inspect is designed as an intelligent inspection assistant. It performs fast visual screening and highlights suspected defects, while your human quality inspectors remain in the loop to verify flagged results, override edge cases, and make final release decisions.",
  },
  {
    q: "Can one model detect every defect across all our products?",
    a: "Usually no. Different component geometries, materials, and defect mechanisms require appropriately scoped models and optical setups. During discovery, we define the exact component family and defect list for a focused pilot.",
  },
  {
    q: "What if we do not have thousands of labeled defect images yet?",
    a: "That is common in manufacturing. Depending on defect visibility and sample availability, we can start with a smaller curated batch, use anomaly detection or targeted fine-tuning, and run a structured feasibility evaluation before scaling.",
  },
  {
    q: "Can the system run on-premise or at the inspection station without cloud dependency?",
    a: "Yes. Depending on cycle-time requirements, factory connectivity, and IT policies, inspection inference can be deployed on local industrial workstations, edge compute hardware, on-premise servers, or private cloud setups.",
  },
  {
    q: "How do we know if our product is suitable before investing in full deployment?",
    a: "We start with an AI Inspection Assessment and a scoped Pilot Project. You see measurable validation results on your own component images under agreed testing conditions before deciding on production integration.",
  },
];

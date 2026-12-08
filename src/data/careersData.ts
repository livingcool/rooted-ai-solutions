export interface RoleDetailProfile {
  slug: string;
  jobId: string;
  priorityBadge: string;
  title: string;
  alternativeTitles: string[];
  department: string;
  location: string;
  type: string;
  summary: string;
  responsibilities: { area: string; detail: string }[];
  skills?: { skill: string; priority: "Essential" | "Important" | "Useful" }[];
  selectionPhilosophy?: string[];
  ninetyDayPlan: { period: string; label: string; items: string[] }[];
  ninetyDayNote?: string;
  targetIndustries?: { sector: string; problem: string }[];
  decisionMakers?: { title: string; why: string }[];
  dailyRoutine?: { activity: string; target: string }[];
  avoidHiringNote?: string[];
}

export const CAREER_ROLE_PROFILES: Record<string, RoleDetailProfile> = {
  "42e4cf7a-c303-422d-9a48-faf79fdcc5eb": {
    slug: "ml-computer-vision-edge-ai-engineer",
    jobId: "42e4cf7a-c303-422d-9a48-faf79fdcc5eb",
    priorityBadge: "Highest Technical Priority",
    title: "Machine Learning Engineer – Computer Vision & Edge AI",
    alternativeTitles: [
      "Computer Vision Engineer",
      "Applied AI Engineer",
      "ML Product Engineer",
    ],
    department: "Engineering",
    location: "Hybrid / On-site (Hosur / Bengaluru / Chennai)",
    type: "Full-time",
    summary:
      "Take real manufacturing inspection problems and turn them into working computer vision products — building and improving Rooted Inspect from camera capture to edge deployment. We prioritize practical product-building experience over academic credentials.",
    responsibilities: [
      { area: "Product Development", detail: "Build and improve Rooted Inspect end-to-end." },
      { area: "Model Development", detail: "Develop ML/CV models for defect detection." },
      { area: "Dataset Management", detail: "Collect, organize, label, and validate defect images." },
      { area: "Model Training", detail: "Train, evaluate, and improve models." },
      { area: "Model Optimization", detail: "Improve speed, reliability, and inference efficiency." },
      { area: "Application Development", detail: "Build the inspection application and API." },
      { area: "Dashboard", detail: "Develop inspection history and defect reporting." },
      { area: "Edge Deployment", detail: "Deploy models on suitable local computing devices." },
      { area: "Camera Integration", detail: "Work with cameras, image acquisition, and lighting requirements." },
      { area: "Testing", detail: "Test the system using real manufacturing samples." },
      { area: "Documentation", detail: "Document model performance and deployment procedures." },
    ],
    skills: [
      { skill: "Python", priority: "Essential" },
      { skill: "OpenCV", priority: "Essential" },
      { skill: "PyTorch", priority: "Essential" },
      { skill: "Computer Vision", priority: "Essential" },
      { skill: "Object Detection", priority: "Essential" },
      { skill: "Image Classification", priority: "Essential" },
      { skill: "Image Segmentation", priority: "Important" },
      { skill: "Anomaly Detection", priority: "Important" },
      { skill: "Model Optimization", priority: "Important" },
      { skill: "Edge AI Deployment", priority: "Important" },
      { skill: "FastAPI / Backend", priority: "Useful" },
      { skill: "ONNX / TensorRT (depending on hardware)", priority: "Useful" },
      { skill: "Git / Docker", priority: "Useful" },
    ],
    selectionPhilosophy: [
      "Understand common approaches such as YOLO-based detection, classification, segmentation, and anomaly detection.",
      "YOLO experience is not a strict requirement — what matters is knowing how to select the right method for the actual inspection problem.",
      "We need an engineer who can build a working product, not just produce a Jupyter Notebook.",
    ],
    ninetyDayPlan: [
      {
        period: "Days 1–30",
        label: "Working Prototype",
        items: [
          "Build a basic Rooted Inspect application.",
          "Implement image capture and image upload.",
          "Develop an initial defect-detection workflow.",
          "Create a working demonstration using sample manufacturing images.",
        ],
      },
      {
        period: "Days 31–60",
        label: "Product Improvement",
        items: [
          "Improve model performance.",
          "Add defect classification and visual highlighting.",
          "Build an inspection history and reporting interface.",
          "Evaluate suitable edge deployment options.",
        ],
      },
      {
        period: "Days 61–90",
        label: "Pilot Readiness",
        items: [
          "Test using real samples from prospective customers.",
          "Document false acceptance and false rejection.",
          "Establish an agreed inspection workflow.",
          "Prepare a deployable pilot version.",
        ],
      },
    ],
    ninetyDayNote:
      "These are proposed targets, not guaranteed development timelines. Actual delivery depends on access to representative defective samples and the complexity of the inspection task.",
    avoidHiringNote: [
      "Generic website developers or prompt-only ChatGPT API wrappers",
      "Candidates with only basic tutorial ML projects",
      "Pure academic researchers without implementation experience",
      "Model trainers who cannot ship usable software applications",
    ],
  },
  "f22c3cc2-08c1-40f1-9738-29214939aace": {
    slug: "business-development-executive-industrial-ai",
    jobId: "f22c3cc2-08c1-40f1-9738-29214939aace",
    priorityBadge: "First-Customer Acquisition Priority",
    title: "Business Development Executive – Industrial AI & Manufacturing Solutions",
    alternativeTitles: [
      "B2B Sales Development Representative (SDR)",
      "Industrial Business Development Associate",
      "B2B Lead Generation & Partnerships Executive",
    ],
    department: "Sales",
    location: "On-site / Field & Hybrid (Hosur / Bengaluru / Chennai / Coimbatore)",
    type: "Full-time",
    summary:
      "Identify manufacturing companies, reach quality and plant decision-makers, explain RootedAI's visual quality inspection solutions clearly, and secure qualified business discovery meetings.",
    responsibilities: [
      { area: "Market Research", detail: "Identify relevant manufacturing companies." },
      { area: "Lead Generation", detail: "Build lists of target companies and contacts." },
      { area: "Contact Research", detail: "Identify quality managers, plant heads, and decision-makers." },
      { area: "Cold Outreach", detail: "Contact prospects through email, calls, and LinkedIn." },
      { area: "Meeting Scheduling", detail: "Secure qualified meetings for leadership and engineering." },
      { area: "Follow-ups", detail: "Follow up consistently with interested prospects." },
      { area: "CRM Management", detail: "Maintain a complete, accurate lead database." },
      { area: "Requirement Collection", detail: "Understand the customer's inspection challenges." },
      { area: "Proposal Coordination", detail: "Coordinate with leadership and the technical team." },
      { area: "Partnerships", detail: "Identify automation companies and industrial integrators." },
      { area: "Networking", detail: "Identify manufacturing associations, events, and industry contacts." },
    ],
    targetIndustries: [
      {
        sector: "1. CNC Machining Companies",
        problem: "Machined automotive and precision parts facing surface defects, missing features, and visual verification needs.",
      },
      {
        sector: "2. Automotive Component Manufacturers",
        problem: "Assembly verification, component presence, incorrect orientation, and quality inspection.",
      },
      {
        sector: "3. Plastic Injection Moulding Manufacturers",
        problem: "Visible surface defects, incomplete moulding, and missing components.",
      },
      {
        sector: "4. Metal Fabrication and Stamping Companies",
        problem: "Visible cracks, burrs, surface damage, and component verification.",
      },
    ],
    decisionMakers: [
      { title: "Quality Manager (Primary Entry Point)", why: "Directly responsible for quality inspection and rejection; experiences the bottleneck first-hand." },
      { title: "Plant Manager", why: "Responsible for production and factory operations." },
      { title: "Quality Head", why: "Influences quality automation decisions." },
      { title: "Production Manager", why: "Understands production line bottlenecks." },
      { title: "Manufacturing Engineering Manager", why: "Understands automation and station requirements." },
      { title: "Factory Owner / Managing Director", why: "Key decision-maker in small and mid-sized factories." },
      { title: "Automation Manager", why: "Evaluates technical implementation on the floor." },
    ],
    dailyRoutine: [
      { activity: "Research new manufacturing companies", target: "10 / day" },
      { activity: "Identify relevant decision-makers", target: "10 / day" },
      { activity: "New personalized outreach attempts", target: "20–30 / day" },
      { activity: "Follow-ups", target: "10–15 / day" },
      { activity: "Qualified meeting bookings", target: "Tracked weekly" },
      { activity: "CRM updates", target: "100% of activities" },
    ],
    ninetyDayPlan: [
      {
        period: "Days 1–30",
        label: "Build the Prospect Database",
        items: [
          "Identify 100–150 relevant manufacturing companies.",
          "Identify at least one or two decision-makers in each priority account.",
          "Build a structured CRM.",
          "Start calling, emailing, and LinkedIn outreach.",
        ],
      },
      {
        period: "Days 31–60",
        label: "Generate Qualified Meetings",
        items: [
          "Conduct consistent outreach.",
          "Secure discovery meetings.",
          "Understand customer quality-inspection problems.",
          "Record customer requirements.",
          "Arrange technical discussions with leadership and engineering.",
        ],
      },
      {
        period: "Days 61–90",
        label: "Develop Business Opportunities",
        items: [
          "Follow up on interested prospects.",
          "Arrange sample collection and feasibility discussions.",
          "Coordinate pilot proposals.",
          "Help move qualified opportunities toward paid projects.",
        ],
      },
    ],
    ninetyDayNote:
      "Initial daily activity targets are starting guidelines adjusted based on prospect lists and response rates. Your role is to open doors and develop qualified opportunities; leadership and engineering lead technical conversion and deal closing.",
  },
};

export function findCareerProfile(slugOrId: string): RoleDetailProfile | undefined {
  if (CAREER_ROLE_PROFILES[slugOrId]) {
    return CAREER_ROLE_PROFILES[slugOrId];
  }
  return Object.values(CAREER_ROLE_PROFILES).find((r) => r.slug === slugOrId);
}

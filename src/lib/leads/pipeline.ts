import crypto from "node:crypto";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import {
  DEFAULT_BCC_EMAILS,
  normalizeEmailRecipients,
  sendGmail,
} from "@/lib/email/gmail";
import {
  callGroqJson,
  GROQ_AGENT_MODELS,
} from "@/lib/hiring/resume-analyzer";
import {
  deriveDefaultCrmData,
  type LeadCrmData,
} from "@/lib/leads/crm";

export const PROSPECT_STATUSES = [
  "pending",
  "drafted",
  "queued",
  "sent",
  "replied",
  "failed",
  "opt_out",
] as const;

export type ProspectStatus = (typeof PROSPECT_STATUSES)[number];

export type LeadPriority = "high" | "medium" | "low" | "spam";

export type LeadCategory =
  | "Industrial Vision / Rooted Inspect"
  | "Custom AI / ML Platform"
  | "AI Agents & Process Automation"
  | "Custom Web / MVP Engineering"
  | "Exploratory Inquiry"
  | "Paid Media / Solicitation"
  | "Internal Test / Junk";

export interface LeadResearchDossier {
  websiteSummary?: string | null;
  applicableOffering?: string | null;
  isApplicable?: boolean;
  acquisitionAngle?: string | null;
  targetDecisionMaker?: string | null;
  industrialCluster?: string | null;
  icpScore?: number | null;
  mxVerified?: boolean;
  allEmailsFound?: string[];
  allPhonesFound?: string[];
  discoverySource?: string | null;
  researchedAt?: string | null;
}

export interface LeadAnalysis {
  category: LeadCategory;
  priority: LeadPriority;
  isActionable: boolean;
  requirementSummary: string;
  recommendedAction: string;
  relevantUrl?: string | null;
  submittedAt?: string | null;
  ageLabel?: string | null;
  phone?: string | null;
  address?: string | null;
  designation?: string | null;
  hasEmail?: boolean;
  projectType?: string | null;
  businessType?: string | null;
  source?: string | null;
  correctionNotes?: string | null;
  researchDossier?: LeadResearchDossier | null;
  analyzedAt: string;
  approvedAt?: string | null;
  digestSentAt?: string | null;
}

export interface ProspectRow {
  id: string;
  first_name: string;
  last_name: string | null;
  email: string;
  company_name: string | null;
  website: string | null;
  detected_tools: unknown;
  pain_point: string | null;
  status: ProspectStatus;
  humanized_subject: string | null;
  humanized_body: string | null;
  sent_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface EnrichedProspect extends ProspectRow {
  analysis: LeadAnalysis;
  tools: string[];
  crm: LeadCrmData;
}

export interface OutreachLogRow {
  id: string;
  prospect_id: string | null;
  sender_email: string;
  recipient_email: string;
  subject: string | null;
  status: "sent" | "failed";
  error_message: string | null;
  created_at: string;
}

export interface ContactSubmissionRow {
  id: string;
  name: string | null;
  email: string;
  message: string | null;
  created_at: string;
  service_needed: string | null;
  company: string | null;
  phone: string | null;
  project_type: string | null;
  business_type: string | null;
}

export type LeadEmailActionType = "approve" | "correct" | "skip";

export const LeadActionTokenSchema = z.object({
  leadId: z.string().uuid(),
  action: z.enum(["approve", "correct", "skip"]),
  exp: z.number(),
});

const INTERNAL_TEST_EMAILS = new Set([
  "test@example.com",
  "info@rootedai.co.in",
  "rootedaiofficial@gmail.com",
  "ganeshkhovalan2203@gmail.com",
  "ganesh.khosur@gmail.com",
  "ruckerbrayden61@gmail.com",
  "ganeshjkd@gmail.com",
]);

const SOLICITATION_DOMAINS = [
  "itprofiles.net",
  "aspirenavigators.com",
  "ciotimesusa.com",
  "theciotimes.com",
  "lemoncode.ai",
  "referral-station.com",
];

export const OWNER_REVIEW_EMAIL =
  process.env.LEAD_DIGEST_RECIPIENT || "ganeshkhovalan2203@gmail.com";
export const SENDER_EMAIL =
  process.env.SMTP_USER ||
  process.env.TITAN_EMAIL ||
  process.env.GMAIL_EMAIL ||
  "info@rootedai.co.in";
export const CALENDLY_URL = "https://calendly.com/rootedaiofficial";

export function getSupabaseAdmin(): SupabaseClient {
  const url =
    process.env.SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    "https://gtxbxdgnfpaxwxrgcrgz.supabase.co";
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    "";

  if (!url || !key) {
    throw new Error("Missing Supabase configuration environment variables.");
  }

  return createClient(url, key, {
    auth: { persistSession: false },
    global: {
      fetch: (input: RequestInfo | URL, init?: RequestInit) =>
        fetch(input, { ...init, cache: "no-store" }),
    },
  });
}

function getSigningSecret(): string {
  const raw =
    process.env.LEAD_ACTION_SECRET ||
    `${
      process.env.SMTP_PASS ||
      process.env.TITAN_PASSWORD ||
      process.env.GMAIL_APP_PASSWORD ||
      "rootedai"
    }::${process.env.SUPABASE_SERVICE_ROLE_KEY || "pipeline"}`;
  return crypto.createHash("sha256").update(raw).digest("hex");
}

export function signLeadActionToken(
  leadId: string,
  action: LeadEmailActionType,
  ttlDays = 7
): string {
  const payload = {
    leadId,
    action,
    exp: Date.now() + ttlDays * 24 * 60 * 60 * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  );
  const sig = crypto
    .createHmac("sha256", getSigningSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifyLeadActionToken(
  token: string
): z.infer<typeof LeadActionTokenSchema> | null {
  try {
    const [encoded, sig] = token.split(".");
    if (!encoded || !sig) return null;

    const expected = crypto
      .createHmac("sha256", getSigningSecret())
      .update(encoded)
      .digest("base64url");

    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expected);
    if (
      sigBuf.length !== expBuf.length ||
      !crypto.timingSafeEqual(sigBuf, expBuf)
    ) {
      return null;
    }

    const decoded = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    );
    const parsed = LeadActionTokenSchema.safeParse(decoded);
    if (!parsed.success) return null;
    if (parsed.data.exp < Date.now()) return null;
    return parsed.data;
  } catch (err) {
    console.error("Failed to verify lead action token:", err);
    return null;
  }
}

export function extractToolsAndAnalysis(
  raw: unknown,
  fallbackAnalyzedAt: string
): { tools: string[]; analysis: LeadAnalysis | null; crm: LeadCrmData | null } {
  if (Array.isArray(raw)) {
    const tools = raw.filter((item): item is string => typeof item === "string");
    return { tools, analysis: null, crm: null };
  }

  if (raw && typeof raw === "object") {
    const obj = raw as Record<string, unknown>;
    const tools = Array.isArray(obj.tools)
      ? obj.tools.filter((item): item is string => typeof item === "string")
      : [];
    const analysis =
      obj.analysis && typeof obj.analysis === "object"
        ? (obj.analysis as LeadAnalysis)
        : null;
    if (analysis && !analysis.analyzedAt) {
      analysis.analyzedAt = fallbackAnalyzedAt;
    }
    const crm =
      obj.crm && typeof obj.crm === "object"
        ? ({
            ...deriveDefaultCrmData(
              "drafted",
              true,
              analysis?.source,
              analysis?.category
            ),
            ...(obj.crm as Partial<LeadCrmData>),
            activities: Array.isArray((obj.crm as Partial<LeadCrmData>).activities)
              ? (obj.crm as Partial<LeadCrmData>).activities!
              : [],
          } as LeadCrmData)
        : null;
    return { tools, analysis, crm };
  }

  return { tools: [], analysis: null, crm: null };
}

export function packDetectedTools(
  tools: string[],
  analysis: LeadAnalysis,
  crm?: LeadCrmData | null
): Record<string, unknown> {
  return {
    tools,
    analysis,
    ...(crm ? { crm } : {}),
  };
}

function cleanName(first?: string | null, last?: string | null): string {
  const sanitize = (val?: string | null) =>
    (val || "")
      .replace(/https?:\/\/\S+/gi, "")
      .replace(/\b[\w.-]+\.(com|in|net|org)\/\S*/gi, "")
      .trim();
  const full = [sanitize(first), sanitize(last)]
    .filter(Boolean)
    .join(" ");
  return full || "Team";
}

function getGreetingFirstName(first?: string | null): string {
  const cleaned = (first || "")
    .replace(/https?:\/\/\S+/gi, "")
    .replace(/\b[\w.-]+\.(com|in|net|org)\/\S*/gi, "")
    .trim();
  if (!cleaned || cleaned.length <= 1) return "there";
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

export interface TimingCalibration {
  submittedAtIso: string;
  dateLabel: string;
  daysAgo: number;
  ageLabel: string;
  openingPhrase: (topic: string) => string;
  closingCheck: string;
}

export function getEnquiryTimingContext(
  submittedAtIso?: string | null
): TimingCalibration {
  const parsed = submittedAtIso ? new Date(submittedAtIso) : new Date();
  const validDate = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  const now = new Date();
  const diffMs = Math.max(0, now.getTime() - validDate.getTime());
  const daysAgo = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  const dateLabel = validDate.toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  const monthLabel = validDate.toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    month: "long",
    year: "numeric",
  });

  if (daysAgo <= 1) {
    return {
      submittedAtIso: validDate.toISOString(),
      dateLabel,
      daysAgo,
      ageLabel: daysAgo === 0 ? "Today" : "Yesterday",
      openingPhrase: (topic: string) =>
        `Thank you for reaching out to RootedAI ${
          daysAgo === 0 ? "today" : "yesterday"
        } regarding ${topic}.`,
      closingCheck: "",
    };
  }

  if (daysAgo <= 13) {
    const weeks = daysAgo >= 7 ? "last week" : `${daysAgo} days ago`;
    return {
      submittedAtIso: validDate.toISOString(),
      dateLabel,
      daysAgo,
      ageLabel: `${daysAgo} days ago (${dateLabel})`,
      openingPhrase: (topic: string) =>
        `Thank you for your enquiry from ${weeks} (${dateLabel}) regarding ${topic} — apologies for the slight delay in getting back to you.`,
      closingCheck:
        "Please let us know if this requirement is still active and a good time for a brief call this week.",
    };
  }

  if (daysAgo <= 45) {
    const weeks = Math.max(2, Math.round(daysAgo / 7));
    return {
      submittedAtIso: validDate.toISOString(),
      dateLabel,
      daysAgo,
      ageLabel: `${weeks} weeks ago (${dateLabel})`,
      openingPhrase: (topic: string) =>
        `Apologies for the delayed response to your enquiry from ${dateLabel} (~${weeks} weeks ago) regarding ${topic}.`,
      closingCheck:
        "Wanted to check if you are still exploring an engineering partner for this or if your timeline has shifted.",
    };
  }

  const months = Math.max(2, Math.round(daysAgo / 30));
  return {
    submittedAtIso: validDate.toISOString(),
    dateLabel,
    daysAgo,
    ageLabel: `${months} months ago (${dateLabel})`,
    openingPhrase: (topic: string) =>
      `Apologies for the delayed follow-up on your ${monthLabel} enquiry regarding ${topic}.`,
    closingCheck:
      "We wanted to check in and see if this initiative is still open or if you are still looking for support.",
  };
}

function isGibberishOrTest(prospect: {
  email: string;
  first_name?: string | null;
  company_name?: string | null;
  pain_point?: string | null;
}): boolean {
  const email = prospect.email.toLowerCase().trim();
  if (INTERNAL_TEST_EMAILS.has(email)) return true;
  const text = `${prospect.first_name || ""} ${prospect.company_name || ""} ${
    prospect.pain_point || ""
  }`.toLowerCase();

  if (
    text.includes("just testing") ||
    text.includes("test message") ||
    text.includes("sdabgrsnufvkjbllk") ||
    text.includes("febb") ||
    text.includes("tools fun contains many tools")
  ) {
    return true;
  }

  // Short random keysmash messages
  const strippedChallenge = text
    .replace(/component manufactured:|current inspection method:|deployment preference:|challenge:/gi, "")
    .trim();
  if (strippedChallenge.length < 12 && !strippedChallenge.includes(" ")) {
    return true;
  }

  return false;
}

function isSolicitation(prospect: {
  email: string;
  company_name?: string | null;
  pain_point?: string | null;
}): boolean {
  const email = prospect.email.toLowerCase().trim();
  const domain = email.split("@")[1] || "";
  if (SOLICITATION_DOMAINS.some((d) => domain.includes(d))) return true;

  const text = `${prospect.company_name || ""} ${
    prospect.pain_point || ""
  }`.toLowerCase();

  const markers = [
    "paid cover story",
    "participation fee",
    "participation fees",
    "special edition",
    "magazine",
    "acquire the domain",
    "domain name",
    "list your company",
    "getting listed is free",
    "free ai coding agent",
    "we can bring you more",
    "referral channel",
  ];
  return markers.some((m) => text.includes(m));
}

export function deterministicAnalyzeAndDraft(
  prospect: ProspectRow,
  submissionMeta?: Partial<ContactSubmissionRow>
): {
  analysis: LeadAnalysis;
  tools: string[];
  subject: string;
  body: string;
  recommendedStatus: ProspectStatus;
} {
  const email = prospect.email.toLowerCase().trim();
  const firstName = getGreetingFirstName(prospect.first_name);
  const displayName = cleanName(prospect.first_name, prospect.last_name);
  const company = (prospect.company_name || submissionMeta?.company || "").trim();
  const pain = (prospect.pain_point || submissionMeta?.message || "").trim();
  const painLower = pain.toLowerCase();
  const nowIso = new Date().toISOString();
  const timing = getEnquiryTimingContext(
    submissionMeta?.created_at || prospect.created_at
  );

  const baseMeta = {
    submittedAt: timing.submittedAtIso,
    ageLabel: timing.ageLabel,
    phone: submissionMeta?.phone || null,
    projectType: submissionMeta?.project_type || null,
    businessType: submissionMeta?.business_type || null,
    source: submissionMeta ? "contact_submissions" : "prospects",
    analyzedAt: nowIso,
  };

  // 1. Internal test or gibberish
  if (isGibberishOrTest(prospect)) {
    return {
      analysis: {
        ...baseMeta,
        category: "Internal Test / Junk",
        priority: "spam",
        isActionable: false,
        requirementSummary:
          "Internal form test or placeholder gibberish entry. No customer requirement.",
        recommendedAction: "Archive / mark opt-out (do not reply).",
      },
      tools: ["test-entry"],
      subject: `[Test/Junk] ${company || displayName}`,
      body: "",
      recommendedStatus: "opt_out",
    };
  }

  // 2. Paid media / cold sales / directory solicitation
  if (isSolicitation(prospect)) {
    return {
      analysis: {
        ...baseMeta,
        category: "Paid Media / Solicitation",
        priority: "spam",
        isActionable: false,
        requirementSummary: `Inbound vendor/media pitch (${
          company || email
        }): ${pain.slice(0, 140)}${pain.length > 140 ? "..." : ""}`,
        recommendedAction: "Ignore / mark opt-out (not a buying prospect).",
      },
      tools: ["outbound-pitch"],
      subject: `[Solicitation] ${company || displayName}`,
      body: "",
      recommendedStatus: "opt_out",
    };
  }

  // 3. Tokenized Real-Estate MVP (check before generic InspectionEnquiryForm field labels, but not paint machine automation)
  if (
    !painLower.includes("paint machine") &&
    (painLower.includes("tokenized") ||
      ((painLower.includes("real-estate") || painLower.includes("real estate")) &&
        (painLower.includes("investment platform") || painLower.includes("mvp"))))
  ) {
    const relevantUrl = "https://www.rootedai.co.in/services/web-solutions";
    const processUrl = "https://www.rootedai.co.in/how-we-work";
    return {
      analysis: {
        ...baseMeta,
        category: "Custom Web / MVP Engineering",
        priority: "high",
        isActionable: true,
        relevantUrl,
        requirementSummary: `${
          company || displayName
        } has a prepared project overview & technical roadmap for a Tokenized Real-Estate Investment Platform and needs an engineering partner to build the MVP and core infrastructure.`,
        recommendedAction:
          "Acknowledge the ~1-week gap, request their project overview & technical roadmap, and attach Custom Software/Web Solutions + How We Work links.",
      },
      tools: ["Custom Software", "Full-Stack MVP", "FinTech / Tokenization Infrastructure"],
      subject: `Re: Technical Partner for Tokenized Real-Estate Platform MVP — RootedAI`,
      body: `Hi ${firstName},

${timing.openingPhrase(
        `${company ? `${company}'s` : "your"} tokenized real-estate investment platform`
      )}

It's great that you already have a structured project overview and technical roadmap in place. At RootedAI, we partner with teams to translate product roadmaps into production-grade MVPs—covering secure web architecture, investor onboarding/KYC workflows, asset & distribution ledgers, and scalable cloud infrastructure.

You can explore our software engineering capabilities and delivery approach here:
• Custom Software & Web Solutions: ${relevantUrl}
• How We Work: ${processUrl}

${
        timing.closingCheck ||
        "Please feel free to reply with your project overview and technical roadmap for our engineering review."
      } If you'd like to move forward, please share your overview/roadmap and we can schedule a focused 30-minute call to walk through architecture, milestones, and timelines.

Book a time directly on Calendly: ${CALENDLY_URL}

Best regards,
Ganesh K
RootedAI Solutions
https://www.rootedai.co.in | info@rootedai.co.in`,
      recommendedStatus: "drafted",
    };
  }

  // 4. Industrial Vision / Rooted Inspect (e.g., ZF Windpower grinding defect!)
  if (
    painLower.includes("grinding defect") ||
    painLower.includes("gear manufacturing") ||
    painLower.includes("manual visual inspection") ||
    painLower.includes("paint machine automation") ||
    (submissionMeta?.project_type || "").toLowerCase().includes("inspection")
  ) {
    const isPaintAutomation = painLower.includes("paint machine");
    if (isPaintAutomation) {
      const relevantUrl =
        "https://www.rootedai.co.in/computer-vision-development";
      const integrationUrl =
        "https://www.rootedai.co.in/ai-integration-deployment";
      return {
        analysis: {
          ...baseMeta,
          category: "Industrial Vision / Rooted Inspect",
          priority: "high",
          isActionable: true,
          relevantUrl,
          requirementSummary:
            "Needs machine perception & vision-guided automation for paint/coating machines in the real estate/construction sector.",
          recommendedAction:
            "Acknowledge the May enquiry delay, check if the paint-automation project is still active, and attach Computer Vision + Integration links.",
        },
        tools: ["Computer Vision", "Machine Perception", "Edge Automation"],
        subject: `Re: Paint Machine Vision & Automation — RootedAI`,
        body: `Hi ${firstName},

${timing.openingPhrase(
          "your paint machine automation initiative in the real estate sector"
        )}

At RootedAI, we build custom Machine Perception and industrial computer-vision systems designed for real-world physical environments—including surface boundary detection, texture/coverage inspection, and vision-to-PLC/motion controller integration.

Relevant capabilities:
• Custom Computer Vision Development: ${relevantUrl}
• AI Integration & Deployment: ${integrationUrl}

${
          timing.closingCheck ||
          "We would be glad to evaluate the architecture for your setup."
        } If this project is still active, could you share a few details on your mechanical setup (gantry, robotic arm, or mobile rig) and whether you need real-time spray-path guidance or post-coat inspection?

Book a time directly on Calendly: ${CALENDLY_URL}

Best regards,
Ganesh K
RootedAI Solutions
https://www.rootedai.co.in | info@rootedai.co.in`,
        recommendedStatus: "drafted",
      };
    }

    const componentMatch = pain.match(/Component Manufactured:\s*(.+)/i);
    const component = componentMatch?.[1]?.trim() || "precision components";
    const challengeMatch = pain.match(/Challenge:\s*(.+)/i);
    const challenge = challengeMatch?.[1]?.trim() || "defect detection";
    const relevantUrl = "https://www.rootedai.co.in/rooted-inspect";
    const demoUrl = "https://www.rootedai.co.in/demonstrations";

    return {
      analysis: {
        ...baseMeta,
        category: "Industrial Vision / Rooted Inspect",
        priority: "high",
        isActionable: true,
        relevantUrl,
        requirementSummary: `${
          company || displayName
        } needs automated AI visual inspection for ${component} (${challenge}), replacing manual visual inspection with guided deployment.`,
        recommendedAction:
          "High-priority Rooted Inspect fit (same-day enquiry). Propose a 20-min feasibility session + attach Rooted Inspect & Demonstrations links.",
      },
      tools: ["Rooted Inspect", "Computer Vision", "Edge AI", "Surface Defect Detection"],
      subject: `Re: AI Grinding Defect Inspection for ${
        company || "Gear Manufacturing"
      } — Rooted Inspect`,
      body: `Dear ${displayName},

${timing.openingPhrase(
        `automated visual quality inspection at ${company || "your facility"}`
      )}

Detecting subtle grinding defects on precision gears—such as grinding burns, micro-cracks, chatter marks, and surface blemishes—is challenging under manual visual inspection due to metallic reflectivity and shift-to-shift fatigue. This is exactly what our Rooted Inspect platform is engineered for.

For gear manufacturing lines, our typical feasibility approach includes:
• Controlled multi-angle lighting & high-resolution optical capture tuned for reflective machined metal surfaces
• Custom computer-vision defect models trained on your actual good/defective gear samples
• Human-in-the-loop operator review stations with full defect logging and optional edge/on-premise deployment

You can review how Rooted Inspect works and see our live inspection demos here:
• Rooted Inspect Platform: ${relevantUrl}
• Interactive Inspection Demonstrations: ${demoUrl}

${
        timing.closingCheck ||
        "Since you mentioned needing guidance on deployment, we can start with a rapid AI Inspection Feasibility Assessment using sample images or parts from your line—with zero disruption to production."
      }

Would you be available for a brief 20-minute technical call this week to discuss gear dimensions, cycle time, and the specific grinding defects you want to catch?

Book a technical walkthrough on Calendly: ${CALENDLY_URL}

Warm regards,
Ganesh K
Founder, RootedAI Solutions (Hosur / Coimbatore Industrial AI)
https://www.rootedai.co.in | info@rootedai.co.in`,
      recommendedStatus: "drafted",
    };
  }

  // 5. FinTech AI / Fraud Detection
  if (
    painLower.includes("fraud detection") ||
    painLower.includes("fintech") ||
    painLower.includes("risk scoring")
  ) {
    const relevantUrl =
      "https://www.rootedai.co.in/services/predictive-analytics";
    const mlUrl = "https://www.rootedai.co.in/machine-learning-solutions";
    return {
      analysis: {
        ...baseMeta,
        category: "Custom AI / ML Platform",
        priority: "high",
        isActionable: true,
        relevantUrl,
        requirementSummary: `${
          company || displayName
        } is building an AI-powered FinTech fraud detection platform (real-time risk scoring, behavioral analysis, rule engine, blockchain verification, analytics).`,
        recommendedAction:
          "Acknowledge the October enquiry delay, check current platform status, and attach Predictive Analytics + ML Solutions links.",
      },
      tools: ["Predictive Analytics", "Fraud ML", "Real-Time Scoring", "API Engineering"],
      subject: `Re: AI FinTech Fraud Detection Platform Collaboration — RootedAI`,
      body: `Hi ${firstName},

${timing.openingPhrase(
        `${company ? `${company}'s` : "your"} AI-powered FinTech fraud detection platform`
      )}

We work closely on custom predictive analytics, real-time anomaly/risk scoring pipelines, and full-stack AI engineering—combining deterministic rule engines with behavioral ML models and explainable investigation dashboards.

Relevant capabilities you can review:
• Predictive Analytics & Risk Scoring: ${relevantUrl}
• Machine Learning Solutions: ${mlUrl}

${
        timing.closingCheck ||
        "I'd love to understand where RootedAI can add the most value."
      } If you are still looking for AI/ML engineering support, please let me know your current development stage, latency requirements, and a good time for a 25-minute technical call.

Book a time directly on Calendly: ${CALENDLY_URL}

Best regards,
Ganesh K
RootedAI Solutions
https://www.rootedai.co.in | info@rootedai.co.in`,
      recommendedStatus: "drafted",
    };
  }

  // 6. AI Chatbot & CRM/ERP Integration or HR Automation
  if (
    painLower.includes("chatbot") ||
    painLower.includes("crm") ||
    painLower.includes("erp") ||
    painLower.includes("automate hr")
  ) {
    const isHr = painLower.includes("automate hr");
    const relevantUrl = isHr
      ? "https://www.rootedai.co.in/services/process-automation"
      : "https://www.rootedai.co.in/services/ai-agents";
    const secondaryUrl = "https://www.rootedai.co.in/services/process-automation";

    return {
      analysis: {
        ...baseMeta,
        category: "AI Agents & Process Automation",
        priority: isHr ? "low" : "high",
        isActionable: true,
        relevantUrl,
        requirementSummary: isHr
          ? `${displayName} (${email}) wants to automate HR department workflows.`
          : `${
              company || displayName
            } requires an integrated AI Chatbot connected directly with their CRM/ERP platform.`,
        recommendedAction: isHr
          ? "Acknowledge the delayed follow-up, qualify if active/academic, and attach Process Automation link."
          : "Acknowledge the August enquiry delay, check if CRM/ERP AI chatbot scope is still open, and attach AI Agents + Process Automation links.",
      },
      tools: isHr
        ? ["Process Automation", "HR AI Agents"]
        : ["AI Agents", "Chatbot", "CRM/ERP Integration"],
      subject: isHr
        ? `Re: HR Department Automation Inquiry — RootedAI`
        : `Re: Integrated AI Chatbot & CRM/ERP Platform for ${
            company || "Your Team"
          } — RootedAI`,
      body: isHr
        ? `Hi ${firstName},

${timing.openingPhrase("HR department automation")}

We build AI-assisted workflow automations for candidate screening, interview scheduling, onboarding checklists, and internal employee Q&A (${relevantUrl}).

${
            timing.closingCheck ||
            "Could you share a bit more context on your workflows?"
          } If you're still exploring this, let us know whether it's for an organization or a pilot/academic project and the top 2–3 HR workflows you want to automate.

Book a time directly on Calendly: ${CALENDLY_URL}

Best regards,
Ganesh K
RootedAI Solutions
https://www.rootedai.co.in | info@rootedai.co.in`
        : `Hi ${firstName},

${timing.openingPhrase(
            `an integrated AI Chatbot and CRM/ERP platform for ${
              company || "your business"
            }`
          )}

We specialize in building custom AI agents that connect directly to your CRM/ERP—syncing leads, order status, support tickets, inventory, and automated follow-ups:
• Autonomous AI Agents: ${relevantUrl}
• Process & ERP Automation: ${secondaryUrl}

${
            timing.closingCheck ||
            "Let us know which CRM/ERP platform you use and a convenient time for a call."
          } If this is still a priority, let me know which CRM/ERP stack you use and a good time for a quick 20-minute discovery call.

Book a time directly on Calendly: ${CALENDLY_URL}

Best regards,
Ganesh K
RootedAI Solutions
https://www.rootedai.co.in | info@rootedai.co.in`,
      recommendedStatus: "drafted",
    };
  }

  // 7. Website Design & Development (Everyday Meal, MONSIZAI, etc.)
  if (
    painLower.includes("building a website") ||
    painLower.includes("new website") ||
    painLower.includes("restaurant")
  ) {
    const relevantUrl = "https://www.rootedai.co.in/services/web-solutions";
    return {
      analysis: {
        ...baseMeta,
        category: "Custom Web / MVP Engineering",
        priority: "medium",
        isActionable: true,
        relevantUrl,
        requirementSummary: `${
          company || displayName
        } needs custom website design and development${
          painLower.includes("restaurant") ? " for a startup restaurant in Florida" : ""
        }.`,
        recommendedAction:
          "Calibrate reply to enquiry date, ask if website build is still open, and attach Custom Software / Web Solutions link.",
      },
      tools: ["Custom Web Solutions", "Next.js", "UI/UX Design"],
      subject: `Re: Website Design & Development for ${
        company || "Your Business"
      } — RootedAI`,
      body: `Hi ${firstName},

${timing.openingPhrase(
        `designing and developing a website for ${company || "your business"}`
      )}

We build fast, conversion-focused modern websites tailored to your brand${
        painLower.includes("restaurant")
          ? "—including interactive menus, table reservations/online ordering integrations, mobile-first UX, and local SEO for your Florida launch"
          : ""
      }. You can review our web engineering work here: ${relevantUrl}

${
        timing.closingCheck ||
        "I'd be happy to share a scope, timeline, and estimate."
      } If you are still looking to get this built, let us know your must-have pages/features and target launch date so we can hop on a quick 15-minute call.

Book a time directly on Calendly: ${CALENDLY_URL}

Best regards,
Ganesh K
RootedAI Solutions
https://www.rootedai.co.in | info@rootedai.co.in`,
      recommendedStatus: "drafted",
    };
  }

  // 8. General / Exploratory fallback
  const relevantUrl = "https://www.rootedai.co.in/how-we-work";
  return {
    analysis: {
      ...baseMeta,
      category: "Exploratory Inquiry",
      priority: "low",
      isActionable: true,
      relevantUrl,
      requirementSummary: pain
        ? `Exploratory submission from ${displayName}: "${pain.slice(0, 160)}${
            pain.length > 160 ? "..." : ""
          }"`
        : `General contact inquiry from ${displayName}.`,
      recommendedAction:
        "Acknowledge the delayed follow-up and ask for exact project scope + attach How We Work link.",
    },
    tools: ["Discovery"],
    subject: `Re: Your Inquiry to RootedAI Solutions`,
    body: `Hi ${firstName},

${timing.openingPhrase(
      `your note${company ? ` on behalf of ${company}` : ""}`
    )}

${
      timing.closingCheck ||
      "We would love to learn more about what you are looking to build or automate."
    } You can view how we scope and deliver AI & software projects here: ${relevantUrl}

If you are still exploring a project, feel free to reply with a brief summary of your goals and timeline.

Book a time directly on Calendly: ${CALENDLY_URL}

Best regards,
Ganesh K
RootedAI Solutions
https://www.rootedai.co.in | info@rootedai.co.in`,
    recommendedStatus: "drafted",
  };
}

/**
 * Optional Groq refinement when GROQ_API_KEY is available for rich custom leads.
 * Falls back cleanly to the deterministic draft if unavailable or errored.
 */
export async function analyzeAndDraftWithOptionalLLM(
  prospect: ProspectRow,
  submissionMeta?: Partial<ContactSubmissionRow>
): Promise<{
  analysis: LeadAnalysis;
  tools: string[];
  subject: string;
  body: string;
  recommendedStatus: ProspectStatus;
}> {
  const base = deterministicAnalyzeAndDraft(prospect, submissionMeta);

  // Skip LLM call for obvious spam/test or if GROQ_API_KEY is absent
  if (!base.analysis.isActionable || !process.env.GROQ_API_KEY) {
    return base;
  }

  try {
    const parsed = await callGroqJson({
      model: GROQ_AGENT_MODELS[2] || GROQ_AGENT_MODELS[0],
      fallbackModels: GROQ_AGENT_MODELS,
      systemPrompt:
        "You are a concise B2B technical solutions architect at RootedAI Solutions (industrial AI, computer vision / Rooted Inspect, custom AI agents, and custom software engineering, based in Hosur/Tamil Nadu, India, website rootedai.co.in). Analyze the prospect and refine the reply draft. Return strict JSON with keys: requirementSummary (1-2 crisp sentences), recommendedAction (1 crisp sentence), subject (concise email subject), body (professional, specific email reply signed by Ganesh K, RootedAI Solutions, info@rootedai.co.in, no fabricated metrics or claims).",
      userPrompt: JSON.stringify({
        name: cleanName(prospect.first_name, prospect.last_name),
        email: prospect.email,
        company: prospect.company_name || submissionMeta?.company || "",
        projectType: submissionMeta?.project_type || "",
        businessType: submissionMeta?.business_type || "",
        rawRequirement: prospect.pain_point || submissionMeta?.message || "",
        baselineDraft: {
          subject: base.subject,
          body: base.body,
        },
      }),
      maxTokens: 1300,
      functionName: "lead-pipeline-draft-polish",
      reasoningEffort: "low",
    });

    const reqSum =
      typeof parsed.requirementSummary === "string"
        ? parsed.requirementSummary.trim()
        : "";
    const recAct =
      typeof parsed.recommendedAction === "string"
        ? parsed.recommendedAction.trim()
        : "";
    const subj =
      typeof parsed.subject === "string" ? parsed.subject.trim() : "";
    const body = typeof parsed.body === "string" ? parsed.body.trim() : "";

    return {
      ...base,
      analysis: {
        ...base.analysis,
        requirementSummary: reqSum || base.analysis.requirementSummary,
        recommendedAction: recAct || base.analysis.recommendedAction,
      },
      subject: subj || base.subject,
      body: body || base.body,
    };
  } catch (err) {
    console.error("AI draft polish skipped, using baseline:", err);
    return base;
  }
}

export async function enrichLeadFromWebsite(
  supabase: SupabaseClient,
  leadId: string
): Promise<EnrichedProspect> {
  const { data: row, error } = await supabase
    .from("prospects")
    .select("*")
    .eq("id", leadId)
    .single();
  if (error || !row) {
    throw new Error(`Lead not found (${leadId})`);
  }

  const enriched = enrichProspect(row as ProspectRow);
  const rawWebsite = (enriched.website || "").trim();
  const domainFallback =
    !rawWebsite &&
    enriched.email &&
    !enriched.email.endsWith("@lead.rootedai.local")
      ? `https://${enriched.email.split("@")[1]}`
      : rawWebsite;

  const targetUrl =
    domainFallback && !/^https?:\/\//i.test(domainFallback)
      ? `https://${domainFallback}`
      : domainFallback;

  if (!targetUrl) {
    throw new Error("No website or company domain available to enrich.");
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  let pageText = "";
  try {
    const res = await fetch(targetUrl, {
      signal: controller.signal,
      headers: { "User-Agent": "RootedAI-LeadResearch/1.0" },
    });
    if (!res.ok) {
      throw new Error(`Website returned HTTP ${res.status}`);
    }
    const html = await res.text();
    pageText = html
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 3500);
  } finally {
    clearTimeout(timer);
  }

  if (!pageText || pageText.length < 40) {
    throw new Error("Could not extract meaningful website content.");
  }

  const ai = await callGroqJson({
    model: GROQ_AGENT_MODELS[0],
    fallbackModels: GROQ_AGENT_MODELS.slice(1),
    systemPrompt: `You are RootedAI's B2B Pre-Sales Researcher. Given a prospect company's homepage text, extract crisp intelligence.
Return strict JSON:
{
  "industry": "Short industry vertical",
  "websiteSummary": "2-sentence summary of what they manufacture/sell and scale",
  "painPointFit": "Specific RootedAI fit (e.g., Rooted Inspect vision QC, custom AI agents, automation)",
  "recommendedAction": "1 crisp next outreach/pitch angle",
  "tags": ["up to 4 short capability/industry tags"]
}`,
    userPrompt: JSON.stringify({
      company: enriched.company_name,
      website: targetUrl,
      existingPainPoint: enriched.pain_point,
      websiteText: pageText,
    }),
    maxTokens: 700,
    functionName: "lead-website-enrich",
    reasoningEffort: "low",
  });

  const nowIso = new Date().toISOString();
  const websiteSummary =
    typeof ai.websiteSummary === "string" && ai.websiteSummary.trim()
      ? ai.websiteSummary.trim()
      : enriched.analysis.requirementSummary;
  const recommendedAction =
    typeof ai.recommendedAction === "string" && ai.recommendedAction.trim()
      ? ai.recommendedAction.trim()
      : enriched.analysis.recommendedAction;
  const painPointFit =
    typeof ai.painPointFit === "string" ? ai.painPointFit.trim() : "";
  const extraTags = Array.isArray(ai.tags)
    ? ai.tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 4)
    : [];

  const nextTools = Array.from(new Set([...enriched.tools, ...extraTags])).slice(
    0,
    12
  );
  const nextAnalysis: LeadAnalysis = {
    ...enriched.analysis,
    requirementSummary: websiteSummary,
    recommendedAction: painPointFit
      ? `${recommendedAction} (${painPointFit})`
      : recommendedAction,
    analyzedAt: nowIso,
  };
  const nextCrm: LeadCrmData = {
    ...enriched.crm,
    websiteEnrichedAt: nowIso,
    websiteSummary,
    activities: [
      {
        id: `enrich-${Date.now()}`,
        timestamp: nowIso,
        type: "note" as const,
        summary: `Enriched from ${targetUrl}: ${websiteSummary}`,
      },
      ...enriched.crm.activities,
    ].slice(0, 50),
  };

  const { data: updated, error: updErr } = await supabase
    .from("prospects")
    .update({
      website: enriched.website || targetUrl,
      detected_tools: packDetectedTools(nextTools, nextAnalysis, nextCrm),
      updated_at: nowIso,
    })
    .eq("id", leadId)
    .select()
    .single();

  if (updErr || !updated) {
    throw new Error(updErr?.message || "Failed to save enriched lead.");
  }
  return enrichProspect(updated as ProspectRow);
}

export function enrichProspect(row: ProspectRow): EnrichedProspect {
  const { tools, analysis, crm } = extractToolsAndAnalysis(
    row.detected_tools,
    row.updated_at || row.created_at
  );
  if (analysis) {
    return {
      ...row,
      tools,
      analysis,
      crm:
        crm ||
        deriveDefaultCrmData(
          row.status,
          analysis.isActionable,
          analysis.source,
          analysis.category
        ),
    };
  }
  const fallback = deterministicAnalyzeAndDraft(row);
  return {
    ...row,
    tools: tools.length > 0 ? tools : fallback.tools,
    analysis: fallback.analysis,
    crm:
      crm ||
      deriveDefaultCrmData(
        row.status,
        fallback.analysis.isActionable,
        fallback.analysis.source,
        fallback.analysis.category
      ),
  };
}

/**
 * Backfills non-internal contact_submissions into prospects (by lowercase email)
 * and enriches any pending prospects with requirement analysis and reply drafts.
 */
export async function syncAndAnalyzeLeads(
  supabase: SupabaseClient
): Promise<{
  backfilledCount: number;
  analyzedCount: number;
  prospects: EnrichedProspect[];
}> {
  const { data: existingProspects, error: pErr } = await supabase
    .from("prospects")
    .select("*")
    .order("created_at", { ascending: false });

  if (pErr) {
    throw new Error(`Failed to fetch prospects: ${pErr.message}`);
  }

  const { data: submissions, error: sErr } = await supabase
    .from("contact_submissions")
    .select("*")
    .order("created_at", { ascending: false });

  if (sErr) {
    throw new Error(`Failed to fetch contact_submissions: ${sErr.message}`);
  }

  const existingByEmail = new Map<string, ProspectRow>();
  for (const row of (existingProspects || []) as ProspectRow[]) {
    existingByEmail.set(row.email.toLowerCase().trim(), row);
  }

  const submissionByEmail = new Map<string, ContactSubmissionRow>();
  for (const sub of (submissions || []) as ContactSubmissionRow[]) {
    const email = (sub.email || "").toLowerCase().trim();
    if (!email || !email.includes("@")) continue;
    // Keep latest submission per email
    if (!submissionByEmail.has(email)) {
      submissionByEmail.set(email, sub);
    }
  }

  let backfilledCount = 0;

  for (const [email, sub] of submissionByEmail.entries()) {
    if (existingByEmail.has(email)) continue;
    if (INTERNAL_TEST_EMAILS.has(email)) continue;

    const fullName = (sub.name || "Founder").trim();
    const spaceIdx = fullName.indexOf(" ");
    const firstName = spaceIdx > 0 ? fullName.slice(0, spaceIdx) : fullName;
    const lastName = spaceIdx > 0 ? fullName.slice(spaceIdx + 1).trim() : "";

    const tempRow: ProspectRow = {
      id: sub.id,
      first_name: firstName,
      last_name: lastName || null,
      email,
      company_name: sub.company || null,
      website: null,
      detected_tools: [],
      pain_point: sub.message || "Contact inquiry on rootedai.co.in",
      status: "pending",
      humanized_subject: null,
      humanized_body: null,
      sent_at: null,
      created_at: sub.created_at,
      updated_at: sub.created_at,
    };

    const analyzed = await analyzeAndDraftWithOptionalLLM(tempRow, sub);
    const { data: inserted, error: insErr } = await supabase
      .from("prospects")
      .upsert(
        {
          first_name: firstName,
          last_name: lastName || null,
          email,
          company_name: sub.company || null,
          detected_tools: packDetectedTools(analyzed.tools, analyzed.analysis),
          pain_point: sub.message || "Contact inquiry on rootedai.co.in",
          status: analyzed.recommendedStatus,
          humanized_subject: analyzed.subject,
          humanized_body: analyzed.body,
          created_at: sub.created_at,
        },
        { onConflict: "email" }
      )
      .select()
      .single();

    if (insErr) {
      console.error(`Failed to backfill ${email}:`, insErr.message);
    } else if (inserted) {
      backfilledCount += 1;
      existingByEmail.set(email, inserted as ProspectRow);
    }
  }

  // Analyze any existing pending prospects or rows missing structured analysis
  let analyzedCount = 0;
  for (const row of Array.from(existingByEmail.values())) {
    const { analysis } = extractToolsAndAnalysis(
      row.detected_tools,
      row.updated_at || row.created_at
    );
    const needsAnalysis =
      row.status === "pending" || !analysis || (!row.humanized_body && row.status === "drafted");

    if (!needsAnalysis) continue;

    const sub = submissionByEmail.get(row.email.toLowerCase().trim());
    const result = await analyzeAndDraftWithOptionalLLM(row, sub);

    const nextStatus: ProspectStatus =
      row.status === "pending" ? result.recommendedStatus : row.status;

    const { tools: prevTools, crm: existingCrm } = extractToolsAndAnalysis(
      row.detected_tools,
      row.updated_at || row.created_at
    );
    const { data: updated, error: updErr } = await supabase
      .from("prospects")
      .update({
        detected_tools: packDetectedTools(
          result.tools.length ? result.tools : prevTools,
          result.analysis,
          existingCrm
        ),
        status: nextStatus,
        humanized_subject: row.humanized_subject || result.subject,
        humanized_body: row.humanized_body || result.body,
      })
      .eq("id", row.id)
      .select()
      .single();

    if (updErr) {
      console.error(`Failed to update analysis for ${row.email}:`, updErr.message);
    } else if (updated) {
      analyzedCount += 1;
      existingByEmail.set(row.email.toLowerCase().trim(), updated as ProspectRow);
    }
  }

  const finalList = Array.from(existingByEmail.values())
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .map(enrichProspect);

  return {
    backfilledCount,
    analyzedCount,
    prospects: finalList,
  };
}

export async function approveAndSendLeadEmail(
  supabase: SupabaseClient,
  leadId: string,
  overrides?: {
    subject?: string;
    body?: string;
    correctionNotes?: string;
    cc?: string[];
    replyTo?: string;
  }
): Promise<{
  prospect: EnrichedProspect;
  recipient: string;
  subject: string;
  bcc: string[];
}> {
  const { data: row, error } = await supabase
    .from("prospects")
    .select("*")
    .eq("id", leadId)
    .single();

  if (error || !row) {
    throw new Error(`Lead not found (${leadId}): ${error?.message || "missing"}`);
  }

  const prospect = enrichProspect(row as ProspectRow);
  if (
    prospect.analysis.hasEmail === false ||
    prospect.email.toLowerCase().endsWith("@lead.rootedai.local")
  ) {
    throw new Error(
      "Cannot send email: this lead has no email address on file. Add a real email in the Lead Dossier first."
    );
  }
  const subject = (overrides?.subject || prospect.humanized_subject || "").trim();
  const body = (overrides?.body || prospect.humanized_body || "").trim();

  if (!subject || !body) {
    throw new Error("Cannot send email: subject and body are required.");
  }

  try {
    const textWithCalendly = body.includes("calendly.com")
      ? body
      : `${body}\n\nSchedule a Meeting: ${CALENDLY_URL}`;

    const htmlBody = escapeHtml(body)
      .replace(
        /(https?:\/\/[^\s<]+)/g,
        '<a href="$1" style="color:#240747;font-weight:600;text-decoration:underline;">$1</a>'
      )
      .replace(/\n/g, "<br/>");

    const calendlyCtaHtml = `
      <div style="margin-top:22px;padding:16px 18px;background:#F9EFE9;border:2px solid #240747;border-radius:12px;">
        <div style="font-size:13px;font-weight:700;color:#240747;margin-bottom:10px;">
          Ready to discuss your project? Pick a convenient slot directly on my calendar:
        </div>
        <a href="${CALENDLY_URL}" style="display:inline-block;background:#F6851B;color:#1E1926;font-weight:800;font-size:13px;text-decoration:none;padding:10px 18px;border-radius:8px;border:2px solid #240747;">
          Schedule a Meeting on Calendly &rarr;
        </a>
      </div>`;

    const ccList = normalizeEmailRecipients(overrides?.cc, prospect.email);
    const mailResult = await sendGmail({
      to: prospect.email,
      cc: ccList.length > 0 ? ccList : undefined,
      bcc: [...DEFAULT_BCC_EMAILS],
      subject,
      text: textWithCalendly,
      html: `<div style="font-family: 'Segoe UI', Arial, sans-serif; font-size: 15px; line-height: 1.6; color: #1E1926; max-width: 640px;">${htmlBody}${calendlyCtaHtml}</div>`,
      replyTo: overrides?.replyTo?.trim() || SENDER_EMAIL,
      fromName: "Ganesh K | RootedAI Solutions",
    });

    const nowSentIso = new Date().toISOString();
    const updatedAnalysis: LeadAnalysis = {
      ...prospect.analysis,
      approvedAt: nowSentIso,
      correctionNotes:
        overrides?.correctionNotes ?? prospect.analysis.correctionNotes ?? null,
    };
    const nextStage =
      prospect.crm.crmStage === "new_lead" || prospect.crm.crmStage === "spam"
        ? "contacted"
        : prospect.crm.crmStage;
    const bccLabel =
      mailResult.bcc && mailResult.bcc.length > 0
        ? ` (BCC: ${mailResult.bcc.join(", ")})`
        : "";
    const updatedCrm: LeadCrmData = {
      ...prospect.crm,
      crmStage: nextStage,
      activities: [
        {
          id: `act-${Date.now()}`,
          timestamp: nowSentIso,
          type: "email_sent" as const,
          summary: `Sent reply "${subject}" to ${prospect.email}${bccLabel}`,
        },
        ...prospect.crm.activities,
      ].slice(0, 50),
    };

    const { data: updatedRow, error: updErr } = await supabase
      .from("prospects")
      .update({
        status: "sent",
        humanized_subject: subject,
        humanized_body: body,
        sent_at: nowSentIso,
        detected_tools: packDetectedTools(
          prospect.tools,
          updatedAnalysis,
          updatedCrm
        ),
      })
      .eq("id", leadId)
      .select()
      .single();

    if (updErr) {
      throw new Error(`Email sent, but failed to update prospect: ${updErr.message}`);
    }

    await supabase.from("outreach_logs").insert([
      {
        prospect_id: leadId,
        sender_email: SENDER_EMAIL,
        recipient_email: prospect.email,
        subject,
        status: "sent",
      },
    ]);

    return {
      prospect: enrichProspect(updatedRow as ProspectRow),
      recipient: prospect.email,
      subject,
      bcc: mailResult.bcc || [],
    };
  } catch (sendErr) {
    const errMsg =
      sendErr instanceof Error ? sendErr.message : "Unknown SMTP send error";
    await supabase.from("prospects").update({ status: "failed" }).eq("id", leadId);
    await supabase.from("outreach_logs").insert([
      {
        prospect_id: leadId,
        sender_email: SENDER_EMAIL,
        recipient_email: prospect.email,
        subject,
        status: "failed",
        error_message: errMsg,
      },
    ]);
    throw new Error(`Failed to send email to ${prospect.email}: ${errMsg}`);
  }
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Builds and sends the daily/on-demand approval digest email from info@rootedai.co.in
 * to ganeshkhovalan2203@gmail.com with inline Approve & Send, Correct & Approve, and Skip options.
 */
export async function sendApprovalDigestEmail(
  supabase: SupabaseClient,
  prospects: EnrichedProspect[],
  baseUrl = process.env.NEXT_PUBLIC_SITE_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    "https://www.rootedai.co.in"
): Promise<{
  sentTo: string;
  draftedCount: number;
  filteredCount: number;
}> {
  const actionableDrafts = prospects.filter(
    (p) =>
      p.analysis.isActionable &&
      (p.status === "drafted" || p.status === "pending" || p.status === "queued")
  );
  const filteredOut = prospects.filter((p) => !p.analysis.isActionable);
  const sentLeads = prospects.filter((p) => p.status === "sent");

  const cleanBase = baseUrl.replace(/\/$/, "");
  const dashboardUrl = `${cleanBase}/lead-pipeline`;
  const dateLabel = new Date().toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  const subject = `[RootedAI Lead Pipeline] ${actionableDrafts.length} Drafted Lead Replies Ready for Approval (${dateLabel})`;

  const textSections: string[] = [
    `ROOTEDAI DAILY LEAD PIPELINE DIGEST (${dateLabel})`,
    `From: ${SENDER_EMAIL}`,
    `Actionable Drafts Awaiting Approval: ${actionableDrafts.length}`,
    `Already Sent: ${sentLeads.length} | Filtered (Spam/Tests): ${filteredOut.length}`,
    `Lead Pipeline Dashboard: ${dashboardUrl}`,
    ``,
    `============================================================`,
  ];

  const htmlCards: string[] = [];

  for (const lead of actionableDrafts) {
    const fullName = cleanName(lead.first_name, lead.last_name);
    const approveToken = signLeadActionToken(lead.id, "approve");
    const correctToken = signLeadActionToken(lead.id, "correct");
    const skipToken = signLeadActionToken(lead.id, "skip");

    const approveUrl = `${cleanBase}/api/leads/action?token=${encodeURIComponent(
      approveToken
    )}`;
    const correctUrl = `${cleanBase}/lead-pipeline?tab=approvals&leadId=${encodeURIComponent(
      lead.id
    )}&token=${encodeURIComponent(correctToken)}`;
    const skipUrl = `${cleanBase}/api/leads/action?token=${encodeURIComponent(
      skipToken
    )}`;

    const mailtoApprove = `mailto:${SENDER_EMAIL}?subject=${encodeURIComponent(
      `APPROVE LEAD [${lead.id}]`
    )}&body=${encodeURIComponent(
      `APPROVE\n\nLead: ${fullName} <${lead.email}>\nDraft Subject: ${
        lead.humanized_subject || ""
      }`
    )}`;
    const mailtoCorrect = `mailto:${SENDER_EMAIL}?subject=${encodeURIComponent(
      `CORRECT & APPROVE LEAD [${lead.id}]`
    )}&body=${encodeURIComponent(
      `CORRECTIONS:\n<Write your edits or instructions here>\n\n--- ORIGINAL DRAFT ---\nSubject: ${
        lead.humanized_subject || ""
      }\n\n${lead.humanized_body || ""}`
    )}`;

    const priorityBg =
      lead.analysis.priority === "high"
        ? "#F6851B"
        : lead.analysis.priority === "medium"
        ? "#240747"
        : "#6B7280";
    const priorityColor =
      lead.analysis.priority === "high" ? "#1E1926" : "#FFFFFF";

    const dossier = lead.analysis.researchDossier;
    const dossierText = dossier
      ? [
          dossier.applicableOffering
            ? `Applicable Product/Service: ${dossier.applicableOffering} (ICP ${dossier.icpScore ?? "-"}/100)`
            : null,
          dossier.targetDecisionMaker
            ? `Target Decision Maker: ${dossier.targetDecisionMaker}`
            : null,
          dossier.websiteSummary
            ? `Research Findings: ${dossier.websiteSummary}`
            : null,
          dossier.acquisitionAngle
            ? `Acquisition Strategy: ${dossier.acquisitionAngle}`
            : null,
          dossier.allPhonesFound && dossier.allPhonesFound.length > 0
            ? `All Phones Found: ${dossier.allPhonesFound.join(", ")}`
            : null,
        ].filter((v): v is string => Boolean(v))
      : [];

    textSections.push(
      `LEAD: ${fullName} (${lead.company_name || "N/A"})`,
      `Submitted: ${lead.analysis.ageLabel || lead.created_at}`,
      `Email: ${lead.email}${
        lead.analysis.phone ? ` | Phone: ${lead.analysis.phone}` : ""
      }`,
      `Category: ${lead.analysis.category} | Priority: ${lead.analysis.priority.toUpperCase()}`,
      `What They Require: ${lead.analysis.requirementSummary}`,
      ...dossierText,
      `Attached Link: ${lead.analysis.relevantUrl || "https://www.rootedai.co.in"}`,
      `Recommended Action: ${lead.analysis.recommendedAction}`,
      `--- DRAFT REPLY (BCC: rootedaiofficial@gmail.com) ---`,
      `Subject: ${lead.humanized_subject || ""}`,
      `${lead.humanized_body || ""}`,
      `--- OPTIONS ---`,
      `1) Approve & Send Now: ${approveUrl}`,
      `2) Review & Approve in CRM Approvals Tab: ${correctUrl}`,
      `3) Skip / Mark Spam: ${skipUrl}`,
      `============================================================`
    );

    const dossierHtml = dossier
      ? `<div style="background:#FFFFFF;border:1px solid #240747;border-radius:10px;padding:12px 14px;margin:10px 0;font-size:12px;color:#1E1926;">
          <p style="margin:0 0 6px;font-weight:800;text-transform:uppercase;letter-spacing:0.04em;color:#240747;">
            Research &amp; Acquisition Intelligence ${
              dossier.icpScore !== undefined && dossier.icpScore !== null
                ? `· ICP ${escapeHtml(String(dossier.icpScore))}/100`
                : ""
            } ${dossier.mxVerified ? "· MX Verified" : ""}
          </p>
          ${
            dossier.applicableOffering
              ? `<p style="margin:0 0 4px;"><strong>Applicable Offering:</strong> ${escapeHtml(
                  dossier.applicableOffering
                )}${
                  dossier.targetDecisionMaker
                    ? ` &nbsp;|&nbsp; <strong>Target Role:</strong> ${escapeHtml(
                        dossier.targetDecisionMaker
                      )}`
                    : ""
                }</p>`
              : ""
          }
          ${
            dossier.websiteSummary
              ? `<p style="margin:0 0 4px;"><strong>What We Found:</strong> ${escapeHtml(
                  dossier.websiteSummary
                )}</p>`
              : ""
          }
          ${
            dossier.acquisitionAngle
              ? `<p style="margin:0;color:#240747;"><strong>How to Target &amp; Acquire:</strong> ${escapeHtml(
                  dossier.acquisitionAngle
                )}</p>`
              : ""
          }
        </div>`
      : "";

    htmlCards.push(`
      <div style="background:#FFFFFF;border:2px solid #240747;border-radius:14px;padding:20px;margin-bottom:20px;box-shadow:4px 4px 0 #240747;">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:10px;">
          <div>
            <span style="display:inline-block;background:${priorityBg};color:${priorityColor};font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:0.06em;padding:4px 10px;border-radius:999px;margin-bottom:6px;">
              ${escapeHtml(lead.analysis.priority.toUpperCase())} PRIORITY · ${escapeHtml(
      lead.analysis.category
    )}
            </span>
            <h2 style="margin:4px 0 2px;font-size:18px;color:#240747;">
              ${escapeHtml(fullName)}${
      lead.company_name ? ` — ${escapeHtml(lead.company_name)}` : ""
    }
            </h2>
            <p style="margin:0;font-size:13px;color:#5C5266;">
              <strong>Email:</strong> ${escapeHtml(lead.email)}${
      lead.analysis.phone
        ? ` &nbsp;|&nbsp; <strong>Phone:</strong> ${escapeHtml(
            lead.analysis.phone
          )}`
        : ""
    } &nbsp;|&nbsp; <strong>Enquiry Sent:</strong> ${escapeHtml(
      lead.analysis.ageLabel || lead.created_at
    )}
            </p>
            </p>
          </div>
        </div>

        <div style="background:#F9EFE9;border-left:4px solid #F6851B;padding:12px 14px;border-radius:8px;margin:12px 0;">
          <p style="margin:0 0 6px;font-size:13px;color:#1E1926;">
            <strong>What They Require:</strong> ${escapeHtml(
              lead.analysis.requirementSummary
            )}
          </p>
          <p style="margin:0;font-size:12px;color:#5C5266;">
            <strong>Recommended Action:</strong> ${escapeHtml(
              lead.analysis.recommendedAction
            )}
          </p>
        </div>

        ${dossierHtml}

        <div style="background:#FAF7F4;border:1px solid #D9CBBF;border-radius:10px;padding:14px;margin:12px 0;">
          <p style="margin:0 0 8px;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;color:#240747;">
            Proposed Reply Draft (From ${escapeHtml(SENDER_EMAIL)})
          </p>
          <p style="margin:0 0 8px;font-size:13px;color:#1E1926;">
            <strong>Subject:</strong> ${escapeHtml(
              lead.humanized_subject || ""
            )}
          </p>
          <div style="font-size:13px;line-height:1.55;color:#1E1926;white-space:pre-wrap;background:#FFFFFF;padding:12px;border-radius:8px;border:1px solid #E5D9CE;">${escapeHtml(
            lead.humanized_body || ""
          )}</div>
        </div>

        <div style="margin-top:14px;">
          <a href="${approveUrl}" style="display:inline-block;background:#F6851B;color:#1E1926;font-weight:800;font-size:13px;text-decoration:none;padding:10px 16px;border-radius:8px;border:2px solid #240747;margin-right:8px;margin-bottom:8px;">
            &#10003; Approve &amp; Send
          </a>
          <a href="${correctUrl}" style="display:inline-block;background:#240747;color:#F9EFE9;font-weight:700;font-size:13px;text-decoration:none;padding:10px 16px;border-radius:8px;border:2px solid #240747;margin-right:8px;margin-bottom:8px;">
            &#9998; Correct &amp; Approve
          </a>
          <a href="${skipUrl}" style="display:inline-block;background:#FFFFFF;color:#5C5266;font-weight:700;font-size:13px;text-decoration:none;padding:10px 14px;border-radius:8px;border:1.5px solid #240747;margin-bottom:8px;">
            Skip / Mark Spam
          </a>
          <div style="margin-top:6px;font-size:11px;color:#5C5266;">
            Or reply via email:
            <a href="${mailtoApprove}" style="color:#240747;font-weight:700;">Email Approve</a>
            &nbsp;&middot;&nbsp;
            <a href="${mailtoCorrect}" style="color:#240747;font-weight:700;">Email Corrections</a>
          </div>
        </div>
      </div>
    `);
  }

  const filteredSummaryHtml =
    filteredOut.length > 0
      ? `
      <div style="background:#F0DCC8;border:2px solid #240747;border-radius:12px;padding:16px;margin-top:16px;">
        <h3 style="margin:0 0 8px;font-size:14px;color:#240747;">Filtered Out (${filteredOut.length} Paid Media / Cold Pitches / Tests)</h3>
        <ul style="margin:0;padding-left:18px;font-size:12px;color:#1E1926;">
          ${filteredOut
            .slice(0, 15)
            .map(
              (f) =>
                `<li><strong>${escapeHtml(
                  cleanName(f.first_name, f.last_name)
                )}</strong> (${escapeHtml(f.email)}) — ${escapeHtml(
                  f.analysis.category
                )}</li>`
            )
            .join("")}
        </ul>
      </div>`
      : "";

  const html = `
  <!DOCTYPE html>
  <html>
    <body style="margin:0;padding:24px;background:#FAF7F4;font-family:'Segoe UI',Arial,sans-serif;color:#1E1926;">
      <div style="max-width:740px;margin:0 auto;">
        <div style="background:#240747;color:#F9EFE9;padding:22px 24px;border-radius:16px;border:2px solid #240747;margin-bottom:20px;">
          <div style="font-size:11px;font-weight:800;letter-spacing:0.1em;text-transform:uppercase;color:#F6851B;">
            RootedAI Lead Pipeline · Daily Analysis &amp; Approval
          </div>
          <h1 style="margin:6px 0 4px;font-size:22px;">
            ${actionableDrafts.length} Prospect ${
    actionableDrafts.length === 1 ? "Reply" : "Replies"
  } Ready for Your Review
          </h1>
          <p style="margin:0;font-size:13px;color:#F0DCC8;">
            Date: ${escapeHtml(dateLabel)} &nbsp;|&nbsp; Sender: ${escapeHtml(
    SENDER_EMAIL
  )} &nbsp;|&nbsp; Sent to Date: ${sentLeads.length} &nbsp;|&nbsp; Filtered: ${
    filteredOut.length
  }
          </p>
          <div style="margin-top:14px;">
            <a href="${dashboardUrl}" style="display:inline-block;background:#F6851B;color:#1E1926;font-weight:800;font-size:13px;text-decoration:none;padding:9px 16px;border-radius:8px;">
              Open Lead Pipeline Dashboard &rarr;
            </a>
          </div>
        </div>

        ${
          htmlCards.length > 0
            ? htmlCards.join("\n")
            : `<div style="background:#FFFFFF;border:2px solid #240747;border-radius:14px;padding:20px;"><p style="margin:0;font-size:14px;">No new pending leads require a draft today. Check the dashboard to review sent or replied leads.</p></div>`
        }

        ${filteredSummaryHtml}

        <p style="margin-top:20px;font-size:11px;color:#5C5266;text-align:center;">
          Note: Action buttons require your RootedAI dashboard server (${escapeHtml(
            cleanBase
          )}) to be reachable. Use the "Email Approve" or "Email Corrections" links anytime from mobile.
        </p>
      </div>
    </body>
  </html>`;

  await sendGmail({
    to: OWNER_REVIEW_EMAIL,
    bcc: [...DEFAULT_BCC_EMAILS],
    subject,
    text: textSections.join("\n"),
    html,
    replyTo: SENDER_EMAIL,
    fromName: "RootedAI Lead Pipeline",
  });

  // Record digest timestamp on drafted leads
  const digestNow = new Date().toISOString();
  for (const lead of actionableDrafts) {
    await supabase
      .from("prospects")
      .update({
        detected_tools: packDetectedTools(
          lead.tools,
          {
            ...lead.analysis,
            digestSentAt: digestNow,
          },
          lead.crm
        ),
      })
      .eq("id", lead.id);
  }

  return {
    sentTo: OWNER_REVIEW_EMAIL,
    draftedCount: actionableDrafts.length,
    filteredCount: filteredOut.length,
  };
}

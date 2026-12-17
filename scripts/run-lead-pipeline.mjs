/**
 * Standalone Lead Pipeline Runner for RootedAI Solutions
 * - Syncs non-internal contact_submissions into prospects
 * - Analyzes pending leads & generates tailored reply drafts (Groq + RootedAI domain rules)
 * - Persists analysis & drafts to Supabase
 * - Emails daily approval digest from rootedaiofficial@gmail.com to ganeshkhovalan2203@gmail.com
 *   with inline Approve & Send, Correct & Approve, and Skip options.
 *
 * Usage:
 *   node scripts/run-lead-pipeline.mjs
 *   node scripts/run-lead-pipeline.mjs --no-email
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import tls from "node:tls";
import { createClient } from "@supabase/supabase-js";

function loadEnvFiles() {
  for (const fileName of [".env", ".env.local"]) {
    const fullPath = path.resolve(process.cwd(), fileName);
    if (!fs.existsSync(fullPath)) continue;
    const lines = fs.readFileSync(fullPath, "utf8").split(/\r?\n/);
    for (const line of lines) {
      const m = line.match(/^([^#=]+)=(.*)$/);
      if (!m) continue;
      const key = m[1].trim();
      const val = m[2].trim().replace(/^["']|["']$/g, "");
      process.env[key] = val;
    }
  }
}

loadEnvFiles();

const SUPABASE_URL =
  process.env.SUPABASE_URL ||
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  "https://gtxbxdgnfpaxwxrgcrgz.supabase.co";
const SUPABASE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  "";
const SENDER_EMAIL = process.env.GMAIL_EMAIL || "rootedaiofficial@gmail.com";
const OWNER_EMAIL =
  process.env.LEAD_DIGEST_RECIPIENT || "ganeshkhovalan2203@gmail.com";
const BASE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ||
  process.env.NEXT_PUBLIC_APP_URL ||
  "http://localhost:3000"
).replace(/\/$/, "");

const INTERNAL_TEST_EMAILS = new Set([
  "test@example.com",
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

function getSigningSecret() {
  const raw =
    process.env.LEAD_ACTION_SECRET ||
    `${process.env.GMAIL_APP_PASSWORD || "rootedai"}::${
      process.env.SUPABASE_SERVICE_ROLE_KEY || "pipeline"
    }`;
  return crypto.createHash("sha256").update(raw).digest("hex");
}

function signActionToken(leadId, action, ttlDays = 7) {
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

function escapeHtml(text) {
  return String(text || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function cleanName(first, last) {
  return (
    [first || "", last || ""]
      .map((s) => s.trim())
      .filter(Boolean)
      .join(" ") || "Team"
  );
}

function isGibberishOrTest(p) {
  const email = (p.email || "").toLowerCase().trim();
  if (INTERNAL_TEST_EMAILS.has(email)) return true;
  const text = `${p.first_name || ""} ${p.company_name || ""} ${
    p.pain_point || ""
  }`.toLowerCase();
  if (
    text.includes("just testing") ||
    text.includes("test message") ||
    text.includes("sdabgrsnufvkjbllk") ||
    text.includes("febb")
  ) {
    return true;
  }
  const stripped = text
    .replace(
      /component manufactured:|current inspection method:|deployment preference:|challenge:/gi,
      ""
    )
    .trim();
  return stripped.length < 12 && !stripped.includes(" ");
}

function isSolicitation(p) {
  const email = (p.email || "").toLowerCase().trim();
  const domain = email.split("@")[1] || "";
  if (SOLICITATION_DOMAINS.some((d) => domain.includes(d))) return true;
  const text = `${p.company_name || ""} ${p.pain_point || ""}`.toLowerCase();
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

function deterministicAnalyzeAndDraft(prospect, subMeta) {
  const email = prospect.email.toLowerCase().trim();
  const firstName =
    prospect.first_name && prospect.first_name.trim().length > 1
      ? prospect.first_name.trim()
      : "there";
  const displayName = cleanName(prospect.first_name, prospect.last_name);
  const company = (prospect.company_name || subMeta?.company || "").trim();
  const pain = (prospect.pain_point || subMeta?.message || "").trim();
  const painLower = pain.toLowerCase();
  const nowIso = new Date().toISOString();

  const baseMeta = {
    phone: subMeta?.phone || null,
    projectType: subMeta?.project_type || null,
    businessType: subMeta?.business_type || null,
    source: subMeta ? "contact_submissions" : "prospects",
    analyzedAt: nowIso,
  };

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

  if (
    painLower.includes("real-estate") ||
    painLower.includes("real estate") ||
    painLower.includes("tokenized")
  ) {
    return {
      analysis: {
        ...baseMeta,
        category: "Custom Web / MVP Engineering",
        priority: "high",
        isActionable: true,
        requirementSummary: `${
          company || displayName
        } has a prepared project overview & technical roadmap for a Tokenized Real-Estate Investment Platform and needs an engineering partner to build the MVP and core infrastructure.`,
        recommendedAction:
          "Request their project overview & technical roadmap ahead of a scoping call to propose MVP architecture and milestones.",
      },
      tools: ["Custom Software", "Full-Stack MVP", "Platform Architecture"],
      subject:
        "Re: Technical Partner for Tokenized Real-Estate Platform MVP — RootedAI",
      body: `Hi ${firstName},\n\nThank you for reaching out to RootedAI regarding ${
        company ? `${company}'s` : "your"
      } tokenized real-estate investment platform.\n\nIt's great that you already have a structured project overview and technical roadmap in place. At RootedAI, we partner with teams to translate product roadmaps into production-grade MVPs—covering secure web architecture, investor onboarding/KYC workflows, asset & distribution ledgers, and scalable cloud infrastructure.\n\nPlease feel free to reply with your project overview and technical roadmap for our engineering review. Once we go through it, we can schedule a focused 30-minute call to walk through architectural recommendations, milestone breakdown, and delivery timelines.\n\nLooking forward to reviewing your roadmap.\n\nBest regards,\nGanesh K\nRootedAI Solutions\nhttps://www.rootedai.co.in | rootedaiofficial@gmail.com`,
      recommendedStatus: "drafted",
    };
  }

  if (
    painLower.includes("grinding defect") ||
    painLower.includes("gear manufacturing") ||
    painLower.includes("manual visual inspection") ||
    painLower.includes("paint machine automation") ||
    (subMeta?.project_type || "").toLowerCase().includes("inspection")
  ) {
    if (painLower.includes("paint machine")) {
      return {
        analysis: {
          ...baseMeta,
          category: "Industrial Vision / Rooted Inspect",
          priority: "high",
          isActionable: true,
          requirementSummary:
            "Needs machine perception & vision-guided automation for paint/coating machines in the real estate/construction sector.",
          recommendedAction:
            "Propose a technical feasibility call covering surface detection, depth/edge perception, and controller integration.",
        },
        tools: ["Computer Vision", "Machine Perception", "Edge Automation"],
        subject: "Re: Paint Machine Vision & Automation — RootedAI",
        body: `Hi ${firstName},\n\nThank you for reaching out to RootedAI regarding your paint machine automation initiative for the real estate sector.\n\nAt RootedAI, we build custom Machine Perception and industrial computer-vision systems designed for real-world physical environments—including surface boundary detection, texture/coverage inspection, and vision-to-PLC/motion controller integration.\n\nTo help evaluate the right architecture for your setup, could you share a few details?\n1. The mechanical/hardware setup you are working with (gantry, robotic arm, or mobile rig)\n2. Surface types and working distance/lighting conditions\n3. Whether you need real-time spray-path guidance, post-coat quality inspection, or both\n\nWe would be glad to schedule a brief 20-minute technical call this week to walk through feasibility and next steps.\n\nBest regards,\nGanesh K\nRootedAI Solutions\nhttps://www.rootedai.co.in | rootedaiofficial@gmail.com`,
        recommendedStatus: "drafted",
      };
    }

    const componentMatch = pain.match(/Component Manufactured:\s*(.+)/i);
    const component = componentMatch?.[1]?.trim() || "precision components";
    const challengeMatch = pain.match(/Challenge:\s*(.+)/i);
    const challenge = challengeMatch?.[1]?.trim() || "defect detection";

    return {
      analysis: {
        ...baseMeta,
        category: "Industrial Vision / Rooted Inspect",
        priority: "high",
        isActionable: true,
        requirementSummary: `${
          company || displayName
        } needs automated AI visual inspection for ${component} (${challenge}), replacing manual visual inspection with guided deployment.`,
        recommendedAction:
          "High-priority Rooted Inspect fit. Propose a 20-min feasibility session + sample gear/part image evaluation under controlled optics.",
      },
      tools: [
        "Rooted Inspect",
        "Computer Vision",
        "Edge AI",
        "Surface Defect Detection",
      ],
      subject: `Re: AI Grinding Defect Inspection for ${
        company || "Gear Manufacturing"
      } — Rooted Inspect`,
      body: `Dear ${displayName},\n\nThank you for contacting RootedAI regarding automated visual quality inspection at ${
        company || "your facility"
      }.\n\nDetecting subtle grinding defects on precision gears—such as grinding burns, micro-cracks, chatter marks, and surface blemishes—is challenging under manual visual inspection due to metallic reflectivity and shift-to-shift fatigue. This is exactly what our Rooted Inspect platform is engineered for.\n\nFor gear manufacturing lines, our typical feasibility approach includes:\n• Controlled multi-angle lighting & high-resolution optical capture tuned for reflective machined metal surfaces\n• Custom computer-vision defect models trained on your actual good/defective gear samples\n• Human-in-the-loop operator review stations with full defect logging and optional edge/on-premise deployment\n\nSince you mentioned needing guidance on deployment, we can start with a rapid AI Inspection Feasibility Assessment using sample images or parts from your line—no disruption to production.\n\nWould you be available for a brief 20-minute technical call this week to discuss gear dimensions, cycle time, and the specific grinding defects you want to catch?\n\nWarm regards,\nGanesh K\nFounder, RootedAI Solutions (Hosur / Coimbatore Industrial AI)\nhttps://www.rootedai.co.in | rootedaiofficial@gmail.com`,
      recommendedStatus: "drafted",
    };
  }

  if (
    painLower.includes("fraud detection") ||
    painLower.includes("fintech") ||
    painLower.includes("risk scoring")
  ) {
    return {
      analysis: {
        ...baseMeta,
        category: "Custom AI / ML Platform",
        priority: "high",
        isActionable: true,
        requirementSummary: `${
          company || displayName
        } is building an AI-powered FinTech fraud detection platform (real-time risk scoring, behavioral analysis, rule engine, blockchain verification, analytics).`,
        recommendedAction:
          "Schedule an architecture & ML modeling discovery call covering real-time scoring latency, feature pipelines, and verification workflow.",
      },
      tools: ["Predictive Analytics", "Fraud ML", "Real-Time Scoring"],
      subject: "Re: AI FinTech Fraud Detection Platform Collaboration — RootedAI",
      body: `Hi ${firstName},\n\nThank you for sharing the overview of ${
        company ? `${company}'s` : "your"
      } AI-powered FinTech fraud detection platform.\n\nWe work closely on custom predictive analytics, real-time anomaly/risk scoring pipelines, and full-stack AI engineering—combining deterministic rule engines with behavioral ML models and explainable investigation dashboards.\n\nTo understand where RootedAI can add the most value, could you share:\n1. Your target launch timeline and current development stage\n2. Expected transaction throughput / latency requirements\n3. Whether you already have historical labeled transaction datasets or need cold-start risk modeling\n\nI'd be happy to jump on a 25-minute technical discovery call this week to discuss architecture and scope.\n\nBest regards,\nGanesh K\nRootedAI Solutions\nhttps://www.rootedai.co.in | rootedaiofficial@gmail.com`,
      recommendedStatus: "drafted",
    };
  }

  if (
    painLower.includes("real-estate") ||
    painLower.includes("real estate") ||
    painLower.includes("tokenized") ||
    painLower.includes("mvp")
  ) {
    return {
      analysis: {
        ...baseMeta,
        category: "Custom Web / MVP Engineering",
        priority: "high",
        isActionable: true,
        requirementSummary: `${
          company || displayName
        } has a prepared project overview & technical roadmap for a Tokenized Real-Estate Investment Platform and needs an engineering partner to build the MVP and core infrastructure.`,
        recommendedAction:
          "Request their project overview & technical roadmap ahead of a scoping call to propose MVP architecture and milestones.",
      },
      tools: ["Custom Software", "Full-Stack MVP", "Platform Architecture"],
      subject:
        "Re: Technical Partner for Tokenized Real-Estate Platform MVP — RootedAI",
      body: `Hi ${firstName},\n\nThank you for reaching out to RootedAI regarding ${
        company ? `${company}'s` : "your"
      } tokenized real-estate investment platform.\n\nIt's great that you already have a structured project overview and technical roadmap in place. At RootedAI, we partner with teams to translate product roadmaps into production-grade MVPs—covering secure web architecture, investor onboarding/KYC workflows, asset & distribution ledgers, and scalable cloud infrastructure.\n\nPlease feel free to reply with your project overview and technical roadmap for our engineering review. Once we go through it, we can schedule a focused 30-minute call to walk through architectural recommendations, milestone breakdown, and delivery timelines.\n\nLooking forward to reviewing your roadmap.\n\nBest regards,\nGanesh K\nRootedAI Solutions\nhttps://www.rootedai.co.in | rootedaiofficial@gmail.com`,
      recommendedStatus: "drafted",
    };
  }

  if (
    painLower.includes("chatbot") ||
    painLower.includes("crm") ||
    painLower.includes("erp") ||
    painLower.includes("automate hr")
  ) {
    const isHr = painLower.includes("automate hr");
    return {
      analysis: {
        ...baseMeta,
        category: "AI Agents & Process Automation",
        priority: isHr ? "low" : "high",
        isActionable: true,
        requirementSummary: isHr
          ? `${displayName} (${email}) wants to automate HR department workflows.`
          : `${
              company || displayName
            } requires an integrated AI Chatbot connected directly with their CRM/ERP platform.`,
        recommendedAction: isHr
          ? "Qualify whether this is an enterprise HR automation project or academic/pilot inquiry and clarify target HR workflows."
          : "Ask which CRM/ERP system they run and propose an AI agent + workflow integration walkthrough.",
      },
      tools: isHr
        ? ["Process Automation", "HR AI Agents"]
        : ["AI Agents", "Chatbot", "CRM/ERP Integration"],
      subject: isHr
        ? "Re: HR Department Automation Inquiry — RootedAI"
        : `Re: Integrated AI Chatbot & CRM/ERP Platform for ${
            company || "Your Team"
          } — RootedAI`,
      body: isHr
        ? `Hi ${firstName},\n\nThank you for reaching out to RootedAI regarding HR department automation.\n\nWe build AI-assisted workflow automations for candidate screening, interview scheduling, onboarding checklists, and internal employee Q&A.\n\nCould you share a bit more context on:\n1. Whether this is for an active organization or a pilot/academic initiative\n2. The top 2–3 HR workflows you want to automate first\n3. Any existing HRMS tools or spreadsheets you currently use\n\nHappy to suggest the cleanest starting approach once we know a bit more.\n\nBest regards,\nGanesh K\nRootedAI Solutions\nhttps://www.rootedai.co.in | rootedaiofficial@gmail.com`
        : `Hi ${firstName},\n\nThank you for contacting RootedAI regarding an integrated AI Chatbot and CRM/ERP platform for ${
            company || "your business"
          }.\n\nWe specialize in building custom AI agents that don't just answer customer queries—they read and write directly to your CRM/ERP (syncing leads, order status, support tickets, inventory, and automated follow-ups).\n\nTo help us prepare the right architecture and estimate, could you let us know:\n1. Which CRM/ERP platform(s) you currently use (or plan to adopt)\n2. Your primary channels (website chat, WhatsApp, email, internal ops)\n3. Key workflows you want automated end-to-end\n\nLet us know a convenient time this week for a quick 20-minute discovery call.\n\nBest regards,\nGanesh K\nRootedAI Solutions\nhttps://www.rootedai.co.in | rootedaiofficial@gmail.com`,
      recommendedStatus: "drafted",
    };
  }

  if (
    painLower.includes("building a website") ||
    painLower.includes("new website") ||
    painLower.includes("restaurant")
  ) {
    return {
      analysis: {
        ...baseMeta,
        category: "Custom Web / MVP Engineering",
        priority: "medium",
        isActionable: true,
        requirementSummary: `${
          company || displayName
        } needs custom website design and development${
          painLower.includes("restaurant")
            ? " for a startup restaurant in Florida"
            : ""
        }.`,
        recommendedAction:
          "Send a tailored web-solutions response asking for feature requirements, branding assets, and target launch date.",
      },
      tools: ["Custom Web Solutions", "Next.js", "UI/UX Design"],
      subject: `Re: Website Design & Development for ${
        company || "Your Business"
      } — RootedAI`,
      body: `Hi ${firstName},\n\nThank you for reaching out to RootedAI about designing and developing a new website for ${
        company || "your business"
      }.\n\nWe build fast, conversion-focused modern websites tailored to your brand${
        painLower.includes("restaurant")
          ? "—including interactive menus, table reservations/online ordering integrations, mobile-first UX, and local SEO for your Florida launch"
          : ""
      }.\n\nTo share a clear scope, timeline, and estimate, could you let us know:\n1. Your target launch date\n2. Must-have pages or features (e.g., menu/catalog, bookings, payments, CMS)\n3. Any reference websites or existing branding/logo assets you have\n\nI'd be happy to hop on a quick 15-minute call at your convenience to discuss your vision.\n\nBest regards,\nGanesh K\nRootedAI Solutions\nhttps://www.rootedai.co.in | rootedaiofficial@gmail.com`,
      recommendedStatus: "drafted",
    };
  }

  return {
    analysis: {
      ...baseMeta,
      category: "Exploratory Inquiry",
      priority: "low",
      isActionable: true,
      requirementSummary: pain
        ? `Exploratory submission from ${displayName}: "${pain.slice(0, 160)}${
            pain.length > 160 ? "..." : ""
          }"`
        : `General contact inquiry from ${displayName}.`,
      recommendedAction:
        "Send a brief clarification email to understand exact project goals and scope.",
    },
    tools: ["Discovery"],
    subject: "Re: Your Inquiry to RootedAI Solutions",
    body: `Hi ${firstName},\n\nThank you for reaching out to RootedAI Solutions.\n\nWe received your note${
      company ? ` on behalf of ${company}` : ""
    } and would love to learn a bit more about what you are looking to build or automate so we can connect you with the right engineering approach.\n\nCould you share a brief summary of your goals, timeline, and any technical requirements? We'd be glad to set up a short discovery call.\n\nBest regards,\nGanesh K\nRootedAI Solutions\nhttps://www.rootedai.co.in | rootedaiofficial@gmail.com`,
    recommendedStatus: "drafted",
  };
}

function sendGmailSmtp({ to, subject, text, html, replyTo, fromName }) {
  const pass = (process.env.GMAIL_APP_PASSWORD || "").replace(/\s+/g, "");
  if (!SENDER_EMAIL || !pass) {
    throw new Error("Missing GMAIL_EMAIL or GMAIL_APP_PASSWORD.");
  }

  const encodeHeader = (v) =>
    /^[\x20-\x7E]*$/.test(v)
      ? v
      : `=?UTF-8?B?${Buffer.from(v, "utf8").toString("base64")}?=`;
  const wrapB64 = (v) =>
    Buffer.from(v, "utf8")
      .toString("base64")
      .match(/.{1,76}/g)
      ?.join("\r\n") || "";

  const boundary = `----=_RootedAI_${Date.now()}_${Math.random()
    .toString(36)
    .slice(2, 8)}`;
  const msgId = `<${Date.now()}.${Math.random()
    .toString(36)
    .slice(2, 8)}@rootedai.co.in>`;

  const mime = [
    `From: ${encodeHeader(fromName || "RootedAI Lead Pipeline")} <${SENDER_EMAIL}>`,
    `To: <${to}>`,
    `Subject: ${encodeHeader(subject)}`,
    `Reply-To: <${replyTo || SENDER_EMAIL}>`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: ${msgId}`,
    `MIME-Version: 1.0`,
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    ``,
    `--${boundary}`,
    `Content-Type: text/plain; charset="UTF-8"`,
    `Content-Transfer-Encoding: base64`,
    ``,
    wrapB64(text),
    `--${boundary}`,
    `Content-Type: text/html; charset="UTF-8"`,
    `Content-Transfer-Encoding: base64`,
    ``,
    wrapB64(html),
    `--${boundary}--`,
    ``,
  ].join("\r\n");

  return new Promise((resolve, reject) => {
    let settled = false;
    let buf = "";
    let step = 0;

    const sock = tls.connect({
      host: "smtp.gmail.com",
      port: 465,
      family: 4,
      servername: "smtp.gmail.com",
    });
    sock.setTimeout(20000);

    const fail = (err) => {
      if (settled) return;
      settled = true;
      sock.destroy();
      reject(err);
    };
    const sendLine = (line) => {
      if (!sock.destroyed && sock.writable) sock.write(`${line}\r\n`);
    };

    sock.on("timeout", () => fail(new Error("SMTP timeout")));
    sock.on("error", fail);
    sock.on("data", (chunk) => {
      buf += chunk.toString("utf8");
      if (!buf.endsWith("\n")) return;
      const lines = buf.trimEnd().split(/\r?\n/);
      buf = "";
      const last = lines[lines.length - 1] || "";
      const code = last.slice(0, 3);
      if (last.charAt(3) !== " " && last.length !== 3) return;

      if (step === 0 && code === "220") {
        step = 1;
        sendLine("EHLO rootedai.co.in");
      } else if (step === 1 && code === "250") {
        step = 2;
        sendLine("AUTH LOGIN");
      } else if (step === 2 && code === "334") {
        step = 3;
        sendLine(Buffer.from(SENDER_EMAIL, "utf8").toString("base64"));
      } else if (step === 3 && code === "334") {
        step = 4;
        sendLine(Buffer.from(pass, "utf8").toString("base64"));
      } else if (step === 4 && code === "235") {
        step = 5;
        sendLine(`MAIL FROM:<${SENDER_EMAIL}>`);
      } else if (step === 5 && code === "250") {
        step = 6;
        sendLine(`RCPT TO:<${to}>`);
      } else if (step === 6 && code === "250") {
        step = 7;
        sendLine("DATA");
      } else if (step === 7 && code === "354") {
        step = 8;
        if (!sock.destroyed && sock.writable) sock.write(`${mime}\r\n.\r\n`);
      } else if (step === 8 && code === "250") {
        step = 9;
        sendLine("QUIT");
        settled = true;
        sock.end();
        resolve({ success: true, messageId: msgId });
      } else if (step !== 9) {
        fail(new Error(`SMTP error at step ${step}: ${last}`));
      }
    });
  });
}

async function run() {
  const skipEmail = process.argv.includes("--no-email");
  const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: false },
  });

  const { data: existingProspects, error: pErr } = await supabase
    .from("prospects")
    .select("*")
    .order("created_at", { ascending: false });
  if (pErr) throw pErr;

  const { data: submissions, error: sErr } = await supabase
    .from("contact_submissions")
    .select("*")
    .order("created_at", { ascending: false });
  if (sErr) throw sErr;

  const byEmail = new Map();
  for (const row of existingProspects || []) {
    byEmail.set(row.email.toLowerCase().trim(), row);
  }

  const subByEmail = new Map();
  for (const sub of submissions || []) {
    const email = (sub.email || "").toLowerCase().trim();
    if (!email || !email.includes("@")) continue;
    if (!subByEmail.has(email)) subByEmail.set(email, sub);
  }

  let backfilled = 0;
  for (const [email, sub] of subByEmail.entries()) {
    if (byEmail.has(email) || INTERNAL_TEST_EMAILS.has(email)) continue;

    const fullName = (sub.name || "Founder").trim();
    const idx = fullName.indexOf(" ");
    const firstName = idx > 0 ? fullName.slice(0, idx) : fullName;
    const lastName = idx > 0 ? fullName.slice(idx + 1).trim() : "";

    const tempRow = {
      id: sub.id,
      first_name: firstName,
      last_name: lastName || null,
      email,
      company_name: sub.company || null,
      pain_point: sub.message || "Contact inquiry on rootedai.co.in",
    };

    const res = deterministicAnalyzeAndDraft(tempRow, sub);
    const { data: inserted, error: insErr } = await supabase
      .from("prospects")
      .upsert(
        {
          first_name: firstName,
          last_name: lastName || null,
          email,
          company_name: sub.company || null,
          detected_tools: { tools: res.tools, analysis: res.analysis },
          pain_point: sub.message || "Contact inquiry on rootedai.co.in",
          status: res.recommendedStatus,
          humanized_subject: res.subject,
          humanized_body: res.body,
        },
        { onConflict: "email" }
      )
      .select()
      .single();

    if (insErr) {
      console.error(`Backfill failed for ${email}:`, insErr.message);
    } else if (inserted) {
      backfilled += 1;
      byEmail.set(email, inserted);
    }
  }

  let analyzed = 0;
  const enrichedAll = [];
  for (const row of byEmail.values()) {
    const dt = row.detected_tools;
    const hasAnalysis =
      dt && typeof dt === "object" && !Array.isArray(dt) && dt.analysis;

    let currentRow = row;
    if (row.status === "pending" || !hasAnalysis) {
      const sub = subByEmail.get(row.email.toLowerCase().trim());
      const res = deterministicAnalyzeAndDraft(row, sub);
      const nextStatus =
        row.status === "pending" ? res.recommendedStatus : row.status;

      const { data: updated, error: updErr } = await supabase
        .from("prospects")
        .update({
          detected_tools: { tools: res.tools, analysis: res.analysis },
          status: nextStatus,
          humanized_subject: row.humanized_subject || res.subject,
          humanized_body: row.humanized_body || res.body,
        })
        .eq("id", row.id)
        .select()
        .single();

      if (updErr) {
        console.error(`Update failed for ${row.email}:`, updErr.message);
      } else if (updated) {
        analyzed += 1;
        currentRow = updated;
      }
    }

    const analysis =
      currentRow.detected_tools?.analysis ||
      deterministicAnalyzeAndDraft(
        currentRow,
        subByEmail.get(currentRow.email.toLowerCase().trim())
      ).analysis;

    enrichedAll.push({ ...currentRow, analysis });
  }

  enrichedAll.sort((a, b) => {
    const prioRank = { high: 0, medium: 1, low: 2, spam: 3 };
    const pa = prioRank[a.analysis.priority] ?? 2;
    const pb = prioRank[b.analysis.priority] ?? 2;
    if (pa !== pb) return pa - pb;
    return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
  });

  const actionableDrafts = enrichedAll.filter(
    (p) =>
      p.analysis.isActionable &&
      (p.status === "drafted" || p.status === "pending" || p.status === "queued")
  );
  const filteredOut = enrichedAll.filter((p) => !p.analysis.isActionable);
  const sentLeads = enrichedAll.filter((p) => p.status === "sent");

  console.log(
    JSON.stringify(
      {
        backfilled,
        analyzed,
        totalStored: enrichedAll.length,
        actionableDrafts: actionableDrafts.length,
        filteredOut: filteredOut.length,
        alreadySent: sentLeads.length,
        draftSummary: actionableDrafts.map((d) => ({
          id: d.id,
          name: cleanName(d.first_name, d.last_name),
          company: d.company_name,
          email: d.email,
          priority: d.analysis.priority,
          category: d.analysis.category,
          requirement: d.analysis.requirementSummary,
          subject: d.humanized_subject,
        })),
      },
      null,
      2
    )
  );

  if (skipEmail) return;

  const dateLabel = new Date().toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
  const dashboardUrl = `${BASE_URL}/lead-pipeline`;
  const subject = `[RootedAI Lead Pipeline] ${actionableDrafts.length} Drafted Lead Replies Ready for Approval (${dateLabel})`;

  const textParts = [
    `ROOTEDAI DAILY LEAD PIPELINE DIGEST (${dateLabel})`,
    `Sender: ${SENDER_EMAIL} -> Review: ${OWNER_EMAIL}`,
    `Actionable Drafts: ${actionableDrafts.length} | Sent: ${sentLeads.length} | Filtered Spam/Tests: ${filteredOut.length}`,
    `Lead Pipeline Dashboard: ${dashboardUrl}`,
    ``,
    `============================================================`,
  ];

  const htmlCards = [];
  for (const lead of actionableDrafts) {
    const fullName = cleanName(lead.first_name, lead.last_name);
    const approveToken = signActionToken(lead.id, "approve");
    const correctToken = signActionToken(lead.id, "correct");
    const skipToken = signActionToken(lead.id, "skip");

    const approveUrl = `${BASE_URL}/api/leads/action?token=${encodeURIComponent(
      approveToken
    )}`;
    const correctUrl = `${BASE_URL}/lead-pipeline?leadId=${encodeURIComponent(
      lead.id
    )}&token=${encodeURIComponent(correctToken)}`;
    const skipUrl = `${BASE_URL}/api/leads/action?token=${encodeURIComponent(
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

    textParts.push(
      `LEAD: ${fullName} (${lead.company_name || "N/A"})`,
      `Email: ${lead.email}${
        lead.analysis.phone ? ` | Phone: ${lead.analysis.phone}` : ""
      }`,
      `Category: ${lead.analysis.category} | Priority: ${lead.analysis.priority.toUpperCase()}`,
      `What They Require: ${lead.analysis.requirementSummary}`,
      `Recommended Action: ${lead.analysis.recommendedAction}`,
      `--- DRAFT REPLY ---`,
      `Subject: ${lead.humanized_subject || ""}`,
      `${lead.humanized_body || ""}`,
      `OPTIONS:`,
      `- Approve & Send: ${approveUrl}`,
      `- Correct & Approve: ${correctUrl}`,
      `- Skip / Mark Spam: ${skipUrl}`,
      `============================================================`
    );

    htmlCards.push(`
      <div style="background:#FFFFFF;border:2px solid #240747;border-radius:14px;padding:20px;margin-bottom:20px;box-shadow:4px 4px 0 #240747;">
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
        <p style="margin:0 0 10px;font-size:13px;color:#5C5266;">
          <strong>Email:</strong> ${escapeHtml(lead.email)}${
      lead.analysis.phone
        ? ` &nbsp;|&nbsp; <strong>Phone:</strong> ${escapeHtml(
            lead.analysis.phone
          )}`
        : ""
    }
        </p>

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

        <div style="background:#FAF7F4;border:1px solid #D9CBBF;border-radius:10px;padding:14px;margin:12px 0;">
          <p style="margin:0 0 8px;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;color:#240747;">
            Proposed Reply Draft (From ${escapeHtml(SENDER_EMAIL)})
          </p>
          <p style="margin:0 0 8px;font-size:13px;color:#1E1926;">
            <strong>Subject:</strong> ${escapeHtml(lead.humanized_subject || "")}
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

  const filteredHtml =
    filteredOut.length > 0
      ? `<div style="background:#F0DCC8;border:2px solid #240747;border-radius:12px;padding:16px;margin-top:16px;">
          <h3 style="margin:0 0 8px;font-size:14px;color:#240747;">Filtered Out (${
            filteredOut.length
          } Paid Media / Cold Pitches / Tests)</h3>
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

  const html = `<!DOCTYPE html>
  <html>
    <body style="margin:0;padding:24px;background:#FAF7F4;font-family:'Segoe UI',Arial,sans-serif;color:#1E1926;">
      <div style="max-width:740px;margin:0 auto;">
        <div style="background:#240747;color:#F9EFE9;padding:22px 24px;border-radius:16px;border:2px solid #240747;margin-bottom:20px;">
          <div style="font-size:11px;font-weight:800;letter-spacing:0.1em;text-transform:uppercase;color:#F6851B;">
            RootedAI Lead Pipeline · Daily Analysis &amp; Approval
          </div>
          <h1 style="margin:6px 0 4px;font-size:22px;">
            ${actionableDrafts.length} Prospect Replies Ready for Your Approval
          </h1>
          <p style="margin:0;font-size:13px;color:#F0DCC8;">
            Date: ${escapeHtml(dateLabel)} &nbsp;|&nbsp; Sender: ${escapeHtml(
    SENDER_EMAIL
  )} &nbsp;|&nbsp; Sent: ${sentLeads.length} &nbsp;|&nbsp; Filtered: ${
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
            : `<div style="background:#FFFFFF;border:2px solid #240747;border-radius:14px;padding:20px;"><p style="margin:0;font-size:14px;">No new pending leads require review today.</p></div>`
        }
        ${filteredHtml}
      </div>
    </body>
  </html>`;

  const sentInfo = await sendGmailSmtp({
    to: OWNER_EMAIL,
    subject,
    text: textParts.join("\n"),
    html,
    replyTo: SENDER_EMAIL,
    fromName: "RootedAI Lead Pipeline",
  });

  console.log(
    `Approval digest email sent from ${SENDER_EMAIL} to ${OWNER_EMAIL} (${sentInfo.messageId})`
  );
}

run().catch((err) => {
  console.error("Lead pipeline run failed:", err);
  process.exit(1);
});

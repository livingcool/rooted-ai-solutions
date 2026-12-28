import net from "node:net";
import tls from "node:tls";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  callGroqJson,
  GROQ_AGENT_MODELS,
} from "@/lib/hiring/resume-analyzer";
import {
  analyzeAndDraftWithOptionalLLM,
  enrichProspect,
  packDetectedTools,
  type EnrichedProspect,
  type ProspectRow,
} from "@/lib/leads/pipeline";
import type { CrmActivity, LeadCrmData } from "@/lib/leads/crm";

export interface ImapMailboxConfig {
  label: string;
  email: string;
  password: string;
  host: string;
  port: number;
}

export interface FetchedInboundEmail {
  mailbox: string;
  uid: number;
  messageId: string;
  inReplyTo: string;
  hasUnsubscribeHeader: boolean;
  isBulkPrecedence: boolean;
  fromName: string;
  fromEmail: string;
  to: string;
  subject: string;
  dateIso: string;
  snippet: string;
}

export interface MailboxSyncReport {
  mailbox: string;
  host: string;
  ok: boolean;
  fetchedCount: number;
  matchedCount: number;
  createdCount: number;
  filteredCount: number;
  error?: string;
}

export interface InboundSyncSummary {
  mailboxReports: MailboxSyncReport[];
  checkedMessages: number;
  matchedRepliesCount: number;
  createdInboundLeadsCount: number;
  filteredOutCount: number;
  skippedCount: number;
  details: string[];
}

const FREE_EMAIL_DOMAINS = new Set([
  "gmail.com",
  "yahoo.com",
  "yahoo.co.in",
  "hotmail.com",
  "outlook.com",
  "live.com",
  "icloud.com",
  "proton.me",
  "protonmail.com",
  "rediffmail.com",
  "aol.com",
]);

const AUTOMATED_LOCAL_PARTS = [
  "noreply",
  "no-reply",
  "donotreply",
  "do-not-reply",
  "mailer-daemon",
  "postmaster",
  "bounce",
  "notifications",
  "notification",
  "alert",
  "alerts",
  "newsletter",
  "updates",
  "automated",
  "support-bot",
];

function getConfiguredImapMailboxes(): ImapMailboxConfig[] {
  const boxes: ImapMailboxConfig[] = [];
  const primaryEmail = (
    process.env.SMTP_USER ||
    process.env.TITAN_EMAIL ||
    "info@rootedai.co.in"
  ).trim();
  const primaryPass = (
    process.env.SMTP_PASS ||
    process.env.TITAN_PASSWORD ||
    process.env.TITAN_APP_PASSWORD ||
    ""
  ).trim();

  if (primaryEmail && primaryPass && !primaryEmail.toLowerCase().endsWith("@gmail.com")) {
    boxes.push({
      label: primaryEmail,
      email: primaryEmail,
      password: primaryPass,
      host: (process.env.IMAP_HOST || "imap.secureserver.net").trim(),
      port: Number(process.env.IMAP_PORT || "993") || 993,
    });
  }

  const gmailEmail = (process.env.GMAIL_EMAIL || "").trim();
  const gmailPass = (process.env.GMAIL_APP_PASSWORD || "").replace(/\s+/g, "");
  if (
    gmailEmail &&
    gmailPass &&
    gmailEmail.toLowerCase() !== primaryEmail.toLowerCase()
  ) {
    boxes.push({
      label: gmailEmail,
      email: gmailEmail,
      password: gmailPass,
      host: "imap.gmail.com",
      port: 993,
    });
  }

  return boxes;
}

function escapeImapQuoted(val: string): string {
  return `"${val.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

function decodeMimeWords(input: string): string {
  return input.replace(/=\?([^?]+)\?(B|Q)\?([^?]*)\?=/gi, (_m, _cs, enc, data) => {
    try {
      if (String(enc).toUpperCase() === "B") {
        return Buffer.from(data, "base64").toString("utf8");
      }
      const q = String(data)
        .replace(/_/g, " ")
        .replace(/=([0-9A-Fa-f]{2})/g, (_h, hex) =>
          String.fromCharCode(parseInt(hex, 16))
        );
      return Buffer.from(q, "latin1").toString("utf8");
    } catch {
      return data;
    }
  });
}

function decodeQuotedPrintable(input: string): string {
  const joined = input.replace(/=\r?\n/g, "");
  const bytes: number[] = [];
  for (let i = 0; i < joined.length; i++) {
    if (
      joined[i] === "=" &&
      i + 2 < joined.length &&
      /^[0-9A-Fa-f]{2}$/.test(joined.slice(i + 1, i + 3))
    ) {
      bytes.push(parseInt(joined.slice(i + 1, i + 3), 16));
      i += 2;
    } else {
      bytes.push(joined.charCodeAt(i) & 0xff);
    }
  }
  return Buffer.from(bytes).toString("utf8");
}

function parseHeadersBlock(rawHeaders: string): Record<string, string> {
  const unfolded = rawHeaders.replace(/\r?\n[ \t]+/g, " ");
  const out: Record<string, string> = {};
  for (const line of unfolded.split(/\r?\n/)) {
    const colon = line.indexOf(":");
    if (colon <= 0) continue;
    const key = line.slice(0, colon).trim().toLowerCase();
    const val = decodeMimeWords(line.slice(colon + 1).trim());
    if (!out[key]) {
      out[key] = val;
    }
  }
  return out;
}

function extractAddressParts(rawFrom: string): {
  name: string;
  email: string;
} {
  const emailMatch = rawFrom.match(
    /([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/
  );
  const email = (emailMatch?.[1] || "").trim().toLowerCase();
  let name = rawFrom
    .replace(/<[^>]+>/g, "")
    .replace(email, "")
    .replace(/["'<>]/g, "")
    .trim();
  if (!name && email) {
    name = email.split("@")[0].replace(/[._-]+/g, " ").trim();
  }
  return { name: name || "Prospect", email };
}

function cleanInboundSnippet(rawBody: string): string {
  let text = rawBody;

  // Handle multipart payload by preferring text/plain part
  if (/Content-Type:\s*text\/plain/i.test(text)) {
    const match = text.match(
      /Content-Type:\s*text\/plain[^\r\n]*[\s\S]*?\r?\n\r?\n([\s\S]*?)(?:\r?\n--[A-Za-z0-9'()+_,-./:=?]+|$)/i
    );
    if (match?.[1]) {
      const partHeaders = text.slice(
        Math.max(0, text.indexOf("Content-Type:") - 120),
        text.indexOf(match[1])
      );
      if (/Content-Transfer-Encoding:\s*base64/i.test(partHeaders)) {
        try {
          text = Buffer.from(match[1].replace(/\s+/g, ""), "base64").toString(
            "utf8"
          );
        } catch {
          text = match[1];
        }
      } else if (/quoted-printable/i.test(partHeaders)) {
        text = decodeQuotedPrintable(match[1]);
      } else {
        text = match[1];
      }
    }
  } else if (/=3D|=\r?\n/i.test(text)) {
    text = decodeQuotedPrintable(text);
  }

  // Strip HTML if HTML slipped through
  text = text
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ");

  // Cut off quoted previous thread lines
  const lines = text.split(/\r?\n/);
  const cleanLines: string[] = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (
      /^On .+ wrote:$/i.test(trimmed) ||
      /^-{3,}\s*Original Message\s*-{3,}/i.test(trimmed) ||
      /^From:\s.+@/i.test(trimmed)
    ) {
      break;
    }
    if (trimmed.startsWith(">")) continue;
    if (trimmed.startsWith("--") && trimmed.length <= 4) break;
    cleanLines.push(trimmed);
  }

  return cleanLines
    .join(" ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 320);
}

interface ImapPacket {
  tag: string;
  statusLine: string;
  literals: string[];
  rawLines: string[];
}

class MinimalImapClient {
  private socket: tls.TLSSocket;
  private buffer = Buffer.alloc(0);
  private pendingLiteralBytes = 0;
  private activeLiterals: string[] = [];
  private activeRawLines: string[] = [];
  private currentWaiter: {
    tag: string;
    resolve: (pkt: ImapPacket) => void;
    reject: (err: Error) => void;
  } | null = null;
  private greetingWaiter: {
    resolve: () => void;
    reject: (err: Error) => void;
  } | null = null;
  private seq = 0;

  constructor(host: string, port: number, timeoutMs = 12000) {
    const rawSocket = net.connect({
      host,
      port,
      family: 4,
    });
    rawSocket.on("error", (err) => {
      this.failPending(err instanceof Error ? err : new Error(String(err)));
    });
    this.socket = tls.connect({
      socket: rawSocket,
      servername: host,
      timeout: timeoutMs,
    });

    this.socket.setTimeout(timeoutMs, () => {
      const err = new Error(`IMAP timeout on ${host}:${port}`);
      this.failPending(err);
      this.socket.destroy();
    });

    this.socket.on("error", (err) => {
      this.failPending(err instanceof Error ? err : new Error(String(err)));
    });

    this.socket.on("data", (chunk: Buffer) => {
      this.buffer = Buffer.concat([this.buffer, chunk]);
      this.consumeBuffer();
    });
  }

  private failPending(err: Error) {
    if (this.greetingWaiter) {
      this.greetingWaiter.reject(err);
      this.greetingWaiter = null;
    }
    if (this.currentWaiter) {
      this.currentWaiter.reject(err);
      this.currentWaiter = null;
    }
  }

  private consumeBuffer() {
    while (this.buffer.length > 0) {
      if (this.pendingLiteralBytes > 0) {
        if (this.buffer.length < this.pendingLiteralBytes) {
          return;
        }
        const literalBuf = this.buffer.subarray(0, this.pendingLiteralBytes);
        this.buffer = this.buffer.subarray(this.pendingLiteralBytes);
        this.pendingLiteralBytes = 0;
        this.activeLiterals.push(literalBuf.toString("utf8"));
        continue;
      }

      const crlfIdx = this.buffer.indexOf("\r\n");
      if (crlfIdx < 0) return;

      const line = this.buffer.subarray(0, crlfIdx).toString("utf8");
      this.buffer = this.buffer.subarray(crlfIdx + 2);

      if (this.greetingWaiter && line.startsWith("* OK")) {
        const res = this.greetingWaiter.resolve;
        this.greetingWaiter = null;
        res();
        continue;
      }

      const literalMatch = line.match(/\{(\d+)\}$/);
      if (literalMatch?.[1]) {
        this.pendingLiteralBytes = Number(literalMatch[1]);
      }

      this.activeRawLines.push(line);

      if (this.currentWaiter && line.startsWith(`${this.currentWaiter.tag} `)) {
        const waiter = this.currentWaiter;
        this.currentWaiter = null;
        const pkt: ImapPacket = {
          tag: waiter.tag,
          statusLine: line,
          literals: this.activeLiterals,
          rawLines: this.activeRawLines,
        };
        this.activeLiterals = [];
        this.activeRawLines = [];
        waiter.resolve(pkt);
      }
    }
  }

  waitGreeting(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.greetingWaiter = { resolve, reject };
    });
  }

  sendCommand(cmd: string): Promise<ImapPacket> {
    this.seq += 1;
    const tag = `A${String(this.seq).padStart(3, "0")}`;
    this.activeLiterals = [];
    this.activeRawLines = [];
    return new Promise((resolve, reject) => {
      this.currentWaiter = { tag, resolve, reject };
      this.socket.write(`${tag} ${cmd}\r\n`);
    });
  }

  close() {
    try {
      if (!this.socket.destroyed && this.socket.writable) {
        this.socket.end("Z999 LOGOUT\r\n");
      } else {
        this.socket.destroy();
      }
    } catch {
      this.socket.destroy();
    }
  }
}

function formatImapDateSince(daysBack: number): string {
  const months = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];
  const d = new Date(Date.now() - daysBack * 24 * 60 * 60 * 1000);
  return `${d.getUTCDate()}-${months[d.getUTCMonth()]}-${d.getUTCFullYear()}`;
}

async function fetchRecentMessagesFromMailbox(
  box: ImapMailboxConfig,
  daysBack = 14,
  maxMessages = 35,
  socketTimeoutMs = 12000
): Promise<FetchedInboundEmail[]> {
  const client = new MinimalImapClient(box.host, box.port, socketTimeoutMs);
  try {
    await client.waitGreeting();
    const loginRes = await client.sendCommand(
      `LOGIN ${escapeImapQuoted(box.email)} ${escapeImapQuoted(box.password)}`
    );
    if (!loginRes.statusLine.includes(" OK")) {
      throw new Error(loginRes.statusLine);
    }

    const selectRes = await client.sendCommand("EXAMINE INBOX");
    if (!selectRes.statusLine.includes(" OK")) {
      throw new Error(selectRes.statusLine);
    }

    const sinceStr = formatImapDateSince(daysBack);
    const searchRes = await client.sendCommand(`UID SEARCH SINCE ${sinceStr}`);
    const searchLine = searchRes.rawLines.find((l) => l.startsWith("* SEARCH"));
    const uids = searchLine
      ? searchLine
          .replace("* SEARCH", "")
          .trim()
          .split(/\s+/)
          .map((u) => Number(u))
          .filter((n) => Number.isFinite(n) && n > 0)
      : [];

    if (uids.length === 0) {
      return [];
    }

    const recentUids = uids.slice(-maxMessages);
    const messages: FetchedInboundEmail[] = [];

    // Fetch in small batches so literals stay cleanly ordered
    for (const uid of recentUids) {
      const fetchRes = await client.sendCommand(
        `UID FETCH ${uid} (BODY.PEEK[HEADER.FIELDS (FROM TO SUBJECT DATE MESSAGE-ID IN-REPLY-TO LIST-UNSUBSCRIBE PRECEDENCE AUTO-SUBMITTED)] BODY.PEEK[TEXT]<0.2400>)`
      );
      if (!fetchRes.statusLine.includes(" OK")) continue;

      const rawHeaders = fetchRes.literals[0] || "";
      const rawBody = fetchRes.literals[1] || "";
      if (!rawHeaders.trim()) continue;

      const headers = parseHeadersBlock(rawHeaders);
      const { name, email } = extractAddressParts(headers["from"] || "");
      if (!email) continue;

      const parsedDate = headers["date"] ? new Date(headers["date"]) : new Date();
      const dateIso = Number.isNaN(parsedDate.getTime())
        ? new Date().toISOString()
        : parsedDate.toISOString();

      const precedenceVal = (headers["precedence"] || "").toLowerCase();
      const autoSubVal = (headers["auto-submitted"] || "").toLowerCase();
      const isBulkPrecedence =
        precedenceVal.includes("bulk") ||
        precedenceVal.includes("list") ||
        precedenceVal.includes("junk") ||
        (Boolean(autoSubVal) && autoSubVal !== "no");

      messages.push({
        mailbox: box.email,
        uid,
        messageId: (headers["message-id"] || "").trim(),
        inReplyTo: (headers["in-reply-to"] || "").trim(),
        hasUnsubscribeHeader: Boolean(headers["list-unsubscribe"]),
        isBulkPrecedence,
        fromName: name,
        fromEmail: email,
        to: (headers["to"] || box.email).trim(),
        subject: (headers["subject"] || "(No Subject)").trim(),
        dateIso,
        snippet: cleanInboundSnippet(rawBody),
      });
    }

    return messages;
  } finally {
    client.close();
  }
}

const NOISE_SENDER_DOMAINS = [
  "calendly.com",
  "vercel.com",
  "supabase.",
  "github.com",
  "google.com",
  "accounts.google",
  "godaddy.com",
  "secureserver.",
  "linkedin.com",
  "indeed.com",
  "naukri.com",
  "internshala.com",
  "unstop.com",
  "glassdoor.com",
  "wellfound.com",
  "stripe.com",
  "razorpay.com",
  "amazonaws.com",
  "zoho.com",
  "hubspot.com",
  "mailchimp.com",
  "sendgrid.",
  "intercom.",
  "notion.so",
  "figma.com",
  "slack.com",
  "zoom.us",
  "microsoft.com",
  "apple.com",
  "canva.com",
  "cloudflare.com",
  "namecheap.com",
  "hostinger.com",
];

function isAutomatedOrInternalSender(
  msg: FetchedInboundEmail,
  ownMailboxEmails: Set<string>
): boolean {
  const lower = msg.fromEmail.toLowerCase();
  if (ownMailboxEmails.has(lower)) return true;
  if (msg.hasUnsubscribeHeader || msg.isBulkPrecedence) return true;
  if (
    lower.endsWith("@rootedai.co.in") ||
    lower === "ganeshkhovalan2203@gmail.com" ||
    lower === "rootedaiofficial@gmail.com" ||
    lower === "ganesh.khosur@gmail.com"
  ) {
    return true;
  }
  const [localPart = "", domain = ""] = lower.split("@");
  if (AUTOMATED_LOCAL_PARTS.some((p) => localPart.includes(p))) return true;
  if (NOISE_SENDER_DOMAINS.some((d) => domain.includes(d))) return true;
  if (
    /^(delivery status|undeliverable|mail delivery|auto-?reply|security alert|verification code)/i.test(
      msg.subject
    )
  ) {
    return true;
  }
  return false;
}

export type InboundFilterCategory =
  | "legitimate_client_inquiry"
  | "job_application"
  | "marketing_solicitation"
  | "scam_phishing"
  | "transactional_receipt"
  | "spam_irrelevant";

export function classifyInboundHeuristic(msg: {
  fromEmail: string;
  subject: string;
  snippet: string;
}): { rejectReason: InboundFilterCategory | null; detail: string } {
  const text = `${msg.subject}\n${msg.snippet}`.toLowerCase();

  // 1. Job applicants / resumes / internships / career enquiries
  const jobMarkers = [
    "applying for the",
    "application for the position",
    "application for",
    "job application",
    "internship opportunity",
    "internship application",
    "seeking a position",
    "seeking employment",
    "looking for job",
    "looking for a role",
    "attached is my resume",
    "attached my resume",
    "please find my resume",
    "curriculum vitae",
    "my cv",
    "my resume",
    "cover letter",
    "recent graduate",
    "fresher looking",
    "open to work",
    "hire me",
    "candidate profile",
    "interview availability",
  ];
  const explicitlyHiringRootedAi =
    /\b(hire your|hiring your|engage rootedai|partner with rootedai|quote|proposal|build for us)\b/i.test(
      text
    );
  if (!explicitlyHiringRootedAi && jobMarkers.some((m) => text.includes(m))) {
    return {
      rejectReason: "job_application",
      detail: "Matched job/internship application keywords",
    };
  }

  // 2. Scams / Phishing / Urgent Account / Crypto / Domain Renewal Scams
  const scamMarkers = [
    "verify your account",
    "account suspended",
    "account will be closed",
    "unauthorized login",
    "reset your password",
    "claim your prize",
    "you have won",
    "lottery",
    "inheritance",
    "beneficiary",
    "urgent wire",
    "crypto investment",
    "bitcoin",
    "usdt",
    "domain expiration",
    "domain renewal notice",
    "ssl certificate expiring",
    "seo penalty",
    "search engine registration",
    "kindly confirm your banking",
  ];
  if (scamMarkers.some((m) => text.includes(m))) {
    return {
      rejectReason: "scam_phishing",
      detail: "Matched scam/phishing keywords",
    };
  }

  // 3. Cold Marketing / Vendor Pitch / SEO / Backlinks / Media Solicitations
  const marketingMarkers = [
    "unsubscribe",
    "opt out",
    "opt-out",
    "guest post",
    "backlink",
    "link exchange",
    "sponsored post",
    "seo services",
    "boost your seo",
    "rank #1",
    "first page of google",
    "lead generation agency",
    "we can bring you more",
    "we help companies scale",
    "offshore developers",
    "staff augmentation",
    "book a quick demo of our",
    "paid cover story",
    "participation fee",
    "magazine feature",
    "media kit",
    "acquire the domain",
    "list your company",
    "getting listed is free",
    "web design packages",
    "cold email",
  ];
  if (marketingMarkers.some((m) => text.includes(m))) {
    return {
      rejectReason: "marketing_solicitation",
      detail: "Matched marketing/vendor solicitation keywords",
    };
  }

  // 4. Transactional / Receipts / Alerts
  const transactionalMarkers = [
    "your otp",
    "one-time password",
    "verification code",
    "payment receipt",
    "order confirmation",
    "your invoice",
    "tax invoice",
    "subscription renewed",
    "monthly statement",
  ];
  if (transactionalMarkers.some((m) => text.includes(m))) {
    return {
      rejectReason: "transactional_receipt",
      detail: "Matched transactional alert/receipt keywords",
    };
  }

  return { rejectReason: null, detail: "" };
}

async function classifyInboundEmailWithAi(msg: FetchedInboundEmail): Promise<{
  isLegitimate: boolean;
  category: InboundFilterCategory;
  confidence: number;
  reason: string;
}> {
  const heuristic = classifyInboundHeuristic(msg);
  if (heuristic.rejectReason) {
    return {
      isLegitimate: false,
      category: heuristic.rejectReason,
      confidence: 95,
      reason: heuristic.detail,
    };
  }

  const combinedText = `${msg.subject}\n${msg.snippet}`.trim();
  if (combinedText.length < 15) {
    return {
      isLegitimate: false,
      category: "spam_irrelevant",
      confidence: 90,
      reason: "Message has insufficient inquiry content",
    };
  }

  try {
    const raw = await callGroqJson({
      model: GROQ_AGENT_MODELS[1] || GROQ_AGENT_MODELS[0],
      fallbackModels: GROQ_AGENT_MODELS,
      systemPrompt: `You are RootedAI Solutions' strict B2B Inbound Email Gatekeeper.
RootedAI builds industrial computer vision (Rooted Inspect), custom AI agents, and custom software engineering (https://www.rootedai.co.in).
Classify whether an incoming email to RootedAI's inbox is a LEGITIMATE CLIENT / BUSINESS INQUIRY.

ACCEPT (isLegitimateBusinessInquiry: true, category: "legitimate_client_inquiry") ONLY IF:
- The sender wants to explore, buy, hire RootedAI, request a demo/quote/consultation, discuss an AI/vision/software project, or follow up on an active commercial deal with RootedAI.

REJECT (isLegitimateBusinessInquiry: false) ALL OF THESE:
- "job_application": Anyone applying for a job/internship, sending a resume/CV, or asking about open positions.
- "marketing_solicitation": Agencies, freelancers, SaaS sales reps, SEO/backlink pitchers, recruiters selling staffing, event/magazine cover promos pitching RootedAI.
- "scam_phishing": Phishing, fake invoices/domain renewals, crypto/prize scams, suspicious account warnings.
- "transactional_receipt": OTPs, billing receipts, newsletters, automated notifications.
- "spam_irrelevant": Gibberish, wrong email, non-business personal chatter.

Return valid JSON ONLY:
{
  "category": "legitimate_client_inquiry" | "job_application" | "marketing_solicitation" | "scam_phishing" | "transactional_receipt" | "spam_irrelevant",
  "isLegitimateBusinessInquiry": false,
  "confidence": 0,
  "reason": "1 concise sentence"
}`,
      userPrompt: JSON.stringify({
        fromName: msg.fromName,
        fromEmail: msg.fromEmail,
        subject: msg.subject,
        snippet: msg.snippet,
      }),
      maxTokens: 350,
      functionName: "imap-inbound-classifier",
      reasoningEffort: "low",
    });

    const catRaw = String(raw.category || "").trim() as InboundFilterCategory;
    const validCategories: InboundFilterCategory[] = [
      "legitimate_client_inquiry",
      "job_application",
      "marketing_solicitation",
      "scam_phishing",
      "transactional_receipt",
      "spam_irrelevant",
    ];
    const category: InboundFilterCategory = validCategories.includes(catRaw)
      ? catRaw
      : "spam_irrelevant";
    const confidence =
      typeof raw.confidence === "number"
        ? Math.max(0, Math.min(100, Math.round(raw.confidence)))
        : 0;
    const isLegit =
      Boolean(raw.isLegitimateBusinessInquiry) &&
      category === "legitimate_client_inquiry" &&
      confidence >= 65;

    return {
      isLegitimate: isLegit,
      category,
      confidence,
      reason:
        typeof raw.reason === "string" && raw.reason.trim()
          ? raw.reason.trim()
          : "AI classified inbound message",
    };
  } catch (err) {
    // Fail-closed conservative fallback: only accept when explicit RootedAI buyer-intent exists
    const lower = combinedText.toLowerCase();
    const hasExplicitBuyerSignal =
      /\b(quote|pricing|project|demo|rooted inspect|computer vision|defect|inspection|automation|ai agent|software|proposal|consultation|requirement|budget)\b/.test(
        lower
      );
    console.warn("Inbound email AI classifier fallback:", err);
    return {
      isLegitimate: hasExplicitBuyerSignal,
      category: hasExplicitBuyerSignal
        ? "legitimate_client_inquiry"
        : "spam_irrelevant",
      confidence: hasExplicitBuyerSignal ? 70 : 80,
      reason: hasExplicitBuyerSignal
        ? "Matched explicit commercial/project keywords under AI fallback"
        : "Rejected non-commercial message under strict fallback",
    };
  }
}

export async function syncInboundEmailsToCrm(
  supabase: SupabaseClient,
  options?: {
    daysBack?: number;
    maxMessagesPerBox?: number;
    socketTimeoutMs?: number;
  }
): Promise<InboundSyncSummary> {
  const boxes = getConfiguredImapMailboxes();
  if (boxes.length === 0) {
    return {
      mailboxReports: [],
      checkedMessages: 0,
      matchedRepliesCount: 0,
      createdInboundLeadsCount: 0,
      filteredOutCount: 0,
      skippedCount: 0,
      details: ["No IMAP mailboxes configured on server."],
    };
  }

  const { data: rawProspects, error: fetchErr } = await supabase
    .from("prospects")
    .select("*")
    .order("created_at", { ascending: false });
  if (fetchErr) {
    throw new Error(`Failed to load prospects for IMAP sync: ${fetchErr.message}`);
  }

  const { data: appEmailRows } = await supabase
    .from("applications")
    .select("email");
  const candidateEmails = new Set<string>(
    ((appEmailRows || []) as Array<{ email?: string | null }>)
      .map((r) => (r.email || "").trim().toLowerCase())
      .filter(Boolean)
  );

  const prospects = ((rawProspects || []) as ProspectRow[]).map(enrichProspect);
  const byEmail = new Map<string, EnrichedProspect>();
  const byDomain = new Map<string, EnrichedProspect[]>();
  const seenMsgIds = new Set<string>();

  for (const p of prospects) {
    const em = (p.email || "").trim().toLowerCase();
    if (em && !em.endsWith("@lead.rootedai.local")) {
      byEmail.set(em, p);
      const dom = em.split("@")[1];
      if (dom && !FREE_EMAIL_DOMAINS.has(dom)) {
        const list = byDomain.get(dom) || [];
        list.push(p);
        byDomain.set(dom, list);
      }
    }
    for (const mid of p.crm.inboundMessageIds || []) {
      seenMsgIds.add(mid.toLowerCase());
    }
  }

  const ownEmails = new Set(boxes.map((b) => b.email.toLowerCase()));
  const mailboxReports: MailboxSyncReport[] = [];
  const details: string[] = [];
  let checkedMessages = 0;
  let matchedRepliesCount = 0;
  let createdInboundLeadsCount = 0;
  let filteredOutCount = 0;
  let skippedCount = 0;

  for (const box of boxes) {
    let boxFetched = 0;
    let boxMatched = 0;
    let boxCreated = 0;
    let boxFiltered = 0;

    try {
      const messages = await fetchRecentMessagesFromMailbox(
        box,
        options?.daysBack ?? 14,
        options?.maxMessagesPerBox ?? 35,
        options?.socketTimeoutMs ?? 12000
      );
      boxFetched = messages.length;
      checkedMessages += messages.length;

      for (const msg of messages) {
        if (isAutomatedOrInternalSender(msg, ownEmails)) {
          skippedCount += 1;
          continue;
        }

        const dedupKey = (
          msg.messageId ||
          `${msg.fromEmail}::${msg.subject}::${msg.dateIso.slice(0, 16)}`
        ).toLowerCase();

        if (seenMsgIds.has(dedupKey)) {
          skippedCount += 1;
          continue;
        }
        seenMsgIds.add(dedupKey);

        // 1. Match existing lead by exact email or unique corporate domain
        let matched: EnrichedProspect | undefined = byEmail.get(msg.fromEmail);
        if (!matched) {
          const dom = msg.fromEmail.split("@")[1];
          if (dom && !FREE_EMAIL_DOMAINS.has(dom)) {
            const domainMatches = byDomain.get(dom) || [];
            if (domainMatches.length === 1) {
              matched = domainMatches[0];
            }
          }
        }

        const replyActivity: CrmActivity = {
          id: `imap-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          timestamp: msg.dateIso,
          type: "email_reply",
          summary: `[Inbox: ${msg.mailbox}] "${msg.subject}" — ${
            msg.snippet || "No preview text"
          }`,
        };

        if (matched) {
          const prevIds = matched.crm.inboundMessageIds || [];
          const nextStage =
            matched.crm.crmStage === "new_lead" ||
            matched.crm.crmStage === "contacted"
              ? "replied"
              : matched.crm.crmStage;
          const nextStatus =
            matched.status === "pending" ||
            matched.status === "drafted" ||
            matched.status === "queued" ||
            matched.status === "sent"
              ? "replied"
              : matched.status;

          const updatedCrm: LeadCrmData = {
            ...matched.crm,
            crmStage: nextStage,
            inboundMessageIds: [dedupKey, ...prevIds].slice(0, 40),
            activities: [replyActivity, ...matched.crm.activities].slice(0, 50),
          };

          const { data: updRow, error: updErr } = await supabase
            .from("prospects")
            .update({
              status: nextStatus,
              detected_tools: packDetectedTools(
                matched.tools,
                matched.analysis,
                updatedCrm
              ),
              updated_at: new Date().toISOString(),
            })
            .eq("id", matched.id)
            .select()
            .single();

          if (!updErr && updRow) {
            const enrichedUpd = enrichProspect(updRow as ProspectRow);
            byEmail.set(enrichedUpd.email.toLowerCase(), enrichedUpd);
            matchedRepliesCount += 1;
            boxMatched += 1;
            details.push(
              `Matched reply from ${msg.fromEmail} (${matched.first_name}): "${msg.subject}"`
            );
          }
          continue;
        }

        // 2. Skip job candidates from Hiring pipeline
        if (candidateEmails.has(msg.fromEmail)) {
          filteredOutCount += 1;
          boxFiltered += 1;
          details.push(
            `Filtered ${msg.fromEmail} (existing job candidate in Hiring pipeline): "${msg.subject}"`
          );
          continue;
        }

        // 3. Strict Gate (Heuristics + AI Intent Classifier): only create CRM leads for legitimate business inquiries
        const gate = await classifyInboundEmailWithAi(msg);
        if (!gate.isLegitimate) {
          filteredOutCount += 1;
          boxFiltered += 1;
          details.push(
            `Filtered ${msg.fromEmail} [${gate.category}]: "${msg.subject}" (${gate.reason})`
          );
          continue;
        }

        // 4. Auto-create new legitimate Inbound Lead
        const nameTokens = msg.fromName.split(/\s+/).filter(Boolean);
        const firstName = nameTokens[0] || "Inbound";
        const lastName = nameTokens.slice(1).join(" ") || null;
        const dom = msg.fromEmail.split("@")[1] || "";
        const inferredCompany =
          dom && !FREE_EMAIL_DOMAINS.has(dom)
            ? dom.split(".")[0].replace(/^./, (c) => c.toUpperCase())
            : null;

        const baseRow: ProspectRow = {
          id: crypto.randomUUID(),
          first_name: firstName,
          last_name: lastName,
          email: msg.fromEmail,
          company_name: inferredCompany,
          website: dom && !FREE_EMAIL_DOMAINS.has(dom) ? `https://${dom}` : null,
          detected_tools: [],
          pain_point: `Inbound Email (${msg.subject})\n\n${msg.snippet}`.trim(),
          status: "replied",
          humanized_subject: null,
          humanized_body: null,
          sent_at: null,
          created_at: msg.dateIso,
          updated_at: new Date().toISOString(),
        };

        const aiResult = await analyzeAndDraftWithOptionalLLM(baseRow, {
          name: msg.fromName,
          email: msg.fromEmail,
          company: inferredCompany,
          message: baseRow.pain_point,
          created_at: msg.dateIso,
        });

        // Respect solicitation/junk classifier: skip auto-creating pure solicitations
        if (!aiResult.analysis.isActionable && aiResult.analysis.priority === "spam") {
          skippedCount += 1;
          continue;
        }

        const crm: LeadCrmData = {
          crmStage: "replied",
          leadType: "inbound",
          dealValue: 0,
          currency: "INR",
          owner: "Ganesh K",
          leadSource: `Inbound Email (${msg.mailbox})`,
          nextFollowUpAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
          convertedAt: null,
          inboundMessageIds: [dedupKey],
          activities: [
            replyActivity,
            {
              id: `imap-crt-${Date.now()}`,
              timestamp: msg.dateIso,
              type: "created",
              summary: `Auto-created from inbound email to ${msg.mailbox}`,
            },
          ],
        };

        const { data: insRow, error: insErr } = await supabase
          .from("prospects")
          .insert({
            first_name: firstName,
            last_name: lastName,
            email: msg.fromEmail,
            company_name: inferredCompany,
            website: baseRow.website,
            pain_point: baseRow.pain_point,
            status: "replied",
            humanized_subject: aiResult.subject,
            humanized_body: aiResult.body,
            detected_tools: packDetectedTools(
              aiResult.tools,
              {
                ...aiResult.analysis,
                source: "inbound_email",
              },
              crm
            ),
          })
          .select()
          .single();

        if (!insErr && insRow) {
          const enrichedNew = enrichProspect(insRow as ProspectRow);
          byEmail.set(enrichedNew.email.toLowerCase(), enrichedNew);
          createdInboundLeadsCount += 1;
          boxCreated += 1;
          details.push(
            `New inbound lead created from ${msg.fromEmail}: "${msg.subject}"`
          );
        }
      }

      mailboxReports.push({
        mailbox: box.email,
        host: box.host,
        ok: true,
        fetchedCount: boxFetched,
        matchedCount: boxMatched,
        createdCount: boxCreated,
        filteredCount: boxFiltered,
      });
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      mailboxReports.push({
        mailbox: box.email,
        host: box.host,
        ok: false,
        fetchedCount: boxFetched,
        matchedCount: boxMatched,
        createdCount: boxCreated,
        filteredCount: boxFiltered,
        error: errMsg,
      });
      details.push(`Mailbox ${box.email} (${box.host}) skipped: ${errMsg}`);
    }
  }

  return {
    mailboxReports,
    checkedMessages,
    matchedRepliesCount,
    createdInboundLeadsCount,
    filteredOutCount,
    skippedCount,
    details,
  };
}

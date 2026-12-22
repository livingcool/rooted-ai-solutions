import nodemailer from "npm:nodemailer@6.9.13";

export const DEFAULT_BCC_EMAILS = [
  "ganeshkhovalan2203@gmail.com",
  "rootedaiofficial@gmail.com",
] as const;

export interface SendEdgeEmailOptions {
  fromLabel?: string;
  to: string | string[];
  cc?: string | string[];
  bcc?: string | string[];
  replyTo?: string;
  subject: string;
  text?: string;
  html?: string;
}

function normalizeList(input?: string | string[]): string[] {
  if (!input) return [];
  const raw = Array.isArray(input) ? input : input.split(/[,;]+/);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    const cleaned = String(item || "").trim();
    if (!cleaned || !cleaned.includes("@")) continue;
    const lower = cleaned.toLowerCase();
    if (seen.has(lower)) continue;
    seen.add(lower);
    out.push(cleaned);
  }
  return out;
}

async function sendWithTransport(params: {
  host: string;
  port: number;
  user: string;
  pass: string;
  fromLabel: string;
  toList: string[];
  ccList: string[];
  bccList: string[];
  replyTo: string;
  subject: string;
  text?: string;
  html?: string;
}) {
  const transporter = nodemailer.createTransport({
    host: params.host,
    port: params.port,
    secure: params.port === 465,
    auth: {
      user: params.user,
      pass: params.pass,
    },
  });

  await transporter.sendMail({
    from: `${params.fromLabel} <${params.user}>`,
    replyTo: params.replyTo,
    to: params.toList,
    ...(params.ccList.length > 0 ? { cc: params.ccList } : {}),
    ...(params.bccList.length > 0 ? { bcc: params.bccList } : {}),
    subject: params.subject,
    ...(params.text !== undefined ? { text: params.text } : {}),
    ...(params.html !== undefined ? { html: params.html } : {}),
  });
}

export async function sendEdgeEmail(options: SendEdgeEmailOptions): Promise<void> {
  const primaryUser = (
    Deno.env.get("SMTP_USER") ||
    Deno.env.get("TITAN_EMAIL") ||
    Deno.env.get("GMAIL_USER") ||
    Deno.env.get("GMAIL_EMAIL") ||
    "info@rootedai.co.in"
  ).trim();

  const rawDirectPass =
    Deno.env.get("SMTP_PASS") ||
    Deno.env.get("TITAN_PASSWORD") ||
    Deno.env.get("TITAN_APP_PASSWORD") ||
    "";
  const rawLegacyPass = Deno.env.get("GMAIL_APP_PASSWORD") || "";
  const isPrimaryGmail = primaryUser.toLowerCase().endsWith("@gmail.com");
  const primaryPass = rawDirectPass
    ? rawDirectPass.trim()
    : isPrimaryGmail
    ? rawLegacyPass.replace(/\s+/g, "")
    : rawLegacyPass.trim();

  if (!primaryUser || !primaryPass) {
    throw new Error("Missing SMTP_USER / SMTP_PASS (or TITAN_EMAIL / TITAN_PASSWORD) secrets.");
  }

  const configuredHost = (Deno.env.get("SMTP_HOST") || "").trim();
  const primaryHost =
    configuredHost &&
    !(
      configuredHost.toLowerCase() === "smtp.titan.email" &&
      primaryUser.toLowerCase().endsWith("@rootedai.co.in")
    )
      ? configuredHost
      : isPrimaryGmail
      ? "smtp.gmail.com"
      : "smtpout.secureserver.net";
  const parsedPort = Number(Deno.env.get("SMTP_PORT") || "465");
  const primaryPort = Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 465;

  const toList = normalizeList(options.to);
  if (toList.length === 0) {
    throw new Error("Missing valid recipient email address.");
  }
  const toLowerSet = new Set(toList.map((e) => e.toLowerCase()));
  const ccList = normalizeList(options.cc).filter(
    (e) => !toLowerSet.has(e.toLowerCase())
  );
  const excludedForBcc = new Set([
    ...toLowerSet,
    ...ccList.map((e) => e.toLowerCase()),
  ]);
  const bccList = normalizeList([
    ...DEFAULT_BCC_EMAILS,
    ...normalizeList(options.bcc),
  ]).filter((e) => !excludedForBcc.has(e.toLowerCase()));

  const fromLabel = options.fromLabel || "RootedAI Solutions";
  const replyTo = (options.replyTo || primaryUser).trim();

  try {
    await sendWithTransport({
      host: primaryHost,
      port: primaryPort,
      user: primaryUser,
      pass: primaryPass,
      fromLabel,
      toList,
      ccList,
      bccList,
      replyTo,
      subject: options.subject,
      text: options.text,
      html: options.html,
    });
  } catch (primaryErr) {
    const gmailUser = (
      Deno.env.get("GMAIL_EMAIL") ||
      Deno.env.get("GMAIL_USER") ||
      ""
    ).trim();
    const gmailPass = (Deno.env.get("GMAIL_APP_PASSWORD") || "").replace(/\s+/g, "");
    if (!gmailUser || !gmailPass || gmailUser.toLowerCase() === primaryUser.toLowerCase()) {
      throw primaryErr;
    }
    const primaryMsg = primaryErr instanceof Error ? primaryErr.message : String(primaryErr);
    console.warn(
      `Primary Edge SMTP (${primaryHost}:${primaryPort}) failed: ${primaryMsg}. Falling back to Gmail (${gmailUser}).`
    );
    await sendWithTransport({
      host: "smtp.gmail.com",
      port: 465,
      user: gmailUser,
      pass: gmailPass,
      fromLabel,
      toList,
      ccList,
      bccList,
      replyTo,
      subject: options.subject,
      text: options.text,
      html: options.html,
    });
  }
}

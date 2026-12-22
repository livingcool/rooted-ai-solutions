import net from "node:net";
import tls from "node:tls";

export interface SendGmailOptions {
  to: string;
  cc?: string | string[];
  bcc?: string | string[];
  subject: string;
  text: string;
  html?: string;
  replyTo?: string;
  fromName?: string;
}

export interface SendGmailResult {
  success: boolean;
  from: string;
  to: string;
  cc?: string[];
  bcc?: string[];
  messageId: string;
}

const BASIC_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const DEFAULT_BCC_EMAILS = [
  "ganeshkhovalan2203@gmail.com",
  "rootedaiofficial@gmail.com",
] as const;

export function normalizeEmailRecipients(
  input?: string | string[] | null,
  excludeEmails?: string | string[]
): string[] {
  if (!input) return [];
  const rawList = Array.isArray(input) ? input : input.split(/[,;]+/);
  const excludedSet = new Set(
    (Array.isArray(excludeEmails)
      ? excludeEmails
      : excludeEmails
      ? [excludeEmails]
      : []
    )
      .map((e) => String(e || "").trim().toLowerCase())
      .filter(Boolean)
  );
  const seen = new Set<string>();
  const out: string[] = [];

  for (const raw of rawList) {
    const cleaned = String(raw || "").trim().replace(/^<|>$/g, "");
    if (!cleaned || !BASIC_EMAIL_REGEX.test(cleaned)) continue;
    const lower = cleaned.toLowerCase();
    if (excludedSet.has(lower)) continue;
    if (seen.has(lower)) continue;
    seen.add(lower);
    out.push(cleaned);
  }
  return out;
}

export const DEFAULT_SENDER_EMAIL = "info@rootedai.co.in";

interface SmtpCredentials {
  email: string;
  password: string;
  host: string;
  port: number;
}

function getSmtpCredentials(): SmtpCredentials {
  const email = (
    process.env.SMTP_USER ||
    process.env.TITAN_EMAIL ||
    process.env.GMAIL_EMAIL ||
    DEFAULT_SENDER_EMAIL
  ).trim();

  const rawDirectPass =
    process.env.SMTP_PASS ||
    process.env.TITAN_PASSWORD ||
    process.env.TITAN_APP_PASSWORD ||
    "";
  const rawLegacyPass = process.env.GMAIL_APP_PASSWORD || "";

  const isGmail = email.toLowerCase().endsWith("@gmail.com");
  const password = rawDirectPass
    ? rawDirectPass.trim()
    : isGmail
    ? rawLegacyPass.replace(/\s+/g, "")
    : rawLegacyPass.trim();

  const configuredHost = (process.env.SMTP_HOST || "").trim();
  const host =
    configuredHost &&
    !(
      configuredHost.toLowerCase() === "smtp.titan.email" &&
      email.toLowerCase().endsWith("@rootedai.co.in")
    )
      ? configuredHost
      : isGmail
      ? "smtp.gmail.com"
      : "smtpout.secureserver.net";

  const parsedPort = Number(process.env.SMTP_PORT || "465");
  const port = Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 465;

  if (!email || !password) {
    throw new Error(
      "Missing SMTP_USER / SMTP_PASS (or TITAN_EMAIL / TITAN_PASSWORD or GMAIL_EMAIL / GMAIL_APP_PASSWORD) environment variables."
    );
  }

  return { email, password, host, port };
}

function getGmailFallbackCredentials(primaryEmail: string): SmtpCredentials | null {
  const gmailEmail = (process.env.GMAIL_EMAIL || "").trim();
  const gmailPass = (process.env.GMAIL_APP_PASSWORD || "").replace(/\s+/g, "");
  if (!gmailEmail || !gmailPass) return null;
  if (gmailEmail.toLowerCase() === primaryEmail.toLowerCase()) return null;
  return {
    email: gmailEmail,
    password: gmailPass,
    host: "smtp.gmail.com",
    port: 465,
  };
}

function encodeMimeHeader(value: string): string {
  if (/^[\x20-\x7E]*$/.test(value)) {
    return value;
  }
  return `=?UTF-8?B?${Buffer.from(value, "utf8").toString("base64")}?=`;
}

function wrapBase64(input: string): string {
  const b64 = Buffer.from(input, "utf8").toString("base64");
  return b64.match(/.{1,76}/g)?.join("\r\n") ?? b64;
}

function buildMimeMessage(
  fromEmail: string,
  fromName: string,
  options: SendGmailOptions,
  messageId: string,
  toEmail: string,
  ccList: string[],
  replyToEmail: string
): string {
  const boundary = `----=_RootedAI_${Date.now()}_${Math.random()
    .toString(36)
    .slice(2, 10)}`;

  const headers = [
    `From: ${encodeMimeHeader(fromName)} <${fromEmail}>`,
    `To: <${toEmail}>`,
    ...(ccList.length > 0
      ? [`Cc: ${ccList.map((addr) => `<${addr}>`).join(", ")}`]
      : []),
    `Subject: ${encodeMimeHeader(options.subject)}`,
    `Reply-To: <${replyToEmail}>`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: ${messageId}`,
    `MIME-Version: 1.0`,
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
  ];

  const parts = [
    `--${boundary}`,
    `Content-Type: text/plain; charset="UTF-8"`,
    `Content-Transfer-Encoding: base64`,
    ``,
    wrapBase64(options.text),
  ];

  if (options.html) {
    parts.push(
      `--${boundary}`,
      `Content-Type: text/html; charset="UTF-8"`,
      `Content-Transfer-Encoding: base64`,
      ``,
      wrapBase64(options.html)
    );
  }

  parts.push(`--${boundary}--`, ``);

  return `${headers.join("\r\n")}\r\n\r\n${parts.join("\r\n")}`;
}

async function sendViaSmtp(
  creds: SmtpCredentials,
  options: SendGmailOptions,
  defaultReplyTo?: string
): Promise<SendGmailResult> {
  const { email: fromEmail, password: smtpPassword, host: smtpHost, port: smtpPort } = creds;
  const toEmail = options.to.trim();
  if (!toEmail || !toEmail.includes("@")) {
    throw new Error(`Invalid recipient email address: "${options.to}"`);
  }
  const ccList = normalizeEmailRecipients(options.cc, toEmail);
  const bccInput = [
    ...DEFAULT_BCC_EMAILS,
    ...(Array.isArray(options.bcc)
      ? options.bcc
      : options.bcc
      ? [options.bcc]
      : []),
  ];
  const bccList = normalizeEmailRecipients(bccInput, [toEmail, ...ccList]);
  const allRecipients = [toEmail, ...ccList, ...bccList];
  const replyToEmail = (options.replyTo || defaultReplyTo || fromEmail).trim();
  const fromName = options.fromName || "RootedAI Solutions";
  const fromDomain = fromEmail.includes("@")
    ? fromEmail.split("@")[1]
    : "rootedai.co.in";
  const messageId = `<${Date.now()}.${Math.random()
    .toString(36)
    .slice(2, 10)}@${fromDomain}>`;
  const mimePayload = buildMimeMessage(
    fromEmail,
    fromName,
    options,
    messageId,
    toEmail,
    ccList,
    replyToEmail
  );

  return new Promise<SendGmailResult>((resolve, reject) => {
    let settled = false;
    let buffer = "";
    let step = 0;
    let rcptIndex = 0;

    const useImplicitTls = smtpPort === 465;
    const rawTcpSock = net.connect({
      host: smtpHost,
      port: smtpPort,
      family: 4,
    });
    let activeSock: net.Socket | tls.TLSSocket = useImplicitTls
      ? tls.connect({
          socket: rawTcpSock,
          servername: smtpHost,
        })
      : rawTcpSock;

    const fail = (err: Error) => {
      if (settled) return;
      settled = true;
      if (!rawTcpSock.destroyed) rawTcpSock.destroy();
      if (!activeSock.destroyed) activeSock.destroy();
      reject(err);
    };

    rawTcpSock.on("error", (err) => fail(err));

    const sendLine = (line: string) => {
      if (!activeSock.destroyed && activeSock.writable) {
        activeSock.write(`${line}\r\n`);
      }
    };

    const attachListeners = (sock: net.Socket | tls.TLSSocket) => {
      sock.setTimeout(25000);
      sock.on("timeout", () => fail(new Error(`SMTP connection timed out (${smtpHost}:${smtpPort}).`)));
      sock.on("error", (err) => fail(err));

      sock.on("data", (chunk: Buffer) => {
        buffer += chunk.toString("utf8");
        if (!buffer.endsWith("\n")) return;

        const lines = buffer.trimEnd().split(/\r?\n/);
        buffer = "";
        const lastLine = lines[lines.length - 1] || "";
        const code = lastLine.slice(0, 3);
        const isComplete = lastLine.charAt(3) === " " || lastLine.length === 3;
        if (!isComplete) return;

        if (step === 0 && code === "220") {
          step = useImplicitTls ? 1 : 10;
          sendLine("EHLO rootedai.co.in");
        } else if (step === 10 && code === "250") {
          step = 11;
          sendLine("STARTTLS");
        } else if (step === 11 && code === "220") {
          step = 1;
          const plainSock = activeSock as net.Socket;
          plainSock.removeAllListeners("data");
          plainSock.removeAllListeners("timeout");
          plainSock.removeAllListeners("error");
          const tlsSock = tls.connect({
            socket: plainSock,
            servername: smtpHost,
          });
          activeSock = tlsSock;
          attachListeners(tlsSock);
          tlsSock.on("secureConnect", () => {
            sendLine("EHLO rootedai.co.in");
          });
        } else if (step === 1 && code === "250") {
          step = 2;
          sendLine("AUTH LOGIN");
        } else if (step === 2 && code === "334") {
          step = 3;
          sendLine(Buffer.from(fromEmail, "utf8").toString("base64"));
        } else if (step === 3 && code === "334") {
          step = 4;
          sendLine(Buffer.from(smtpPassword, "utf8").toString("base64"));
        } else if (step === 4 && code === "235") {
          step = 5;
          sendLine(`MAIL FROM:<${fromEmail}>`);
        } else if (step === 5 && code === "250") {
          step = 6;
          rcptIndex = 0;
          sendLine(`RCPT TO:<${allRecipients[rcptIndex]}>`);
        } else if (step === 6 && (code === "250" || code === "251")) {
          rcptIndex += 1;
          if (rcptIndex < allRecipients.length) {
            sendLine(`RCPT TO:<${allRecipients[rcptIndex]}>`);
          } else {
            step = 7;
            sendLine("DATA");
          }
        } else if (step === 7 && code === "354") {
          step = 8;
          if (!activeSock.destroyed && activeSock.writable) {
            activeSock.write(`${mimePayload}\r\n.\r\n`);
          }
        } else if (step === 8 && code === "250") {
          step = 9;
          sendLine("QUIT");
          settled = true;
          activeSock.end();
          resolve({
            success: true,
            from: fromEmail,
            to: toEmail,
            cc: ccList.length > 0 ? ccList : undefined,
            bcc: bccList.length > 0 ? bccList : undefined,
            messageId,
          });
        } else if (step === 9) {
          // Ignore post-QUIT close banner
        } else {
          fail(new Error(`SMTP error at step ${step} (${smtpHost}:${smtpPort}): ${lastLine}`));
        }
      });
    };

    attachListeners(activeSock);
  });
}

/**
 * Sends an email via GoDaddy / Titan / SMTP (smtpout.secureserver.net:465 over IPv4 TLS by default,
 * or configurable SMTP_HOST/SMTP_PORT), automatically falling back to Gmail SMTP if configured and primary fails.
 */
export async function sendGmail(
  options: SendGmailOptions
): Promise<SendGmailResult> {
  const primary = getSmtpCredentials();
  try {
    return await sendViaSmtp(primary, options);
  } catch (primaryErr) {
    const primaryMsg =
      primaryErr instanceof Error ? primaryErr.message : String(primaryErr);
    const fallback = getGmailFallbackCredentials(primary.email);
    if (!fallback) {
      throw primaryErr;
    }
    console.warn(
      `Primary SMTP (${primary.host}:${primary.port} as ${primary.email}) failed: ${primaryMsg}. Falling back to Gmail SMTP (${fallback.email}).`
    );
    try {
      return await sendViaSmtp(fallback, options, primary.email);
    } catch (fallbackErr) {
      const fallbackMsg =
        fallbackErr instanceof Error ? fallbackErr.message : String(fallbackErr);
      throw new Error(
        `Primary SMTP failed (${primaryMsg}); Gmail fallback failed (${fallbackMsg})`
      );
    }
  }
}

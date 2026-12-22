import net from "node:net";
import tls from "node:tls";

export interface SendGmailOptions {
  to: string;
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
  messageId: string;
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
  messageId: string
): string {
  const boundary = `----=_RootedAI_${Date.now()}_${Math.random()
    .toString(36)
    .slice(2, 10)}`;

  const headers = [
    `From: ${encodeMimeHeader(fromName)} <${fromEmail}>`,
    `To: <${options.to}>`,
    `Subject: ${encodeMimeHeader(options.subject)}`,
    `Reply-To: <${options.replyTo || fromEmail}>`,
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

/**
 * Sends an email via GoDaddy / Titan / SMTP (smtpout.secureserver.net:465 over TLS by default,
 * or configurable SMTP_HOST/SMTP_PORT / Gmail fallback) using info@rootedai.co.in.
 */
export async function sendGmail(
  options: SendGmailOptions
): Promise<SendGmailResult> {
  const {
    email: fromEmail,
    password: smtpPassword,
    host: smtpHost,
    port: smtpPort,
  } = getSmtpCredentials();
  const fromName = options.fromName || "RootedAI Solutions";
  const fromDomain = fromEmail.includes("@")
    ? fromEmail.split("@")[1]
    : "rootedai.co.in";
  const messageId = `<${Date.now()}.${Math.random()
    .toString(36)
    .slice(2, 10)}@${fromDomain}>`;
  const mimePayload = buildMimeMessage(fromEmail, fromName, options, messageId);

  return new Promise<SendGmailResult>((resolve, reject) => {
    let settled = false;
    let buffer = "";
    let step = 0;

    const useImplicitTls = smtpPort === 465;
    let activeSock: net.Socket | tls.TLSSocket = useImplicitTls
      ? tls.connect({
          socket: net.connect({
            host: smtpHost,
            port: smtpPort,
            autoSelectFamily: true,
          }),
          servername: smtpHost,
        })
      : net.connect({
          host: smtpHost,
          port: smtpPort,
          autoSelectFamily: true,
        });

    const fail = (err: Error) => {
      if (settled) return;
      settled = true;
      activeSock.destroy();
      reject(err);
    };

    const sendLine = (line: string) => {
      if (!activeSock.destroyed && activeSock.writable) {
        activeSock.write(`${line}\r\n`);
      }
    };

    const attachListeners = (sock: net.Socket | tls.TLSSocket) => {
      sock.setTimeout(25000);
      sock.on("timeout", () => fail(new Error("SMTP connection timed out.")));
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
          sendLine(`RCPT TO:<${options.to}>`);
        } else if (step === 6 && code === "250") {
          step = 7;
          sendLine("DATA");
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
            to: options.to,
            messageId,
          });
        } else if (step === 9) {
          // Ignore post-QUIT close banner
        } else {
          fail(new Error(`SMTP error at step ${step}: ${lastLine}`));
        }
      });
    };

    attachListeners(activeSock);
  });
}

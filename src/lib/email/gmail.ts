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

function getGmailCredentials(): { email: string; appPassword: string } {
  const email = process.env.GMAIL_EMAIL || "rootedaiofficial@gmail.com";
  const rawPass = process.env.GMAIL_APP_PASSWORD || "";
  const appPassword = rawPass.replace(/\s+/g, "");

  if (!email || !appPassword) {
    throw new Error(
      "Missing GMAIL_EMAIL or GMAIL_APP_PASSWORD environment variables."
    );
  }

  return { email, appPassword };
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
 * Sends an email via Gmail SMTP (smtp.gmail.com:465 over IPv4 TLS)
 * using the configured rootedaiofficial@gmail.com app password.
 */
export async function sendGmail(
  options: SendGmailOptions
): Promise<SendGmailResult> {
  const { email: fromEmail, appPassword } = getGmailCredentials();
  const fromName = options.fromName || "RootedAI Solutions";
  const fromDomain = fromEmail.includes("@") ? fromEmail.split("@")[1] : "gmail.com";
  const messageId = `<${Date.now()}.${Math.random()
    .toString(36)
    .slice(2, 10)}@${fromDomain}>`;
  const mimePayload = buildMimeMessage(fromEmail, fromName, options, messageId);

  return new Promise<SendGmailResult>((resolve, reject) => {
    let settled = false;
    let buffer = "";
    let step = 0;

    const rawSocket = net.connect({
      host: "smtp.gmail.com",
      port: 465,
      family: 4,
    });
    const sock = tls.connect({
      socket: rawSocket,
      servername: "smtp.gmail.com",
    });

    sock.setTimeout(20000);

    const fail = (err: Error) => {
      if (settled) return;
      settled = true;
      sock.destroy();
      reject(err);
    };

    sock.on("timeout", () => fail(new Error("Gmail SMTP connection timed out.")));
    sock.on("error", (err) => fail(err));

    const sendLine = (line: string) => {
      if (!sock.destroyed && sock.writable) {
        sock.write(`${line}\r\n`);
      }
    };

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
        step = 1;
        sendLine("EHLO rootedai.co.in");
      } else if (step === 1 && code === "250") {
        step = 2;
        sendLine("AUTH LOGIN");
      } else if (step === 2 && code === "334") {
        step = 3;
        sendLine(Buffer.from(fromEmail, "utf8").toString("base64"));
      } else if (step === 3 && code === "334") {
        step = 4;
        sendLine(Buffer.from(appPassword, "utf8").toString("base64"));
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
        if (!sock.destroyed && sock.writable) {
          sock.write(`${mimePayload}\r\n.\r\n`);
        }
      } else if (step === 8 && code === "250") {
        step = 9;
        sendLine("QUIT");
        settled = true;
        sock.end();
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
  });
}

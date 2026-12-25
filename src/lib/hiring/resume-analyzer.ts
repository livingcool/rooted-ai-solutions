import crypto from "node:crypto";
import zlib from "node:zlib";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/leads/pipeline";
import {
  GROQ_RATE_SPECS,
  recordServerGroqHeaders,
  reserveServerGroqSlot,
} from "@/lib/ai/groq-gateway";

export const MAX_RESUME_BYTES = 8 * 1024 * 1024; // 8 MB
export const ALLOWED_RESUME_EXTENSIONS = ["pdf", "docx", "txt", "md"] as const;

export const EmailIntentSchema = z.enum([
  "screening_call",
  "interview_invite",
  "technical_challenge",
  "talent_pool",
  "polite_pass",
  "custom",
]);

export type EmailIntent = z.infer<typeof EmailIntentSchema>;

export const JobRecordSchema = z.object({
  id: z.string().uuid(),
  title: z.string().min(1),
  description: z.string().default(""),
  requirements: z.array(z.string()).nullable().optional(),
  type: z.string().optional().default("Full-time"),
  location: z.string().optional().default("Remote"),
  salary_range: z.string().nullable().optional(),
  department: z.string().nullable().optional(),
  is_active: z.boolean().nullable().optional(),
});

export type JobRecord = z.infer<typeof JobRecordSchema>;

export const ResumeInsightSchema = z.object({
  candidate: z.object({
    fullName: z.string().default("Candidate"),
    email: z.string().nullable().default(null),
    allEmailsFound: z.array(z.string()).default([]),
    phone: z.string().nullable().default(null),
    location: z.string().nullable().default(null),
    currentTitle: z.string().nullable().default(null),
    yearsOfExperience: z.string().nullable().default(null),
    linkedinUrl: z.string().nullable().default(null),
    githubUrl: z.string().nullable().default(null),
    portfolioUrl: z.string().nullable().default(null),
  }),
  scores: z.object({
    matchScore: z.number().min(0).max(100),
    nerdScore: z.number().min(0).max(100),
    experienceFitScore: z.number().min(0).max(100),
    technicalDepthScore: z.number().min(0).max(100),
    roleAlignmentScore: z.number().min(0).max(100).optional(),
    executionProofScore: z.number().min(0).max(100).optional(),
  }),
  recommendation: z.enum(["Strong Hire", "Hire", "Maybe", "Pass"]),
  executiveSummary: z.string(),
  reasonsToSelect: z
    .array(
      z.object({
        point: z.string(),
        proof: z.string(),
      })
    )
    .default([]),
  reasonsToReject: z
    .array(
      z.object({
        point: z.string(),
        consequence: z.string(),
        severity: z
          .enum(["Dealbreaker", "Moderate", "Minor"])
          .default("Moderate"),
        hiddenRisk: z.boolean().default(false),
      })
    )
    .default([]),
  noRejectReasonFound: z.boolean().default(false),
  roleAlignment: z.object({
    matchedRequirements: z.array(z.string()).default([]),
    missingRequirements: z.array(z.string()).default([]),
    transferableStrengths: z.array(z.string()).default([]),
  }),
  keyStrengths: z
    .array(
      z.object({
        title: z.string(),
        evidence: z.string(),
      })
    )
    .default([]),
  risksAndGaps: z
    .array(
      z.object({
        area: z.string(),
        detail: z.string(),
        severity: z.enum(["High", "Medium", "Low"]).default("Medium"),
      })
    )
    .default([]),
  experienceHighlights: z
    .array(
      z.object({
        roleOrProject: z.string(),
        impact: z.string(),
        relevanceToRole: z.string(),
      })
    )
    .default([]),
  suggestedInterviewQuestions: z
    .array(
      z.object({
        question: z.string(),
        focusArea: z.string(),
      })
    )
    .default([]),
  suggestedEmail: z.object({
    subject: z.string(),
    body: z.string(),
  }),
});

export type ResumeInsight = z.infer<typeof ResumeInsightSchema>;

export const SendCandidateEmailSchema = z.object({
  to: z.string().trim().email("Please enter a valid recipient email address"),
  cc: z
    .union([
      z.array(z.string().trim().email("Invalid CC email address")).max(20),
      z.string().trim().max(1000),
    ])
    .optional(),
  subject: z.string().trim().min(1, "Subject is required").max(300),
  body: z.string().trim().min(5, "Email body is required").max(15000),
  html: z.string().max(50000).optional(),
  candidateName: z.string().trim().max(150).optional(),
  jobTitle: z.string().trim().max(200).optional(),
  replyTo: z.string().trim().email().optional().or(z.literal("")),
});

export const DraftCandidateEmailSchema = z.object({
  jobId: z.string().uuid("Invalid role ID"),
  intent: EmailIntentSchema,
  candidateName: z.string().trim().max(150).optional(),
  candidateEmail: z.string().trim().max(200).optional(),
  executiveSummary: z.string().trim().max(4000).optional(),
  matchedRequirements: z.array(z.string()).max(20).optional(),
  missingRequirements: z.array(z.string()).max(20).optional(),
  recommendation: z.string().trim().max(50).optional(),
  customInstructions: z.string().trim().max(1500).optional(),
});

export interface ExtractedResumeContent {
  text: string;
  emails: string[];
  links: string[];
  pageCount: number | null;
  fileType: string;
}

const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const URL_REGEX = /https?:\/\/[^\s)>"'\]<]+/gi;

function decodeXmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(Number(dec)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) =>
      String.fromCharCode(parseInt(hex, 16))
    );
}

/**
 * Minimal ZIP central-directory reader for extracting XML entries from `.docx` buffers
 * without adding external compression dependencies.
 */
function extractZipXmlEntries(buffer: Buffer): Map<string, string> {
  const entries = new Map<string, string>();
  const eocdSignature = 0x06054b50;
  let eocdOffset = -1;

  for (let i = buffer.length - 22; i >= Math.max(0, buffer.length - 65557); i--) {
    if (buffer.readUInt32LE(i) === eocdSignature) {
      eocdOffset = i;
      break;
    }
  }

  if (eocdOffset === -1) {
    throw new Error("Invalid DOCX archive: End of Central Directory not found.");
  }

  const centralDirSize = buffer.readUInt32LE(eocdOffset + 12);
  const centralDirOffset = buffer.readUInt32LE(eocdOffset + 16);
  let cursor = centralDirOffset;
  const end = centralDirOffset + centralDirSize;

  while (cursor + 46 <= end && cursor + 46 <= buffer.length) {
    if (buffer.readUInt32LE(cursor) !== 0x02014b50) break;

    const compressionMethod = buffer.readUInt16LE(cursor + 10);
    const compressedSize = buffer.readUInt32LE(cursor + 20);
    const fileNameLen = buffer.readUInt16LE(cursor + 28);
    const extraLen = buffer.readUInt16LE(cursor + 30);
    const commentLen = buffer.readUInt16LE(cursor + 32);
    const localHeaderOffset = buffer.readUInt32LE(cursor + 42);

    const fileName = buffer
      .subarray(cursor + 46, cursor + 46 + fileNameLen)
      .toString("utf8");

    cursor += 46 + fileNameLen + extraLen + commentLen;

    const isRelevantXml =
      fileName === "word/document.xml" ||
      /^word\/(header|footer)\d*\.xml$/.test(fileName) ||
      /^word\/_rels\/.*\.rels$/.test(fileName);

    if (!isRelevantXml || localHeaderOffset + 30 > buffer.length) continue;
    if (buffer.readUInt32LE(localHeaderOffset) !== 0x04034b50) continue;

    const localNameLen = buffer.readUInt16LE(localHeaderOffset + 26);
    const localExtraLen = buffer.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const dataEnd = dataStart + compressedSize;
    if (dataEnd > buffer.length) continue;

    const rawSlice = buffer.subarray(dataStart, dataEnd);
    let content: Buffer;
    if (compressionMethod === 0) {
      content = rawSlice;
    } else if (compressionMethod === 8) {
      content = zlib.inflateRawSync(rawSlice);
    } else {
      continue;
    }

    entries.set(fileName, content.toString("utf8"));
  }

  return entries;
}

function extractTextFromDocxBuffer(buffer: Buffer): { text: string; links: string[] } {
  const xmlEntries = extractZipXmlEntries(buffer);
  const docXml = xmlEntries.get("word/document.xml");
  if (!docXml) {
    throw new Error("Could not locate word/document.xml inside DOCX file.");
  }

  const orderedXml = [
    ...Array.from(xmlEntries.entries())
      .filter(([name]) => /^word\/header\d*\.xml$/.test(name))
      .map(([, xml]) => xml),
    docXml,
    ...Array.from(xmlEntries.entries())
      .filter(([name]) => /^word\/footer\d*\.xml$/.test(name))
      .map(([, xml]) => xml),
  ];

  const textParts = orderedXml.map((xml) =>
    decodeXmlEntities(
      xml
        .replace(/<w:tab\b[^>]*\/>/g, "\t")
        .replace(/<w:(br|cr)\b[^>]*\/>/g, "\n")
        .replace(/<\/w:p>/g, "\n")
        .replace(/<\/w:tr>/g, "\n")
        .replace(/<\/w:tc>/g, "  ")
        .replace(/<[^>]+>/g, "")
    )
  );

  const links: string[] = [];
  for (const [name, xml] of xmlEntries.entries()) {
    if (!name.endsWith(".rels")) continue;
    const targetMatches = xml.matchAll(/Target="([^"]+)"/g);
    for (const match of targetMatches) {
      const target = decodeXmlEntities(match[1] || "");
      if (target.startsWith("mailto:") || target.startsWith("http")) {
        links.push(target);
      }
    }
  }

  const text = textParts
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return { text, links };
}

function collectEmails(sources: string[]): string[] {
  const seen = new Set<string>();
  const ordered: string[] = [];

  for (const src of sources) {
    if (!src) continue;
    const cleaned = src.replace(/^mailto:/i, "").split("?")[0];
    const matches = cleaned.match(EMAIL_REGEX) || [];
    for (const raw of matches) {
      const normalized = raw.trim().toLowerCase();
      if (
        normalized.endsWith(".png") ||
        normalized.endsWith(".jpg") ||
        normalized.endsWith(".jpeg") ||
        normalized.endsWith(".svg") ||
        normalized.includes("example.com")
      ) {
        continue;
      }
      if (!seen.has(normalized)) {
        seen.add(normalized);
        ordered.push(normalized);
      }
    }
  }

  return ordered;
}

function collectLinks(sources: string[]): string[] {
  const seen = new Set<string>();
  const ordered: string[] = [];

  for (const src of sources) {
    if (!src) continue;
    const matches = src.match(URL_REGEX) || [];
    for (const raw of matches) {
      const cleaned = raw.replace(/[),.;]+$/, "");
      if (!seen.has(cleaned)) {
        seen.add(cleaned);
        ordered.push(cleaned);
      }
    }
  }

  return ordered;
}

/**
 * Ensures lightweight canvas/geometry globals required by pdfjs-dist when
 * native `@napi-rs/canvas` is unavailable in serverless Linux bundles,
 * then lazily loads `pdf-parse`.
 */
async function loadPdfParseClass() {
  const g = globalThis as Record<string, unknown>;
  if (typeof g.DOMMatrix === "undefined") {
    g.DOMMatrix = class DOMMatrixPolyfill {
      a = 1;
      b = 0;
      c = 0;
      d = 1;
      e = 0;
      f = 0;
      constructor(init?: number[]) {
        if (Array.isArray(init) && init.length >= 6) {
          this.a = init[0] ?? 1;
          this.b = init[1] ?? 0;
          this.c = init[2] ?? 0;
          this.d = init[3] ?? 1;
          this.e = init[4] ?? 0;
          this.f = init[5] ?? 0;
        }
      }
      multiply() {
        return new DOMMatrixPolyfill();
      }
      translate() {
        return new DOMMatrixPolyfill();
      }
      scale() {
        return new DOMMatrixPolyfill();
      }
      invertSelf() {
        return this;
      }
    };
  }
  if (typeof g.ImageData === "undefined") {
    g.ImageData = class ImageDataPolyfill {
      width: number;
      height: number;
      data: Uint8ClampedArray;
      constructor(width: number, height: number) {
        this.width = width;
        this.height = height;
        this.data = new Uint8ClampedArray(width * height * 4);
      }
    };
  }
  if (typeof g.Path2D === "undefined") {
    g.Path2D = class Path2DPolyfill {};
  }

  const mod = await import("pdf-parse");
  return mod.PDFParse;
}

/**
 * Extracts readable text, embedded links, and email addresses from PDF, DOCX, TXT, or MD resumes.
 */
export async function extractResumeContent(
  buffer: Buffer,
  fileName: string
): Promise<ExtractedResumeContent> {
  const ext = fileName.split(".").pop()?.toLowerCase() || "";
  if (!ALLOWED_RESUME_EXTENSIONS.includes(ext as (typeof ALLOWED_RESUME_EXTENSIONS)[number])) {
    throw new Error("Unsupported file format. Please upload a PDF, DOCX, TXT, or MD resume.");
  }

  let text = "";
  let rawLinks: string[] = [];
  let pageCount: number | null = null;

  if (ext === "pdf") {
    const PDFParse = await loadPdfParseClass();
    const parser = new PDFParse({ data: new Uint8Array(buffer) });
    try {
      const [textResult, infoResult] = await Promise.all([
        parser.getText({ parseHyperlinks: true }),
        parser.getInfo({ parsePageInfo: true }).catch((err) => {
          console.error("PDF metadata link extraction skipped:", err);
          return null;
        }),
      ]);
      text = textResult.text || "";
      pageCount = textResult.total || null;
      if (infoResult?.pages) {
        for (const page of infoResult.pages) {
          for (const link of page.links || []) {
            if (link.url) rawLinks.push(link.url);
          }
        }
      }
    } finally {
      await parser.destroy().catch((err) => {
        console.error("PDFParse destroy warning:", err);
      });
    }
  } else if (ext === "docx") {
    const docx = extractTextFromDocxBuffer(buffer);
    text = docx.text;
    rawLinks = docx.links;
  } else {
    text = buffer.toString("utf8");
  }

  const normalizedText = text.replace(/\r\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if (normalizedText.length < 25) {
    throw new Error(
      "Could not extract readable text from this resume. If this is a scanned image PDF, please upload a text-based PDF or DOCX."
    );
  }

  const emails = collectEmails([...rawLinks, normalizedText]);
  const links = collectLinks([...rawLinks, normalizedText]);

  return {
    text: normalizedText,
    emails,
    links,
    pageCount,
    fileType: ext.toUpperCase(),
  };
}

function clampScore(value: unknown, fallback = 50): number {
  const num = typeof value === "number" ? value : Number(value);
  if (Number.isNaN(num)) return fallback;
  return Math.max(0, Math.min(100, Math.round(num)));
}

function extractPhoneFallback(text: string): string | null {
  const match = text.match(
    /(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3,5}\)?[\s.-]?)\d{3,4}[\s.-]?\d{4}/
  );
  return match ? match[0].trim() : null;
}

function findUrlByHost(links: string[], hostFragment: string): string | null {
  return links.find((url) => url.toLowerCase().includes(hostFragment)) || null;
}

async function logAiUsage(params: {
  model: string;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
    prompt_tokens_details?: {
      cached_tokens?: number;
    };
  };
  functionName: string;
  status: "success" | "error";
}): Promise<void> {
  try {
    const supabase = getSupabaseAdmin();
    await supabase.from("ai_usage_logs").insert({
      provider: "groq",
      model: params.model,
      input_tokens: params.usage?.prompt_tokens ?? 0,
      output_tokens: params.usage?.completion_tokens ?? 0,
      total_tokens: params.usage?.total_tokens ?? 0,
      cached_tokens: params.usage?.prompt_tokens_details?.cached_tokens ?? 0,
      function_name: params.functionName,
      status: params.status,
    });
  } catch (err) {
    console.error("Failed to insert ai_usage_logs entry:", err);
  }
}

export class GroqRateLimitError extends Error {
  retryAfterSeconds: number;
  constructor(message: string, retryAfterSeconds: number) {
    super(message);
    this.name = "GroqRateLimitError";
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export const GROQ_SCREENING_MODELS = [
  "openai/gpt-oss-120b",
  "qwen/qwen3.8-27b",
  "openai/gpt-oss-20b",
] as const;

export const GROQ_AGENT_MODELS = [
  "openai/gpt-oss-120b",
  "qwen/qwen3.8-27b",
  "openai/gpt-oss-20b",
] as const;

const modelCooldownUntil = new Map<string, number>();

function cleanJsonResponseText(rawContent: string): string {
  const withoutThink = rawContent
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .replace(/```json\s*/gi, "")
    .replace(/```/g, "")
    .trim();
  const firstBrace = withoutThink.indexOf("{");
  const lastBrace = withoutThink.lastIndexOf("}");
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    return withoutThink.slice(firstBrace, lastBrace + 1);
  }
  return withoutThink;
}

async function callGeminiJsonFallback(params: {
  apiKey: string;
  systemPrompt: string;
  userPrompt: string;
  maxTokens: number;
}): Promise<Record<string, unknown>> {
  const geminiModels = ["gemini-2.5-flash", "gemini-2.0-flash"];
  let lastErr: Error | null = null;
  for (const gm of geminiModels) {
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${gm}:generateContent?key=${encodeURIComponent(
        params.apiKey
      )}`;
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: params.systemPrompt }] },
          contents: [{ role: "user", parts: [{ text: params.userPrompt }] }],
          generationConfig: {
            temperature: 0.2,
            maxOutputTokens: Math.max(1024, params.maxTokens),
            responseMimeType: "application/json",
          },
        }),
      });
      if (!res.ok) {
        const txt = await res.text();
        lastErr = new Error(`Gemini ${gm} error (${res.status}): ${txt}`);
        continue;
      }
      const data = (await res.json()) as {
        candidates?: Array<{
          content?: { parts?: Array<{ text?: string }> };
        }>;
      };
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text || "";
      if (!text.trim()) {
        lastErr = new Error(`Gemini ${gm} returned empty output.`);
        continue;
      }
      return JSON.parse(cleanJsonResponseText(text)) as Record<string, unknown>;
    } catch (err) {
      lastErr = err instanceof Error ? err : new Error(String(err));
    }
  }
  throw lastErr || new Error("Gemini fallback failed.");
}

function parseRetrySeconds(rawError: string, retryHeader: string | null): number {
  const fromHeader = retryHeader ? Number(retryHeader) : NaN;
  if (!Number.isNaN(fromHeader) && fromHeader > 0) {
    return Math.ceil(fromHeader);
  }
  const minSecMatch = rawError.match(/try again in\s+(\d+)m([\d.]+)s/i);
  if (minSecMatch?.[1] && minSecMatch?.[2]) {
    const mins = Number(minSecMatch[1]);
    const secs = Number(minSecMatch[2]);
    if (!Number.isNaN(mins) && !Number.isNaN(secs)) {
      return Math.ceil(mins * 60 + secs);
    }
  }
  const secMatch = rawError.match(/try again in\s+([\d.]+)s/i);
  if (secMatch?.[1]) {
    const parsed = Number(secMatch[1]);
    if (!Number.isNaN(parsed) && parsed > 0) {
      return Math.ceil(parsed);
    }
  }
  return 20;
}

function sanitizeStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const junkKeys = new Set([
    "matchedrequirements",
    "missingrequirements",
    "transferablestrengths",
    "keystrengths",
    "risksandgaps",
    ":",
    "",
  ]);
  const out: string[] = [];
  for (const rawItem of value) {
    const str = String(rawItem ?? "")
      .replace(/^[\s"'[\],:]+|[\s"'[\],:]+$/g, "")
      .trim();
    if (!str || junkKeys.has(str.toLowerCase())) continue;
    out.push(str);
  }
  return out;
}

async function callSingleGroqModel(params: {
  groqKey: string;
  model: string;
  systemPrompt: string;
  userPrompt: string;
  maxTokens: number;
  functionName: string;
  reasoningEffort?: "low" | "medium" | "high";
}): Promise<Record<string, unknown>> {
  const inputTokenEst =
    Math.ceil((params.systemPrompt.length + params.userPrompt.length) / 3.2) + 300;
  const modelTpm = GROQ_RATE_SPECS[params.model]?.tpm;
  const effectiveMaxTokens = modelTpm
    ? Math.max(600, Math.min(params.maxTokens, modelTpm - inputTokenEst - 350))
    : params.maxTokens;
  const estimatedTokens = inputTokenEst + Math.min(effectiveMaxTokens, 900);
  const slot = await reserveServerGroqSlot(params.model, estimatedTokens);
  if (!slot.allowed) {
    if (slot.blockedReason === "rpd_exhausted") {
      throw new GroqRateLimitError(
        `Daily request quota exhausted for ${params.model}.`,
        60
      );
    }
    throw new GroqRateLimitError(
      `Groq TPM/queue busy for ${params.model}.`,
      15
    );
  }

  const payload: Record<string, unknown> = {
    model: params.model,
    messages: [
      { role: "system", content: params.systemPrompt },
      { role: "user", content: params.userPrompt },
    ],
    temperature: 0.2,
    max_completion_tokens: effectiveMaxTokens,
    response_format: { type: "json_object" },
  };

  if (params.model.startsWith("openai/gpt-oss")) {
    payload.reasoning_effort = params.reasoningEffort || "medium";
    payload.include_reasoning = false;
  }

  const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${params.groqKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const errText = await response.text();
    const isRateLimit = response.status === 429 || response.status === 413;
    const waitSec = isRateLimit
      ? parseRetrySeconds(errText, response.headers.get("retry-after"))
      : null;
    await recordServerGroqHeaders(
      params.model,
      response,
      waitSec ? waitSec * 1000 : null
    );
    await logAiUsage({
      model: params.model,
      functionName: params.functionName,
      status: "error",
    });
    if (isRateLimit && waitSec !== null) {
      throw new GroqRateLimitError(
        `Groq rate/token limit reached for ${params.model}. Retry in ${waitSec}s.`,
        waitSec
      );
    }
    throw new Error(`Groq API error (${response.status}): ${errText}`);
  }

  await recordServerGroqHeaders(params.model, response);

  const json = (await response.json()) as {
    error?: { message?: string };
    choices?: Array<{ message?: { content?: string } }>;
    usage?: {
      prompt_tokens?: number;
      completion_tokens?: number;
      total_tokens?: number;
      prompt_tokens_details?: {
        cached_tokens?: number;
      };
    };
  };

  if (json.error) {
    await logAiUsage({
      model: params.model,
      functionName: params.functionName,
      status: "error",
    });
    throw new Error(json.error.message || "Groq returned an error");
  }

  await logAiUsage({
    model: params.model,
    usage: json.usage,
    functionName: params.functionName,
    status: "success",
  });

  const rawContent = json.choices?.[0]?.message?.content || "";
  const cleaned = cleanJsonResponseText(rawContent);
  return JSON.parse(cleaned) as Record<string, unknown>;
}

export async function callGroqJson(params: {
  model: string;
  systemPrompt: string;
  userPrompt: string;
  maxTokens: number;
  functionName: string;
  fallbackModels?: readonly string[];
  reasoningEffort?: "low" | "medium" | "high";
}): Promise<Record<string, unknown>> {
  const groqKey = process.env.GROQ_API_KEY;
  const geminiKey =
    process.env.GEMINI_API_KEY || process.env.GOOGLE_AI_API_KEY || "";
  if (!groqKey) {
    if (geminiKey) {
      return callGeminiJsonFallback({
        apiKey: geminiKey,
        systemPrompt: params.systemPrompt,
        userPrompt: params.userPrompt,
        maxTokens: params.maxTokens,
      });
    }
    throw new Error("Missing GROQ_API_KEY environment variable on server.");
  }

  const now = Date.now();
  const baseCandidates = Array.from(
    new Set([params.model, ...(params.fallbackModels || [])])
  );
  // Prioritize models not currently in a rate-limit cooldown window
  const readyModels = baseCandidates.filter(
    (m) => (modelCooldownUntil.get(m) ?? 0) <= now
  );
  const cooledModels = baseCandidates
    .filter((m) => (modelCooldownUntil.get(m) ?? 0) > now)
    .sort(
      (a, b) =>
        (modelCooldownUntil.get(a) ?? 0) - (modelCooldownUntil.get(b) ?? 0)
    );
  const orderedCandidates = [...readyModels, ...cooledModels];

  let shortestRateLimitErr: GroqRateLimitError | null = null;
  let shortestRateModel: string | null = null;
  let lastRecoverableErr: Error | null = null;

  for (const candidateModel of orderedCandidates) {
    try {
      const result = await callSingleGroqModel({
        groqKey,
        model: candidateModel,
        systemPrompt: params.systemPrompt,
        userPrompt: params.userPrompt,
        maxTokens: params.maxTokens,
        functionName: params.functionName,
        reasoningEffort: params.reasoningEffort,
      });
      modelCooldownUntil.delete(candidateModel);
      return result;
    } catch (err) {
      if (err instanceof GroqRateLimitError) {
        modelCooldownUntil.set(
          candidateModel,
          Date.now() + err.retryAfterSeconds * 1000
        );
        if (
          !shortestRateLimitErr ||
          err.retryAfterSeconds < shortestRateLimitErr.retryAfterSeconds
        ) {
          shortestRateLimitErr = err;
          shortestRateModel = candidateModel;
        }
        console.warn(
          `Groq limit on ${candidateModel} (${err.retryAfterSeconds}s), switching to next model...`
        );
        continue;
      }
      const message = err instanceof Error ? err.message : String(err);
      const isAuthFailure =
        message.includes("(401)") || message.includes("(403)");
      if (isAuthFailure) {
        throw err;
      }
      if (message.includes("(404)") || message.includes("model_not_found")) {
        modelCooldownUntil.set(candidateModel, Date.now() + 3600_000);
      }
      // Recoverable model issues (e.g. 400 json_validate_failed, 5xx, truncated JSON)
      lastRecoverableErr =
        err instanceof Error ? err : new Error(message || "Groq model error");
      console.warn(
        `Recoverable error on ${candidateModel} (${lastRecoverableErr.message}), trying next fallback model...`
      );
    }
  }

  // Automatic short wait & retry once if a model recovers within <= 12s
  if (
    shortestRateLimitErr &&
    shortestRateModel &&
    shortestRateLimitErr.retryAfterSeconds <= 12
  ) {
    const waitMs = (shortestRateLimitErr.retryAfterSeconds + 0.5) * 1000;
    console.warn(
      `All Groq models busy; waiting ${Math.ceil(waitMs / 1000)}s to retry ${shortestRateModel}...`
    );
    await new Promise((res) => setTimeout(res, waitMs));
    try {
      const retryResult = await callSingleGroqModel({
        groqKey,
        model: shortestRateModel,
        systemPrompt: params.systemPrompt,
        userPrompt: params.userPrompt,
        maxTokens: params.maxTokens,
        functionName: params.functionName,
        reasoningEffort: params.reasoningEffort,
      });
      modelCooldownUntil.delete(shortestRateModel);
      return retryResult;
    } catch (retryErr) {
      if (retryErr instanceof GroqRateLimitError) {
        shortestRateLimitErr = retryErr;
      }
    }
  }

  // Cross-provider fallback to Google Gemini if key is configured
  if (geminiKey) {
    try {
      console.warn("All Groq models hit limits; falling back to Google Gemini.");
      return await callGeminiJsonFallback({
        apiKey: geminiKey,
        systemPrompt: params.systemPrompt,
        userPrompt: params.userPrompt,
        maxTokens: params.maxTokens,
      });
    } catch (gemErr) {
      console.warn("Gemini fallback also failed:", gemErr);
    }
  }

  if (shortestRateLimitErr) {
    throw shortestRateLimitErr;
  }
  if (lastRecoverableErr) {
    throw lastRecoverableErr;
  }
  throw new Error("All AI models are currently busy. Please retry shortly.");
}

function clampBounded(value: unknown, min: number, max: number, fallback: number): number {
  const num = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

function calibrateTalentMatchScore(params: {
  roleAlignmentScore: number;
  executionProofScore: number;
  technicalDepthScore: number;
  nerdScore: number;
  experienceFitScore: number;
  talentSpikeBonus: number;
  credibilityPenalty: number;
  hasDealbreaker: boolean;
}): {
  matchScore: number;
  recommendation: ResumeInsight["recommendation"];
} {
  const weighted =
    params.roleAlignmentScore * 0.30 +
    params.executionProofScore * 0.25 +
    params.technicalDepthScore * 0.20 +
    params.nerdScore * 0.15 +
    params.experienceFitScore * 0.10;

  let calibrated = clampScore(
    Math.round(weighted + params.talentSpikeBonus - params.credibilityPenalty),
    50
  );
  if (params.hasDealbreaker && calibrated >= 70) {
    calibrated = 67;
  }

  const recommendation: ResumeInsight["recommendation"] =
    calibrated >= 84 && !params.hasDealbreaker
      ? "Strong Hire"
      : calibrated >= 70 && !params.hasDealbreaker
      ? "Hire"
      : calibrated >= 50
      ? "Maybe"
      : "Pass";

  return { matchScore: calibrated, recommendation };
}

/**
 * Generates comprehensive role-specific candidate insights and an initial outreach draft.
 */
export async function analyzeResumeForRole(
  extracted: ExtractedResumeContent,
  job: JobRecord
): Promise<ResumeInsight> {
  const requirementsList = job.requirements?.filter(Boolean) || [];
  const truncatedResume = extracted.text.slice(0, 9500);
  const topLinks = extracted.links.slice(0, 15);
  const hasGithubOrPortfolio = topLinks.some((u) =>
    /github\.com|gitlab\.com|huggingface\.co|kaggle\.com|vercel\.app|netlify\.app|linkedin\.com/i.test(u)
  );

  const systemPrompt = `You are RootedAI's Principal Technical Talent Scout & Bar-Raiser.
Your job is to spot genuine high-signal engineering builders (including hidden gems with non-traditional or junior backgrounds who ship real systems) and separate them from buzzword-stuffed, tutorial-only, or unverified resumes.

Evaluate 5 independent dimensions on the FULL 0-100 precision scale. NEVER cluster candidates on lazy round numbers like 68, 75, or 78 — use exact calibrated integers (e.g., 91, 83, 72, 61, 43) anchored to evidence:
- 90-100: Exceptional outlier — verifiable production/shipped systems, quantified metrics (latency/accuracy/users/scale), deep architecture & undeniable builder drive.
- 75-89: Strong hireable contender — solid end-to-end builds, clear core stack mastery (credit adjacent equivalents like Flask<->FastAPI or TensorRT<->ONNX), verifiable links.
- 58-74: Promising / uneven — real curiosity or partial stack fit, needs technical probing on depth or missing production tools.
- 40-57: Weak/surface signal — mostly coursework, generic Kaggle/MNIST/tutorial clones, vague claims with little shipped proof.
- 0-39: Clear mismatch or unsubstantiated buzzwords.

Scoring dimensions (0-100 each):
1) "roleAlignmentScore": Depth on the target role's core requirements & adjacent transferable mastery.
2) "executionProofScore": Real shipped/deployed systems, quantified impact, hardware/edge/API ownership, verifiable live demos or repos (vs toy clones).
3) "technicalDepthScore": First-principles engineering, system architecture, optimization, benchmarks, debugging rigor.
4) "nerdScore": Obsessive builder curiosity — self-initiated projects beyond coursework, OSS PRs, hackathons won/built, technical experiments, active GitHub/HuggingFace/portfolio.
5) "experienceFitScore": Ownership trajectory, clarity of engineering impact, and role/location fit.

Adjustments (require concrete resume evidence):
- "talentSpikeBonus" (0 to 8): ONLY for unmistakable builder spikes (shipped production/edge AI, impactful OSS, research/hackathon wins, extraordinary self-taught output despite junior title).
- "credibilityPenalty" (0 to 15): ONLY for concrete red flags (buzzword soup with zero metrics, claiming live/OSS projects with zero verifiable links, copy-paste tutorial resumes, inconsistent dates/claims).

Rules for comparable boxes:
- "reasonsToSelect": 2-4 concrete talent signals citing specific projects, metrics, repos, or architectures from the resume.
- "reasonsToReject": 1-4 substantive gaps or hidden risks (missing production ownership, unverified scale, missing repo links, tutorial-only depth, location/type mismatch) + "consequence" if hired anyway. Do NOT nitpick trivial tool syntax when equivalent mastery is proven. If truly zero risks exist, set "noRejectReasonFound": true and "reasonsToReject": [].

Return valid JSON only matching this schema:
{
  "candidate": {
    "fullName": string,
    "email": string | null,
    "phone": string | null,
    "location": string | null,
    "currentTitle": string | null,
    "yearsOfExperience": string | null,
    "linkedinUrl": string | null,
    "githubUrl": string | null,
    "portfolioUrl": string | null
  },
  "scores": {
    "roleAlignmentScore": number (0-100),
    "executionProofScore": number (0-100),
    "technicalDepthScore": number (0-100),
    "nerdScore": number (0-100),
    "experienceFitScore": number (0-100),
    "talentSpikeBonus": number (0-8),
    "credibilityPenalty": number (0-15)
  },
  "executiveSummary": string (2-3 sharp sentences explaining why they stand out or fall short, citing concrete proof),
  "reasonsToSelect": [{ "point": string, "proof": string }],
  "reasonsToReject": [{ "point": string, "consequence": string, "severity": "Dealbreaker" | "Moderate" | "Minor", "hiddenRisk": boolean }],
  "noRejectReasonFound": boolean,
  "transferableStrengths": string[],
  "experienceHighlights": [{ "roleOrProject": string, "impact": string, "relevanceToRole": string }],
  "suggestedInterviewQuestions": [{ "question": string, "focusArea": string }],
  "suggestedEmail": { "subject": string, "body": string }
}`;

  const userPrompt = JSON.stringify({
    targetRole: {
      title: job.title,
      department: job.department || "General",
      type: job.type,
      location: job.location,
      salaryRange: job.salary_range || null,
      description: job.description.slice(0, 1200),
      requirements: requirementsList.slice(0, 15),
    },
    detectedEmailsInResume: extracted.emails,
    detectedLinksInResume: topLinks,
    hasVerifiableLinks: hasGithubOrPortfolio,
    resumeText: truncatedResume,
  });

  const raw = await callGroqJson({
    model: GROQ_SCREENING_MODELS[0],
    fallbackModels: GROQ_SCREENING_MODELS.slice(1),
    systemPrompt,
    userPrompt,
    maxTokens: 1650,
    functionName: "admin-resume-screener",
    reasoningEffort: "medium",
  });

  const rawCandidate = (raw.candidate ?? {}) as Record<string, unknown>;
  const rawScores = (raw.scores ?? {}) as Record<string, unknown>;
  const rawAlignment = (raw.roleAlignment ?? {}) as Record<string, unknown>;
  const rawEmailDraft = (raw.suggestedEmail ?? {}) as Record<string, unknown>;

  const aiEmail =
    typeof rawEmailDraft === "object" &&
    typeof rawCandidate.email === "string" &&
    EMAIL_REGEX.test(rawCandidate.email)
      ? rawCandidate.email.trim().toLowerCase()
      : null;

  const allEmails = Array.from(
    new Set([...(aiEmail ? [aiEmail] : []), ...extracted.emails])
  );
  const primaryEmail = extracted.emails[0] || aiEmail || null;

  const fallbackScore = clampScore(rawScores.matchScore, 55);
  const roleAlignmentScore = clampScore(rawScores.roleAlignmentScore, fallbackScore);
  const executionProofScore = clampScore(
    rawScores.executionProofScore,
    clampScore(rawScores.technicalDepthScore, fallbackScore)
  );
  const technicalDepthScore = clampScore(
    rawScores.technicalDepthScore,
    executionProofScore
  );
  const nerdScore = clampScore(rawScores.nerdScore, 50);
  const experienceFitScore = clampScore(rawScores.experienceFitScore, fallbackScore);
  const talentSpikeBonus = clampBounded(rawScores.talentSpikeBonus, 0, 8, 0);
  const credibilityPenalty = clampBounded(rawScores.credibilityPenalty, 0, 15, 0);
  const candidateName =
    typeof rawCandidate.fullName === "string" && rawCandidate.fullName.trim()
      ? rawCandidate.fullName.trim()
      : "Candidate";

  const transferableStrengths = sanitizeStringList(
    raw.transferableStrengths ?? rawAlignment.transferableStrengths
  );

  const reasonsToSelect = Array.isArray(raw.reasonsToSelect)
    ? raw.reasonsToSelect
        .filter((item): item is Record<string, unknown> =>
          Boolean(item && typeof item === "object")
        )
        .map((item) => ({
          point: String(item.point ?? "").trim(),
          proof: String(item.proof ?? "").trim(),
        }))
        .filter((item) => item.point.length > 0)
    : [];

  const reasonsToReject = Array.isArray(raw.reasonsToReject)
    ? raw.reasonsToReject
        .filter((item): item is Record<string, unknown> =>
          Boolean(item && typeof item === "object")
        )
        .map((item) => ({
          point: String(item.point ?? "").trim(),
          consequence: String(item.consequence ?? "").trim(),
          severity:
            item.severity === "Dealbreaker" ||
            item.severity === "Moderate" ||
            item.severity === "Minor"
              ? item.severity
              : ("Moderate" as const),
          hiddenRisk: Boolean(item.hiddenRisk),
        }))
        .filter((item) => item.point.length > 0)
    : [];

  const hasDealbreaker = reasonsToReject.some((r) => r.severity === "Dealbreaker");
  const { matchScore, recommendation } = calibrateTalentMatchScore({
    roleAlignmentScore,
    executionProofScore,
    technicalDepthScore,
    nerdScore,
    experienceFitScore,
    talentSpikeBonus,
    credibilityPenalty,
    hasDealbreaker,
  });

  const parsedKeyStrengths = reasonsToSelect.map((r) => ({
    title: r.point,
    evidence: r.proof,
  }));

  const parsedRisksAndGaps = reasonsToReject.map((r) => ({
    area: r.point,
    detail: r.consequence,
    severity:
      r.severity === "Dealbreaker"
        ? ("High" as const)
        : r.severity === "Minor"
        ? ("Low" as const)
        : ("Medium" as const),
  }));

  const matchedRequirements = reasonsToSelect.map((r) => r.point);
  const missingRequirements = reasonsToReject.map((r) => r.point);

  const normalized = {
    candidate: {
      fullName: candidateName,
      email: primaryEmail,
      allEmailsFound: allEmails,
      phone:
        typeof rawCandidate.phone === "string" && rawCandidate.phone.trim()
          ? rawCandidate.phone.trim()
          : extractPhoneFallback(extracted.text),
      location:
        typeof rawCandidate.location === "string" && rawCandidate.location.trim()
          ? rawCandidate.location.trim()
          : null,
      currentTitle:
        typeof rawCandidate.currentTitle === "string" && rawCandidate.currentTitle.trim()
          ? rawCandidate.currentTitle.trim()
          : null,
      yearsOfExperience:
        typeof rawCandidate.yearsOfExperience === "string" &&
        rawCandidate.yearsOfExperience.trim()
          ? rawCandidate.yearsOfExperience.trim()
          : null,
      linkedinUrl:
        (typeof rawCandidate.linkedinUrl === "string" && rawCandidate.linkedinUrl.trim()) ||
        findUrlByHost(extracted.links, "linkedin.com"),
      githubUrl:
        (typeof rawCandidate.githubUrl === "string" && rawCandidate.githubUrl.trim()) ||
        findUrlByHost(extracted.links, "github.com"),
      portfolioUrl:
        (typeof rawCandidate.portfolioUrl === "string" && rawCandidate.portfolioUrl.trim()) ||
        null,
    },
    scores: {
      matchScore,
      nerdScore,
      experienceFitScore,
      technicalDepthScore,
      roleAlignmentScore,
      executionProofScore,
    },
    recommendation,
    executiveSummary:
      typeof raw.executiveSummary === "string" && raw.executiveSummary.trim()
        ? raw.executiveSummary.trim()
        : "Resume analyzed against the target role requirements.",
    reasonsToSelect,
    reasonsToReject,
    noRejectReasonFound:
      reasonsToReject.length === 0 || Boolean(raw.noRejectReasonFound),
    roleAlignment: {
      matchedRequirements,
      missingRequirements,
      transferableStrengths,
    },
    keyStrengths: parsedKeyStrengths,
    risksAndGaps: parsedRisksAndGaps,
    experienceHighlights: Array.isArray(raw.experienceHighlights)
      ? raw.experienceHighlights
          .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
          .map((item) => ({
            roleOrProject: String(item.roleOrProject ?? "Experience"),
            impact: String(item.impact ?? ""),
            relevanceToRole: String(item.relevanceToRole ?? ""),
          }))
      : [],
    suggestedInterviewQuestions: Array.isArray(raw.suggestedInterviewQuestions)
      ? raw.suggestedInterviewQuestions
          .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
          .map((item) => ({
            question: String(item.question ?? ""),
            focusArea: String(item.focusArea ?? "Role Fit"),
          }))
          .filter((q) => q.question.length > 0)
      : [],
    suggestedEmail: {
      subject:
        typeof rawEmailDraft.subject === "string" && rawEmailDraft.subject.trim()
          ? rawEmailDraft.subject.trim()
          : `Regarding ${job.title} at RootedAI Solutions`,
      body:
        typeof rawEmailDraft.body === "string" && rawEmailDraft.body.trim()
          ? rawEmailDraft.body.trim()
          : `Hi ${candidateName},\n\nThank you for sharing your profile for the ${job.title} role at RootedAI Solutions. After reviewing your background, we would love to connect and discuss next steps.\n\nBest regards,\nRootedAI Hiring Team`,
    },
  };

  return ResumeInsightSchema.parse(normalized);
}

/**
 * Generates or rewrites a candidate email based on recruiter intent and screening context.
 */
export async function draftCandidateEmailWithAI(
  input: z.infer<typeof DraftCandidateEmailSchema>,
  job: JobRecord
): Promise<{ subject: string; body: string }> {
  const intentGuides: Record<EmailIntent, string> = {
    screening_call:
      "Invite the candidate for an introductory 20-minute recruiter screening call and ask for their availability.",
    interview_invite:
      "Invite the candidate to the formal interview round for this role, highlighting why their profile stood out.",
    technical_challenge:
      "Invite the candidate to a practical technical assessment / problem-solving round relevant to the role.",
    talent_pool:
      "Thank the candidate warmly, note that while this role may not be an immediate fit, we'd love to stay in touch for upcoming roles.",
    polite_pass:
      "Send a respectful, constructive, and appreciative rejection noting we are moving forward with closer skill matches.",
    custom:
      "Follow the recruiter's custom instructions precisely while keeping tone warm, concise, and professional.",
  };

  const raw = await callGroqJson({
    model: "openai/gpt-oss-20b",
    systemPrompt:
      "You are an executive talent recruiter at RootedAI Solutions (https://www.rootedai.co.in, email info@rootedai.co.in). Write a crisp, human, personalized candidate email in plain text (no markdown asterisks like **bold**). Return strict JSON with keys: subject, body.",
    userPrompt: JSON.stringify({
      intent: input.intent,
      intentInstruction: intentGuides[input.intent],
      customInstructions: input.customInstructions || null,
      role: {
        title: job.title,
        department: job.department,
        type: job.type,
        location: job.location,
      },
      candidate: {
        name: input.candidateName || "Candidate",
        email: input.candidateEmail || null,
        recommendation: input.recommendation || null,
        executiveSummary: input.executiveSummary || null,
        matchedRequirements: input.matchedRequirements || [],
        missingRequirements: input.missingRequirements || [],
      },
    }),
    maxTokens: 1200,
    functionName: "admin-resume-email-draft",
  });

  const subject =
    typeof raw.subject === "string" && raw.subject.trim()
      ? raw.subject.trim()
      : `${job.title} — Update from RootedAI Solutions`;
  const body =
    typeof raw.body === "string" && raw.body.trim()
      ? raw.body.trim()
      : `Hi ${input.candidateName || "there"},\n\nThank you for your interest in the ${job.title} role at RootedAI Solutions.\n\nBest regards,\nRootedAI Hiring Team`;

  return { subject, body };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Formats a plain-text recruiter email into a clean RootedAI-branded HTML email.
 */
export function buildBrandedHiringEmailHtml(params: {
  subject: string;
  body: string;
  jobTitle?: string;
}): string {
  const paragraphs = params.body
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map(
      (block) =>
        `<p style="margin:0 0 16px 0;font-size:15px;line-height:1.65;color:#1E1926;">${escapeHtml(
          block
        ).replace(/\n/g, "<br />")}</p>`
    )
    .join("");

  const roleBadge = params.jobTitle
    ? `<div style="display:inline-block;margin-top:8px;padding:4px 10px;border-radius:6px;background:#F6851B;color:#240747;font-size:11px;font-weight:800;letter-spacing:0.08em;text-transform:uppercase;">${escapeHtml(
        params.jobTitle
      )}</div>`
    : "";

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(params.subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#F9EFE9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F9EFE9;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:620px;background-color:#FFFFFF;border:3px solid #240747;border-radius:16px;overflow:hidden;">
          <tr>
            <td style="background-color:#240747;padding:24px 32px;border-bottom:3px solid #240747;">
              <div style="font-size:20px;font-weight:900;letter-spacing:0.04em;color:#F9EFE9;text-transform:uppercase;">
                Rooted<span style="color:#F6851B;">AI</span> Hiring
              </div>
              ${roleBadge}
            </td>
          </tr>
          <tr>
            <td style="padding:32px;">
              ${paragraphs}
            </td>
          </tr>
          <tr>
            <td style="padding:18px 32px;background-color:#FAF7F4;border-top:2px solid #F0DCC8;font-size:12px;color:#5C5266;">
              RootedAI Solutions &middot; <a href="https://www.rootedai.co.in" style="color:#240747;font-weight:700;text-decoration:none;">www.rootedai.co.in</a>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export interface PersistApplicationInput {
  jobId: string;
  fullName: string;
  email: string;
  phone?: string | null;
  portfolioUrl?: string | null;
  coverLetter?: string | null;
  aiScore: number;
  aiFeedback: string;
  resumeText?: string | null;
  fileBuffer: Buffer;
  fileExtension: string;
  contentType?: string;
  replaceExisting?: boolean;
}

export interface ExistingApplicationRecord {
  id: string;
  job_id: string;
  full_name: string;
  email: string;
  phone: string | null;
  resume_url: string;
  cover_letter: string | null;
  portfolio_url: string | null;
  status: string;
  ai_score: number | null;
  ai_feedback: string | null;
  resume_text: string | null;
  created_at: string;
}

export type PersistApplicationResult =
  | { status: "saved"; applicationId: string; storagePath: string; assignedStatus: "AI Assessed" | "Rejected" }
  | { status: "replaced"; applicationId: string; storagePath: string; assignedStatus: "AI Assessed" | "Rejected" }
  | { status: "duplicate"; applicationId: string };

/**
 * Finds an existing application for the selected job matching any extracted email.
 */
export async function findExistingApplicationByEmails(
  jobId: string,
  emails: string[]
): Promise<ExistingApplicationRecord | null> {
  const normalized = Array.from(
    new Set(emails.map((e) => e.trim().toLowerCase()).filter(Boolean))
  );
  if (normalized.length === 0) return null;

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("applications")
    .select(
      "id, job_id, full_name, email, phone, resume_url, cover_letter, portfolio_url, status, ai_score, ai_feedback, resume_text, created_at"
    )
    .eq("job_id", jobId)
    .in("email", normalized)
    .order("created_at", { ascending: false })
    .limit(1);

  if (error) {
    throw new Error(`Failed to check existing applications: ${error.message}`);
  }

  return (data?.[0] as ExistingApplicationRecord | undefined) || null;
}

/**
 * Formats extracted candidate insights into a structured plain-text summary
 * compatible with CandidateDetailDialog's ai_feedback view.
 */
export function formatInsightFeedback(insight: ResumeInsight): string {
  const sections: string[] = [
    `Recommendation: ${insight.recommendation} (Match: ${insight.scores.matchScore}% | Nerd: ${insight.scores.nerdScore}% | Exp: ${insight.scores.experienceFitScore}% | Tech: ${insight.scores.technicalDepthScore}%)`,
    ...(insight.candidate.location
      ? [`Candidate Location: ${insight.candidate.location}`]
      : []),
    "",
    `Executive Summary:\n${insight.executiveSummary}`,
  ];

  if (insight.reasonsToSelect.length > 0) {
    sections.push(
      `\nReasons to Select:\n${insight.reasonsToSelect
        .map((r) => `- ${r.point}${r.proof ? ` (${r.proof})` : ""}`)
        .join("\n")}`
    );
  }

  if (insight.reasonsToReject.length > 0) {
    sections.push(
      `\nReasons to Reject / Risks:\n${insight.reasonsToReject
        .map(
          (r) =>
            `- [${r.severity}] ${r.point}${
              r.consequence ? ` -> Consequence: ${r.consequence}` : ""
            }`
        )
        .join("\n")}`
    );
  } else {
    sections.push("\nReasons to Reject / Risks:\n- No material reasons to reject found.");
  }

  return sections.join("\n").trim();
}

/**
 * Uploads the resume to Supabase `resumes` storage and stores or replaces the
 * candidate record in `applications`.
 */
export async function persistScreenedApplication(
  input: PersistApplicationInput
): Promise<PersistApplicationResult> {
  const supabase = getSupabaseAdmin();
  const normalizedEmail = input.email.trim().toLowerCase();

  const { data: existingApps, error: checkError } = await supabase
    .from("applications")
    .select("id")
    .eq("job_id", input.jobId)
    .eq("email", normalizedEmail)
    .limit(1);

  if (checkError) {
    throw new Error(`Failed to check existing applications: ${checkError.message}`);
  }

  const existingId = existingApps?.[0]?.id as string | undefined;
  if (existingId && !input.replaceExisting) {
    return {
      status: "duplicate",
      applicationId: existingId,
    };
  }

  const storagePath = `${input.jobId}/recruiter_${Date.now()}_${crypto
    .randomUUID()
    .slice(0, 8)}.${input.fileExtension}`;

  const { error: uploadError } = await supabase.storage
    .from("resumes")
    .upload(storagePath, input.fileBuffer, {
      contentType: input.contentType || "application/octet-stream",
      upsert: false,
    });

  if (uploadError) {
    throw new Error(`Failed to upload resume to storage: ${uploadError.message}`);
  }

  const roundedScore = Math.round(input.aiScore);
  const assignedStatus: "AI Assessed" | "Rejected" =
    roundedScore < 50 ? "Rejected" : "AI Assessed";

  if (existingId && input.replaceExisting) {
    const { error: updateError } = await supabase
      .from("applications")
      .update({
        full_name: input.fullName,
        phone: input.phone || null,
        resume_url: storagePath,
        cover_letter: input.coverLetter || null,
        portfolio_url: input.portfolioUrl || null,
        status: assignedStatus,
        ai_score: roundedScore,
        ai_feedback: input.aiFeedback,
        resume_text: input.resumeText || null,
      })
      .eq("id", existingId);

    if (updateError) {
      throw new Error(`Failed to replace existing application: ${updateError.message}`);
    }

    return {
      status: "replaced",
      applicationId: existingId,
      storagePath,
      assignedStatus,
    };
  }

  const applicationId = crypto.randomUUID();
  const { error: insertError } = await supabase.from("applications").insert({
    id: applicationId,
    job_id: input.jobId,
    full_name: input.fullName,
    email: normalizedEmail,
    phone: input.phone || null,
    resume_url: storagePath,
    cover_letter: input.coverLetter || null,
    portfolio_url: input.portfolioUrl || null,
    status: assignedStatus,
    ai_score: roundedScore,
    ai_feedback: input.aiFeedback,
    resume_text: input.resumeText || null,
  });

  if (insertError) {
    throw new Error(`Failed to save application: ${insertError.message}`);
  }

  return {
    status: "saved",
    applicationId,
    storagePath,
    assignedStatus,
  };
}

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { PROBLEM_SOLUTIONS } from "@/data/problemSolutions";
import { LOCATION_DETAILS } from "@/data/locations";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const A2ARequestSchema = z.object({
  jsonrpc: z.literal("2.0"),
  id: z.union([z.string(), z.number(), z.null()]).optional(),
  method: z.string().min(1),
  params: z.record(z.unknown()).optional(),
});

function extractUserText(params?: Record<string, unknown>): string {
  if (!params) return "";
  const message = params.message as
    | { parts?: Array<{ text?: string; kind?: string }> }
    | undefined;
  if (!message?.parts || !Array.isArray(message.parts)) {
    return "";
  }
  return message.parts
    .map((p) => (typeof p.text === "string" ? p.text : ""))
    .filter(Boolean)
    .join("\n")
    .trim();
}

function buildAgentReply(queryText: string): string {
  const q = queryText.toLowerCase();

  const matchedSolutions = PROBLEM_SOLUTIONS.filter(
    (s) =>
      q &&
      (s.title.toLowerCase().includes(q) ||
        s.summary.toLowerCase().includes(q) ||
        s.track.toLowerCase().includes(q) ||
        s.keywords.some((k) => q.includes(k.toLowerCase())) ||
        q.split(/\s+/).some((w) => w.length > 3 && s.title.toLowerCase().includes(w)))
  ).slice(0, 4);

  if (matchedSolutions.length > 0) {
    const lines = matchedSolutions.map(
      (s) =>
        `- **${s.title}** (${s.track}): ${s.summary} — https://www.rootedai.co.in/solutions/${s.slug}`
    );
    return `Here are the matching RootedAI engineering blueprints:\n\n${lines.join("\n")}\n\nTo start a feasibility check or pilot, submit a structured enquiry via POST https://www.rootedai.co.in/api/contact (schema: https://www.rootedai.co.in/openapi.json) or email info@rootedai.co.in.`;
  }

  const cities = Object.values(LOCATION_DETAILS)
    .map((loc) => loc.city)
    .join(", ");

  return [
    "RootedAI builds Industrial Computer Vision (Rooted Inspect) systems and Software / Applied ML / AI Agent platforms.",
    `Service hubs: ${cities}.`,
    `Available solution blueprints (${PROBLEM_SOLUTIONS.length}): ${PROBLEM_SOLUTIONS.map((s) => s.title).join("; ")}.`,
    "Discovery: https://www.rootedai.co.in/llms.txt | Enquiry API: POST https://www.rootedai.co.in/api/contact",
  ].join("\n\n");
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  try {
    const raw: unknown = await request.json();
    const parsed = A2ARequestSchema.safeParse(raw);

    if (!parsed.success) {
      return NextResponse.json(
        {
          jsonrpc: "2.0",
          id: null,
          error: {
            code: -32600,
            message: "Invalid A2A JSON-RPC 2.0 request",
          },
        },
        { status: 400 }
      );
    }

    const { id = null, method, params } = parsed.data;

    if (method === "message/send" || method === "SendMessage") {
      const userText = extractUserText(params);
      const reply = buildAgentReply(userText);

      return NextResponse.json({
        jsonrpc: "2.0",
        id,
        result: {
          kind: "message",
          messageId: crypto.randomUUID(),
          role: "agent",
          parts: [{ kind: "text", text: reply }],
        },
      });
    }

    return NextResponse.json(
      {
        jsonrpc: "2.0",
        id,
        error: {
          code: -32601,
          message: `Unsupported A2A method: ${method}`,
        },
      },
      { status: 404 }
    );
  } catch (error) {
    console.error("[a2a] Error processing A2A request:", error);
    return NextResponse.json(
      {
        jsonrpc: "2.0",
        id: null,
        error: {
          code: -32700,
          message: "Parse error",
        },
      },
      { status: 400 }
    );
  }
}

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { PROBLEM_SOLUTIONS, getSolutionBySlug } from "@/data/problemSolutions";
import { LOCATION_DETAILS } from "@/data/locations";
import { inspectionEnquirySchema } from "@/lib/validation/contact";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PROTOCOL_VERSION = "2025-03-26";

const JsonRpcSchema = z.object({
  jsonrpc: z.literal("2.0"),
  id: z.union([z.string(), z.number(), z.null()]).optional(),
  method: z.string().min(1),
  params: z.record(z.unknown()).optional(),
});

const MCP_TOOLS = [
  {
    name: "list_solutions",
    description:
      "List RootedAI's Software, Applied ML, AI Agents, and Industrial Vision (Rooted Inspect) solution blueprints.",
    inputSchema: {
      type: "object",
      properties: {
        track: {
          type: "string",
          enum: ["Software & ML", "Industrial Vision"],
          description: "Optional filter by engineering track.",
        },
        query: {
          type: "string",
          description: "Optional keyword search across solution titles and summaries.",
        },
      },
    },
  },
  {
    name: "get_solution",
    description: "Get full architecture steps, deliverables, and FAQs for a RootedAI solution blueprint by slug.",
    inputSchema: {
      type: "object",
      properties: {
        slug: {
          type: "string",
          description: "Solution slug (e.g. 'ai-fraud-detection-risk-scoring' or 'cnc-surface-scratch-dent-inspection').",
        },
      },
      required: ["slug"],
    },
  },
  {
    name: "list_locations",
    description: "List RootedAI regional engineering hubs across India and their industrial/software capabilities.",
    inputSchema: {
      type: "object",
      properties: {},
    },
  },
  {
    name: "submit_enquiry",
    description: "Submit a B2B industrial inspection or software/ML enquiry to RootedAI (requires explicit consent: true).",
    inputSchema: {
      type: "object",
      required: [
        "fullName",
        "companyName",
        "businessEmail",
        "phone",
        "industry",
        "componentManufactured",
        "currentInspectionMethod",
        "inspectionChallenge",
        "expectedRequirement",
        "consent",
      ],
      properties: {
        fullName: { type: "string" },
        companyName: { type: "string" },
        businessEmail: { type: "string" },
        phone: { type: "string" },
        industry: { type: "string" },
        componentManufactured: { type: "string" },
        currentInspectionMethod: { type: "string" },
        inspectionChallenge: { type: "string" },
        expectedRequirement: { type: "string" },
        deploymentPreference: { type: "string" },
        consent: { type: "boolean" },
      },
    },
  },
];

const MCP_RESOURCES = [
  {
    uri: "rootedai://llms.txt",
    name: "RootedAI LLMs Index",
    description: "Concise markdown overview of RootedAI capabilities, blueprints, and contact details.",
    mimeType: "text/plain",
  },
  {
    uri: "rootedai://solutions",
    name: "RootedAI Problem Blueprints",
    description: "Structured JSON list of all 10 problem-led engineering blueprints.",
    mimeType: "application/json",
  },
];

const MCP_PROMPTS = [
  {
    name: "scope_inspection_project",
    description: "Structured scoping prompt for an industrial visual quality inspection pilot.",
    arguments: [
      { name: "component", description: "Part or component being inspected", required: true },
      { name: "defectTypes", description: "Defects to detect (scratches, dents, flash, missing parts)", required: true },
    ],
  },
  {
    name: "scope_software_ml_project",
    description: "Structured scoping prompt for Applied ML, AI Agent, or custom MVP engineering.",
    arguments: [
      { name: "domain", description: "Business domain (e.g. FinTech, SaaS, ERP/CRM)", required: true },
      { name: "goal", description: "Target outcome or automation workflow", required: true },
    ],
  },
];

function jsonRpcResult(id: string | number | null, result: unknown): NextResponse {
  return NextResponse.json({ jsonrpc: "2.0", id, result });
}

function jsonRpcError(
  id: string | number | null,
  code: number,
  message: string,
  status = 400
): NextResponse {
  return NextResponse.json({ jsonrpc: "2.0", id, error: { code, message } }, { status });
}

async function callTool(
  name: string,
  args: Record<string, unknown>,
  origin: string
): Promise<{ content: Array<{ type: "text"; text: string }>; isError?: boolean }> {
  if (name === "list_solutions") {
    const track = typeof args.track === "string" ? args.track : undefined;
    const query = typeof args.query === "string" ? args.query.trim().toLowerCase() : "";

    const filtered = PROBLEM_SOLUTIONS.filter((s) => {
      if (track && s.track !== track) return false;
      if (!query) return true;
      return (
        s.title.toLowerCase().includes(query) ||
        s.summary.toLowerCase().includes(query) ||
        s.keywords.some((k) => k.toLowerCase().includes(query))
      );
    }).map((s) => ({
      slug: s.slug,
      track: s.track,
      title: s.title,
      summary: s.summary,
      url: `https://www.rootedai.co.in/solutions/${s.slug}`,
    }));

    return { content: [{ type: "text", text: JSON.stringify(filtered, null, 2) }] };
  }

  if (name === "get_solution") {
    const slug = typeof args.slug === "string" ? args.slug : "";
    const solution = getSolutionBySlug(slug);
    if (!solution) {
      return {
        isError: true,
        content: [{ type: "text", text: `Unknown solution slug: ${slug}` }],
      };
    }
    return { content: [{ type: "text", text: JSON.stringify(solution, null, 2) }] };
  }

  if (name === "list_locations") {
    const locations = Object.entries(LOCATION_DETAILS).map(([slug, detail]) => ({
      slug,
      city: detail.city,
      state: detail.state,
      industries: detail.industries,
      softwareCapabilities: detail.softwareCapabilities,
      url: `https://www.rootedai.co.in/locations/${slug}`,
    }));
    return { content: [{ type: "text", text: JSON.stringify(locations, null, 2) }] };
  }

  if (name === "submit_enquiry") {
    const parsed = inspectionEnquirySchema.safeParse(args);
    if (!parsed.success) {
      return {
        isError: true,
        content: [
          {
            type: "text",
            text: JSON.stringify({
              error: "Validation failed",
              details: parsed.error.flatten().fieldErrors,
            }),
          },
        ],
      };
    }

    const res = await fetch(`${origin}/api/contact`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(parsed.data),
    });
    const text = await res.text();
    return {
      isError: !res.ok,
      content: [{ type: "text", text }],
    };
  }

  return {
    isError: true,
    content: [{ type: "text", text: `Unknown tool: ${name}` }],
  };
}

export async function GET(): Promise<NextResponse> {
  return NextResponse.json({
    server: "rootedai-web-mcp",
    version: "1.0.0",
    transport: "streamable-http",
    serverCard: "https://www.rootedai.co.in/.well-known/mcp/server-card.json",
  });
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  try {
    const raw: unknown = await request.json();
    const parsed = JsonRpcSchema.safeParse(raw);
    if (!parsed.success) {
      return jsonRpcError(null, -32600, "Invalid JSON-RPC 2.0 request");
    }

    const { id = null, method, params = {} } = parsed.data;

    if (method === "initialize") {
      return jsonRpcResult(id, {
        protocolVersion: PROTOCOL_VERSION,
        capabilities: {
          tools: { listChanged: false },
          resources: { subscribe: false, listChanged: false },
          prompts: { listChanged: false },
        },
        serverInfo: {
          name: "rootedai-web-mcp",
          version: "1.0.0",
        },
      });
    }

    if (method === "notifications/initialized") {
      return new NextResponse(null, { status: 202 });
    }

    if (method === "ping") {
      return jsonRpcResult(id, {});
    }

    if (method === "tools/list") {
      return jsonRpcResult(id, { tools: MCP_TOOLS });
    }

    if (method === "tools/call") {
      const toolName = typeof params.name === "string" ? params.name : "";
      const toolArgs =
        params.arguments && typeof params.arguments === "object"
          ? (params.arguments as Record<string, unknown>)
          : {};
      const result = await callTool(toolName, toolArgs, request.nextUrl.origin);
      return jsonRpcResult(id, result);
    }

    if (method === "resources/list") {
      return jsonRpcResult(id, { resources: MCP_RESOURCES });
    }

    if (method === "resources/read") {
      const uri = typeof params.uri === "string" ? params.uri : "";
      if (uri === "rootedai://solutions") {
        return jsonRpcResult(id, {
          contents: [
            {
              uri,
              mimeType: "application/json",
              text: JSON.stringify(PROBLEM_SOLUTIONS, null, 2),
            },
          ],
        });
      }
      if (uri === "rootedai://llms.txt") {
        const res = await fetch(`${request.nextUrl.origin}/llms.txt`);
        const text = await res.text();
        return jsonRpcResult(id, {
          contents: [{ uri, mimeType: "text/plain", text }],
        });
      }
      return jsonRpcError(id, -32602, `Unknown resource URI: ${uri}`, 404);
    }

    if (method === "prompts/list") {
      return jsonRpcResult(id, { prompts: MCP_PROMPTS });
    }

    if (method === "prompts/get") {
      const promptName = typeof params.name === "string" ? params.name : "";
      const promptArgs =
        params.arguments && typeof params.arguments === "object"
          ? (params.arguments as Record<string, string>)
          : {};

      if (promptName === "scope_inspection_project") {
        return jsonRpcResult(id, {
          description: "Scope a Rooted Inspect optical quality pilot",
          messages: [
            {
              role: "user",
              content: {
                type: "text",
                text: `Evaluate Rooted Inspect feasibility for component "${promptArgs.component ?? "unspecified"}" detecting defects: "${promptArgs.defectTypes ?? "scratches, dents, missing parts"}". Recommend camera/lighting setup, sample validation steps, and prepare a POST /api/contact payload.`,
              },
            },
          ],
        });
      }

      if (promptName === "scope_software_ml_project") {
        return jsonRpcResult(id, {
          description: "Scope an Applied ML or AI Agent build with RootedAI",
          messages: [
            {
              role: "user",
              content: {
                type: "text",
                text: `Design a RootedAI solution architecture in domain "${promptArgs.domain ?? "enterprise"}" for goal "${promptArgs.goal ?? "automation"}". Match relevant RootedAI blueprints and prepare an enquiry via submit_enquiry.`,
              },
            },
          ],
        });
      }

      return jsonRpcError(id, -32602, `Unknown prompt: ${promptName}`, 404);
    }

    return jsonRpcError(id, -32601, `Method not found: ${method}`, 404);
  } catch (error) {
    console.error("[mcp] Error handling MCP request:", error);
    return jsonRpcError(null, -32700, "Parse error");
  }
}

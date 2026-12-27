import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-static";

const BASE_URL = "https://www.rootedai.co.in";

const SERVER_CARD = {
  $schema: "https://static.modelcontextprotocol.io/schemas/mcp-server-card/v1.json",
  version: "1.0",
  protocolVersion: "2025-03-26",
  serverInfo: {
    name: "rootedai-web-mcp",
    title: "RootedAI Public MCP Server",
    version: "1.0.0",
  },
  description:
    "Streamable HTTP MCP server exposing RootedAI solution blueprints, regional service hubs, documentation resources, and B2B project enquiry intake.",
  endpoint: `${BASE_URL}/mcp`,
  transport: {
    type: "streamable-http",
    endpoint: "/mcp",
  },
  capabilities: {
    tools: {
      listChanged: false,
    },
    resources: {
      subscribe: false,
      listChanged: false,
    },
    prompts: {
      listChanged: false,
    },
  },
};

function buildCardResponse(includeBody: boolean): NextResponse {
  return new NextResponse(includeBody ? JSON.stringify(SERVER_CARD, null, 2) : null, {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=3600",
    },
  });
}

export async function GET(): Promise<NextResponse> {
  return buildCardResponse(true);
}

export async function HEAD(): Promise<NextResponse> {
  return buildCardResponse(false);
}

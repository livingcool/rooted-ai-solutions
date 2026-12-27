import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-static";

const BASE_URL = "https://www.rootedai.co.in";

const AGENT_CARD = {
  name: "RootedAI Solutions Concierge",
  version: "1.0.0",
  description:
    "B2B engineering agent for RootedAI covering Industrial Computer Vision (Rooted Inspect), Applied Machine Learning, AI Agents, and custom full-stack software solutions.",
  provider: {
    organization: "RootedAI",
    url: BASE_URL,
  },
  supportedInterfaces: [
    {
      url: `${BASE_URL}/a2a`,
      protocolBinding: "JSONRPC",
      protocolVersion: "1.0",
    },
  ],
  capabilities: {
    streaming: false,
    pushNotifications: false,
  },
  defaultInputModes: ["text/plain", "application/json"],
  defaultOutputModes: ["text/plain", "application/json"],
  skills: [
    {
      id: "solutions-discovery",
      name: "Industrial Vision & Applied ML Solutions Discovery",
      description:
        "Matches manufacturing visual inspection or software/ML challenges to RootedAI problem blueprints, deliverables, and regional engineering hubs.",
      tags: ["computer-vision", "rooted-inspect", "machine-learning", "ai-agents"],
    },
    {
      id: "project-enquiry",
      name: "Feasibility & Pilot Enquiry Intake",
      description:
        "Guides B2B project scoping and directs structured enquiries to RootedAI's POST /api/contact intake endpoint.",
      tags: ["enquiry", "pilot", "feasibility", "contact"],
    },
  ],
};

function buildCardResponse(includeBody: boolean): NextResponse {
  return new NextResponse(includeBody ? JSON.stringify(AGENT_CARD, null, 2) : null, {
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

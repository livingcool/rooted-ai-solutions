import { NextResponse } from "next/server";
import { getAgentSkillsManifest } from "@/lib/agent/skills";

export const runtime = "nodejs";
export const dynamic = "force-static";

function buildResponse(includeBody: boolean): NextResponse {
  const payload = JSON.stringify(getAgentSkillsManifest(), null, 2);
  return new NextResponse(includeBody ? payload : null, {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=3600",
    },
  });
}

export async function GET(): Promise<NextResponse> {
  return buildResponse(true);
}

export async function HEAD(): Promise<NextResponse> {
  return buildResponse(false);
}

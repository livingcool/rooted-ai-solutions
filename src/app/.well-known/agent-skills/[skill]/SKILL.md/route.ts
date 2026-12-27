import { NextRequest, NextResponse } from "next/server";
import { getAgentSkillByName } from "@/lib/agent/skills";

export const runtime = "nodejs";

function buildSkillResponse(skillName: string, includeBody: boolean): NextResponse {
  const skill = getAgentSkillByName(skillName);
  if (!skill) {
    return new NextResponse(includeBody ? "Skill not found" : null, {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  return new NextResponse(includeBody ? skill.content : null, {
    status: 200,
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=3600",
    },
  });
}

export async function GET(
  _request: NextRequest,
  context: { params: { skill: string } }
): Promise<NextResponse> {
  return buildSkillResponse(context.params.skill, true);
}

export async function HEAD(
  _request: NextRequest,
  context: { params: { skill: string } }
): Promise<NextResponse> {
  return buildSkillResponse(context.params.skill, false);
}

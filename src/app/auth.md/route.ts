import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-static";

const AUTH_MD = `# auth.md

## Audience
Automated AI agents, web assistants, and API clients interacting with \`https://www.rootedai.co.in\`.

## Public Endpoints (No Authentication Required)
RootedAI's public discovery, documentation, content-negotiated pages, and enquiry endpoints are intentionally open and do **not** require OAuth tokens, API keys, or agent registration:

- \`GET /\` (and all public marketing pages): Supports \`Accept: text/markdown\` content negotiation returning \`text/markdown; charset=utf-8\`.
- \`GET /llms.txt\`: Structured index of RootedAI services, solution blueprints, and regional hubs.
- \`GET /.well-known/api-catalog\`: RFC 9727 API catalog (\`application/linkset+json\`).
- \`GET /openapi.json\`: OpenAPI 3.1 specification for public endpoints.
- \`GET /api/health\`: Service health status.
- \`POST /api/contact\`: Public B2B project enquiry submission (validated JSON; requires explicit \`consent: true\`).
- \`GET /api/dm/caselets\`: Public read-only Decision Making Lab caselet catalog.

## Private Endpoints
Internal company administration, hiring, and CRM lead pipeline routes under \`/api/admin/*\` and \`/api/leads/*\` are private and restricted to authorized RootedAI staff. External agents cannot register for or access these endpoints.

## Provisioning Dedicated B2B Integrations
Clients building custom AI agents, computer vision inspection pipelines, or CRM/ERP integrations with RootedAI receive dedicated environment-scoped credentials during technical onboarding.

- **Request access or schedule onboarding:** Submit via \`POST /api/contact\` or email \`info@rootedai.co.in\`.
`;

function buildAuthMdResponse(includeBody: boolean): NextResponse {
  return new NextResponse(includeBody ? AUTH_MD : null, {
    status: 200,
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=3600",
    },
  });
}

export async function GET(): Promise<NextResponse> {
  return buildAuthMdResponse(true);
}

export async function HEAD(): Promise<NextResponse> {
  return buildAuthMdResponse(false);
}

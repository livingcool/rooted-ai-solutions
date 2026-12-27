import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-static";

const BASE_URL = "https://www.rootedai.co.in";

const API_CATALOG = {
  linkset: [
    {
      anchor: `${BASE_URL}/api/contact`,
      "service-desc": [
        {
          href: `${BASE_URL}/openapi.json`,
          type: "application/openapi+json",
        },
      ],
      "service-doc": [
        {
          href: `${BASE_URL}/llms.txt`,
          type: "text/plain",
        },
      ],
      status: [
        {
          href: `${BASE_URL}/api/health`,
          type: "application/json",
        },
      ],
    },
    {
      anchor: `${BASE_URL}/api/dm/caselets`,
      "service-desc": [
        {
          href: `${BASE_URL}/openapi.json`,
          type: "application/openapi+json",
        },
      ],
      "service-doc": [
        {
          href: `${BASE_URL}/decision-making`,
          type: "text/html",
        },
      ],
      status: [
        {
          href: `${BASE_URL}/api/health`,
          type: "application/json",
        },
      ],
    },
  ],
};

function buildCatalogResponse(includeBody: boolean): NextResponse {
  return new NextResponse(includeBody ? JSON.stringify(API_CATALOG, null, 2) : null, {
    status: 200,
    headers: {
      "Content-Type": "application/linkset+json; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=3600",
    },
  });
}

export async function GET(): Promise<NextResponse> {
  return buildCatalogResponse(true);
}

export async function HEAD(): Promise<NextResponse> {
  return buildCatalogResponse(false);
}

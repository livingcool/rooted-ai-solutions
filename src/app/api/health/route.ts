import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

function buildHealthResponse(includeBody: boolean): NextResponse {
  const payload = JSON.stringify({
    status: "ok",
    service: "rooted-ai-solutions",
    timestamp: new Date().toISOString(),
  });

  return new NextResponse(includeBody ? payload : null, {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

export async function GET(): Promise<NextResponse> {
  return buildHealthResponse(true);
}

export async function HEAD(): Promise<NextResponse> {
  return buildHealthResponse(false);
}

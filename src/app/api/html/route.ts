import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { appendVaryAccept, HOMEPAGE_LINK_HEADER, isHomepagePath } from "@/lib/markdown/negotiation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

const PathParamSchema = z
  .string()
  .min(1)
  .max(1024)
  .refine(
    (val) =>
      val.startsWith("/") &&
      !val.startsWith("//") &&
      !val.includes("\\") &&
      !val.startsWith("/api/") &&
      !val.startsWith("/_next/"),
    "Invalid relative path"
  );

async function handleHtmlNegotiation(
  request: NextRequest,
  includeBody: boolean
): Promise<NextResponse> {
  const rawPath =
    request.headers.get("x-negotiate-path") ??
    request.nextUrl.searchParams.get("path") ??
    "/";
  const parsedPath = PathParamSchema.safeParse(rawPath);

  if (!parsedPath.success) {
    return new NextResponse(includeBody ? "Invalid path" : null, {
      status: 400,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        Vary: "Accept",
      },
    });
  }

  const origin = request.nextUrl.origin;
  const targetUrl = new URL(parsedPath.data, origin);

  if (targetUrl.origin !== origin) {
    return new NextResponse(includeBody ? "Invalid origin" : null, {
      status: 400,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        Vary: "Accept",
      },
    });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);

  try {
    const forwardHeaders: Record<string, string> = {
      Accept: request.headers.get("accept") || "text/html,application/xhtml+xml",
      "x-markdown-internal": "1",
    };
    const cookie = request.headers.get("cookie");
    if (cookie) {
      forwardHeaders.cookie = cookie;
    }

    const upstream = await fetch(targetUrl.toString(), {
      method: "GET",
      headers: forwardHeaders,
      redirect: "manual",
      cache: "no-store",
      signal: controller.signal,
    });

    const responseHeaders = new Headers();
    const copyHeaderNames = [
      "content-type",
      "cache-control",
      "location",
      "x-robots-tag",
      "link",
    ];
    for (const name of copyHeaderNames) {
      const value = upstream.headers.get(name);
      if (value) {
        responseHeaders.set(name, value);
      }
    }

    const setCookie = upstream.headers.get("set-cookie");
    if (setCookie) {
      responseHeaders.set("set-cookie", setCookie);
    }

    responseHeaders.set("Vary", appendVaryAccept(upstream.headers.get("vary")));
    if (isHomepagePath(parsedPath.data)) {
      responseHeaders.set("Link", HOMEPAGE_LINK_HEADER);
    }

    const body = includeBody ? await upstream.arrayBuffer() : null;
    return new NextResponse(body, {
      status: upstream.status,
      headers: responseHeaders,
    });
  } catch (error) {
    console.error("[api/html] Failed to render HTML for path:", parsedPath.data, error);
    return new NextResponse(includeBody ? "Upstream render error" : null, {
      status: 502,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        Vary: "Accept",
      },
    });
  } finally {
    clearTimeout(timeout);
  }
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  return handleHtmlNegotiation(request, true);
}

export async function HEAD(request: NextRequest): Promise<NextResponse> {
  return handleHtmlNegotiation(request, false);
}

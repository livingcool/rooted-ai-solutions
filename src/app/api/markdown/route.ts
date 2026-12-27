import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { htmlToMarkdown } from "@/lib/markdown/html-to-markdown";
import { estimateMarkdownTokens, HOMEPAGE_LINK_HEADER, isHomepagePath } from "@/lib/markdown/negotiation";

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

function buildMarkdownResponse(
  markdown: string,
  status: number,
  includeBody: boolean,
  isHomepage: boolean
): NextResponse {
  const tokens = estimateMarkdownTokens(markdown);
  const headers: Record<string, string> = {
    "Content-Type": "text/markdown; charset=utf-8",
    Vary: "Accept",
    "X-Markdown-Tokens": String(tokens),
    "Cache-Control":
      status >= 200 && status < 300
        ? "public, s-maxage=3600, stale-while-revalidate=86400"
        : "no-store",
  };
  if (isHomepage && status >= 200 && status < 300) {
    headers.Link = HOMEPAGE_LINK_HEADER;
  }

  return new NextResponse(includeBody ? markdown : null, {
    status,
    headers,
  });
}

async function handleMarkdownRequest(
  request: NextRequest,
  includeBody: boolean
): Promise<NextResponse> {
  const rawPath =
    request.headers.get("x-negotiate-path") ??
    request.nextUrl.searchParams.get("path") ??
    "/";
  const parsedPath = PathParamSchema.safeParse(rawPath);

  if (!parsedPath.success) {
    return buildMarkdownResponse("# 400 - Invalid Path\n\nThe requested path is invalid.\n", 400, includeBody, false);
  }

  const origin = request.nextUrl.origin;
  const targetUrl = new URL(parsedPath.data, origin);
  const homepage = isHomepagePath(parsedPath.data);

  if (targetUrl.origin !== origin) {
    return buildMarkdownResponse("# 400 - Invalid Origin\n\nCross-origin target rejected.\n", 400, includeBody, false);
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);

  try {
    const upstream = await fetch(targetUrl.toString(), {
      method: "GET",
      headers: {
        Accept: "text/html,application/xhtml+xml",
        "x-markdown-internal": "1",
      },
      redirect: "follow",
      cache: "no-store",
      signal: controller.signal,
    });

    const contentType = upstream.headers.get("content-type") ?? "";
    const bodyText = await upstream.text();

    if (upstream.status === 404) {
      const md404 = contentType.includes("text/html")
        ? htmlToMarkdown(bodyText, targetUrl.toString())
        : "# 404 - Page Not Found\n\nThe requested page could not be found.\n";
      return buildMarkdownResponse(md404, 404, includeBody, false);
    }

    if (!contentType.includes("text/html")) {
      return buildMarkdownResponse(
        bodyText.endsWith("\n") ? bodyText : `${bodyText}\n`,
        upstream.status,
        includeBody,
        homepage
      );
    }

    const markdown = htmlToMarkdown(bodyText, targetUrl.toString());
    return buildMarkdownResponse(markdown, upstream.status, includeBody, homepage);
  } catch (error) {
    console.error("[api/markdown] Failed to render markdown for path:", parsedPath.data, error);
    return buildMarkdownResponse(
      "# 502 - Unable to Render Markdown\n\nThe page could not be converted to Markdown at this time.\n",
      502,
      includeBody,
      false
    );
  } finally {
    clearTimeout(timeout);
  }
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  return handleMarkdownRequest(request, true);
}

export async function HEAD(request: NextRequest): Promise<NextResponse> {
  return handleMarkdownRequest(request, false);
}

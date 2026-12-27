import { NextRequest, NextResponse } from "next/server";
import { appendVaryAccept, wantsMarkdown } from "@/lib/markdown/negotiation";

export function middleware(request: NextRequest): NextResponse {
  // Prevent infinite loop when /api/markdown fetches the page HTML internally
  if (request.headers.get("x-markdown-internal") === "1") {
    return NextResponse.next();
  }

  // Only negotiate GET/HEAD page requests
  if (request.method !== "GET" && request.method !== "HEAD") {
    return NextResponse.next();
  }

  // Never intercept Next.js RSC flight data or client prefetch requests
  if (
    request.headers.has("rsc") ||
    request.headers.has("next-router-prefetch") ||
    request.nextUrl.searchParams.has("_rsc")
  ) {
    const response = NextResponse.next();
    response.headers.set("Vary", appendVaryAccept(response.headers.get("Vary")));
    return response;
  }

  const targetPath = `${request.nextUrl.pathname}${request.nextUrl.search}`;
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-negotiate-path", targetPath);

  const rewriteUrl = request.nextUrl.clone();
  rewriteUrl.search = "";
  rewriteUrl.searchParams.set("path", targetPath);

  if (wantsMarkdown(request.headers.get("accept"))) {
    rewriteUrl.pathname = "/api/markdown";
    return NextResponse.rewrite(rewriteUrl, {
      request: { headers: requestHeaders },
    });
  }

  // Rewrite standard HTML document requests through /api/html so Next.js 14
  // App Router does not strip `Accept` from the `Vary` header.
  rewriteUrl.pathname = "/api/html";
  return NextResponse.rewrite(rewriteUrl, {
    request: { headers: requestHeaders },
  });
}

export const config = {
  matcher: [
    "/((?!api/|mcp$|a2a$|\\.well-known/|_next/static|_next/image|favicon\\.ico|robots\\.txt|sitemap\\.xml|llms\\.txt|ai-actions\\.json|openapi\\.json|auth\\.md|.*\\.(?:png|jpg|jpeg|gif|webp|svg|ico|css|js|map|woff|woff2|ttf|otf|json|xml|txt|md|pdf|mp4|webm|html)).*)",
  ],
};

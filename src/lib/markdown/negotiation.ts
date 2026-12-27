/**
 * HTTP Accept header parsing and cache header helpers for Markdown content negotiation.
 */

interface MediaRange {
  type: string;
  q: number;
  index: number;
}

function parseMediaRanges(acceptHeader: string): MediaRange[] {
  return acceptHeader
    .split(",")
    .map((part, index): MediaRange | null => {
      const segments = part
        .split(";")
        .map((s) => s.trim())
        .filter(Boolean);
      const rawType = segments[0]?.toLowerCase();
      if (!rawType) {
        return null;
      }

      let q = 1;
      for (let i = 1; i < segments.length; i += 1) {
        const param = segments[i];
        const eqIdx = param.indexOf("=");
        if (eqIdx === -1) continue;
        const key = param.slice(0, eqIdx).trim().toLowerCase();
        if (key !== "q") continue;
        const val = Number.parseFloat(param.slice(eqIdx + 1).trim());
        if (Number.isFinite(val)) {
          q = Math.min(1, Math.max(0, val));
        }
        break;
      }

      return { type: rawType, q, index };
    })
    .filter((entry): entry is MediaRange => entry !== null);
}

/**
 * Returns true when the HTTP Accept header explicitly requests text/markdown
 * (with non-zero quality) and does not rank text/html higher.
 */
export function wantsMarkdown(acceptHeader: string | null): boolean {
  if (!acceptHeader) {
    return false;
  }

  const normalized = acceptHeader.toLowerCase();
  if (!normalized.includes("text/markdown") && !normalized.includes("text/x-markdown")) {
    return false;
  }

  const ranges = parseMediaRanges(acceptHeader);

  let bestMd: MediaRange | null = null;
  let bestHtml: MediaRange | null = null;

  for (const range of ranges) {
    if (range.type === "text/markdown" || range.type === "text/x-markdown") {
      if (!bestMd || range.q > bestMd.q) {
        bestMd = range;
      }
    } else if (range.type === "text/html" || range.type === "application/xhtml+xml") {
      if (!bestHtml || range.q > bestHtml.q) {
        bestHtml = range;
      }
    }
  }

  if (!bestMd || bestMd.q <= 0) {
    return false;
  }

  if (!bestHtml || bestHtml.q <= 0) {
    return true;
  }

  if (bestMd.q > bestHtml.q) {
    return true;
  }

  if (bestMd.q === bestHtml.q) {
    return bestMd.index <= bestHtml.index;
  }

  return false;
}

/**
 * Appends `Accept` to an existing Vary header value without duplicating it.
 */
export function appendVaryAccept(existingVary: string | null): string {
  const seen = new Set<string>();
  const tokens: string[] = [];

  if (existingVary) {
    for (const raw of existingVary.split(",")) {
      const token = raw.trim();
      if (!token) continue;
      const key = token.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        tokens.push(token);
      }
    }
  }

  if (!seen.has("accept")) {
    tokens.push("Accept");
  }

  return tokens.join(", ");
}

export const HOMEPAGE_LINK_HEADER = [
  '</.well-known/api-catalog>; rel="api-catalog"',
  '</openapi.json>; rel="service-desc"',
  '</llms.txt>; rel="service-doc"',
  '</ai-actions.json>; rel="describedby"',
].join(", ");

export function isHomepagePath(rawPath: string): boolean {
  const pathname = rawPath.split("?")[0];
  return pathname === "/" || pathname === "";
}

/**
 * Estimates the LLM token count for a Markdown payload (Cloudflare x-markdown-tokens convention).
 */
export function estimateMarkdownTokens(markdown: string): number {
  const trimmedLength = markdown.trim().length;
  if (trimmedLength === 0) {
    return 0;
  }
  return Math.max(1, Math.ceil(trimmedLength / 4));
}

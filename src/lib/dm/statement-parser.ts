export interface ParsedStatement {
  token: string;
  body: string;
  raw: string;
}

/**
 * Extracts a canonical statement token (e.g. "1", "P", "A", "i") and body text.
 */
export function parseStatementItem(
  raw: string,
  fallbackIndex: number
): ParsedStatement {
  const trimmed = raw.trim();

  // Match "Opinion 1: ..."
  const opinionMatch = /^Opinion\s+(\d+)\s*[:.-]\s*(.+)$/i.exec(trimmed);
  if (opinionMatch) {
    return {
      token: opinionMatch[1].toUpperCase(),
      body: opinionMatch[2].trim(),
      raw,
    };
  }

  // Match "1. ...", "P. ...", "A. ...", "i. ..."
  const prefixMatch = /^([A-Za-z0-9]+)[.):]\s+(.+)$/.exec(trimmed);
  if (prefixMatch) {
    return {
      token: prefixMatch[1].toUpperCase(),
      body: prefixMatch[2].trim(),
      raw,
    };
  }

  return {
    token: String(fallbackIndex + 1),
    body: trimmed,
    raw,
  };
}

/**
 * Parses a Multi-Statement Combination option string into the set of statement tokens it represents.
 * Handles formats like: "1 only", "1 and 2", "1, 2 & 3", "All of 1, 2 and 3", "Opinions 3 & 4", "A & B", "1,2,3,4,5&6".
 */
export function parseCombinationTokens(
  optionText: string,
  allStatementTokens: string[]
): string[] {
  const normalized = optionText.trim().toUpperCase();
  if (normalized.startsWith("ALL OF")) {
    const explicit = extractTokensFromString(normalized, allStatementTokens);
    return explicit.length > 0 ? explicit : [...allStatementTokens];
  }
  return extractTokensFromString(normalized, allStatementTokens);
}

function extractTokensFromString(
  upperText: string,
  validTokens: string[]
): string[] {
  const validSet = new Set(validTokens.map((t) => t.toUpperCase()));
  const cleaned = upperText
    .replace(/\bOPINIONS?\b/g, " ")
    .replace(/\bONLY\b/g, " ")
    .replace(/\bAND\b/g, " ")
    .replace(/\bALL\b/g, " ")
    .replace(/\bOF\b/g, " ")
    .replace(/[&,]/g, " ");

  const parts = cleaned.split(/\s+/).filter(Boolean);
  const found: string[] = [];
  for (const part of parts) {
    if (validSet.has(part) && !found.includes(part)) {
      found.push(part);
    }
  }
  return found;
}

/**
 * Parses a Ranking / Sequence option string into an ordered array of statement tokens.
 * Handles comma-separated ("5, 3, 2, 4, 1", "2,1,4") and compact letter sequences ("PRSQT", "QTPSR").
 */
export function parseSequenceTokens(
  optionText: string,
  validTokens: string[]
): string[] {
  const trimmed = optionText.trim().toUpperCase();
  const validSet = new Set(validTokens.map((t) => t.toUpperCase()));

  if (trimmed.includes(",") || trimmed.includes(" ")) {
    const parts = trimmed
      .split(/[\s,>-]+/)
      .map((p) => p.trim())
      .filter((p) => validSet.has(p));
    return parts;
  }

  // Compact single-character sequence like "PRSQT"
  const chars = trimmed.split("").filter((ch) => validSet.has(ch));
  return chars;
}

/**
 * Detects whether a Ranking / Sequence stem asks for ascending or descending order.
 */
export function detectRankingDirection(
  stem: string
): "descending" | "ascending" | "appropriate" {
  const upper = stem.toUpperCase();
  if (upper.includes("DESCENDING") || upper.includes("DECREASING")) {
    return "descending";
  }
  if (upper.includes("ASCENDING") || upper.includes("INCREASING")) {
    return "ascending";
  }
  return "appropriate";
}

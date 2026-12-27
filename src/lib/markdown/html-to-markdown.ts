/**
 * Pure, dependency-free HTML-to-Markdown converter tailored for Next.js SSR pages.
 * Extracts page metadata and main content while stripping scripts, styles, SVGs,
 * and repetitive navigation/footer chrome.
 */

export interface PageMetadata {
  title: string;
  description: string;
  canonical: string;
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  mdash: "—",
  ndash: "–",
  rsquo: "’",
  lsquo: "‘",
  rdquo: "”",
  ldquo: "“",
  rarr: "→",
  larr: "←",
  uarr: "↑",
  darr: "↓",
  bull: "•",
  middot: "·",
  hellip: "…",
  copy: "©",
  reg: "®",
  trade: "™",
  times: "×",
  divide: "÷",
  plusmn: "±",
  deg: "°",
};

export function decodeHtmlEntities(input: string): string {
  return input.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-zA-Z]+);/g, (full, entity: string) => {
    if (entity.startsWith("#x") || entity.startsWith("#X")) {
      const code = Number.parseInt(entity.slice(2), 16);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : full;
    }
    if (entity.startsWith("#")) {
      const code = Number.parseInt(entity.slice(1), 10);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : full;
    }
    return NAMED_ENTITIES[entity.toLowerCase()] ?? full;
  });
}

function getAttr(attrs: string, name: string): string | null {
  const regex = new RegExp(
    `(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'=<>` + "`" + `]+))`,
    "i"
  );
  const match = attrs.match(regex);
  if (!match) return null;
  const raw = match[1] ?? match[2] ?? match[3] ?? "";
  return decodeHtmlEntities(raw).trim();
}

function stripTagsAndNormalize(html: string): string {
  return decodeHtmlEntities(html.replace(/<[^>]+>/g, ""))
    .replace(/\s+/g, " ")
    .trim();
}

export function extractPageMetadata(html: string): PageMetadata {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? stripTagsAndNormalize(titleMatch[1]) : "";

  let description = "";
  const metaRegex = /<meta\s+([^>]*?)\/?>/gi;
  let metaMatch: RegExpExecArray | null;
  while ((metaMatch = metaRegex.exec(html)) !== null) {
    const attrs = metaMatch[1];
    const name = getAttr(attrs, "name")?.toLowerCase();
    const property = getAttr(attrs, "property")?.toLowerCase();
    if (name === "description" || (!description && property === "og:description")) {
      const content = getAttr(attrs, "content");
      if (content) {
        description = content;
        if (name === "description") break;
      }
    }
  }

  let canonical = "";
  const linkRegex = /<link\s+([^>]*?)\/?>/gi;
  let linkMatch: RegExpExecArray | null;
  while ((linkMatch = linkRegex.exec(html)) !== null) {
    const attrs = linkMatch[1];
    const rel = getAttr(attrs, "rel")?.toLowerCase();
    if (rel === "canonical") {
      canonical = getAttr(attrs, "href") ?? "";
      break;
    }
  }

  return { title, description, canonical };
}

function extractPrimaryRegion(html: string): string {
  const mainMatch = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
  if (mainMatch && mainMatch[1].trim().length > 0) {
    return mainMatch[1];
  }

  const bodyMatch = html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i);
  let region = bodyMatch ? bodyMatch[1] : html;
  region = region
    .replace(/<header\b[^>]*>[\s\S]*?<\/header>/gi, "")
    .replace(/<nav\b[^>]*>[\s\S]*?<\/nav>/gi, "")
    .replace(/<footer\b[^>]*>[\s\S]*?<\/footer>/gi, "");

  return region;
}

function stripNonContentElements(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "")
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, "")
    .replace(/<template\b[^>]*>[\s\S]*?<\/template>/gi, "")
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, "")
    .replace(/<iframe\b[^>]*>[\s\S]*?<\/iframe>/gi, "");
}

function convertPreBlocks(html: string): { html: string; placeholders: string[] } {
  const placeholders: string[] = [];
  const replaced = html.replace(/<pre\b[^>]*>([\s\S]*?)<\/pre>/gi, (_full, inner: string) => {
    const codeMatch = inner.match(/<code\b([^>]*)>([\s\S]*?)<\/code>/i);
    const rawCode = codeMatch ? codeMatch[2] : inner;
    const classAttr = codeMatch ? getAttr(codeMatch[1], "class") ?? "" : "";
    const langMatch = classAttr.match(/language-([a-zA-Z0-9_-]+)/);
    const lang = langMatch ? langMatch[1] : "";
    const text = decodeHtmlEntities(rawCode.replace(/<[^>]+>/g, "")).replace(/^\n+|\n+$/g, "");
    const token = `@@PRE_BLOCK_${placeholders.length}@@`;
    placeholders.push(`\n\n\`\`\`${lang}\n${text}\n\`\`\`\n\n`);
    return token;
  });
  return { html: replaced, placeholders };
}

function convertInlineCode(html: string): string {
  return html.replace(/<code\b[^>]*>([\s\S]*?)<\/code>/gi, (_full, inner: string) => {
    const text = decodeHtmlEntities(inner.replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim();
    if (!text) return "";
    const fence = text.includes("`") ? "``" : "`";
    return `${fence}${text}${fence}`;
  });
}

function convertTables(html: string): string {
  return html.replace(/<table\b[^>]*>([\s\S]*?)<\/table>/gi, (_full, tableInner: string) => {
    const rows: string[][] = [];
    const rowRegex = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
    let rowMatch: RegExpExecArray | null;
    while ((rowMatch = rowRegex.exec(tableInner)) !== null) {
      const cells: string[] = [];
      const cellRegex = /<(th|td)\b[^>]*>([\s\S]*?)<\/\1>/gi;
      let cellMatch: RegExpExecArray | null;
      while ((cellMatch = cellRegex.exec(rowMatch[1])) !== null) {
        const cellText = convertInlineMarkup(cellMatch[2])
          .replace(/<[^>]+>/g, " ")
          .replace(/\s+/g, " ")
          .trim()
          .replace(/\|/g, "\\|");
        cells.push(cellText);
      }
      if (cells.length > 0) {
        rows.push(cells);
      }
    }

    if (rows.length === 0) return "";
    const colCount = Math.max(...rows.map((r) => r.length));
    const padRow = (r: string[]) =>
      `| ${Array.from({ length: colCount }, (_, idx) => r[idx] ?? "").join(" | ")} |`;

    const header = padRow(rows[0]);
    const separator = `| ${Array.from({ length: colCount }, () => "---").join(" | ")} |`;
    const body = rows.slice(1).map(padRow);
    return `\n\n${[header, separator, ...body].join("\n")}\n\n`;
  });
}

function convertInlineMarkup(html: string): string {
  let out = html;

  out = out.replace(/<img\b([^>]*?)\/?>/gi, (_full, attrs: string) => {
    const alt = getAttr(attrs, "alt");
    const src = getAttr(attrs, "src");
    if (!alt || !src || src.startsWith("data:")) {
      return "";
    }
    return `![${alt}](${src})`;
  });

  out = out.replace(/<(strong|b)\b[^>]*>([\s\S]*?)<\/\1>/gi, (_full, _tag: string, inner: string) => {
    const text = stripTagsAndNormalize(inner);
    return text ? `**${text}**` : "";
  });

  out = out.replace(/<(em|i)\b[^>]*>([\s\S]*?)<\/\1>/gi, (_full, _tag: string, inner: string) => {
    const text = stripTagsAndNormalize(inner);
    return text ? `*${text}*` : "";
  });

  out = out.replace(/<br\s*\/?>/gi, "\n");
  return out;
}

function convertAnchors(html: string): string {
  return html.replace(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi, (_full, attrs: string, inner: string) => {
    const href = getAttr(attrs, "href");
    const hasBlockChildren = /<(?:h[1-6]|p|div|section|article|ul|ol|li|table|blockquote)\b/i.test(
      inner
    );

    if (!href || href === "#" || href.startsWith("javascript:")) {
      return inner;
    }

    if (hasBlockChildren) {
      return `${inner}\n[Link](${href})\n`;
    }

    const label = stripTagsAndNormalize(inner);
    if (!label) {
      return "";
    }
    return `[${label}](${href})`;
  });
}

function convertLists(html: string): string {
  let out = html;
  // Iteratively resolve innermost lists so nested lists format cleanly
  const listRegex = /<(ul|ol)\b[^>]*>((?:(?!<(?:ul|ol)\b)[\s\S])*?)<\/\1>/gi;
  let prev = "";
  while (out !== prev) {
    prev = out;
    out = out.replace(listRegex, (_full, tag: string, inner: string) => {
      const isOrdered = tag.toLowerCase() === "ol";
      let itemIndex = 0;
      const items: string[] = [];
      const liRegex = /<li\b[^>]*>([\s\S]*?)<\/li>/gi;
      let liMatch: RegExpExecArray | null;
      while ((liMatch = liRegex.exec(inner)) !== null) {
        itemIndex += 1;
        const prefix = isOrdered ? `${itemIndex}. ` : "- ";
        const itemBody = liMatch[1]
          .replace(/<[^>]+>/g, " ")
          .replace(/[ \t]+/g, " ")
          .replace(/\n\s*/g, "\n  ")
          .trim();
        if (itemBody) {
          items.push(`${prefix}${decodeHtmlEntities(itemBody)}`);
        }
      }
      return items.length > 0 ? `\n\n${items.join("\n")}\n\n` : "";
    });
  }
  return out;
}

function convertHeadingsAndBlocks(html: string): string {
  let out = html;

  out = out.replace(/<hr\s*\/?>/gi, "\n\n---\n\n");

  out = out.replace(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi, (_full, level: string, inner: string) => {
    const text = stripTagsAndNormalize(inner);
    if (!text) return "";
    return `\n\n${"#".repeat(Number.parseInt(level, 10))} ${text}\n\n`;
  });

  out = out.replace(/<blockquote\b[^>]*>([\s\S]*?)<\/blockquote>/gi, (_full, inner: string) => {
    const text = stripTagsAndNormalize(inner);
    if (!text) return "";
    const quoted = text
      .split("\n")
      .map((line) => `> ${line.trim()}`)
      .join("\n");
    return `\n\n${quoted}\n\n`;
  });

  out = out.replace(
    /<\/?(?:p|div|section|article|aside|main|figure|figcaption|dl|dt|dd|details|summary|header|footer|form)\b[^>]*>/gi,
    "\n\n"
  );

  // Separate adjacent standalone buttons cleanly
  out = out.replace(/<\/button>/gi, "\n");

  return out;
}

function yamlEscape(value: string): string {
  if (/[:#[\]{}&*!|>'"%@`\n]/.test(value) || value.startsWith("-") || value.startsWith(" ")) {
    return JSON.stringify(value);
  }
  return value;
}

/**
 * Converts a full Next.js HTML document into clean, formatting-stripped Markdown
 * with YAML frontmatter.
 */
export function htmlToMarkdown(html: string, fallbackUrl: string): string {
  const meta = extractPageMetadata(html);
  const primary = extractPrimaryRegion(html);
  const cleaned = stripNonContentElements(primary);

  const { html: withoutPre, placeholders } = convertPreBlocks(cleaned);
  let md = convertInlineCode(withoutPre);
  md = convertTables(md);
  md = convertInlineMarkup(md);
  md = convertAnchors(md);
  md = convertLists(md);
  md = convertHeadingsAndBlocks(md);

  // Strip any remaining HTML tags while preserving spacing cleanly
  md = md.replace(/<[^>]+>/g, " ");
  md = decodeHtmlEntities(md);

  // Restore <pre> blocks
  placeholders.forEach((block, idx) => {
    md = md.replace(`@@PRE_BLOCK_${idx}@@`, block);
  });

  // Normalize lines and spacing
  const lines = md
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trim());

  const collapsed: string[] = [];
  let blankRun = 0;
  for (const line of lines) {
    if (line === "") {
      blankRun += 1;
      if (blankRun <= 1) {
        collapsed.push("");
      }
    } else {
      blankRun = 0;
      collapsed.push(line);
    }
  }

  let body = collapsed.join("\n").trim();

  if (!body && meta.title) {
    body = `# ${meta.title}${meta.description ? `\n\n${meta.description}` : ""}`;
  }

  const frontmatterLines: string[] = [];
  if (meta.title) {
    frontmatterLines.push(`title: ${yamlEscape(meta.title)}`);
  }
  if (meta.description) {
    frontmatterLines.push(`description: ${yamlEscape(meta.description)}`);
  }
  const canonicalUrl = meta.canonical || fallbackUrl;
  if (canonicalUrl) {
    frontmatterLines.push(`url: ${yamlEscape(canonicalUrl)}`);
  }

  if (frontmatterLines.length > 0) {
    return `---\n${frontmatterLines.join("\n")}\n---\n\n${body}\n`;
  }

  return `${body}\n`;
}

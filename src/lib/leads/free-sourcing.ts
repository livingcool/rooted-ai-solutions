import dns from "node:dns/promises";
import {
  callGroqJson,
  GROQ_AGENT_MODELS,
} from "@/lib/hiring/resume-analyzer";
import {
  ROOTED_THEMES,
  TARGET_CITIES,
  TARGET_INSPECTION_NICHES,
  type DiscoveredCompanyCandidate,
  type FlowStepProcessedItem,
  type InspectionNiche,
  type RootedTheme,
  type TargetCity,
} from "@/lib/leads/flows/types";

export {
  ROOTED_THEMES,
  TARGET_CITIES,
  TARGET_INSPECTION_NICHES,
  type DiscoveredCompanyCandidate,
  type InspectionNiche,
  type RootedTheme,
  type TargetCity,
};

export interface FreeDiscoveryOptions {
  cities: string[];
  niches: string[];
  maxResults: number;
  sources: {
    overpass: boolean;
    wikidata: boolean;
    duckduckgo: boolean;
  };
  seedUrls?: string[];
}

const CITY_CLUSTERS: Record<
  string,
  { bbox: [number, number, number, number]; clusterLabel: string; wikidataQids: string[] }
> = {
  Hosur: {
    bbox: [12.68, 77.76, 12.82, 77.92],
    clusterLabel: "SIPCOT Hosur Industrial Belt",
    wikidataQids: ["Q587777"],
  },
  Bangalore: {
    bbox: [12.80, 77.47, 13.07, 77.77],
    clusterLabel: "Peenya / Bommasandra / Electronic City",
    wikidataQids: ["Q1355"],
  },
  Coimbatore: {
    bbox: [10.89, 76.89, 11.13, 77.14],
    clusterLabel: "SIDCO Kurichi / Peelamedu / Neelambur",
    wikidataQids: ["Q4396"],
  },
  Chennai: {
    bbox: [12.78, 79.88, 13.18, 80.28],
    clusterLabel: "Ambattur / Guindy / Oragadam / Sriperumbudur",
    wikidataQids: ["Q1352"],
  },
};

const BLOCKED_AGGREGATOR_HOSTS = new Set([
  "linkedin.com",
  "facebook.com",
  "instagram.com",
  "twitter.com",
  "x.com",
  "youtube.com",
  "wikipedia.org",
  "wikidata.org",
  "indiamart.com",
  "tradeindia.com",
  "justdial.com",
  "sulekha.com",
  "exportersindia.com",
  "zaubacorp.com",
  "tofler.in",
  "ambitionbox.com",
  "glassdoor.co.in",
  "glassdoor.com",
  "naukri.com",
  "indeed.com",
  "foundit.in",
  "bloomberg.com",
  "dnb.com",
  "tracxn.com",
  "crunchbase.com",
  "zoominfo.com",
  "apollo.io",
  "duckduckgo.com",
  "google.com",
  "bing.com",
]);

const NICHE_QUERY_KEYWORDS: Record<string, string[]> = {
  "Automotive & EV Components": [
    "automotive components manufacturer",
    "EV parts manufacturing",
  ],
  "Precision Machining & CNC": [
    "CNC precision machining manufacturer",
    "turned components manufacturer",
  ],
  "Foundry, Pumps & Castings": [
    "foundry castings manufacturer",
    "industrial pump valve manufacturer",
  ],
  "Electronics & PCB/EMS": [
    "PCB assembly EMS manufacturer",
    "electronic manufacturing services",
  ],
  "Pharma, Medical & Packaging": [
    "pharmaceutical packaging manufacturer",
    "medical device manufacturing",
  ],
  "Aerospace & Heavy Engineering": [
    "aerospace precision engineering manufacturer",
    "sheet metal fabrication industrial",
  ],
  "Robotics, IoT & Embedded Hardware": [
    "embedded systems edge hardware manufacturer",
    "industrial robotics automation systems",
  ],
  "Industrial AI & Sensor Systems": [
    "machine vision sensor analytics company",
    "predictive maintenance industrial AI",
  ],
};

function normalizeWebsiteUrl(raw?: string | null): string | null {
  if (!raw) return null;
  let cleaned = raw.trim();
  if (!cleaned) return null;
  if (!/^https?:\/\//i.test(cleaned)) {
    cleaned = `https://${cleaned}`;
  }
  try {
    const parsed = new URL(cleaned);
    if (!parsed.hostname || !parsed.hostname.includes(".")) return null;
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
    for (const blocked of Array.from(BLOCKED_AGGREGATOR_HOSTS)) {
      if (host === blocked || host.endsWith(`.${blocked}`)) {
        return null;
      }
    }
    return `${parsed.protocol}//${parsed.hostname}`;
  } catch {
    return null;
  }
}

function getHostnameRoot(website: string): string {
  try {
    return new URL(website).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return website.toLowerCase();
  }
}

function isValidBusinessEmail(email: string): boolean {
  const lower = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(lower)) return false;
  if (/\.(png|jpe?g|gif|svg|webp|css|js|woff2?|pdf)$/i.test(lower)) {
    return false;
  }
  const domain = lower.split("@")[1] || "";
  if (
    domain.includes("example.com") ||
    domain.includes("sentry.io") ||
    domain.includes("wixpress.com") ||
    domain.includes("wordpress.com") ||
    domain.includes("rootedai.")
  ) {
    return false;
  }
  return true;
}

function extractEmailsFromHtml(html: string): string[] {
  const found = new Set<string>();
  const mailtoRegex = /mailto:([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/gi;
  let m: RegExpExecArray | null;
  while ((m = mailtoRegex.exec(html)) !== null) {
    const candidate = m[1].trim().toLowerCase();
    if (isValidBusinessEmail(candidate)) found.add(candidate);
  }
  const generalRegex = /\b([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})\b/g;
  while ((m = generalRegex.exec(html)) !== null) {
    const candidate = m[1].trim().toLowerCase();
    if (isValidBusinessEmail(candidate)) found.add(candidate);
  }
  return Array.from(found).slice(0, 8);
}

function extractPhonesFromHtml(html: string): string[] {
  const found = new Set<string>();
  const telRegex = /tel:([+\d\s().-]{8,22})/gi;
  let m: RegExpExecArray | null;
  while ((m = telRegex.exec(html)) !== null) {
    const cleaned = m[1].replace(/\s+/g, " ").trim();
    const digits = cleaned.replace(/\D+/g, "");
    if (digits.length >= 10 && digits.length <= 13) found.add(cleaned);
  }
  const indianPhoneRegex =
    /(?:\+91[\s-]?)?(?:[6-9]\d{9}|0(?:44|80|422|4344)[\s-]?\d{6,8})\b/g;
  while ((m = indianPhoneRegex.exec(html)) !== null) {
    const cleaned = m[0].replace(/\s+/g, " ").trim();
    const digits = cleaned.replace(/\D+/g, "");
    if (digits.length >= 10 && digits.length <= 13) found.add(cleaned);
  }
  return Array.from(found).slice(0, 6);
}

function extractJsonLdSignals(html: string): {
  emails: string[];
  phones: string[];
  address: string | null;
  orgName: string | null;
} {
  const emails: string[] = [];
  const phones: string[] = [];
  let address: string | null = null;
  let orgName: string | null = null;

  const scriptRegex =
    /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let m: RegExpExecArray | null;
  while ((m = scriptRegex.exec(html)) !== null) {
    try {
      const parsed = JSON.parse(m[1]) as unknown;
      const items = Array.isArray(parsed) ? parsed : [parsed];
      for (const rawItem of items) {
        if (!rawItem || typeof rawItem !== "object") continue;
        const item = rawItem as Record<string, unknown>;
        if (typeof item.name === "string" && !orgName) {
          orgName = item.name.trim();
        }
        if (typeof item.email === "string" && isValidBusinessEmail(item.email)) {
          emails.push(item.email.trim().toLowerCase());
        }
        if (typeof item.telephone === "string") {
          phones.push(item.telephone.trim());
        }
        if (item.address && typeof item.address === "object" && !address) {
          const a = item.address as Record<string, unknown>;
          const parts = [
            a.streetAddress,
            a.addressLocality,
            a.addressRegion,
            a.postalCode,
          ]
            .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
            .map((v) => v.trim());
          if (parts.length > 0) address = parts.join(", ");
        }
      }
    } catch {
      // Ignore malformed JSON-LD blocks on third-party websites
    }
  }
  return { emails, phones, address, orgName };
}

function stripHtmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/\s+/g, " ")
    .trim();
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit & { timeoutMs?: number } = {}
): Promise<Response> {
  const { timeoutMs = 6000, ...rest } = init;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...rest,
      signal: controller.signal,
      headers: {
        "User-Agent": "RootedAI-LeadResearch/1.0 (+https://www.rootedai.co.in)",
        ...(rest.headers || {}),
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

const SECOND_LEVEL_PUBLIC_SUFFIXES = new Set([
  "co.in",
  "org.in",
  "net.in",
  "ac.in",
  "edu.in",
  "gov.in",
  "co.uk",
  "org.uk",
  "com.au",
  "co.jp",
]);

function getDomainLookupCandidates(domain: string): string[] {
  const parts = domain.split(".").filter(Boolean);
  const out = [domain];
  // Walk up from subdomain (e.g. ampere.greaveselectricmobility.com -> greaveselectricmobility.com)
  for (let i = 1; i < parts.length - 1; i++) {
    const parent = parts.slice(i).join(".");
    const parentParts = parent.split(".");
    if (parentParts.length === 2 && SECOND_LEVEL_PUBLIC_SUFFIXES.has(parent)) {
      break;
    }
    out.push(parent);
  }
  return out;
}

async function resolveWithTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("DNS lookup timeout")), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function verifyEmailDomainMx(email: string): Promise<boolean> {
  const domain = email.split("@")[1]?.trim().toLowerCase();
  if (!domain) return false;
  const candidates = getDomainLookupCandidates(domain);

  for (const host of candidates) {
    try {
      const records = await resolveWithTimeout(dns.resolveMx(host), 2500);
      if (Array.isArray(records) && records.length > 0) {
        return true;
      }
    } catch {
      // Try parent domain or A/AAAA fallback below
    }
  }

  // RFC 5321 implicit MX fallback: valid A/AAAA record on the email domain
  try {
    const aRecords = await resolveWithTimeout(dns.resolve4(domain), 2000);
    if (Array.isArray(aRecords) && aRecords.length > 0) return true;
  } catch {
    // Ignore IPv4 failure and try IPv6
  }
  try {
    const aaaaRecords = await resolveWithTimeout(dns.resolve6(domain), 2000);
    if (Array.isArray(aaaaRecords) && aaaaRecords.length > 0) return true;
  } catch (err) {
    console.warn(
      `DNS MX lookup skipped/failed for ${domain}:`,
      err instanceof Error ? err.message : err
    );
  }
  return false;
}

/**
 * Free Source 1: OpenStreetMap Overpass API for factories & industrial works
 */
async function discoverViaOverpass(
  city: string,
  limit: number
): Promise<DiscoveredCompanyCandidate[]> {
  const meta = CITY_CLUSTERS[city];
  if (!meta) return [];
  const [south, west, north, east] = meta.bbox;
  const bboxStr = `${south},${west},${north},${east}`;
  const query = `
[out:json][timeout:6];
(
  nwr["industrial"]["name"]["website"][!"amenity"][!"shop"](${bboxStr});
  nwr["man_made"="works"]["name"]["website"][!"amenity"][!"shop"](${bboxStr});
  nwr["industrial"]["name"]["contact:website"][!"amenity"][!"shop"](${bboxStr});
  nwr["office"="company"]["name"]["website"][!"amenity"][!"shop"](${bboxStr});
);
out tags center ${Math.min(limit * 3, 40)};
`.trim();

  const endpoints = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
  ];

  for (const endpoint of endpoints) {
    try {
      const res = await fetchWithTimeout(endpoint, {
        method: "POST",
        timeoutMs: 5500,
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Accept: "application/json",
        },
        body: `data=${encodeURIComponent(query)}`,
      });
      if (!res.ok) continue;
      const json = (await res.json()) as {
        elements?: Array<{ tags?: Record<string, string> }>;
      };
      const out: DiscoveredCompanyCandidate[] = [];
      for (const el of json.elements || []) {
        const tags = el.tags || {};
        const name = (tags.name || "").trim();
        const website = normalizeWebsiteUrl(
          tags.website || tags["contact:website"] || tags.url
        );
        if (!name || !website) continue;
        if (/\b(bank|college|school|hospital|temple|church|hotel|restaurant|bakery)\b/i.test(name)) {
          continue;
        }

        const rawEmails = [tags.email, tags["contact:email"]]
          .filter((v): v is string => Boolean(v && isValidBusinessEmail(v)))
          .map((v) => v.trim().toLowerCase());
        const rawPhones = [tags.phone, tags["contact:phone"]]
          .filter((v): v is string => Boolean(v && v.trim()))
          .map((v) => v.trim());
        const addr = [
          tags["addr:housenumber"],
          tags["addr:street"],
          tags["addr:suburb"] || tags["addr:city"] || city,
        ]
          .filter(Boolean)
          .join(", ");

        out.push({
          companyName: name,
          website,
          city,
          industrialCluster: meta.clusterLabel,
          niche: tags.industrial || "Manufacturing",
          source: "overpass_osm",
          rawEmails,
          rawPhones,
          address: addr || `${meta.clusterLabel}, ${city}`,
        });
        if (out.length >= limit) break;
      }
      return out;
    } catch (err) {
      console.warn(`Overpass endpoint ${endpoint} failed for ${city}:`, err instanceof Error ? err.message : err);
    }
  }
  return [];
}

const CITY_WIKIDATA_QIDS: Record<string, string> = {
  Hosur: "wd:Q587777",
  Bangalore: "wd:Q1355",
  Coimbatore: "wd:Q4396",
  Chennai: "wd:Q1352",
};

/**
 * Free Source 2: Wikidata SPARQL for manufacturing, automotive, electronics, and robotics enterprises
 */
async function discoverViaWikidata(
  cities: string[],
  limit: number,
  offset = 0
): Promise<DiscoveredCompanyCandidate[]> {
  const qids = new Set<string>();
  for (const c of cities) {
    const q = CITY_WIKIDATA_QIDS[c];
    if (q) qids.add(q);
  }
  // Include Tamil Nadu & Karnataka hubs on deeper rounds or broad coverage
  if (offset > 0 || qids.size === 0) {
    qids.add("wd:Q1445");
    qids.add("wd:Q1185");
  }
  const qidFilter = Array.from(qids).join(" ");
  const sparql = `
SELECT DISTINCT ?companyLabel ?website ?cityLabel ?industryLabel WHERE {
  VALUES ?city { ${qidFilter} }
  ?company wdt:P159 ?city;
           wdt:P856 ?website;
           wdt:P452 ?industry.
  ?industry rdfs:label ?industryEn.
  FILTER(LANG(?industryEn) = "en")
  FILTER(REGEX(?industryEn, "manufactur|automot|engineer|machin|electron|pharma|aerospace|foundry|cast|pump|metal|steel|robot|semiconductor|hardware|industrial|chemical|machinery|packaging|defense|composite|energy", "i"))
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}
LIMIT ${Math.min(limit, 80)}
OFFSET ${Math.max(0, offset)}
`.trim();

  try {
    const url = `https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(
      sparql
    )}`;
    const res = await fetchWithTimeout(url, {
      timeoutMs: 6500,
      headers: { Accept: "application/sparql-results+json" },
    });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      results?: {
        bindings?: Array<{
          companyLabel?: { value?: string };
          website?: { value?: string };
          cityLabel?: { value?: string };
          industryLabel?: { value?: string };
        }>;
      };
    };

    const out: DiscoveredCompanyCandidate[] = [];
    for (const row of data.results?.bindings || []) {
      const name = row.companyLabel?.value?.trim();
      const website = normalizeWebsiteUrl(row.website?.value);
      const industry = row.industryLabel?.value?.trim() || "Manufacturing";
      const rawCity = row.cityLabel?.value?.trim() || cities[0] || "Bangalore";
      if (!name || !website || /^Q\d+$/.test(name)) continue;

      const normalizedCity = /bengaluru|bangalore|karnataka/i.test(rawCity)
        ? "Bangalore"
        : /hosur/i.test(rawCity)
        ? "Hosur"
        : /coimbatore/i.test(rawCity)
        ? "Coimbatore"
        : /chennai|tamil nadu/i.test(rawCity)
        ? "Chennai"
        : rawCity;

      if (cities.length > 0 && !cities.includes(normalizedCity)) {
        continue;
      }

      out.push({
        companyName: name,
        website,
        city: normalizedCity,
        industrialCluster: CITY_CLUSTERS[normalizedCity]?.clusterLabel || normalizedCity,
        niche: industry,
        source: "wikidata",
        rawEmails: [],
        rawPhones: [],
        address: `${normalizedCity}, India`,
      });
    }
    return out;
  } catch (err) {
    console.warn("Wikidata discovery failed:", err instanceof Error ? err.message : err);
    return [];
  }
}

/**
 * Free Source 3: Wikipedia Search + Wikidata P856 Official Website Resolver (zero bot blocks)
 */
async function discoverViaWikipediaCompanies(
  city: string,
  niche: string,
  limit: number
): Promise<DiscoveredCompanyCandidate[]> {
  const keywords = NICHE_QUERY_KEYWORDS[niche] || [`${niche} manufacturer`];
  const searchQuery = `${keywords[0]} ${city}`;
  try {
    const searchRes = await fetchWithTimeout(
      `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
        searchQuery
      )}&srlimit=${Math.min(limit * 2, 14)}&format=json`,
      { timeoutMs: 4500 }
    );
    if (!searchRes.ok) return [];
    const searchJson = (await searchRes.json()) as {
      query?: { search?: Array<{ pageid: number; title: string }> };
    };
    const pages = searchJson.query?.search || [];
    if (pages.length === 0) return [];

    const pageIds = pages.map((p) => p.pageid).join("|");
    const propsRes = await fetchWithTimeout(
      `https://en.wikipedia.org/w/api.php?action=query&pageids=${pageIds}&prop=pageprops&ppprop=wikibase_item&format=json`,
      { timeoutMs: 4500 }
    );
    if (!propsRes.ok) return [];
    const propsJson = (await propsRes.json()) as {
      query?: {
        pages?: Record<string, { title?: string; pageprops?: { wikibase_item?: string } }>;
      };
    };

    const qidToTitle = new Map<string, string>();
    for (const p of Object.values(propsJson.query?.pages || {})) {
      const qid = p.pageprops?.wikibase_item;
      if (qid && p.title) qidToTitle.set(qid, p.title);
    }
    const qids = Array.from(qidToTitle.keys());
    if (qids.length === 0) return [];

    const wdRes = await fetchWithTimeout(
      `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${qids.join(
        "|"
      )}&props=claims&format=json`,
      { timeoutMs: 4500 }
    );
    if (!wdRes.ok) return [];
    const wdJson = (await wdRes.json()) as {
      entities?: Record<
        string,
        {
          claims?: {
            P856?: Array<{ mainsnak?: { datavalue?: { value?: string } } }>;
            P31?: Array<{ mainsnak?: { datavalue?: { value?: { id?: string } } } }>;
          };
        }
      >;
    };

    const out: DiscoveredCompanyCandidate[] = [];
    for (const qid of qids) {
      const ent = wdJson.entities?.[qid];
      const rawUrl = ent?.claims?.P856?.[0]?.mainsnak?.datavalue?.value;
      const website = normalizeWebsiteUrl(rawUrl);
      const title = qidToTitle.get(qid) || "";
      if (!website || !title) continue;
      if (/\b(city|district|railway|airport|university|college|school|municipality|constituency|list of)\b/i.test(title)) {
        continue;
      }

      out.push({
        companyName: title.replace(/\s*\(.*?\)\s*/g, "").trim(),
        website,
        city,
        industrialCluster: CITY_CLUSTERS[city]?.clusterLabel || city,
        niche,
        source: "duckduckgo_web",
        rawEmails: [],
        rawPhones: [],
        address: `${city}, India`,
      });
      if (out.length >= limit) break;
    }
    return out;
  } catch (err) {
    console.warn(`Wikipedia company discovery failed for ${city} (${niche}):`, err instanceof Error ? err.message : err);
    return [];
  }
}

export async function discoverFreeManufacturingLeads(
  options: FreeDiscoveryOptions & { wikidataOffset?: number; roundIndex?: number }
): Promise<{
  candidates: DiscoveredCompanyCandidate[];
  sourceCounts: Record<string, number>;
}> {
  const cities =
    options.cities.length > 0 ? options.cities : [...TARGET_CITIES];
  const niches =
    options.niches.length > 0
      ? options.niches
      : [...TARGET_INSPECTION_NICHES];

  const byDomain = new Map<string, DiscoveredCompanyCandidate>();
  const sourceCounts: Record<string, number> = {
    seed_url: 0,
    overpass_osm: 0,
    wikidata: 0,
    duckduckgo_web: 0,
  };

  const addCandidate = (cand: DiscoveredCompanyCandidate) => {
    const root = getHostnameRoot(cand.website);
    if (!root || byDomain.has(root)) return;
    byDomain.set(root, cand);
    sourceCounts[cand.source] = (sourceCounts[cand.source] || 0) + 1;
  };

  // 1. Seed URLs provided by operator
  if ((options.roundIndex ?? 0) === 0) {
    for (const rawSeed of options.seedUrls || []) {
      const website = normalizeWebsiteUrl(rawSeed);
      if (!website) continue;
      const host = getHostnameRoot(website);
      const guessedName = host
        .split(".")[0]
        .replace(/[-_]+/g, " ")
        .replace(/\b\w/g, (c) => c.toUpperCase());
      addCandidate({
        companyName: guessedName,
        website,
        city: cities[0] || "Hosur",
        industrialCluster: CITY_CLUSTERS[cities[0]]?.clusterLabel || null,
        niche: niches[0] || "Precision Machining & CNC",
        source: "seed_url",
        rawEmails: [],
        rawPhones: [],
      });
    }
  }

  const perCityCap = Math.max(4, Math.ceil(options.maxResults / cities.length) + 2);

  // 2. Run Overpass (round 0) & Wikidata (paginated by offset) in parallel
  const geoTasks: Promise<DiscoveredCompanyCandidate[]>[] = [];
  if (options.sources.overpass && (options.roundIndex ?? 0) === 0) {
    for (const city of cities) {
      geoTasks.push(discoverViaOverpass(city, perCityCap));
    }
  }
  if (options.sources.wikidata) {
    geoTasks.push(
      discoverViaWikidata(
        cities,
        Math.max(25, options.maxResults * 3),
        options.wikidataOffset ?? 0
      )
    );
  }
  if (options.sources.duckduckgo) {
    const pairIdx = (options.roundIndex ?? 0) * 2;
    const c1 = cities[pairIdx % cities.length];
    const n1 = niches[pairIdx % niches.length];
    const c2 = cities[(pairIdx + 1) % cities.length];
    const n2 = niches[(pairIdx + 1) % niches.length];
    geoTasks.push(discoverViaWikipediaCompanies(c1, n1, 8));
    if (c2 !== c1 || n2 !== n1) {
      geoTasks.push(discoverViaWikipediaCompanies(c2, n2, 8));
    }
  }

  const results = await Promise.all(geoTasks);
  for (const list of results) {
    for (const c of list) {
      addCandidate(c);
    }
  }

  return {
    candidates: Array.from(byDomain.values()),
    sourceCounts,
  };
}

function findContactAndAboutLinks(baseUrl: string, html: string): string[] {
  const urls = new Set<string>();
  const baseHost = getHostnameRoot(baseUrl);
  const hrefRegex = /href=["']([^"'#]+)["']/gi;
  let m: RegExpExecArray | null;
  while ((m = hrefRegex.exec(html)) !== null) {
    const rawHref = m[1].trim();
    if (!/(contact|about|reach|quality|product)/i.test(rawHref)) continue;
    try {
      const resolved = new URL(rawHref, baseUrl);
      if (getHostnameRoot(resolved.href) !== baseHost) continue;
      if (/\.(pdf|png|jpg|jpeg|zip)$/i.test(resolved.pathname)) continue;
      urls.add(resolved.href);
    } catch {
      // Ignore invalid relative href
    }
  }

  // Fallback standard paths if none matched explicitly
  if (urls.size === 0) {
    urls.add(`${baseUrl.replace(/\/$/, "")}/contact`);
    urls.add(`${baseUrl.replace(/\/$/, "")}/contact-us`);
  }

  return Array.from(urls).slice(0, 2);
}

function pickBestBusinessEmail(emails: string[], website: string): string | null {
  if (emails.length === 0) return null;
  const siteRoot = getHostnameRoot(website);
  const scored = emails.map((email) => {
    let score = 0;
    const [local = "", domain = ""] = email.toLowerCase().split("@");
    if (domain === siteRoot || domain.endsWith(`.${siteRoot}`)) score += 50;
    if (/^(quality|qa|qc|ops|operations|plant|info|sales|contact|enquiry|inquiry|business)/.test(local)) {
      score += 20;
    }
    if (!/^(noreply|no-reply|donotreply|privacy|abuse|careers|hr)/.test(local)) {
      score += 15;
    } else {
      score -= 40;
    }
    return { email, score };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored[0]?.score > -10 ? scored[0].email : emails[0];
}

export async function crawlCompanyWebsiteForContacts(
  candidate: DiscoveredCompanyCandidate,
  crawlOptions?: { deadlineMs?: number }
): Promise<DiscoveredCompanyCandidate> {
  const emailSet = new Set<string>(candidate.rawEmails);
  const phoneSet = new Set<string>(candidate.rawPhones);
  let bestAddress = candidate.address || null;
  let detectedOrgName = candidate.companyName;
  const textChunks: string[] = [];
  const deadlineMs = crawlOptions?.deadlineMs;

  try {
    const homeRes = await fetchWithTimeout(candidate.website, { timeoutMs: 4200 });
    if (homeRes.ok) {
      const homeHtml = await homeRes.text();
      for (const e of extractEmailsFromHtml(homeHtml)) emailSet.add(e);
      for (const p of extractPhonesFromHtml(homeHtml)) phoneSet.add(p);
      const ld = extractJsonLdSignals(homeHtml);
      for (const e of ld.emails) emailSet.add(e);
      for (const p of ld.phones) phoneSet.add(p);
      if (ld.address && !bestAddress) bestAddress = ld.address;
      if (ld.orgName && ld.orgName.length > 2) detectedOrgName = ld.orgName;
      textChunks.push(stripHtmlToText(homeHtml).slice(0, 2200));

      if (!deadlineMs || Date.now() < deadlineMs - 2500) {
        const subPages = findContactAndAboutLinks(candidate.website, homeHtml);
        const subResponses = await Promise.allSettled(
          subPages.map((url) => fetchWithTimeout(url, { timeoutMs: 3200 }))
        );
        for (const res of subResponses) {
          if (res.status !== "fulfilled" || !res.value.ok) continue;
          const subHtml = await res.value.text();
          for (const e of extractEmailsFromHtml(subHtml)) emailSet.add(e);
          for (const p of extractPhonesFromHtml(subHtml)) phoneSet.add(p);
          const subLd = extractJsonLdSignals(subHtml);
          for (const e of subLd.emails) emailSet.add(e);
          for (const p of subLd.phones) phoneSet.add(p);
          if (subLd.address && !bestAddress) bestAddress = subLd.address;
          textChunks.push(stripHtmlToText(subHtml).slice(0, 1400));
        }
      }
    }
  } catch (err) {
    console.warn(
      `Website crawl failed for ${candidate.website}:`,
      err instanceof Error ? err.message : err
    );
  }

  const allEmails = Array.from(emailSet);
  const allPhones = Array.from(phoneSet);
  const primaryEmail = pickBestBusinessEmail(allEmails, candidate.website);
  const mxVerified = primaryEmail
    ? await verifyEmailDomainMx(primaryEmail)
    : false;
  const combinedText = textChunks.join(" \n ").slice(0, 4500);

  // Deterministic baseline scoring & multi-theme applicability check
  const corpus = `${detectedOrgName} ${candidate.niche} ${combinedText}`;
  const isInspectFit =
    /manufactur|machin|cnc|cast|forg|assembl|pcb|ems|inspect|quality|iso\s*9001|iatf|auto|ev|pharma|packag|fabricat|mould|die|weld|stamping|extrusion|foundry|valves|pumps|precision/i.test(
      corpus
    );
  const isEdgeFit =
    /edge\s*ai|embedded|iot|robotics|drone|uav|camera|vision\s*system|jetson|fpga|npu|arm|gateway|hardware|firmware|sensor|smart\s*device|automation\s*controller|autonomous/i.test(
      corpus
    );
  const isMlTrainingFit =
    /machine\s*learning|deep\s*learning|computer\s*vision|analytics|predictive|telemetry|data\s*platform|diagnostics|ai\s*model|sensor\s*data|imaging/i.test(
      corpus
    );
  const isClearlyNonApplicable =
    /\b(school|college|university|hospital|clinic|restaurant|hotel|resort|real estate|apartments|matrimony|astrology|beauty salon|digital marketing agency|seo agency|recruitment agency|staffing)\b/i.test(
      corpus
    ) && !isInspectFit && !isEdgeFit && !isMlTrainingFit;

  let matchedTheme: RootedTheme | "Not Applicable" = "Not Applicable";
  let secondaryTheme: RootedTheme | null = null;

  if (!isClearlyNonApplicable && combinedText.length >= 50) {
    if (isInspectFit) {
      matchedTheme = "Rooted Inspect";
      if (isEdgeFit) secondaryTheme = "Edge AI Optimization";
      else if (isMlTrainingFit) secondaryTheme = "ML Training";
    } else if (isEdgeFit) {
      matchedTheme = "Edge AI Optimization";
      if (isMlTrainingFit) secondaryTheme = "ML Training";
    } else if (isMlTrainingFit || candidate.source === "seed_url") {
      matchedTheme = "ML Training";
    }
  }

  const deterministicApplicable = matchedTheme !== "Not Applicable";

  let icpScore = 25;
  if (deterministicApplicable) icpScore += 40;
  if (secondaryTheme) icpScore += 5;
  if (primaryEmail) icpScore += 15;
  if (mxVerified) icpScore += 10;
  if (allPhones.length > 0) icpScore += 5;
  if (combinedText.length > 200) icpScore += 5;
  if (!deterministicApplicable) icpScore = Math.min(icpScore, 25);

  const combinedOfferingLabel =
    deterministicApplicable && secondaryTheme
      ? `${matchedTheme} + ${secondaryTheme}`
      : matchedTheme;

  const deterministicAngle = !deterministicApplicable
    ? null
    : matchedTheme === "Rooted Inspect"
    ? `Target manual visual inspection bottlenecks on their ${candidate.niche} line in ${candidate.city} — propose a rapid sample-part defect detection POC with Rooted Inspect for consistent pass/fail output.`
    : matchedTheme === "Edge AI Optimization"
    ? `Target on-device latency, model footprint, and offline reliability on their ${candidate.niche} hardware/systems in ${candidate.city} — offer Edge AI Optimization (quantization, TensorRT/ONNX, deterministic edge output).`
    : `Target model accuracy gaps and noisy domain data in their ${candidate.niche} operations in ${candidate.city} — offer custom ML Model Training tuned to deliver a solid, production-grade desired output.`;

  const deterministicFitSummary = !deterministicApplicable
    ? "Not applicable for Rooted Inspect, ML Training, or Edge AI Optimization."
    : matchedTheme === "Rooted Inspect"
    ? `Strong fit for Rooted Inspect visual quality inspection (${candidate.niche} in ${candidate.city}).`
    : matchedTheme === "Edge AI Optimization"
    ? `Strong fit for Edge AI Optimization & on-device inference (${candidate.niche} in ${candidate.city}).`
    : `Strong fit for Custom ML Model Training & desired output engineering (${candidate.niche} in ${candidate.city}).`;

  let enriched: DiscoveredCompanyCandidate = {
    ...candidate,
    companyName: detectedOrgName,
    rawEmails: allEmails,
    rawPhones: allPhones,
    primaryEmail,
    primaryPhone: allPhones[0] || null,
    address: bestAddress,
    mxVerified,
    icpScore: Math.min(100, icpScore),
    isApplicable: deterministicApplicable,
    matchedTheme,
    secondaryTheme,
    applicableOffering: combinedOfferingLabel,
    nonApplicableReason: deterministicApplicable
      ? null
      : combinedText.length < 50
      ? "Website unreachable or insufficient business content."
      : "No fit for Rooted Inspect, ML Training, or Edge AI Optimization.",
    acquisitionAngle: deterministicAngle,
    targetDecisionMaker:
      matchedTheme === "Rooted Inspect"
        ? "QA/QC Head, Plant Manager, or Operations Director"
        : "Head of Engineering, CTO, or AI/Embedded Systems Lead",
    inspectionFitSummary: deterministicFitSummary,
    websiteSummary: combinedText.slice(0, 320) || null,
    extractedTags: [
      candidate.city,
      candidate.niche,
      deterministicApplicable ? matchedTheme : "Not Applicable",
      ...(secondaryTheme ? [secondaryTheme] : []),
    ],
    alreadyExtracted: true,
  };

  if (combinedText.length >= 80 && (!deadlineMs || Date.now() < deadlineMs)) {
    try {
      const ai = await callGroqJson({
        model: GROQ_AGENT_MODELS[0],
        fallbackModels: GROQ_AGENT_MODELS.slice(1),
        systemPrompt: `You are RootedAI's B2B technical & industrial researcher in South India.
Evaluate which of RootedAI's 3 core themes best fits this company (or mark Not Applicable):
1. "Rooted Inspect" — Our flagship AI visual inspection product for manufacturing/factory lines (surface defects, burrs, casting flaws, dimensional checks, PCB/assembly/packaging verification).
2. "ML Training" — Custom ML/vision model training, dataset curation, and accuracy engineering to deliver a solid, reliable desired output on the client's domain data.
3. "Edge AI Optimization" — Optimizing/quantizing AI models (TensorRT/ONNX/NPU/Jetson/IPC/embedded hardware) for fast, offline, deterministic real-time edge inference.
If a company fits a primary theme AND a secondary theme (e.g. Rooted Inspect + Edge AI Optimization, or ML Training + Edge AI Optimization), return both.
Mark isApplicable=false if it is a school, restaurant, pure retail shop, directory, BPO/staffing agency, generic web/marketing shop, or unrelated business.
Return strict JSON:
{
  "companyName": "Clean official company name",
  "contactName": "Named decision maker or null if none explicitly listed",
  "designation": "Role e.g. Quality Head / Plant Manager / CTO / Engineering Head or null",
  "city": "Hosur | Bangalore | Coimbatore | Chennai | Other",
  "niche": "Automotive & EV Components | Precision Machining & CNC | Foundry, Pumps & Castings | Electronics & PCB/EMS | Pharma, Medical & Packaging | Aerospace & Heavy Engineering | Robotics, IoT & Embedded Hardware | Industrial AI & Sensor Systems | Non-Applicable",
  "address": "Short factory/office address if visible or null",
  "isApplicable": true or false,
  "matchedTheme": "Rooted Inspect | ML Training | Edge AI Optimization | Not Applicable",
  "secondaryTheme": "Rooted Inspect | ML Training | Edge AI Optimization | null",
  "nonApplicableReason": "Short reason if isApplicable is false, else null",
  "icpScore": 0-100,
  "websiteSummary": "2 crisp sentences describing what they build/manufacture and scale",
  "inspectionFitSummary": "1 specific sentence explaining what concrete problem RootedAI solves under the matched theme(s)",
  "acquisitionAngle": "1-2 actionable sentences on what pain point and desired output to target to acquire this company",
  "targetDecisionMaker": "Best role to target e.g. Head of Quality / Plant Head / CTO / Embedded AI Lead",
  "tags": ["up to 4 short tags"]
}`,
        userPrompt: JSON.stringify({
          candidateCompany: detectedOrgName,
          website: candidate.website,
          targetCity: candidate.city,
          targetNiche: candidate.niche,
          emailsFound: allEmails,
          phonesFound: allPhones,
          crawledText: combinedText.slice(0, 3500),
        }),
        maxTokens: 750,
        functionName: "extract_free_manufacturing_contacts",
        reasoningEffort: "low",
      });

      const aiScore =
        typeof ai.icpScore === "number"
          ? Math.max(0, Math.min(100, Math.round(ai.icpScore)))
          : enriched.icpScore;
      const aiApplicable =
        typeof ai.isApplicable === "boolean"
          ? ai.isApplicable
          : enriched.isApplicable;

      const rawPrimary =
        typeof ai.matchedTheme === "string" ? ai.matchedTheme.trim() : "";
      const validPrimary: RootedTheme | "Not Applicable" =
        rawPrimary === "Rooted Inspect" ||
        rawPrimary === "ML Training" ||
        rawPrimary === "Edge AI Optimization"
          ? rawPrimary
          : aiApplicable
          ? enriched.matchedTheme || "Rooted Inspect"
          : "Not Applicable";

      const rawSecondary =
        typeof ai.secondaryTheme === "string" ? ai.secondaryTheme.trim() : "";
      const validSecondary: RootedTheme | null =
        (rawSecondary === "Rooted Inspect" ||
          rawSecondary === "ML Training" ||
          rawSecondary === "Edge AI Optimization") &&
        rawSecondary !== validPrimary
          ? rawSecondary
          : null;

      const offering =
        validPrimary === "Not Applicable"
          ? "Not Applicable"
          : validSecondary
          ? `${validPrimary} + ${validSecondary}`
          : validPrimary;

      enriched = {
        ...enriched,
        companyName:
          typeof ai.companyName === "string" && ai.companyName.trim().length > 1
            ? ai.companyName.trim()
            : enriched.companyName,
        contactName:
          typeof ai.contactName === "string" && ai.contactName.trim().length > 1
            ? ai.contactName.trim()
            : null,
        designation:
          typeof ai.designation === "string" && ai.designation.trim().length > 1
            ? ai.designation.trim()
            : null,
        city:
          typeof ai.city === "string" && ai.city.trim().length > 1
            ? ai.city.trim()
            : enriched.city,
        niche:
          typeof ai.niche === "string" && ai.niche.trim().length > 1
            ? ai.niche.trim()
            : enriched.niche,
        address:
          typeof ai.address === "string" && ai.address.trim().length > 3
            ? ai.address.trim()
            : enriched.address,
        isApplicable: aiApplicable && validPrimary !== "Not Applicable",
        matchedTheme: validPrimary,
        secondaryTheme: validSecondary,
        applicableOffering: offering,
        nonApplicableReason:
          typeof ai.nonApplicableReason === "string" && ai.nonApplicableReason.trim()
            ? ai.nonApplicableReason.trim()
            : null,
        icpScore: aiApplicable ? aiScore : Math.min(aiScore ?? 30, 35),
        websiteSummary:
          typeof ai.websiteSummary === "string"
            ? ai.websiteSummary.trim()
            : enriched.websiteSummary,
        inspectionFitSummary:
          typeof ai.inspectionFitSummary === "string"
            ? ai.inspectionFitSummary.trim()
            : enriched.inspectionFitSummary,
        acquisitionAngle:
          typeof ai.acquisitionAngle === "string" && ai.acquisitionAngle.trim()
            ? ai.acquisitionAngle.trim()
            : enriched.acquisitionAngle,
        targetDecisionMaker:
          typeof ai.targetDecisionMaker === "string" && ai.targetDecisionMaker.trim()
            ? ai.targetDecisionMaker.trim()
            : enriched.targetDecisionMaker,
        extractedTags: Array.isArray(ai.tags)
          ? ai.tags.filter((t): t is string => typeof t === "string").slice(0, 4)
          : enriched.extractedTags,
        alreadyExtracted: true,
      };
    } catch (err) {
      console.warn(
        `Groq contact extraction fallback for ${candidate.website}:`,
        err instanceof Error ? err.message : err
      );
    }
  }

  return enriched;
}

function normalizeCompanyDedupeKey(name?: string | null): string {
  return String(name || "")
    .trim()
    .toLowerCase()
    .replace(/\b(pvt|private|ltd|limited|inc|llc|llp|india|solutions|technologies)\b/g, "")
    .replace(/[^a-z0-9]/g, "");
}

function normalizePhoneDedupeTail(phone?: string | null): string {
  const digits = String(phone || "").replace(/\D+/g, "");
  return digits.length >= 10 ? digits.slice(-10) : "";
}

export async function discoverAndQualifyApplicableLeads(options: {
  cities: string[];
  niches: string[];
  targetApplicableCount: number;
  minIcpScore: number;
  requireVerifiedEmail: boolean;
  sources: {
    overpass: boolean;
    wikidata: boolean;
    duckduckgo: boolean;
  };
  seedUrls?: string[];
  excludeDomains?: Set<string>;
  excludeEmails?: Set<string>;
  excludePhones?: Set<string>;
  excludeCompanies?: Set<string>;
  concurrency?: number;
  timeBudgetMs?: number;
  onCandidateEvent?: (item: FlowStepProcessedItem) => void;
}): Promise<{
  applicableCandidates: DiscoveredCompanyCandidate[];
  rejectedCandidates: DiscoveredCompanyCandidate[];
  processedItems: FlowStepProcessedItem[];
  duplicateSkippedCount: number;
  sourceCounts: Record<string, number>;
  roundsExecuted: number;
}> {
  const startMs = Date.now();
  const timeBudgetMs = options.timeBudgetMs ?? 42000;
  const cities =
    options.cities.length > 0 ? options.cities : [...TARGET_CITIES];
  const niches =
    options.niches.length > 0
      ? options.niches
      : [...TARGET_INSPECTION_NICHES];

  const seenDomains = new Set<string>(options.excludeDomains || []);
  const seenEmails = new Set<string>(options.excludeEmails || []);
  const seenPhones = new Set<string>(options.excludePhones || []);
  const seenCompanies = new Set<string>(options.excludeCompanies || []);
  let duplicateSkippedCount = 0;

  const sourceCounts: Record<string, number> = {
    seed_url: 0,
    overpass_osm: 0,
    wikidata: 0,
    duckduckgo_web: 0,
  };
  const applicableCandidates: DiscoveredCompanyCandidate[] = [];
  const rejectedCandidates: DiscoveredCompanyCandidate[] = [];
  const processedItems: FlowStepProcessedItem[] = [];

  const emitItem = (item: FlowStepProcessedItem) => {
    try {
      options.onCandidateEvent?.(item);
    } catch {
      // ignore callback error
    }
  };

  const crawlBatch = async (rawList: DiscoveredCompanyCandidate[]) => {
    const unseen: DiscoveredCompanyCandidate[] = [];
    for (const cand of rawList) {
      const root = getHostnameRoot(cand.website);
      const companyKey = normalizeCompanyDedupeKey(cand.companyName);
      if (
        !root ||
        seenDomains.has(root) ||
        (companyKey.length >= 4 && seenCompanies.has(companyKey))
      ) {
        duplicateSkippedCount += 1;
        const dupItem: FlowStepProcessedItem = {
          id: root || cand.companyName,
          companyName: cand.companyName,
          website: cand.website,
          city: cand.city,
          niche: cand.niche,
          outcome: "duplicate",
          reason: "Already in CRM or already checked in this run.",
        };
        processedItems.push(dupItem);
        emitItem(dupItem);
        continue;
      }
      seenDomains.add(root);
      sourceCounts[cand.source] = (sourceCounts[cand.source] || 0) + 1;
      unseen.push(cand);
    }
    if (unseen.length === 0) return;

    const concurrency = Math.max(2, Math.min(options.concurrency ?? 4, 5));
    let cursor = 0;
    await Promise.all(
      Array.from({ length: Math.min(concurrency, unseen.length) }, async () => {
        while (cursor < unseen.length) {
          if (
            applicableCandidates.length >= options.targetApplicableCount ||
            Date.now() - startMs >= timeBudgetMs
          ) {
            break;
          }
          const idx = cursor++;
          const cand = unseen[idx];
          const itemId = getHostnameRoot(cand.website) || cand.companyName;

          emitItem({
            id: itemId,
            companyName: cand.companyName,
            website: cand.website,
            city: cand.city,
            niche: cand.niche,
            outcome: "processing",
            reason: `Crawling ${cand.website} for contacts & RootedAI theme fit...`,
          });

          const c = await crawlCompanyWebsiteForContacts(cand, {
            deadlineMs: startMs + timeBudgetMs + 4000,
          });
          const email = (c.primaryEmail || "").trim().toLowerCase();
          const phoneTail = normalizePhoneDedupeTail(c.primaryPhone);
          const companyKey = normalizeCompanyDedupeKey(c.companyName);

          if (
            (email && seenEmails.has(email)) ||
            (phoneTail && seenPhones.has(phoneTail)) ||
            (companyKey.length >= 4 && seenCompanies.has(companyKey))
          ) {
            duplicateSkippedCount += 1;
            const dupItem: FlowStepProcessedItem = {
              id: itemId,
              companyName: c.companyName,
              website: c.website,
              city: c.city,
              niche: c.niche,
              email: c.primaryEmail,
              phone: c.primaryPhone,
              outcome: "duplicate",
              reason: "Matched existing CRM contact/company after crawl.",
            };
            processedItems.push(dupItem);
            emitItem(dupItem);
            continue;
          }

          const emailOk = options.requireVerifiedEmail
            ? Boolean(c.primaryEmail && c.mxVerified)
            : Boolean(c.primaryEmail);
          const scoreOk = (c.icpScore ?? 0) >= options.minIcpScore;

          if (c.isApplicable && emailOk && scoreOk) {
            if (email) seenEmails.add(email);
            if (phoneTail) seenPhones.add(phoneTail);
            if (companyKey.length >= 4) seenCompanies.add(companyKey);
            applicableCandidates.push(c);

            const matchItem: FlowStepProcessedItem = {
              id: itemId,
              companyName: c.companyName,
              website: c.website,
              city: c.city,
              niche: c.niche,
              email: c.primaryEmail,
              phone: c.primaryPhone,
              mxVerified: c.mxVerified,
              icpScore: c.icpScore ?? null,
              matchedTheme: c.applicableOffering || c.matchedTheme || "Rooted Inspect",
              acquisitionAngle: c.acquisitionAngle || c.inspectionFitSummary || null,
              outcome: "matched",
              reason: `Fits ${c.applicableOffering || "Rooted Inspect"} (ICP ${c.icpScore}/100).`,
            };
            processedItems.push(matchItem);
            emitItem(matchItem);
          } else {
            rejectedCandidates.push(c);
            const failReason = !c.isApplicable
              ? c.nonApplicableReason || "Not applicable to Rooted Inspect / ML / Edge AI."
              : !c.primaryEmail
              ? "No public business email found on website."
              : options.requireVerifiedEmail && !c.mxVerified
              ? `Email domain MX check failed (${c.primaryEmail}).`
              : `ICP score ${c.icpScore ?? 0} below threshold ${options.minIcpScore}.`;

            const rejItem: FlowStepProcessedItem = {
              id: itemId,
              companyName: c.companyName,
              website: c.website,
              city: c.city,
              niche: c.niche,
              email: c.primaryEmail,
              phone: c.primaryPhone,
              mxVerified: c.mxVerified,
              icpScore: c.icpScore ?? null,
              matchedTheme: c.applicableOffering || "Not Applicable",
              outcome: "rejected",
              reason: failReason,
            };
            processedItems.push(rejItem);
            emitItem(rejItem);
          }
        }
      })
    );
  };

  let roundsExecuted = 0;

  // Iterate across rounds (up to 5 rounds) with Wikidata OFFSET pagination & Wikipedia rotation until targetApplicableCount is found
  for (let roundIdx = 0; roundIdx < 5; roundIdx++) {
    if (
      applicableCandidates.length >= options.targetApplicableCount ||
      Date.now() - startMs >= timeBudgetMs
    ) {
      break;
    }
    roundsExecuted += 1;
    const pool = await discoverFreeManufacturingLeads({
      cities,
      niches,
      maxResults: Math.max(options.targetApplicableCount * 2, 10),
      sources: options.sources,
      seedUrls: options.seedUrls,
      wikidataOffset: roundIdx * 40,
      roundIndex: roundIdx,
    });
    if (pool.candidates.length === 0 && roundIdx > 0) {
      continue;
    }
    await crawlBatch(pool.candidates);
  }

  return {
    applicableCandidates: applicableCandidates.slice(0, options.targetApplicableCount),
    rejectedCandidates,
    processedItems: processedItems.slice(0, 60),
    duplicateSkippedCount,
    sourceCounts,
    roundsExecuted,
  };
}

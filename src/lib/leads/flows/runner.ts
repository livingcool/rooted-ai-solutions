import crypto from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  callGroqJson,
  GROQ_AGENT_MODELS,
} from "@/lib/hiring/resume-analyzer";
import { syncInboundEmailsToCrm } from "@/lib/email/imap-sync";
import {
  CRM_STAGES,
  LEAD_TYPES,
  SYNTHETIC_LEAD_EMAIL_DOMAIN,
  type CrmStage,
  type LeadCrmData,
  type LeadType,
} from "@/lib/leads/crm";
import {
  crawlCompanyWebsiteForContacts,
  discoverAndQualifyApplicableLeads,
  TARGET_CITIES,
  TARGET_INSPECTION_NICHES,
  type DiscoveredCompanyCandidate,
} from "@/lib/leads/free-sourcing";
import {
  approveAndSendLeadEmail,
  enrichProspect,
  packDetectedTools,
  sendApprovalDigestEmail,
  type EnrichedProspect,
  type LeadAnalysis,
  type ProspectRow,
} from "@/lib/leads/pipeline";
import type {
  FlowNode,
  FlowProgressEvent,
  FlowRunSummaryMetrics,
  FlowStepLog,
  LeadAutomationFlowRow,
  LeadAutomationRunRow,
} from "@/lib/leads/flows/types";

interface FlowExecutionContext {
  candidates: DiscoveredCompanyCandidate[];
  rejectedCandidates: DiscoveredCompanyCandidate[];
  searchRounds: number;
  storedProspects: EnrichedProspect[];
  qualifiedProspects: EnrichedProspect[];
  draftedLeadIds: string[];
  sentLeadIds: string[];
  digestQueuedIds: string[];
  repliesSyncedCount: number;
}

function normalizePhoneTail(phone?: string | null): string {
  const digits = String(phone || "").replace(/\D+/g, "");
  return digits.length >= 10 ? digits.slice(-10) : "";
}

function normalizeCompanyKey(name?: string | null): string {
  return String(name || "")
    .trim()
    .toLowerCase()
    .replace(/\b(pvt|private|ltd|limited|inc|llc|llp|india|solutions|technologies)\b/g, "")
    .replace(/[^a-z0-9]/g, "");
}

function getStringArrayConfig(
  config: Record<string, unknown>,
  key: string,
  fallback: readonly string[]
): string[] {
  const val = config[key];
  if (Array.isArray(val)) {
    return val.filter((v): v is string => typeof v === "string" && v.trim().length > 0);
  }
  return [...fallback];
}

function getNumberConfig(
  config: Record<string, unknown>,
  key: string,
  fallback: number,
  min = 1,
  max = 500
): number {
  const raw = config[key];
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return Math.max(min, Math.min(max, Math.round(raw)));
  }
  return fallback;
}

function getBooleanConfig(
  config: Record<string, unknown>,
  key: string,
  fallback: boolean
): boolean {
  const raw = config[key];
  return typeof raw === "boolean" ? raw : fallback;
}

function getThemeUrl(offering?: string | null): string {
  const lower = (offering || "").toLowerCase();
  if (lower.includes("rooted inspect")) {
    return "https://www.rootedai.co.in/rooted-inspect";
  }
  if (lower.includes("edge ai")) {
    return "https://www.rootedai.co.in/ai-integration-deployment";
  }
  if (lower.includes("ml training")) {
    return "https://www.rootedai.co.in/machine-learning-solutions";
  }
  return "https://www.rootedai.co.in/rooted-inspect";
}

function buildDeterministicThemeDraft(params: {
  companyName: string;
  contactName?: string | null;
  city: string;
  niche: string;
  applicableOffering?: string | null;
  inspectionFitSummary?: string | null;
  acquisitionAngle?: string | null;
  senderSignature: string;
}): { subject: string; body: string } {
  const greetingName =
    params.contactName && params.contactName.trim().length > 1
      ? params.contactName.trim().split(/\s+/)[0]
      : `${params.companyName} Team`;

  const offering = params.applicableOffering || "Rooted Inspect";
  const offeringLower = offering.toLowerCase();
  const isEdge = offeringLower.includes("edge ai");
  const isMl = offeringLower.includes("ml training");
  const isInspect = offeringLower.includes("rooted inspect") || (!isEdge && !isMl);
  const primaryUrl = getThemeUrl(offering);

  if (!isInspect && isEdge) {
    const fitLine =
      params.inspectionFitSummary ||
      `deploy low-latency, quantized AI models directly on your ${params.niche} edge hardware without cloud lag`;
    const subject = `Edge AI optimization & deterministic on-device output for ${params.companyName} (${params.city})`;
    const body = `Hi ${greetingName},

I am reaching out from RootedAI Solutions regarding your ${params.niche} engineering work in ${params.city}.

Alongside our inspection product, our core engineering strength is Edge AI optimization and custom ML training — turning heavy vision/sensor models into fast, reliable deployments on Jetson, IPCs, and embedded hardware to ${fitLine}.

How we deliver a solid desired output at the edge:
- Model quantization, pruning, and TensorRT/ONNX compilation for real-time frame rates and minimal compute footprint
- Custom ML training & fine-tuning on your domain data so production accuracy holds up under real lighting/sensor noise
- Fully offline, deterministic inference with zero cloud round-trip latency

Explore our deployment work here: https://www.rootedai.co.in/ai-integration-deployment

Would your engineering or embedded systems lead be open to a quick 15-minute technical call this week to review your target hardware and latency goals?

Best regards,
${params.senderSignature}
RootedAI Solutions | ${primaryUrl}`;
    return { subject, body };
  }

  if (!isInspect && isMl) {
    const fitLine =
      params.inspectionFitSummary ||
      `train domain-specific ML models engineered to deliver a consistent, production-grade desired output for ${params.niche}`;
    const subject = `Custom ML training for reliable production output at ${params.companyName} (${params.city})`;
    const body = `Hi ${greetingName},

I am reaching out from RootedAI Solutions regarding your ${params.niche} operations in ${params.city}.

Our core strength is custom ML model training and edge AI optimization — building models calibrated to your exact operational data to ${fitLine}.

What we focus on for clients:
- Curated dataset pipelines and domain-specific ML/vision training where generic off-the-shelf models miss edge cases
- Rigorous validation against your exact tolerance and accuracy KPIs for a solid desired output
- Optional Edge AI optimization (TensorRT/ONNX) to run reliably on-premise or on factory IPCs

You can view our ML capabilities here: https://www.rootedai.co.in/machine-learning-solutions

Would your engineering or operations team be open to a brief 15-minute discussion on the exact output metrics you want to automate or improve?

Best regards,
${params.senderSignature}
RootedAI Solutions | ${primaryUrl}`;
    return { subject, body };
  }

  const fitLine =
    params.inspectionFitSummary ||
    `automate visual defect detection and dimensional consistency checks across your ${params.niche} production line`;
  const edgeLine = isEdge
    ? "\n- Edge AI optimization so inspection runs offline at line speed on factory IPCs or Jetson devices with deterministic output"
    : isMl
    ? "\n- Custom ML model training tuned on your real part samples for high-precision, low-false-reject output"
    : "";

  const subject = `Automated visual quality inspection for ${params.companyName} (${params.city})`;
  const body = `Hi ${greetingName},

I am reaching out from RootedAI Solutions regarding your ${params.niche} manufacturing operations in ${params.city}.

We built Rooted Inspect (https://www.rootedai.co.in/rooted-inspect), backed by our core strengths in custom ML training and edge AI optimization, to ${fitLine}.

What teams use Rooted Inspect for:
- Real-time camera-based detection of surface defects, scratches, burrs, missing components, and assembly/label mismatches
- Consistent pass/fail output without slowing down existing line cycle times${edgeLine}
- Rapid proof-of-concept validation using your actual component samples

You can also view sample inspection workflows here: https://www.rootedai.co.in/demonstrations

Would your QA/QC or plant engineering team be open to a quick 15-minute walkthrough or a sample-part inspection test this week?

Best regards,
${params.senderSignature}
RootedAI Solutions | ${primaryUrl}`;

  return { subject, body };
}

async function generateThemeMatchedEmail(params: {
  companyName: string;
  contactName?: string | null;
  designation?: string | null;
  city: string;
  niche: string;
  applicableOffering?: string | null;
  websiteSummary?: string | null;
  inspectionFitSummary?: string | null;
  acquisitionAngle?: string | null;
  senderSignature: string;
}): Promise<{ subject: string; body: string }> {
  const fallback = buildDeterministicThemeDraft(params);
  const primaryUrl = getThemeUrl(params.applicableOffering);
  try {
    const ai = await callGroqJson({
      model: GROQ_AGENT_MODELS[0],
      fallbackModels: GROQ_AGENT_MODELS.slice(1),
      systemPrompt: `You write concise, credible B2B technical outreach emails for RootedAI Solutions.
RootedAI's core themes:
1. Flagship Product: "Rooted Inspect" (https://www.rootedai.co.in/rooted-inspect) — AI visual quality inspection for factory/manufacturing defects.
2. Core Strength: "ML Training" (https://www.rootedai.co.in/machine-learning-solutions) — custom ML/vision model training engineered for a solid, reliable desired output.
3. Core Strength: "Edge AI Optimization" (https://www.rootedai.co.in/ai-integration-deployment) — quantizing and deploying low-latency AI directly on edge/embedded/IPC hardware.

Construct the email strictly around the prospect's matched theme ("applicableOffering") and acquisitionAngle:
- Keep it practical, zero hype, under 165 words.
- Reference the prospect's real city, niche, and concrete problem/desired output.
- Include the primary matching RootedAI URL (${primaryUrl}).
- End with a soft 15-minute technical walkthrough or sample assessment CTA.
Return strict JSON: { "subject": "...", "body": "..." }`,
      userPrompt: JSON.stringify({
        companyName: params.companyName,
        contactName: params.contactName,
        designation: params.designation,
        city: params.city,
        niche: params.niche,
        applicableOffering: params.applicableOffering || "Rooted Inspect",
        websiteSummary: params.websiteSummary,
        inspectionFitSummary: params.inspectionFitSummary,
        acquisitionAngle: params.acquisitionAngle,
        primaryUrl,
        senderSignature: params.senderSignature,
      }),
      maxTokens: 550,
      functionName: "draft_theme_matched_outbound_email",
      reasoningEffort: "low",
    });

    const subject =
      typeof ai.subject === "string" && ai.subject.trim().length > 5
        ? ai.subject.trim()
        : fallback.subject;
    const body =
      typeof ai.body === "string" && ai.body.trim().length > 40
        ? ai.body.trim()
        : fallback.body;
    return { subject, body };
  } catch (err) {
    console.warn(
      `Groq email draft fallback for ${params.companyName}:`,
      err instanceof Error ? err.message : err
    );
    return fallback;
  }
}

async function runWithConcurrency<T, R>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = [];
  let cursor = 0;
  const workerCount = Math.max(1, Math.min(limit, items.length));
  await Promise.all(
    Array.from({ length: workerCount }, async () => {
      while (cursor < items.length) {
        const idx = cursor++;
        results[idx] = await fn(items[idx]);
      }
    })
  );
  return results;
}

export async function executeAutomationFlow(
  supabase: SupabaseClient,
  flow: LeadAutomationFlowRow,
  options: {
    dryRun: boolean;
    triggerSource: string;
    onProgress?: (event: FlowProgressEvent) => void;
  }
): Promise<LeadAutomationRunRow> {
  const startedAt = new Date().toISOString();
  const runId = crypto.randomUUID();
  const stepLogs: FlowStepLog[] = [];
  const emit = (event: FlowProgressEvent) => {
    try {
      options.onProgress?.(event);
    } catch (cbErr) {
      console.warn("Flow progress callback error:", cbErr);
    }
  };
  const ctx: FlowExecutionContext = {
    candidates: [],
    rejectedCandidates: [],
    searchRounds: 0,
    storedProspects: [],
    qualifiedProspects: [],
    draftedLeadIds: [],
    sentLeadIds: [],
    digestQueuedIds: [],
    repliesSyncedCount: 0,
  };

  // Insert initial run row
  const { error: initRunErr } = await supabase
    .from("lead_automation_runs")
    .insert([
      {
        id: runId,
        flow_id: flow.id,
        status: "running",
        dry_run: options.dryRun,
        trigger_source: options.triggerSource,
        started_at: startedAt,
        step_logs_json: [],
        summary_metrics_json: {},
      },
    ]);

  if (initRunErr) {
    throw new Error(
      `Failed to initialize automation run record: ${initRunErr.message}`
    );
  }

  emit({
    type: "run_started",
    runId,
    totalSteps: flow.nodes_json.length,
  });

  let hasFailures = false;

  for (let i = 0; i < flow.nodes_json.length; i++) {
    const node = flow.nodes_json[i];
    if (!node.enabled) {
      const skippedLog: FlowStepLog = {
        nodeId: node.id,
        functionKey: node.functionKey,
        label: node.label,
        status: "skipped",
        durationMs: 0,
        inputCount: 0,
        outputCount: 0,
        summary: "Step disabled in flow builder.",
      };
      stepLogs.push(skippedLog);
      emit({ type: "step_finished", runId, stepLog: skippedLog });
      continue;
    }

    emit({
      type: "step_started",
      runId,
      nodeId: node.id,
      stepIndex: i,
      label: node.label,
    });

    const t0 = Date.now();
    try {
      const log = await executeSingleNode(supabase, flow, node, ctx, options);
      const completedLog: FlowStepLog = {
        ...log,
        durationMs: Date.now() - t0,
      };
      stepLogs.push(completedLog);
      emit({ type: "step_finished", runId, stepLog: completedLog });
    } catch (err) {
      hasFailures = true;
      const errMessage = err instanceof Error ? err.message : "Unknown step error";
      console.error(`Automation flow step ${node.functionKey} failed:`, errMessage);
      const failedLog: FlowStepLog = {
        nodeId: node.id,
        functionKey: node.functionKey,
        label: node.label,
        status: "failed",
        durationMs: Date.now() - t0,
        inputCount: ctx.candidates.length || ctx.qualifiedProspects.length,
        outputCount: 0,
        summary: `Failed: ${errMessage}`,
        error: errMessage,
      };
      stepLogs.push(failedLog);
      emit({ type: "step_finished", runId, stepLog: failedLog });
      // Stop downstream sending steps if upstream critical step failed
      if (
        node.functionKey === "discover_leads" ||
        node.functionKey === "deduplicate_and_store"
      ) {
        break;
      }
    }
  }

  const finishedAt = new Date().toISOString();
  const finalStatus: LeadAutomationRunRow["status"] = hasFailures
    ? stepLogs.some((s) => s.status === "completed")
      ? "partial"
      : "failed"
    : "completed";

  const affectedLeadIds = Array.from(
    new Set([
      ...ctx.storedProspects.map((p) => p.id),
      ...ctx.qualifiedProspects.map((p) => p.id),
      ...ctx.draftedLeadIds,
      ...ctx.sentLeadIds,
    ])
  );

  const summaryMetrics: FlowRunSummaryMetrics = {
    discoveredCount: ctx.candidates.length,
    contactsExtractedCount: ctx.candidates.filter(
      (c) => Boolean(c.primaryEmail || c.primaryPhone)
    ).length,
    rejectedCount: ctx.rejectedCandidates.length,
    searchRounds: ctx.searchRounds,
    storedLeadCount: ctx.storedProspects.length,
    qualifiedCount: ctx.qualifiedProspects.length,
    draftedCount: ctx.draftedLeadIds.length,
    sentCount: ctx.sentLeadIds.length,
    digestQueuedCount: ctx.digestQueuedIds.length,
    repliesSyncedCount: ctx.repliesSyncedCount,
    affectedLeadIds,
    candidatePreview: ctx.candidates.slice(0, 20),
  };

  const { data: updatedRun, error: finishErr } = await supabase
    .from("lead_automation_runs")
    .update({
      status: finalStatus,
      finished_at: finishedAt,
      step_logs_json: stepLogs,
      summary_metrics_json: summaryMetrics,
    })
    .eq("id", runId)
    .select("*")
    .single();

  if (finishErr) {
    throw new Error(`Failed to finalize automation run: ${finishErr.message}`);
  }

  if (!options.dryRun) {
    const { error: flowUpdErr } = await supabase
      .from("lead_automation_flows")
      .update({ last_run_at: finishedAt })
      .eq("id", flow.id);
    if (flowUpdErr) {
      console.error("Failed to update flow last_run_at:", flowUpdErr.message);
    }
  }

  const finalRun = updatedRun as LeadAutomationRunRow;
  emit({ type: "run_finished", run: finalRun });
  return finalRun;
}

async function executeSingleNode(
  supabase: SupabaseClient,
  flow: LeadAutomationFlowRow,
  node: FlowNode,
  ctx: FlowExecutionContext,
  options: { dryRun: boolean; triggerSource: string }
): Promise<Omit<FlowStepLog, "durationMs">> {
  const cfg = node.config || {};

  switch (node.functionKey) {
    case "discover_leads": {
      const cities = getStringArrayConfig(cfg, "cities", TARGET_CITIES);
      const niches = getStringArrayConfig(
        cfg,
        "niches",
        TARGET_INSPECTION_NICHES
      );
      const maxResults = getNumberConfig(cfg, "maxResults", 10, 1, 40);
      const seedUrls = getStringArrayConfig(cfg, "seedUrls", []);

      // Pull downstream qualification criteria + existing CRM domains so we search until target applicable companies are found
      const scoreNode = flow.nodes_json.find((n) => n.functionKey === "score_icp");
      const extractNode = flow.nodes_json.find((n) => n.functionKey === "extract_contacts");
      const minIcpScore = getNumberConfig(scoreNode?.config || {}, "minIcpScore", 55, 0, 100);
      const requireVerifiedEmail =
        getBooleanConfig(scoreNode?.config || {}, "requireVerifiedEmail", true) &&
        getBooleanConfig(extractNode?.config || {}, "requireMxVerification", true);
      const concurrency = getNumberConfig(extractNode?.config || {}, "maxConcurrency", 3, 1, 6);

      const { data: existingRows } = await supabase
        .from("prospects")
        .select("*");
      const excludeDomains = new Set<string>();
      const excludeEmails = new Set<string>();
      const excludePhones = new Set<string>();
      const excludeCompanies = new Set<string>();
      const freeMailDomains = new Set([
        "gmail.com",
        "yahoo.com",
        "yahoo.co.in",
        "outlook.com",
        "hotmail.com",
        "rediffmail.com",
        "icloud.com",
      ]);

      for (const row of (existingRows || []) as ProspectRow[]) {
        const enriched = enrichProspect(row);
        if (enriched.website) {
          try {
            excludeDomains.add(
              new URL(
                enriched.website.startsWith("http")
                  ? enriched.website
                  : `https://${enriched.website}`
              ).hostname
                .toLowerCase()
                .replace(/^www\./, "")
            );
          } catch {
            // ignore invalid stored website
          }
        }
        const em = (enriched.email || "").trim().toLowerCase();
        if (em && !em.endsWith(SYNTHETIC_LEAD_EMAIL_DOMAIN)) {
          excludeEmails.add(em);
          const dom = em.split("@")[1];
          if (dom && !freeMailDomains.has(dom)) {
            excludeDomains.add(dom);
          }
        }
        const ph = normalizePhoneTail(enriched.analysis.phone);
        if (ph) excludePhones.add(ph);
        const co = normalizeCompanyKey(enriched.company_name);
        if (co.length >= 4) excludeCompanies.add(co);
      }

      const {
        applicableCandidates,
        rejectedCandidates,
        duplicateSkippedCount,
        sourceCounts,
        roundsExecuted,
      } = await discoverAndQualifyApplicableLeads({
        cities,
        niches,
        targetApplicableCount: maxResults,
        minIcpScore,
        requireVerifiedEmail,
        sources: {
          overpass: getBooleanConfig(cfg, "useOverpass", true),
          wikidata: getBooleanConfig(cfg, "useWikidata", true),
          duckduckgo: getBooleanConfig(cfg, "useDuckDuckGo", true),
        },
        seedUrls,
        excludeDomains,
        excludeEmails,
        excludePhones,
        excludeCompanies,
        concurrency,
      });

      ctx.candidates = applicableCandidates;
      ctx.rejectedCandidates = rejectedCandidates;
      ctx.searchRounds = roundsExecuted;
      return {
        nodeId: node.id,
        functionKey: node.functionKey,
        label: node.label,
        status: "completed",
        inputCount: cities.length * niches.length,
        outputCount: ctx.candidates.length,
        summary: `Searched ${roundsExecuted} round(s) across ${cities.join(
          ", "
        )}: found ${ctx.candidates.length} unique applicable companies (omitted ${duplicateSkippedCount} duplicates, filtered ${
          rejectedCandidates.length
        } non-applicable/unreachable; OSM: ${sourceCounts.overpass_osm || 0}, Wikidata: ${
          sourceCounts.wikidata || 0
        }, Web: ${sourceCounts.duckduckgo_web || 0}, Seeds: ${
          sourceCounts.seed_url || 0
        }).`,
      };
    }

    case "extract_contacts": {
      const inputCount = ctx.candidates.length;
      if (inputCount === 0) {
        return {
          nodeId: node.id,
          functionKey: node.functionKey,
          label: node.label,
          status: "completed",
          inputCount: 0,
          outputCount: 0,
          summary: "No applicable candidates to crawl.",
        };
      }
      const concurrency = getNumberConfig(cfg, "maxConcurrency", 3, 1, 6);
      const requireMx = getBooleanConfig(cfg, "requireMxVerification", true);
      const needCrawl = ctx.candidates.filter((c) => !c.alreadyExtracted);
      const alreadyDone = ctx.candidates.filter((c) => Boolean(c.alreadyExtracted));
      const newlyCrawled =
        needCrawl.length > 0
          ? await runWithConcurrency(needCrawl, concurrency, crawlCompanyWebsiteForContacts)
          : [];
      const merged = [...alreadyDone, ...newlyCrawled].filter(
        (c) => c.isApplicable !== false
      );
      ctx.candidates = merged;
      const withEmail = merged.filter((c) =>
        requireMx ? Boolean(c.primaryEmail && c.mxVerified) : Boolean(c.primaryEmail)
      );
      return {
        nodeId: node.id,
        functionKey: node.functionKey,
        label: node.label,
        status: "completed",
        inputCount,
        outputCount: withEmail.length,
        summary: `Verified ${merged.length} applicable companies with ${withEmail.length} ${
          requireMx ? "MX-verified " : ""
        }contacts (${alreadyDone.length} researched during discovery loop).`,
      };
    }

    case "deduplicate_and_store": {
      const inputCount = ctx.candidates.length;
      const requireEmail = getBooleanConfig(cfg, "requireEmailToStore", true);
      const rawLeadType =
        typeof cfg.leadType === "string" &&
        (LEAD_TYPES as readonly string[]).includes(cfg.leadType)
          ? (cfg.leadType as LeadType)
          : "outbound";
      const rawStage =
        typeof cfg.crmStage === "string" &&
        (CRM_STAGES as readonly string[]).includes(cfg.crmStage)
          ? (cfg.crmStage as CrmStage)
          : "new_lead";
      const leadSource =
        typeof cfg.leadSource === "string" && cfg.leadSource.trim()
          ? cfg.leadSource.trim()
          : "Automated Free Outbound";

      const { data: existingRows, error: fetchErr } = await supabase
        .from("prospects")
        .select("*");
      if (fetchErr) {
        throw new Error(`Failed to fetch existing prospects: ${fetchErr.message}`);
      }

      const existing = ((existingRows || []) as ProspectRow[]).map(enrichProspect);
      const seenEmails = new Set<string>();
      const seenPhones = new Set<string>();
      const seenCompanies = new Set<string>();

      for (const p of existing) {
        const em = (p.email || "").trim().toLowerCase();
        if (em && !em.endsWith(SYNTHETIC_LEAD_EMAIL_DOMAIN)) seenEmails.add(em);
        const ph = normalizePhoneTail(p.analysis.phone);
        if (ph) seenPhones.add(ph);
        const co = normalizeCompanyKey(p.company_name);
        if (co.length >= 4) seenCompanies.add(co);
      }

      const nowIso = new Date().toISOString();
      const rowsToInsert: Array<Record<string, unknown>> = [];
      let duplicateSkips = 0;
      let missingEmailSkips = 0;

      for (const cand of ctx.candidates) {
        const email = (cand.primaryEmail || "").trim().toLowerCase();
        if (requireEmail && !email) {
          missingEmailSkips += 1;
          continue;
        }
        const phoneTail = normalizePhoneTail(cand.primaryPhone);
        const companyKey = normalizeCompanyKey(cand.companyName);

        if (
          (email && seenEmails.has(email)) ||
          (phoneTail && seenPhones.has(phoneTail)) ||
          (companyKey.length >= 4 && seenCompanies.has(companyKey))
        ) {
          duplicateSkips += 1;
          continue;
        }

        if (email) seenEmails.add(email);
        if (phoneTail) seenPhones.add(phoneTail);
        if (companyKey.length >= 4) seenCompanies.add(companyKey);

        const storedEmail =
          email ||
          `lead-${crypto.randomUUID().slice(0, 8)}${SYNTHETIC_LEAD_EMAIL_DOMAIN}`;

        const nameParts = (cand.contactName || "").trim().split(/\s+/).filter(Boolean);
        const firstName =
          nameParts[0] || cand.companyName.slice(0, 60) || "Operations Team";
        const lastName =
          nameParts.length > 1 ? nameParts.slice(1).join(" ") : null;

        const score = cand.icpScore ?? 60;
        const priority = score >= 75 ? "high" : score >= 50 ? "medium" : "low";
        const offeringLower = (cand.applicableOffering || "").toLowerCase();
        const themeCategory = offeringLower.includes("rooted inspect")
          ? "Industrial Vision / Rooted Inspect"
          : "Custom AI / ML Platform";
        const themeUrl = getThemeUrl(cand.applicableOffering);
        const analysis: LeadAnalysis = {
          category: themeCategory,
          priority,
          isActionable: true,
          requirementSummary:
            cand.inspectionFitSummary ||
            `Outbound ${cand.applicableOffering || "Rooted Inspect"} prospect (${cand.niche} in ${cand.city}).`,
          recommendedAction:
            cand.acquisitionAngle ||
            `Send tailored ${cand.applicableOffering || "Rooted Inspect"} outreach focused on desired output.`,
          relevantUrl: themeUrl,
          submittedAt: nowIso,
          ageLabel: "Automated Outbound",
          phone: cand.primaryPhone || null,
          address: cand.address || `${cand.city}, India`,
          designation: cand.designation || cand.targetDecisionMaker || null,
          hasEmail: Boolean(email),
          projectType: cand.niche,
          businessType: `${cand.city} Manufacturing`,
          source: cand.source,
          researchDossier: {
            websiteSummary: cand.websiteSummary || null,
            applicableOffering: cand.applicableOffering || "Rooted Inspect",
            isApplicable: cand.isApplicable !== false,
            acquisitionAngle: cand.acquisitionAngle || null,
            targetDecisionMaker: cand.targetDecisionMaker || null,
            industrialCluster: cand.industrialCluster || cand.city,
            icpScore: score,
            mxVerified: Boolean(cand.mxVerified),
            allEmailsFound: cand.rawEmails || [],
            allPhonesFound: cand.rawPhones || [],
            discoverySource: cand.source,
            researchedAt: nowIso,
          },
          analyzedAt: nowIso,
        };

        const crm: LeadCrmData = {
          crmStage: rawStage,
          leadType: rawLeadType,
          dealValue: 0,
          currency: "INR",
          owner: "Ganesh K",
          leadSource,
          nextFollowUpAt: null,
          convertedAt: null,
          designation: cand.designation || cand.targetDecisionMaker || null,
          address: cand.address || `${cand.city}, India`,
          websiteEnrichedAt: nowIso,
          websiteSummary: cand.websiteSummary || null,
          activities: [
            {
              id: `flow-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              timestamp: nowIso,
              type: "created",
              summary: `Researched via "${flow.name}" (${cand.source}, ${cand.city}, ICP ${score}/100). Target angle: ${
                cand.acquisitionAngle || cand.inspectionFitSummary || cand.niche
              }`,
            },
          ],
        };

        const tags = Array.from(
          new Set([
            cand.city,
            cand.niche,
            `ICP:${score}`,
            cand.mxVerified ? "MX-Verified" : "MX-Unverified",
            ...(cand.extractedTags || []),
          ])
        ).slice(0, 6);

        rowsToInsert.push({
          first_name: firstName,
          last_name: lastName,
          email: storedEmail,
          company_name: cand.companyName,
          website: cand.website,
          pain_point:
            cand.acquisitionAngle ||
            cand.inspectionFitSummary ||
            `${cand.niche} in ${cand.city} — Rooted Inspect candidate`,
          status: "queued",
          detected_tools: packDetectedTools(tags, analysis, crm),
        });
      }

      if (options.dryRun) {
        return {
          nodeId: node.id,
          functionKey: node.functionKey,
          label: node.label,
          status: "completed",
          inputCount,
          outputCount: rowsToInsert.length,
          summary: `[Dry Run] Would store ${rowsToInsert.length} new outbound leads (skipped ${duplicateSkips} duplicates, ${missingEmailSkips} without email).`,
        };
      }

      if (rowsToInsert.length > 0) {
        const { data: inserted, error: insErr } = await supabase
          .from("prospects")
          .insert(rowsToInsert)
          .select("*");
        if (insErr) {
          throw new Error(`Failed to store outbound leads: ${insErr.message}`);
        }
        ctx.storedProspects = ((inserted || []) as ProspectRow[]).map(
          enrichProspect
        );
      }

      return {
        nodeId: node.id,
        functionKey: node.functionKey,
        label: node.label,
        status: "completed",
        inputCount,
        outputCount: ctx.storedProspects.length,
        summary: `Stored ${ctx.storedProspects.length} new outbound leads in pipeline (skipped ${duplicateSkips} duplicates, ${missingEmailSkips} without email).`,
      };
    }

    case "score_icp": {
      const minScore = getNumberConfig(cfg, "minIcpScore", 55, 0, 100);
      const requireVerifiedEmail = getBooleanConfig(
        cfg,
        "requireVerifiedEmail",
        true
      );
      const includeExistingOutbound = getBooleanConfig(
        cfg,
        "includeExistingUncontactedOutbound",
        true
      );

      if (options.dryRun) {
        const qualifiedCands = ctx.candidates.filter((c) => {
          const score = c.icpScore ?? 0;
          const emailOk = requireVerifiedEmail
            ? Boolean(c.primaryEmail && c.mxVerified)
            : Boolean(c.primaryEmail);
          return score >= minScore && emailOk;
        });
        return {
          nodeId: node.id,
          functionKey: node.functionKey,
          label: node.label,
          status: "completed",
          inputCount: ctx.candidates.length,
          outputCount: qualifiedCands.length,
          summary: `[Dry Run] ${qualifiedCands.length} candidates meet ICP score >= ${minScore}.`,
        };
      }

      const pool = new Map<string, EnrichedProspect>();
      for (const p of ctx.storedProspects) {
        pool.set(p.id, p);
      }

      if (includeExistingOutbound) {
        const { data: existingRows, error: fetchErr } = await supabase
          .from("prospects")
          .select("*")
          .in("status", ["pending", "drafted", "queued"])
          .order("created_at", { ascending: false })
          .limit(60);
        if (fetchErr) {
          throw new Error(
            `Failed to load outbound qualification pool: ${fetchErr.message}`
          );
        }
        for (const row of (existingRows || []) as ProspectRow[]) {
          const p = enrichProspect(row);
          if (p.crm.leadType === "outbound" && p.crm.crmStage === "new_lead") {
            pool.set(p.id, p);
          }
        }
      }

      const allPool = Array.from(pool.values());
      const qualified = allPool.filter((p) => {
        if (
          requireVerifiedEmail &&
          (p.analysis.hasEmail === false ||
            p.email.toLowerCase().endsWith(SYNTHETIC_LEAD_EMAIL_DOMAIN))
        ) {
          return false;
        }
        const icpTag = p.tools.find((t) => t.startsWith("ICP:"));
        const numericScore = icpTag
          ? Number(icpTag.replace("ICP:", ""))
          : p.analysis.priority === "high"
          ? 80
          : p.analysis.priority === "medium"
          ? 65
          : 40;
        return numericScore >= minScore;
      });

      ctx.qualifiedProspects = qualified;
      return {
        nodeId: node.id,
        functionKey: node.functionKey,
        label: node.label,
        status: "completed",
        inputCount: allPool.length,
        outputCount: qualified.length,
        summary: `Qualified ${qualified.length} of ${allPool.length} outbound prospects (ICP >= ${minScore}).`,
      };
    }

    case "draft_inspection_email": {
      const overwrite = getBooleanConfig(cfg, "overwriteExistingDraft", false);
      const senderSignature =
        typeof cfg.senderSignature === "string" && cfg.senderSignature.trim()
          ? cfg.senderSignature.trim()
          : "Ganesh K | RootedAI Solutions";

      if (options.dryRun) {
        const sample = ctx.candidates.find((c) => Boolean(c.primaryEmail)) || ctx.candidates[0];
        if (!sample) {
          return {
            nodeId: node.id,
            functionKey: node.functionKey,
            label: node.label,
            status: "completed",
            inputCount: 0,
            outputCount: 0,
            summary: "[Dry Run] No candidates available for sample draft.",
          };
        }
        const preview = buildDeterministicThemeDraft({
          companyName: sample.companyName,
          contactName: sample.contactName,
          city: sample.city,
          niche: sample.niche,
          applicableOffering: sample.applicableOffering,
          inspectionFitSummary: sample.inspectionFitSummary,
          acquisitionAngle: sample.acquisitionAngle,
          senderSignature,
        });
        return {
          nodeId: node.id,
          functionKey: node.functionKey,
          label: node.label,
          status: "completed",
          inputCount: ctx.candidates.length,
          outputCount: ctx.candidates.length,
          summary: `[Dry Run] Sample Subject (${sample.applicableOffering || "Rooted Inspect"}) for ${sample.companyName}: "${preview.subject}"`,
        };
      }

      const targets =
        ctx.qualifiedProspects.length > 0
          ? ctx.qualifiedProspects
          : ctx.storedProspects;

      let draftedCount = 0;
      for (const p of targets) {
        if (
          !overwrite &&
          p.humanized_subject &&
          p.humanized_body &&
          p.humanized_body.toLowerCase().includes("rootedai")
        ) {
          ctx.draftedLeadIds.push(p.id);
          continue;
        }

        const draft = await generateThemeMatchedEmail({
          companyName: p.company_name || p.first_name,
          contactName: [p.first_name, p.last_name].filter(Boolean).join(" "),
          designation: p.analysis.designation,
          city: p.analysis.businessType?.replace(" Manufacturing", "") || p.analysis.address || "South India",
          niche: p.analysis.projectType || "Manufacturing",
          applicableOffering: p.analysis.researchDossier?.applicableOffering || p.analysis.category,
          websiteSummary: p.crm.websiteSummary,
          inspectionFitSummary: p.analysis.requirementSummary,
          acquisitionAngle: p.analysis.researchDossier?.acquisitionAngle || p.analysis.recommendedAction,
          senderSignature,
        });

        const { data: updated, error: updErr } = await supabase
          .from("prospects")
          .update({
            status: "drafted",
            humanized_subject: draft.subject,
            humanized_body: draft.body,
          })
          .eq("id", p.id)
          .select("*")
          .single();

        if (updErr) {
          throw new Error(
            `Failed saving draft for ${p.company_name || p.email}: ${updErr.message}`
          );
        }
        const enrichedUpd = enrichProspect(updated as ProspectRow);
        ctx.qualifiedProspects = ctx.qualifiedProspects.map((item) =>
          item.id === enrichedUpd.id ? enrichedUpd : item
        );
        ctx.draftedLeadIds.push(enrichedUpd.id);
        draftedCount += 1;
      }

      return {
        nodeId: node.id,
        functionKey: node.functionKey,
        label: node.label,
        status: "completed",
        inputCount: targets.length,
        outputCount: draftedCount,
        summary: `Prepared ${ctx.draftedLeadIds.length} tailored Rooted Inspect outreach drafts (${draftedCount} newly generated).`,
      };
    }

    case "outreach_send_or_gate": {
      const mode = cfg.mode === "auto_send" ? "auto_send" : "approval_gate";
      const maxPerRun = getNumberConfig(cfg, "maxEmailsPerRun", 8, 1, 25);
      const delayMs = getNumberConfig(cfg, "delayBetweenSendsMs", 1200, 0, 10000);

      // Enforce flow.daily_send_limit using outreach_logs sent today
      const startOfDay = new Date();
      startOfDay.setUTCHours(0, 0, 0, 0);
      const { count: sentTodayCount, error: countErr } = await supabase
        .from("outreach_logs")
        .select("id", { count: "exact", head: true })
        .eq("status", "sent")
        .gte("created_at", startOfDay.toISOString());

      if (countErr) {
        throw new Error(`Failed checking daily send limit: ${countErr.message}`);
      }

      const remainingDailyQuota = Math.max(
        0,
        flow.daily_send_limit - (sentTodayCount || 0)
      );
      const batchCap = Math.min(maxPerRun, remainingDailyQuota);

      const candidatesForOutreach = (
        ctx.qualifiedProspects.length > 0
          ? ctx.qualifiedProspects
          : ctx.storedProspects
      ).filter(
        (p) =>
          p.status !== "sent" &&
          p.status !== "replied" &&
          p.status !== "opt_out" &&
          p.analysis.hasEmail !== false &&
          !p.email.toLowerCase().endsWith(SYNTHETIC_LEAD_EMAIL_DOMAIN)
      );

      if (options.dryRun) {
        return {
          nodeId: node.id,
          functionKey: node.functionKey,
          label: node.label,
          status: "completed",
          inputCount: candidatesForOutreach.length,
          outputCount: Math.min(candidatesForOutreach.length, batchCap),
          summary: `[Dry Run] Mode=${mode}; daily quota remaining=${remainingDailyQuota}/${flow.daily_send_limit}; batch cap=${batchCap}.`,
        };
      }

      const batch = candidatesForOutreach.slice(0, batchCap);
      if (batch.length === 0) {
        return {
          nodeId: node.id,
          functionKey: node.functionKey,
          label: node.label,
          status: "completed",
          inputCount: candidatesForOutreach.length,
          outputCount: 0,
          summary:
            remainingDailyQuota === 0
              ? `Daily send limit (${flow.daily_send_limit}) reached; no emails dispatched.`
              : "No new email-ready outbound leads in batch.",
        };
      }

      if (mode === "approval_gate") {
        // Ensure all batch leads are marked queued for the CRM Outbound Approvals tab
        const queuedNow = new Date().toISOString();
        for (const lead of batch) {
          const updatedCrm: LeadCrmData = {
            ...lead.crm,
            activities: [
              {
                id: `approval-q-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                timestamp: queuedNow,
                type: "note" as const,
                summary: `Queued in CRM Outbound Approvals tab & digest sent for approval ("${lead.humanized_subject || "Rooted Inspect Outreach"}")`,
              },
              ...lead.crm.activities,
            ].slice(0, 50),
          };
          await supabase
            .from("prospects")
            .update({
              status: "queued",
              detected_tools: packDetectedTools(lead.tools, lead.analysis, updatedCrm),
            })
            .eq("id", lead.id);
        }
        const digest = await sendApprovalDigestEmail(supabase, batch);
        ctx.digestQueuedIds = batch.map((b) => b.id);
        return {
          nodeId: node.id,
          functionKey: node.functionKey,
          label: node.label,
          status: "completed",
          inputCount: candidatesForOutreach.length,
          outputCount: batch.length,
          summary: `Queued ${batch.length} outbound approvals in CRM "Outbound Approvals" tab & emailed preview digest to ${digest.sentTo}.`,
        };
      }

      // Auto-send mode with polite inter-send delay
      let sentCount = 0;
      const errors: string[] = [];
      for (let i = 0; i < batch.length; i++) {
        const lead = batch[i];
        try {
          await approveAndSendLeadEmail(supabase, lead.id);
          ctx.sentLeadIds.push(lead.id);
          sentCount += 1;
          if (i < batch.length - 1 && delayMs > 0) {
            await new Promise((resolve) => setTimeout(resolve, delayMs));
          }
        } catch (sendErr) {
          const msg = sendErr instanceof Error ? sendErr.message : "Send failed";
          errors.push(`${lead.company_name || lead.email}: ${msg}`);
        }
      }

      if (sentCount === 0 && errors.length > 0) {
        throw new Error(errors.join(" | "));
      }

      return {
        nodeId: node.id,
        functionKey: node.functionKey,
        label: node.label,
        status: "completed",
        inputCount: batch.length,
        outputCount: sentCount,
        summary: `Auto-sent ${sentCount}/${batch.length} Rooted Inspect emails${
          errors.length > 0 ? ` (${errors.length} failed)` : ""
        }.`,
      };
    }

    case "sync_replies_and_crm": {
      if (options.dryRun) {
        return {
          nodeId: node.id,
          functionKey: node.functionKey,
          label: node.label,
          status: "completed",
          inputCount: 0,
          outputCount: 0,
          summary: "[Dry Run] Skipped live IMAP inbox polling.",
        };
      }
      const daysBack = getNumberConfig(cfg, "daysBack", 14, 1, 60);
      const summary = await syncInboundEmailsToCrm(supabase, { daysBack });
      ctx.repliesSyncedCount = summary.matchedRepliesCount;
      return {
        nodeId: node.id,
        functionKey: node.functionKey,
        label: node.label,
        status: "completed",
        inputCount: summary.checkedMessages,
        outputCount:
          summary.matchedRepliesCount + summary.createdInboundLeadsCount,
        summary: `Checked ${summary.checkedMessages} inbox messages; matched ${summary.matchedRepliesCount} CRM replies & ${summary.createdInboundLeadsCount} new inbound leads.`,
      };
    }
  }
}

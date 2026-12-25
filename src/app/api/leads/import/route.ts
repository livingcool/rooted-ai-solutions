import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { z } from "zod";
import { authorizeLeadRequest } from "@/lib/leads/auth";
import {
  CRM_STAGES,
  LEAD_TYPES,
  SYNTHETIC_LEAD_EMAIL_DOMAIN,
  type LeadCrmData,
} from "@/lib/leads/crm";
import {
  deterministicAnalyzeAndDraft,
  enrichProspect,
  getSupabaseAdmin,
  packDetectedTools,
  type ProspectRow,
} from "@/lib/leads/pipeline";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

const CsvLeadRowSchema = z.object({
  firstName: z.string().max(120).optional().default(""),
  lastName: z.string().max(120).optional().default(""),
  email: z.string().trim().max(254).optional().default(""),
  phone: z.string().max(40).optional().default(""),
  companyName: z.string().max(180).optional().default(""),
  designation: z.string().max(120).optional().default(""),
  address: z.string().max(300).optional().default(""),
  website: z.string().max(300).optional().default(""),
  requirement: z.string().max(5000).optional().default(""),
  dealValue: z.number().min(0).max(1000000000).optional().default(0),
  currency: z.enum(["INR", "USD"]).optional().default("INR"),
});

const ImportLeadsSchema = z.object({
  rows: z.array(CsvLeadRowSchema).min(1).max(300),
  leadType: z.enum(LEAD_TYPES).optional().default("outbound"),
  crmStage: z.enum(CRM_STAGES).optional().default("new_lead"),
  leadSource: z.string().max(80).optional().default("CSV Import"),
  skipDuplicates: z.boolean().optional().default(true),
});

function normalizePhoneDigits(phone?: string | null): string {
  const digits = String(phone || "").replace(/\D+/g, "");
  return digits.length >= 10 ? digits.slice(-10) : "";
}

export async function POST(request: NextRequest) {
  try {
    const auth = await authorizeLeadRequest(request);
    if (!auth.authorized) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const rawBody: unknown = await request.json();
    const parsed = ImportLeadsSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    const { data: existingRows, error: fetchErr } = await supabase
      .from("prospects")
      .select("*");
    if (fetchErr) {
      throw new Error(`Failed to fetch existing leads: ${fetchErr.message}`);
    }

    const existing = ((existingRows || []) as ProspectRow[]).map(enrichProspect);
    const seenEmails = new Set<string>();
    const seenPhones = new Set<string>();

    for (const p of existing) {
      const em = (p.email || "").trim().toLowerCase();
      if (em && !em.endsWith(SYNTHETIC_LEAD_EMAIL_DOMAIN)) {
        seenEmails.add(em);
      }
      const ph = normalizePhoneDigits(p.analysis.phone);
      if (ph) seenPhones.add(ph);
    }

    const nowIso = new Date().toISOString();
    const toInsert: Array<Record<string, unknown>> = [];
    const duplicateLabels: string[] = [];
    let invalidCount = 0;

    for (const row of parsed.data.rows) {
      const cleanEmail = row.email.trim().toLowerCase();
      const validEmail =
        cleanEmail && z.string().email().safeParse(cleanEmail).success
          ? cleanEmail
          : "";
      const phoneDigits = normalizePhoneDigits(row.phone);

      const hasAnyIdentity = Boolean(
        validEmail ||
          phoneDigits ||
          row.firstName.trim() ||
          row.companyName.trim()
      );
      if (!hasAnyIdentity) {
        invalidCount += 1;
        continue;
      }

      if (parsed.data.skipDuplicates) {
        if (validEmail && seenEmails.has(validEmail)) {
          duplicateLabels.push(`${row.firstName || row.companyName || validEmail} (${validEmail})`);
          continue;
        }
        if (phoneDigits && seenPhones.has(phoneDigits)) {
          duplicateLabels.push(`${row.firstName || row.companyName || row.phone} (${row.phone})`);
          continue;
        }
      }

      if (validEmail) seenEmails.add(validEmail);
      if (phoneDigits) seenPhones.add(phoneDigits);

      const storedEmail =
        validEmail ||
        `lead-${crypto.randomUUID().slice(0, 8)}${SYNTHETIC_LEAD_EMAIL_DOMAIN}`;
      const firstName =
        row.firstName.trim() ||
        row.companyName.trim() ||
        (validEmail ? validEmail.split("@")[0] : "Prospect");

      const baseRow: ProspectRow = {
        id: crypto.randomUUID(),
        first_name: firstName,
        last_name: row.lastName.trim() || null,
        email: storedEmail,
        company_name: row.companyName.trim() || null,
        website: row.website.trim() || null,
        detected_tools: [],
        pain_point: row.requirement.trim() || "CSV imported prospect",
        status: "drafted",
        humanized_subject: null,
        humanized_body: null,
        sent_at: null,
        created_at: nowIso,
        updated_at: nowIso,
      };

      const analysisOut = deterministicAnalyzeAndDraft(baseRow, {
        name: `${firstName} ${row.lastName}`.trim(),
        email: storedEmail,
        company: row.companyName.trim(),
        phone: row.phone.trim(),
        message: baseRow.pain_point,
        created_at: nowIso,
      });

      const crm: LeadCrmData = {
        crmStage: parsed.data.crmStage,
        leadType: parsed.data.leadType,
        dealValue: row.dealValue,
        currency: row.currency,
        owner: "Ganesh K",
        leadSource: parsed.data.leadSource,
        nextFollowUpAt: null,
        convertedAt:
          parsed.data.crmStage === "converted" ? nowIso : null,
        designation: row.designation.trim() || null,
        address: row.address.trim() || null,
        activities: [
          {
            id: `csv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            timestamp: nowIso,
            type: "created",
            summary: `Imported via CSV (${parsed.data.leadSource})`,
          },
        ],
      };

      toInsert.push({
        first_name: firstName,
        last_name: baseRow.last_name,
        email: storedEmail,
        company_name: baseRow.company_name,
        website: baseRow.website,
        pain_point: baseRow.pain_point,
        status: "drafted",
        humanized_subject: analysisOut.subject,
        humanized_body: analysisOut.body,
        detected_tools: packDetectedTools(
          analysisOut.tools,
          {
            ...analysisOut.analysis,
            phone: row.phone.trim() || null,
            address: row.address.trim() || null,
            designation: row.designation.trim() || null,
            hasEmail: Boolean(validEmail),
            source: "csv_import",
          },
          crm
        ),
      });
    }

    let createdCount = 0;
    if (toInsert.length > 0) {
      const { data: inserted, error: insErr } = await supabase
        .from("prospects")
        .insert(toInsert)
        .select("id");
      if (insErr) {
        throw new Error(`CSV insert failed: ${insErr.message}`);
      }
      createdCount = (inserted || []).length;
    }

    return NextResponse.json({
      success: true,
      createdCount,
      skippedDuplicatesCount: duplicateLabels.length,
      invalidCount,
      duplicates: duplicateLabels.slice(0, 20),
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to import CSV leads";
    console.error("POST /api/leads/import error:", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

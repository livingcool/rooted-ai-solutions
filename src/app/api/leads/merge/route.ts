import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authorizeLeadRequest } from "@/lib/leads/auth";
import {
  deriveNextFollowUpFromEvents,
  isSyntheticLeadEmail,
  type LeadCrmData,
} from "@/lib/leads/crm";
import {
  enrichProspect,
  getSupabaseAdmin,
  packDetectedTools,
  type ProspectRow,
} from "@/lib/leads/pipeline";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

const MergeLeadsSchema = z.object({
  primaryId: z.string().uuid(),
  secondaryId: z.string().uuid(),
});

export async function POST(request: NextRequest) {
  try {
    const auth = await authorizeLeadRequest(request);
    if (!auth.authorized) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const rawBody: unknown = await request.json();
    const parsed = MergeLeadsSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { primaryId, secondaryId } = parsed.data;
    if (primaryId === secondaryId) {
      return NextResponse.json(
        { error: "Primary and secondary lead IDs must differ." },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    const { data: rows, error: fetchErr } = await supabase
      .from("prospects")
      .select("*")
      .in("id", [primaryId, secondaryId]);
    if (fetchErr || !rows || rows.length < 2) {
      return NextResponse.json(
        { error: "Could not find both leads to merge." },
        { status: 404 }
      );
    }

    const primaryRow = (rows as ProspectRow[]).find((r) => r.id === primaryId)!;
    const secondaryRow = (rows as ProspectRow[]).find((r) => r.id === secondaryId)!;
    const primary = enrichProspect(primaryRow);
    const secondary = enrichProspect(secondaryRow);

    const nowIso = new Date().toISOString();
    const mergedEmail = !isSyntheticLeadEmail(primary.email)
      ? primary.email
      : !isSyntheticLeadEmail(secondary.email)
      ? secondary.email
      : primary.email;

    const mergedPhone =
      primary.analysis.phone || secondary.analysis.phone || null;
    const mergedCompany = primary.company_name || secondary.company_name || null;
    const mergedWebsite = primary.website || secondary.website || null;
    const mergedPainPoint = [primary.pain_point, secondary.pain_point]
      .filter((v): v is string => Boolean(v && v.trim()))
      .filter((v, idx, arr) => arr.indexOf(v) === idx)
      .join("\n---\n");

    const mergedEventsMap = new Map(
      [...(primary.crm.scheduledEvents || []), ...(secondary.crm.scheduledEvents || [])].map(
        (ev) => [ev.id, ev]
      )
    );
    const mergedEvents = Array.from(mergedEventsMap.values());

    const mergedActivities = [
      {
        id: `merge-${Date.now()}`,
        timestamp: nowIso,
        type: "note" as const,
        summary: `Merged duplicate lead "${secondary.first_name}" (${secondary.email}) into this record.`,
      },
      ...primary.crm.activities,
      ...secondary.crm.activities,
    ]
      .sort(
        (a, b) =>
          new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
      )
      .slice(0, 60);

    const mergedMsgIds = Array.from(
      new Set([
        ...(primary.crm.inboundMessageIds || []),
        ...(secondary.crm.inboundMessageIds || []),
      ])
    ).slice(0, 50);

    const mergedTools = Array.from(
      new Set([...primary.tools, ...secondary.tools])
    ).slice(0, 15);

    const mergedCrm: LeadCrmData = {
      ...primary.crm,
      dealValue: Math.max(primary.crm.dealValue || 0, secondary.crm.dealValue || 0),
      designation: primary.crm.designation || secondary.crm.designation || null,
      address: primary.crm.address || secondary.crm.address || null,
      scheduledEvents: mergedEvents,
      nextFollowUpAt: deriveNextFollowUpFromEvents(
        mergedEvents,
        primary.crm.nextFollowUpAt || secondary.crm.nextFollowUpAt
      ),
      inboundMessageIds: mergedMsgIds,
      activities: mergedActivities,
    };

    const mergedAnalysis = {
      ...primary.analysis,
      phone: mergedPhone,
      hasEmail: !isSyntheticLeadEmail(mergedEmail),
      address: primary.analysis.address || secondary.analysis.address || null,
      designation:
        primary.analysis.designation || secondary.analysis.designation || null,
    };

    // Re-point any outreach logs before deleting secondary row
    await supabase
      .from("outreach_logs")
      .update({ prospect_id: primaryId })
      .eq("prospect_id", secondaryId);

    const { data: updatedPrimary, error: updErr } = await supabase
      .from("prospects")
      .update({
        first_name: primary.first_name || secondary.first_name,
        last_name: primary.last_name || secondary.last_name,
        email: mergedEmail,
        company_name: mergedCompany,
        website: mergedWebsite,
        pain_point: mergedPainPoint || primary.pain_point,
        detected_tools: packDetectedTools(mergedTools, mergedAnalysis, mergedCrm),
        updated_at: nowIso,
      })
      .eq("id", primaryId)
      .select()
      .single();

    if (updErr || !updatedPrimary) {
      throw new Error(`Merge update failed: ${updErr?.message || "unknown"}`);
    }

    const { error: delErr } = await supabase
      .from("prospects")
      .delete()
      .eq("id", secondaryId);
    if (delErr) {
      throw new Error(`Could not remove merged duplicate: ${delErr.message}`);
    }

    return NextResponse.json({
      success: true,
      prospect: enrichProspect(updatedPrimary as ProspectRow),
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to merge leads";
    console.error("POST /api/leads/merge error:", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

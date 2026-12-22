import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { z } from "zod";
import { authorizeLeadRequest } from "@/lib/leads/auth";
import {
  CRM_STAGE_META,
  CRM_STAGES,
  deriveNextFollowUpFromEvents,
  isSyntheticLeadEmail,
  LEAD_TYPES,
  SCHEDULED_EVENT_STATUSES,
  SCHEDULED_EVENT_TYPES,
  SYNTHETIC_LEAD_EMAIL_DOMAIN,
  type CrmStage,
  type LeadCrmData,
  type ScheduledLeadEvent,
} from "@/lib/leads/crm";
import {
  enrichProspect,
  getSupabaseAdmin,
  packDetectedTools,
  PROSPECT_STATUSES,
  ProspectRow,
  ProspectStatus,
} from "@/lib/leads/pipeline";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

const UpdateLeadSchema = z.object({
  status: z.enum(PROSPECT_STATUSES).optional(),
  priority: z.enum(["high", "medium", "low", "spam"]).optional(),
  firstName: z.string().max(120).optional(),
  lastName: z.string().max(120).nullable().optional(),
  email: z
    .string()
    .trim()
    .max(254)
    .refine(
      (val) => val === "" || z.string().email().safeParse(val).success,
      "Invalid email address"
    )
    .optional(),
  companyName: z.string().max(180).nullable().optional(),
  website: z.string().max(300).nullable().optional(),
  phone: z.string().max(40).nullable().optional(),
  address: z.string().max(300).nullable().optional(),
  designation: z.string().max(120).nullable().optional(),
  humanized_subject: z.string().max(300).optional(),
  humanized_body: z.string().max(15000).optional(),
  correctionNotes: z.string().max(1000).optional(),
  requirementSummary: z.string().max(2000).optional(),
  crmStage: z.enum(CRM_STAGES).optional(),
  leadType: z.enum(LEAD_TYPES).optional(),
  dealValue: z.number().min(0).max(1000000000).optional(),
  currency: z.enum(["INR", "USD"]).optional(),
  owner: z.string().max(120).optional(),
  leadSource: z.string().max(80).optional(),
  nextFollowUpAt: z.string().nullable().optional(),
  activityNote: z.string().max(1000).optional(),
  activityType: z.enum(["note", "call", "meeting", "stage_change"]).optional(),
  addScheduledEvent: z
    .object({
      title: z.string().min(1).max(180),
      dateTime: z.string().min(1).max(80),
      type: z.enum(SCHEDULED_EVENT_TYPES).optional().default("meeting"),
      status: z.enum(SCHEDULED_EVENT_STATUSES).optional().default("scheduled"),
      location: z.string().max(240).nullable().optional(),
      notes: z.string().max(1000).nullable().optional(),
    })
    .optional(),
  updateScheduledEvent: z
    .object({
      id: z.string().min(1).max(120),
      title: z.string().min(1).max(180).optional(),
      dateTime: z.string().min(1).max(80).optional(),
      type: z.enum(SCHEDULED_EVENT_TYPES).optional(),
      status: z.enum(SCHEDULED_EVENT_STATUSES).optional(),
      location: z.string().max(240).nullable().optional(),
      notes: z.string().max(1000).nullable().optional(),
    })
    .optional(),
  deleteScheduledEventId: z.string().min(1).max(120).optional(),
});

function syncStatusFromCrmStage(
  stage: CrmStage,
  currentStatus: ProspectStatus
): ProspectStatus {
  if (stage === "spam" || stage === "lost") return "opt_out";
  if (
    stage === "replied" ||
    stage === "meeting_booked" ||
    stage === "proposal_sent" ||
    stage === "converted"
  ) {
    return "replied";
  }
  if (stage === "contacted") return "sent";
  if (stage === "new_lead" && currentStatus === "opt_out") return "drafted";
  return currentStatus;
}

export async function PATCH(
  request: NextRequest,
  context: { params: { id: string } }
) {
  try {
    const leadId = context.params.id;
    if (!z.string().uuid().safeParse(leadId).success) {
      return NextResponse.json({ error: "Invalid lead ID" }, { status: 400 });
    }

    const auth = await authorizeLeadRequest(request, leadId);
    if (!auth.authorized) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const rawBody: unknown = await request.json();
    const parsed = UpdateLeadSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    const { data: existing, error: fetchErr } = await supabase
      .from("prospects")
      .select("*")
      .eq("id", leadId)
      .single();

    if (fetchErr || !existing) {
      return NextResponse.json({ error: "Lead not found" }, { status: 404 });
    }

    const enriched = enrichProspect(existing as ProspectRow);
    const nowIso = new Date().toISOString();

    const nextAnalysis = {
      ...enriched.analysis,
      ...(parsed.data.correctionNotes !== undefined
        ? { correctionNotes: parsed.data.correctionNotes }
        : {}),
      ...(parsed.data.requirementSummary !== undefined
        ? { requirementSummary: parsed.data.requirementSummary }
        : {}),
      ...(parsed.data.priority !== undefined
        ? { priority: parsed.data.priority }
        : {}),
      ...(parsed.data.phone !== undefined
        ? { phone: parsed.data.phone?.trim() || null }
        : {}),
      ...(parsed.data.address !== undefined
        ? { address: parsed.data.address?.trim() || null }
        : {}),
      ...(parsed.data.designation !== undefined
        ? { designation: parsed.data.designation?.trim() || null }
        : {}),
    };

    const existingEvents: ScheduledLeadEvent[] = [
      ...(enriched.crm.scheduledEvents ?? []),
    ];

    const nextCrm: LeadCrmData = {
      ...enriched.crm,
      ...(parsed.data.leadType !== undefined
        ? { leadType: parsed.data.leadType }
        : {}),
      ...(parsed.data.dealValue !== undefined
        ? { dealValue: parsed.data.dealValue }
        : {}),
      ...(parsed.data.currency !== undefined
        ? { currency: parsed.data.currency }
        : {}),
      ...(parsed.data.owner !== undefined ? { owner: parsed.data.owner } : {}),
      ...(parsed.data.leadSource !== undefined
        ? { leadSource: parsed.data.leadSource }
        : {}),
      ...(parsed.data.address !== undefined
        ? { address: parsed.data.address?.trim() || null }
        : {}),
      ...(parsed.data.designation !== undefined
        ? { designation: parsed.data.designation?.trim() || null }
        : {}),
      ...(parsed.data.nextFollowUpAt !== undefined
        ? { nextFollowUpAt: parsed.data.nextFollowUpAt }
        : {}),
      scheduledEvents: existingEvents,
      activities: [...enriched.crm.activities],
    };

    let eventsMutated = false;

    if (parsed.data.addScheduledEvent) {
      const evInput = parsed.data.addScheduledEvent;
      const newEvent: ScheduledLeadEvent = {
        id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: evInput.title.trim(),
        dateTime: evInput.dateTime,
        type: evInput.type,
        status: evInput.status,
        location: evInput.location?.trim() || null,
        notes: evInput.notes?.trim() || null,
      };
      nextCrm.scheduledEvents = [newEvent, ...(nextCrm.scheduledEvents ?? [])];
      nextCrm.activities = [
        {
          id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          timestamp: nowIso,
          type: "meeting" as const,
          summary: `Scheduled ${newEvent.type.replace("_", " ")}: ${newEvent.title}`,
        },
        ...nextCrm.activities,
      ].slice(0, 50);
      eventsMutated = true;
    }

    if (parsed.data.updateScheduledEvent) {
      const updEv = parsed.data.updateScheduledEvent;
      let targetBefore: ScheduledLeadEvent | undefined;
      nextCrm.scheduledEvents = (nextCrm.scheduledEvents ?? []).map((ev) => {
        if (ev.id !== updEv.id) return ev;
        targetBefore = ev;
        return {
          ...ev,
          ...(updEv.title !== undefined ? { title: updEv.title.trim() } : {}),
          ...(updEv.dateTime !== undefined ? { dateTime: updEv.dateTime } : {}),
          ...(updEv.type !== undefined ? { type: updEv.type } : {}),
          ...(updEv.status !== undefined ? { status: updEv.status } : {}),
          ...(updEv.location !== undefined
            ? { location: updEv.location?.trim() || null }
            : {}),
          ...(updEv.notes !== undefined
            ? { notes: updEv.notes?.trim() || null }
            : {}),
        };
      });
      if (targetBefore && updEv.status && updEv.status !== targetBefore.status) {
        nextCrm.activities = [
          {
            id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            timestamp: nowIso,
            type: "meeting" as const,
            summary: `Event "${updEv.title || targetBefore.title}" marked ${updEv.status}`,
          },
          ...nextCrm.activities,
        ].slice(0, 50);
      }
      eventsMutated = true;
    }

    if (parsed.data.deleteScheduledEventId) {
      nextCrm.scheduledEvents = (nextCrm.scheduledEvents ?? []).filter(
        (ev) => ev.id !== parsed.data.deleteScheduledEventId
      );
      eventsMutated = true;
    }

    if (eventsMutated) {
      nextCrm.nextFollowUpAt = deriveNextFollowUpFromEvents(
        nextCrm.scheduledEvents,
        null
      );
    }

    let nextStatus: ProspectStatus | undefined = parsed.data.status;

    if (parsed.data.crmStage !== undefined) {
      const prevStage = enriched.crm.crmStage;
      const newStage = parsed.data.crmStage;
      nextCrm.crmStage = newStage;
      if (newStage === "converted" && !nextCrm.convertedAt) {
        nextCrm.convertedAt = nowIso;
      } else if (newStage !== "converted" && prevStage === "converted") {
        nextCrm.convertedAt = null;
      }
      if (prevStage !== newStage) {
        nextCrm.activities = [
          {
            id: `act-${Date.now()}`,
            timestamp: nowIso,
            type: "stage_change" as const,
            summary: `Stage changed: ${CRM_STAGE_META[prevStage].label} → ${CRM_STAGE_META[newStage].label}`,
          },
          ...nextCrm.activities,
        ].slice(0, 50);
      }
      if (nextStatus === undefined) {
        nextStatus = syncStatusFromCrmStage(newStage, enriched.status);
      }
      if (newStage === "spam") {
        nextAnalysis.isActionable = false;
        if (parsed.data.priority === undefined) nextAnalysis.priority = "spam";
      } else {
        nextAnalysis.isActionable = true;
        if (
          nextAnalysis.priority === "spam" &&
          parsed.data.priority === undefined
        ) {
          nextAnalysis.priority = "medium";
        }
      }
    } else if (parsed.data.status !== undefined) {
      if (parsed.data.status === "opt_out") {
        nextAnalysis.isActionable = false;
        nextCrm.crmStage = "spam";
        if (parsed.data.priority === undefined) nextAnalysis.priority = "spam";
      } else {
        nextAnalysis.isActionable = true;
        if (nextCrm.crmStage === "spam") {
          nextCrm.crmStage =
            parsed.data.status === "replied"
              ? "replied"
              : parsed.data.status === "sent"
              ? "contacted"
              : "new_lead";
        }
        if (
          nextAnalysis.priority === "spam" &&
          parsed.data.priority === undefined
        ) {
          nextAnalysis.priority = "medium";
        }
      }
    }

    if (parsed.data.activityNote && parsed.data.activityNote.trim()) {
      nextCrm.activities = [
        {
          id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          timestamp: nowIso,
          type: parsed.data.activityType || "note",
          summary: parsed.data.activityNote.trim(),
        },
        ...nextCrm.activities,
      ].slice(0, 50);
    }

    const updatePayload: Record<string, unknown> = {
      detected_tools: packDetectedTools(enriched.tools, nextAnalysis, nextCrm),
      updated_at: nowIso,
    };
    if (parsed.data.firstName !== undefined) {
      const trimmedFirst = parsed.data.firstName.trim();
      updatePayload.first_name =
        trimmedFirst ||
        parsed.data.companyName?.trim() ||
        enriched.company_name ||
        "Unnamed Lead";
    }
    if (parsed.data.lastName !== undefined) {
      updatePayload.last_name = parsed.data.lastName?.trim() || null;
    }
    if (parsed.data.companyName !== undefined) {
      updatePayload.company_name = parsed.data.companyName?.trim() || null;
    }
    if (parsed.data.website !== undefined) {
      updatePayload.website = parsed.data.website?.trim() || null;
    }
    if (parsed.data.email !== undefined) {
      const trimmedEmail = parsed.data.email.toLowerCase().trim();
      if (trimmedEmail.length > 0) {
        updatePayload.email = trimmedEmail;
        nextAnalysis.hasEmail = true;
      } else {
        updatePayload.email = isSyntheticLeadEmail(enriched.email)
          ? enriched.email
          : `no-email-${crypto.randomUUID()}${SYNTHETIC_LEAD_EMAIL_DOMAIN}`;
        nextAnalysis.hasEmail = false;
      }
      updatePayload.detected_tools = packDetectedTools(
        enriched.tools,
        nextAnalysis,
        nextCrm
      );
    }
    if (nextStatus !== undefined) {
      updatePayload.status = nextStatus;
    }
    if (parsed.data.humanized_subject !== undefined) {
      updatePayload.humanized_subject = parsed.data.humanized_subject;
    }
    if (parsed.data.humanized_body !== undefined) {
      updatePayload.humanized_body = parsed.data.humanized_body;
    }

    const { data: updated, error: updErr } = await supabase
      .from("prospects")
      .update(updatePayload)
      .eq("id", leadId)
      .select()
      .single();

    if (updErr || !updated) {
      if (updErr?.code === "23505") {
        return NextResponse.json(
          { error: "Another lead already uses that email address." },
          { status: 409 }
        );
      }
      throw new Error(`Failed to update lead: ${updErr?.message || "unknown"}`);
    }

    return NextResponse.json({
      success: true,
      prospect: enrichProspect(updated as ProspectRow),
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to update lead";
    console.error("PATCH /api/leads/[id] error:", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: { id: string } }
) {
  try {
    const leadId = context.params.id;
    if (!z.string().uuid().safeParse(leadId).success) {
      return NextResponse.json({ error: "Invalid lead ID" }, { status: 400 });
    }

    const auth = await authorizeLeadRequest(request, leadId);
    if (!auth.authorized) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const supabase = getSupabaseAdmin();
    const { error: delErr } = await supabase
      .from("prospects")
      .delete()
      .eq("id", leadId);

    if (delErr) {
      throw new Error(`Failed to delete lead: ${delErr.message}`);
    }

    return NextResponse.json({ success: true, deletedId: leadId });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to delete lead";
    console.error("DELETE /api/leads/[id] error:", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

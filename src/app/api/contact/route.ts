import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { inspectionEnquirySchema } from "@/lib/validation/contact";

const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  process.env.SUPABASE_URL ||
  "https://gtxbxdgnfpaxwxrgcrgz.supabase.co";

const SUPABASE_ANON_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imd0eGJ4ZGduZnBheHd4cmdjcmd6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTg4MDc0MDYsImV4cCI6MjA3NDM4MzQwNn0.cFJ2Rg1Q8OXk7YsdnZu5ytwjjrzxrBoZld87CRTJYbU";

export async function POST(request: NextRequest) {
  try {
    const rawBody: unknown = await request.json();
    const parsed = inspectionEnquirySchema.safeParse(rawBody);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Validation failed",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const data = parsed.data;

    const formattedMessage = [
      `Component Manufactured: ${data.componentManufactured}`,
      `Current Inspection Method: ${data.currentInspectionMethod}`,
      `Deployment Preference: ${data.deploymentPreference || "Not specified"}`,
      `Challenge: ${data.inspectionChallenge}`,
    ].join("\n");

    const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: false },
    });

    const { error } = await supabase.from("contact_submissions").insert([
      {
        name: data.fullName,
        email: data.businessEmail,
        phone: data.phone,
        company: data.companyName,
        business_type: data.industry,
        project_type: data.expectedRequirement,
        message: formattedMessage,
      },
    ]);

    if (error) {
      console.error("Failed to insert inspection enquiry:", error.message);
      return NextResponse.json(
        { error: `Failed to save enquiry: ${error.message}` },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unexpected server error";
    console.error("Contact API error:", message);
    return NextResponse.json(
      { error: "Unable to process enquiry at this time." },
      { status: 500 }
    );
  }
}

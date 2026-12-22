import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
    if (req.method === "OPTIONS") {
        return new Response("ok", { headers: corsHeaders });
    }

    try {
        const body = await req.json();
        const email = String(body?.email ?? "").trim();
        const passcode = String(body?.passcode ?? "").trim().toUpperCase();

        if (!email || !passcode) {
            throw new Error("Missing email or passcode.");
        }

        const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
        const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
        const supabaseAdmin = createClient(supabaseUrl, supabaseKey);

        // Fetch all matching applications for this email (case-insensitive)
        const { data: apps, error: appError } = await supabaseAdmin
            .from("applications")
            .select("id, full_name, email")
            .ilike("email", email);

        if (appError) throw appError;
        if (!apps || apps.length === 0) {
            throw new Error("Invalid Login ID or Passcode.");
        }

        const appIds = apps.map((a) => a.id);

        const { data: interviews, error: interviewError } = await supabaseAdmin
            .from("final_interviews")
            .select("*")
            .in("application_id", appIds)
            .order("created_at", { ascending: false });

        if (interviewError || !interviews || interviews.length === 0) {
            throw new Error("No scheduled interview found for this candidate.");
        }

        const matchingInterview =
            interviews.find((iv) => String(iv.access_passcode ?? "").trim().toUpperCase() === passcode) || null;

        if (!matchingInterview) {
            throw new Error("Invalid Passcode.");
        }

        if (matchingInterview.expires_at && new Date() > new Date(matchingInterview.expires_at)) {
            throw new Error("Interview slot has expired. Please contact recruiting.");
        }

        const matchedApp = apps.find((a) => a.id === matchingInterview.application_id) || apps[0];

        return new Response(
            JSON.stringify({
                success: true,
                token: matchingInterview.interview_token,
                candidateName: matchedApp.full_name,
            }),
            { headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
    } catch (error: any) {
        return new Response(
            JSON.stringify({ error: error.message }),
            { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 401 }
        );
    }
});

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
        const { interviewId, force } = await req.json();
        if (!interviewId) throw new Error("Missing interviewId");

        const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
        const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
        const supabaseAdmin = createClient(supabaseUrl, supabaseKey);

        const { data: interview, error: interviewError } = await supabaseAdmin
            .from("interviews")
            .select("id, audio_url, question")
            .eq("id", interviewId)
            .single();

        if (interviewError || !interview) {
            throw new Error("Interview not found");
        }

        // Forward to the paced, rate-limited analyze-interview pipeline
        const resp = await fetch(`${supabaseUrl}/functions/v1/analyze-interview`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${supabaseKey}`,
            },
            body: JSON.stringify({
                interviewId: interview.id,
                audioUrl: interview.audio_url,
                question: interview.question,
                force: Boolean(force),
            }),
        });

        const payload = await resp.json();
        return new Response(JSON.stringify(payload), {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
            status: resp.ok ? 200 : resp.status,
        });
    } catch (error: any) {
        console.error("Error in assess-interview:", error);
        return new Response(
            JSON.stringify({ error: error.message }),
            { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 400 }
        );
    }
});

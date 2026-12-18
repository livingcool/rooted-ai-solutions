import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from "https://esm.sh/@supabase/supabase-js@2"

const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

serve(async (req) => {
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: corsHeaders })
    }

    try {
        const { interviewId } = await req.json()
        console.log(`Analyzing interview: ${interviewId}`);

        const supabaseAdmin = createClient(
            Deno.env.get('SUPABASE_URL') ?? '',
            Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
        )

        // 1. Get Interview Details
        const { data: interview, error: interviewError } = await supabaseAdmin
            .from('interviews')
            .select('*')
            .eq('id', interviewId)
            .single()

        if (interviewError || !interview) {
            console.error("Error fetching interview:", interviewError);
            throw new Error('Interview not found')
        }

        // 2. Download Audio
        console.log(`Downloading audio from: ${interview.audio_url}`);
        const { data: fileData, error: fileError } = await supabaseAdmin
            .storage
            .from('interview-recordings')
            .download(interview.audio_url)

        if (fileError) {
            console.error("Error downloading audio:", fileError);
            throw new Error('Failed to download audio')
        }

        // 3. Transcribe with Groq Whisper
        console.log("Transcribing with Groq Whisper...");
        const apiKey = Deno.env.get('GROQ_API_KEY');
        if (!apiKey) {
            throw new Error("GROQ_API_KEY is not set in environment variables.");
        }

        const formData = new FormData();
        formData.append('file', fileData, 'audio.webm'); // Assuming webm
        formData.append('model', 'whisper-large-v3-turbo');
        formData.append('response_format', 'json');

        const transcriptionResponse = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${apiKey}`,
            },
            body: formData
        });

        if (!transcriptionResponse.ok) {
            const errorText = await transcriptionResponse.text();
            console.error("Groq Whisper Error:", errorText);
            throw new Error(`Groq Whisper Error: ${transcriptionResponse.status} - ${errorText}`);
        }

        const transcriptionData = await transcriptionResponse.json();
        const transcription = transcriptionData.text;
        console.log("Transcription:", transcription);

        // 4. Analyze with Groq Llama
        console.log("Analyzing with Groq Llama...");
        const prompt = `
        You are an expert Communication Coach. Analyze this transcription of an interview answer to the question: "${interview.question}".
        
        Transcription: "${transcription}"
        
        Provide a JSON output with:
        - score: number (0-100) based on clarity, confidence, structure, and relevance.
        - feedback: string (max 50 words) highlighting strengths and areas for improvement.
        `;

        const analysisResponse = await fetch('https://api.groq.com/openai/v1/chat/completions', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${apiKey}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                model: 'openai/gpt-oss-20b',
                messages: [
                    { role: 'system', content: 'You are a helpful assistant that outputs JSON.' },
                    { role: 'user', content: prompt }
                ],
                reasoning_effort: 'low',
                include_reasoning: false,
                max_completion_tokens: 500,
                response_format: { type: 'json_object' }
            })
        });

        if (!analysisResponse.ok) {
            const errorText = await analysisResponse.text();
            console.error("Groq Llama Error:", errorText);
            throw new Error(`Groq Llama Error: ${analysisResponse.status} - ${errorText}`);
        }

        const analysisData = await analysisResponse.json();

        // --- Log Token Usage ---
        if (analysisData.usage) {
            await supabaseAdmin.from('ai_usage_logs').insert({
                provider: 'groq',
                model: 'openai/gpt-oss-20b',
                input_tokens: analysisData.usage.prompt_tokens || 0,
                output_tokens: analysisData.usage.completion_tokens || 0,
                total_tokens: analysisData.usage.total_tokens || 0,
                function_name: 'assess-interview',
                status: 'success'
            });
        }

        const content = analysisData.choices[0].message.content;

        let aiResult;
        try {
            aiResult = JSON.parse(content);
            aiResult.transcription = transcription;
        } catch (e) {
            console.error("JSON Parse Error:", e);
            aiResult = { score: 0, feedback: "AI Analysis failed.", transcription: transcription };
        }

        // 5. Update Interview Record
        console.log("Updating interview with score:", aiResult.score);
        const { error: updateError } = await supabaseAdmin
            .from('interviews')
            .update({
                transcription: aiResult.transcription,
                ai_score: aiResult.score,
                ai_feedback: aiResult.feedback
            })
            .eq('id', interviewId)

        if (updateError) throw updateError;

        // 6. Update Application Status
        await supabaseAdmin
            .from('applications')
            .update({ status: 'Communication Round' })
            .eq('id', interview.application_id)

        return new Response(
            JSON.stringify({ success: true, data: aiResult }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )

    } catch (error: any) {
        console.error("Error in assess-interview:", error);
        return new Response(
            JSON.stringify({ error: error.message }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 }
        )
    }
})

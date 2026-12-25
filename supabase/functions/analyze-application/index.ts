import { serve } from "https://deno.land/std@0.190.0/http/server.ts"
import { createClient } from "https://esm.sh/@supabase/supabase-js@2"
import * as pdfjsLib from 'npm:pdfjs-dist@4.0.379';
import { callGroqChatWithGate } from "../_shared/groq-client.ts";

const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

async function extractTextAndLinksFromPdf(data: Uint8Array): Promise<{ text: string; links: string[] }> {
    try {
        const loadingTask = pdfjsLib.getDocument({
            data: data,
            useSystemFonts: true,
        });
        const pdfDocument = await loadingTask.promise;
        let fullText = "";
        const linkSet = new Set<string>();

        for (let i = 1; i <= pdfDocument.numPages; i++) {
            const page = await pdfDocument.getPage(i);
            const textContent = await page.getTextContent();
            const pageText = textContent.items.map((item: any) => item.str).join(" ");
            fullText += pageText + "\n";
            try {
                const annotations = await page.getAnnotations();
                for (const ann of annotations as any[]) {
                    if (typeof ann?.url === "string" && ann.url.startsWith("http")) {
                        linkSet.add(ann.url.trim());
                    }
                }
            } catch {
                // Ignore annotation read failure on non-interactive PDFs
            }
        }
        const urlMatches = fullText.match(/https?:\/\/[^\s)>"'\]<]+/gi) || [];
        for (const u of urlMatches) {
            linkSet.add(u.replace(/[),.;]+$/, ""));
        }
        return { text: fullText, links: Array.from(linkSet).slice(0, 15) };
    } catch (error) {
        console.error("Error extracting text from PDF:", error);
        throw new Error("Failed to extract text from PDF");
    }
}

serve(async (req) => {
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: corsHeaders })
    }

    try {
        const { applicationId } = await req.json()
        console.log(`Analyzing application: ${applicationId}`);

        const supabaseAdmin = createClient(
            Deno.env.get('SUPABASE_URL') ?? '',
            Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
        )

        // 1. Fetch Application Data
        const { data: app, error: appError } = await supabaseAdmin
            .from('applications')
            .select('*, jobs(*)')
            .eq('id', applicationId)
            .single()

        if (appError || !app) {
            console.error("Fetch App Error:", appError);
            throw new Error("Application not found");
        }
        console.log("App Found:", app.id);

        // 2. Fetch Resume
        const resumePath = app.resume_url;
        if (!resumePath) throw new Error("No resume uploaded");

        console.log("Downloading Resume:", resumePath);

        let arrayBuffer: ArrayBuffer;
        if (resumePath.startsWith('http')) {
            // If full URL, fetch directly
            console.log("Resume is full URL, trying fetch...");
            const resp = await fetch(resumePath);
            if (!resp.ok) throw new Error("Failed to fetch resume URL");
            arrayBuffer = await resp.arrayBuffer();
        } else {
            // Storage download
            const { data: resumeData, error: resumeError } = await supabaseAdmin
                .storage
                .from('resumes')
                .download(resumePath);

            if (resumeError || !resumeData) {
                console.error("Resume Download Error:", resumeError);
                throw new Error("Failed to download resume");
            }
            arrayBuffer = await resumeData.arrayBuffer();
        }

        // 3. Extract Text & Embedded Links (PDF)
        console.log("Extracting Text & Links...");
        const { text: resumeText, links: extractedLinks } = await extractTextAndLinksFromPdf(new Uint8Array(arrayBuffer));
        console.log("Resume Text Extracted, Length:", resumeText.length, "Links:", extractedLinks.length);

        // 4. Update Resume Text in DB
        await supabaseAdmin
            .from('applications')
            .update({ resume_text: resumeText })
            .eq('id', applicationId);

        // 5. AI Analysis with Groq (OpenAI GPT-OSS 120B)
        console.log("Analyzing with Groq (openai/gpt-oss-120b)...");

        const groqKey = Deno.env.get('GROQ_API_KEY');
        if (!groqKey) {
            console.error("GROQ_API_KEY missing");
            throw new Error("GROQ_API_KEY is not set");
        }

        const job = app.jobs;
        const jobTitle = job.title;
        const jobDescription = job.description;
        const jobRequirements = job.requirements?.join(', ') || '';
        const text = resumeText.substring(0, 15000); // Limit resume text length

        const systemPrompt = `You are RootedAI's Principal Technical Talent Scout & Bar-Raiser.
Analyze the candidate's resume against the target role with a sharp eye for real builders (including hidden gems with junior/non-traditional backgrounds who ship real working systems) and zero tolerance for unverified buzzwords.

Score 5 independent dimensions (0-100 each) on the FULL precision scale — NEVER bunch scores onto round defaults like 68, 75, or 78; use exact integers (e.g., 91, 83, 72, 61, 43):
- 90-100: Exceptional outlier — verifiable shipped production/edge/AI systems, quantified impact, deep architecture, unmistakable builder drive.
- 75-89: Strong hireable contender — solid end-to-end builds, strong core stack & adjacent equivalents (e.g. Flask<->FastAPI, TensorRT<->ONNX), verifiable links.
- 58-74: Promising / uneven — real curiosity or partial fit, needs probing on production depth.
- 40-57: Weak/surface — mostly coursework, tutorial/Kaggle clones, or vague bullet points.
- 0-39: Clear mismatch or unsubstantiated buzzwords.

Return JSON ONLY:
{
  "role_alignment_score": number (0-100),
  "execution_proof_score": number (0-100),
  "technical_depth_score": number (0-100),
  "nerd_score": number (0-100),
  "experience_fit_score": number (0-100),
  "talent_spike_bonus": number (0-8, ONLY for unmistakable shipped builder/OSS/competition spikes),
  "credibility_penalty": number (0-15, ONLY for buzzwords without metrics, missing repo links when claiming projects, or tutorial-only clones),
  "has_dealbreaker": boolean,
  "summary": string (2-3 sharp evidence-backed sentences citing real projects/metrics/gaps),
  "key_strengths": array of 2-4 strings (each citing concrete resume proof),
  "missing_skills": array of 1-4 strings (substantive gaps or hidden risks),
  "interview_probes": array of 2 crisp technical verification questions
}`;

        const { data: chatJson } = await callGroqChatWithGate({
            supabase: supabaseAdmin,
            groqKey,
            models: [
                "openai/gpt-oss-120b",
                "llama-3.3-70b-versatile",
                "openai/gpt-oss-20b",
                "llama-3.1-8b-instant",
            ],
            messages: [
                {
                    role: "system",
                    content: systemPrompt
                },
                {
                    role: "user",
                    content: JSON.stringify({
                        job_title: jobTitle,
                        job_description: String(jobDescription || "").slice(0, 1200),
                        requirements: jobRequirements,
                        detected_links: extractedLinks,
                        portfolio_url: app.portfolio_url || null,
                        cover_letter: app.cover_letter ? String(app.cover_letter).slice(0, 600) : null,
                        resume_text: text,
                    })
                }
            ],
            temperature: 0.2,
            maxCompletionTokens: 1800,
            responseFormat: { type: "json_object" },
            functionName: "analyze-application",
        });

        const aiContent = chatJson.choices[0].message.content;
        let analysisData: Record<string, any>;
        try {
            const cleanContent = aiContent.replace(/```json\n?|\n?```/g, "").trim();
            analysisData = JSON.parse(cleanContent);
        } catch (e) {
            console.error("JSON Parse Error:", aiContent);
            console.error(e);
            throw new Error("Failed to parse AI response as JSON");
        }

        const clamp = (val: unknown, min: number, max: number, fb: number) => {
            const n = Number(val);
            return Number.isFinite(n) ? Math.max(min, Math.min(max, Math.round(n))) : fb;
        };

        const fallbackBase = clamp(analysisData.match_score, 0, 100, 55);
        const roleAlign = clamp(analysisData.role_alignment_score, 0, 100, fallbackBase);
        const execProof = clamp(analysisData.execution_proof_score, 0, 100, fallbackBase);
        const techDepth = clamp(analysisData.technical_depth_score, 0, 100, execProof);
        const nerdScore = clamp(analysisData.nerd_score, 0, 100, 50);
        const expFit = clamp(analysisData.experience_fit_score, 0, 100, fallbackBase);
        const spikeBonus = clamp(analysisData.talent_spike_bonus, 0, 8, 0);
        const credPenalty = clamp(analysisData.credibility_penalty, 0, 15, 0);
        const hasDealbreaker = Boolean(analysisData.has_dealbreaker);

        let calibratedScore = clamp(
            Math.round(
                roleAlign * 0.30 +
                execProof * 0.25 +
                techDepth * 0.20 +
                nerdScore * 0.15 +
                expFit * 0.10 +
                spikeBonus -
                credPenalty
            ),
            0,
            100,
            fallbackBase
        );
        if (hasDealbreaker && calibratedScore >= 70) {
            calibratedScore = 67;
        }

        const recommendation =
            calibratedScore >= 84 && !hasDealbreaker
                ? "Strong Hire"
                : calibratedScore >= 70 && !hasDealbreaker
                ? "Hire"
                : calibratedScore >= 50
                ? "Maybe"
                : "Pass";

        const summaryText =
            String(analysisData.summary || analysisData.analysis || analysisData.feedback || "").trim() ||
            "Resume evaluated against RootedAI role requirements.";
        const strengths = Array.isArray(analysisData.key_strengths)
            ? analysisData.key_strengths.map((s: unknown) => String(s || "").trim()).filter(Boolean)
            : [];
        const gaps = Array.isArray(analysisData.missing_skills)
            ? analysisData.missing_skills.map((s: unknown) => String(s || "").trim()).filter(Boolean)
            : [];
        const probes = Array.isArray(analysisData.interview_probes)
            ? analysisData.interview_probes.map((s: unknown) => String(s || "").trim()).filter(Boolean)
            : [];

        const formattedFeedback = [
            `Recommendation: ${recommendation} (Match: ${calibratedScore}% | RoleFit: ${roleAlign}% | Exec: ${execProof}% | Tech: ${techDepth}% | Nerd: ${nerdScore}% | Exp: ${expFit}%)`,
            "",
            `Executive Summary:\n${summaryText}`,
            ...(strengths.length > 0
                ? [`\nReasons to Select:\n${strengths.map((s: string) => `- ${s}`).join("\n")}`]
                : []),
            ...(gaps.length > 0
                ? [`\nReasons to Reject / Risks:\n${gaps.map((g: string) => `- ${g}`).join("\n")}`]
                : []),
            ...(probes.length > 0
                ? [`\nInterview Probes:\n${probes.map((p: string) => `- ${p}`).join("\n")}`]
                : []),
        ].join("\n").trim();

        console.log("AI Success, Calibrated Match Score:", calibratedScore);

        // 6. Save Results (auto-reject only below 50 without sending email; 50+ awaits admin review)
        const status = calibratedScore < 50 ? 'Rejected' : 'AI Assessed';

        const updateResult = await supabaseAdmin
            .from('applications')
            .update({
                ai_score: calibratedScore,
                ai_feedback: formattedFeedback,
                status: status
            })
            .eq('id', applicationId);

        if (updateResult.error) {
            console.error("Database Update Failed:", updateResult.error);
            throw new Error(`Database Update Failed: ${updateResult.error.message}`);
        }

        console.log(`Application ${applicationId} updated with status: ${status}`);

        return new Response(
            JSON.stringify({
                success: true,
                ...analysisData
            }),
            {
                headers: { ...corsHeaders, 'Content-Type': 'application/json' },
                status: 200
            }
        );

    } catch (error: any) {
        console.error("Function Handler Error:", error);

        // Log failed attempt
        try {
            const supabaseAdmin = createClient(
                Deno.env.get('SUPABASE_URL') ?? '',
                Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
            );

            await supabaseAdmin.from('ai_usage_logs').insert({
                provider: 'groq',
                model: 'openai/gpt-oss-120b',
                input_tokens: 0,
                output_tokens: 0,
                total_tokens: 0,
                function_name: 'analyze-application',
                status: 'error'
            });
        } catch (logError) {
            console.error("Failed to log error:", logError);
        }

        return new Response(
            JSON.stringify({
                error: error.message,
                details: error.toString()
            }),
            {
                headers: { ...corsHeaders, 'Content-Type': 'application/json' },
                status: 400
            }
        );
    }
});
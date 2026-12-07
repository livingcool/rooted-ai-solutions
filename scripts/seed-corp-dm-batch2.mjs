#!/usr/bin/env node
/**
 * Idempotent Seed Script for Corporate Decision Making Batch 2 (CORP_DM_C11..C20)
 * Tags all appended caselets & questions with content_label = "content".
 * Usage: node scripts/seed-corp-dm-batch2.mjs [optional-path-to-json]
 */

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { createClient } from "@supabase/supabase-js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIndex = trimmed.indexOf("=");
    if (eqIndex === -1) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    const rawVal = trimmed.slice(eqIndex + 1).trim();
    const val = rawVal.replace(/^['"]|['"]$/g, "");
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

loadEnvFile(path.join(ROOT_DIR, ".env.local"));
loadEnvFile(path.join(ROOT_DIR, ".env"));

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error("ERROR: Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in environment.");
  process.exit(1);
}

async function main() {
  const customPath = process.argv[2];
  const defaultPath = path.join(ROOT_DIR, "supabase", "seed", "corp_dm_batch2.json");
  const jsonPath = customPath ? path.resolve(customPath) : defaultPath;

  if (!fs.existsSync(jsonPath)) {
    console.error(`ERROR: Dataset file not found at ${jsonPath}`);
    process.exit(1);
  }

  const dataset = JSON.parse(fs.readFileSync(jsonPath, "utf8"));
  if (!Array.isArray(dataset)) {
    console.error("ERROR: Dataset root must be a JSON array.");
    process.exit(1);
  }

  console.log(`Loaded ${dataset.length} caselets from ${jsonPath}`);

  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const caseletRows = dataset.map((c) => ({
    caselet_id: c.caselet_id,
    year: c.year,
    context_of_the_situation: c.context_of_the_situation,
    structured_data: c.structured_data ?? null,
    content_label: c.content_label ?? "content",
  }));

  const { error: caseletErr } = await supabase
    .from("dm_caselets")
    .upsert(caseletRows, { onConflict: "caselet_id" });

  if (caseletErr) {
    console.error("ERROR upserting batch2 dm_caselets:", caseletErr.message);
    process.exit(1);
  }
  console.log(`Upserted ${caseletRows.length} rows into dm_caselets (content_label = "content").`);

  const questionRows = [];
  for (const c of dataset) {
    const label = c.content_label ?? "content";
    for (const q of c.questions) {
      questionRows.push({
        caselet_id: c.caselet_id,
        question_number: q.question_number,
        question_type: q.question_type,
        question: q.question,
        statements: Array.isArray(q.statements) ? q.statements : [],
        options: q.options,
        given_answer: q.given_answer,
        answer_source: q.answer_source,
        valid_reason: q.valid_reason,
        data_quality_notes: q.data_quality_notes ?? null,
        content_label: label,
      });
    }
  }

  const { error: qErr } = await supabase
    .from("dm_questions")
    .upsert(questionRows, { onConflict: "caselet_id,question_number" });

  if (qErr) {
    console.error("ERROR upserting batch2 dm_questions:", qErr.message);
    process.exit(1);
  }
  console.log(`Upserted ${questionRows.length} rows into dm_questions (content_label = "content").`);

  // Verify total counts
  const [{ data: allCaselets, error: cFetchErr }, { data: allQuestions, error: qFetchErr }] =
    await Promise.all([
      supabase.from("dm_caselets").select("caselet_id, year, content_label"),
      supabase.from("dm_questions").select("id, caselet_id, content_label"),
    ]);

  if (cFetchErr || qFetchErr) {
    console.error("ERROR verifying totals:", cFetchErr?.message || qFetchErr?.message);
    process.exit(1);
  }

  const contentCaselets = allCaselets.filter((c) => c.content_label === "content").length;
  const contentQuestions = allQuestions.filter((q) => q.content_label === "content").length;

  console.log("\n=== DATABASE VERIFICATION ===");
  console.log(`Total caselets stored: ${allCaselets.length} (expected >= 61)`);
  console.log(`Total questions stored: ${allQuestions.length} (expected >= 178)`);
  console.log(`Highlighted "content" caselets: ${contentCaselets}`);
  console.log(`Highlighted "content" questions: ${contentQuestions}`);

  if (contentCaselets < 10 || contentQuestions < 30) {
    console.error("VERIFICATION FAILED: Missing batch2 content rows.");
    process.exit(1);
  }
  console.log("\nVERIFICATION PASSED: Batch 2 appended and tagged with 'content'.");
}

main().catch((err) => {
  console.error("Fatal seed error:", err);
  process.exit(1);
});

#!/usr/bin/env node
/**
 * Idempotent Seed Script for XAT Decision Making (2018-2024)
 * Usage: node scripts/seed-xat-dm.mjs [optional-path-to-json]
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

const EXPECTED_COUNTS = {
  2018: 21,
  2019: 21,
  2020: 21,
  2021: 21,
  2022: 21,
  2023: 22,
  2024: 21,
};

async function main() {
  const customPath = process.argv[2];
  const defaultPath = path.join(ROOT_DIR, "supabase", "seed", "XAT_DM_2018_2024.json");
  const jsonPath = customPath ? path.resolve(customPath) : defaultPath;

  if (!fs.existsSync(jsonPath)) {
    console.error(`ERROR: Dataset file not found at ${jsonPath}`);
    process.exit(1);
  }

  const raw = fs.readFileSync(jsonPath, "utf8");
  const dataset = JSON.parse(raw);

  if (!Array.isArray(dataset)) {
    console.error("ERROR: Dataset root must be a JSON array of caselets.");
    process.exit(1);
  }

  console.log(`Loaded ${dataset.length} caselets from ${jsonPath}`);

  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Upsert dm_caselets
  const caseletRows = dataset.map((c) => ({
    caselet_id: c.caselet_id,
    year: c.year,
    context_of_the_situation: c.context_of_the_situation,
    structured_data: c.structured_data ?? null,
  }));

  const { error: caseletErr } = await supabase
    .from("dm_caselets")
    .upsert(caseletRows, { onConflict: "caselet_id" });

  if (caseletErr) {
    console.error("ERROR upserting dm_caselets:", caseletErr.message);
    process.exit(1);
  }
  console.log(`Upserted ${caseletRows.length} rows into dm_caselets.`);

  // Upsert dm_questions in batches
  const questionRows = [];
  for (const c of dataset) {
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
      });
    }
  }

  const BATCH_SIZE = 50;
  for (let i = 0; i < questionRows.length; i += BATCH_SIZE) {
    const batch = questionRows.slice(i, i + BATCH_SIZE);
    const { error: qErr } = await supabase
      .from("dm_questions")
      .upsert(batch, { onConflict: "caselet_id,question_number" });
    if (qErr) {
      console.error(`ERROR upserting dm_questions batch ${i}:`, qErr.message);
      process.exit(1);
    }
  }
  console.log(`Upserted ${questionRows.length} rows into dm_questions.`);

  // Verify database counts per year
  const { data: dbCaselets, error: fetchCaseletErr } = await supabase
    .from("dm_caselets")
    .select("caselet_id, year");
  if (fetchCaseletErr) {
    console.error("ERROR verifying dm_caselets:", fetchCaseletErr.message);
    process.exit(1);
  }

  const { data: dbQuestions, error: fetchQErr } = await supabase
    .from("dm_questions")
    .select("id, caselet_id");
  if (fetchQErr) {
    console.error("ERROR verifying dm_questions:", fetchQErr.message);
    process.exit(1);
  }

  const yearByCaselet = new Map(dbCaselets.map((c) => [c.caselet_id, c.year]));
  const countsByYear = {};
  for (const q of dbQuestions) {
    const yr = yearByCaselet.get(q.caselet_id);
    countsByYear[yr] = (countsByYear[yr] || 0) + 1;
  }

  console.log("\n=== DATABASE VERIFICATION ===");
  console.log(`Total caselets stored: ${dbCaselets.length}`);
  console.log(`Total questions stored: ${dbQuestions.length}`);

  let allMatched = dbCaselets.length === 51 && dbQuestions.length === 148;
  for (const [yr, expected] of Object.entries(EXPECTED_COUNTS)) {
    const actual = countsByYear[Number(yr)] || 0;
    const status = actual === expected ? "OK" : "MISMATCH";
    if (actual !== expected) allMatched = false;
    console.log(`  Year ${yr}: ${actual} / ${expected} [${status}]`);
  }

  if (!allMatched) {
    console.error("\nVERIFICATION FAILED: Counts do not match expected totals.");
    process.exit(1);
  }
  console.log("\nVERIFICATION PASSED: All 51 caselets and 148 questions verified.");
}

main().catch((err) => {
  console.error("Fatal seed error:", err);
  process.exit(1);
});

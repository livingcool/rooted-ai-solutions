import {
  OPTION_KEYS,
  type OptionKey,
  type QuestionOptions,
} from "@/types/decision-making";

export interface NonNullOption {
  key: OptionKey;
  text: string;
}

export interface RendererCommonProps {
  questionId: string;
  questionNumber: number;
  stem: string;
  statements: string[];
  options: QuestionOptions;
  selectedOption: OptionKey | null;
  eliminatedOptions: OptionKey[];
  onSelectOption: (option: OptionKey) => void;
  onToggleEliminate: (option: OptionKey) => void;
  onOpenStructuredDataMobile?: () => void;
}

/**
 * Filters out null/undefined options (e.g., 2019 4-option questions where E is null).
 */
export function getNonNullOptions(options: QuestionOptions): NonNullOption[] {
  const result: NonNullOption[] = [];
  for (const key of OPTION_KEYS) {
    const val = options[key];
    if (val !== null && val !== undefined && val.trim() !== "") {
      result.push({ key, text: val });
    }
  }
  return result;
}

/**
 * Formats internal caselet IDs (e.g. XAT_2018_DM_C1, CORP_DM_C14) into clean UI labels
 * without exposing external exam source names.
 */
export function formatDisplayCaseletCode(caseletId: string): string {
  const legacyMatch = /^XAT_(\d{4})_DM_C(\d+)$/i.exec(caseletId);
  if (legacyMatch) {
    return `DM-${legacyMatch[1]}-C${legacyMatch[2]}`;
  }
  const corpMatch = /^CORP_DM_C(\d+)$/i.exec(caseletId);
  if (corpMatch) {
    return `DM-2026-C${corpMatch[1]}`;
  }
  return caseletId.replace(/^XAT_/i, "DM-");
}

export function sanitizeSourceText(text: string): string {
  return text
    .replace(/XAT_(\d{4})\.pdf/gi, "Source Archive $1")
    .replace(/\bXAT\b/gi, "Source");
}

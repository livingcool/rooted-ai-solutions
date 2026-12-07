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

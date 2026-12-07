"use client";

import type { DmQuestionPublic, OptionKey } from "@/types/decision-making";
import { CourseOfActionQuestion } from "./renderers/CourseOfActionQuestion";
import { InformationEvaluationQuestion } from "./renderers/InformationEvaluationQuestion";
import { MultiStatementCombinationQuestion } from "./renderers/MultiStatementCombinationQuestion";
import { RankingSequenceQuestion } from "./renderers/RankingSequenceQuestion";
import { NegationExceptionQuestion } from "./renderers/NegationExceptionQuestion";
import { PolicyPrecedentQuestion } from "./renderers/PolicyPrecedentQuestion";
import { RootCauseMotiveQuestion } from "./renderers/RootCauseMotiveQuestion";
import { QuantitativeAnalyticalQuestion } from "./renderers/QuantitativeAnalyticalQuestion";

interface QuestionRendererProps {
  question: DmQuestionPublic;
  selectedOption: OptionKey | null;
  eliminatedOptions: OptionKey[];
  onSelectOption: (option: OptionKey) => void;
  onToggleEliminate: (option: OptionKey) => void;
  onOpenStructuredDataMobile?: () => void;
}

export function QuestionRenderer({
  question,
  selectedOption,
  eliminatedOptions,
  onSelectOption,
  onToggleEliminate,
  onOpenStructuredDataMobile,
}: QuestionRendererProps) {
  const commonProps = {
    questionId: question.id,
    questionNumber: question.questionNumber,
    stem: question.question,
    statements: question.statements,
    options: question.options,
    selectedOption,
    eliminatedOptions,
    onSelectOption,
    onToggleEliminate,
    onOpenStructuredDataMobile,
  };

  switch (question.questionType) {
    case "Course of Action":
      return <CourseOfActionQuestion {...commonProps} />;
    case "Information Evaluation":
      return <InformationEvaluationQuestion {...commonProps} />;
    case "Multi-Statement Combination":
      return <MultiStatementCombinationQuestion {...commonProps} />;
    case "Ranking / Sequence":
      return <RankingSequenceQuestion {...commonProps} />;
    case "Negation / Exception":
      return <NegationExceptionQuestion {...commonProps} />;
    case "Policy / Precedent Design":
      return <PolicyPrecedentQuestion {...commonProps} />;
    case "Root-Cause / Motive Diagnosis":
      return <RootCauseMotiveQuestion {...commonProps} />;
    case "Quantitative / Analytical DM":
      return <QuantitativeAnalyticalQuestion {...commonProps} />;
    default: {
      // Exhaustive fallback safety
      return <CourseOfActionQuestion {...commonProps} />;
    }
  }
}

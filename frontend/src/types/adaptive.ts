import type { Classification } from "./api";

export const masteryLabels = {
  insufficient: "Sem evidências suficientes",
  learning: "Em aprendizagem",
  difficulty: "Dificuldade identificada",
  consolidating: "Em consolidação",
  consistent: "Evidências consistentes",
};

export type Mastery = keyof typeof masteryLabels;
export type AdaptiveView = "plan" | "profile" | "practice";

export interface AdaptivePreferences {
  enabled: boolean;
  focus: "balanced" | "review" | "practice";
  interests: string;
}

export interface AdaptiveEvidence {
  errors: number;
  successes: number;
  struggles: number;
  due_cards: number;
  days: number;
  last_seen: string | null;
}

export interface AdaptiveTopic {
  id: string;
  title: string;
  pilot_band: string | null;
  prerequisites: string[];
  eligible: boolean;
  exercise_available: boolean;
  origin: "system" | "student" | "excluded";
  state: Mastery;
  updated_at: string | null;
  evidence: AdaptiveEvidence;
}

export interface AdaptiveProfile {
  initial_level: string;
  goal: string;
  preferences: AdaptivePreferences;
  activities: number;
  due_cards: number;
  window_days: number;
  topics: AdaptiveTopic[];
}

export interface PlanItem {
  id: string | null;
  topic_id: string;
  title: string;
  kind: "practice" | "review" | "study";
  status:
    "proposed" | "accepted" | "ignored" | "completed" | "superseded" | null;
  reason: string;
  evidence: AdaptiveEvidence;
  matched_terms: string[];
}

export interface AdaptivePlan {
  next: PlanItem | null;
  history: PlanItem[];
}

export interface ExercisePrompt {
  code: string;
  topic: string;
  topic_id: string;
  sentence: string;
  options: string[];
  source_url: string;
}

export interface AttemptResult {
  correct: boolean;
  correct_option: string;
  explanation: string;
}

export interface ReviewPreparation {
  due_cards: number;
  exercise_available: boolean;
  error_id: string | null;
}

export interface Diagnosis {
  suggested_classification: Classification;
  topic_id: string | null;
  topic: string | null;
  reason: string;
  source_url: string | null;
  model_status: "unused" | "accepted" | "rejected" | "unavailable";
}

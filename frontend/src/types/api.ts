export type Level = "A1" | "A2" | "B1" | "B2" | "C1" | "C2";
export type Classification = "grammar" | "vocabulary" | "spelling" | "other";
export type Rating = "again" | "hard" | "good" | "easy";
export type StudyKind = "internal" | "external" | "unspecified";

export interface Session {
  access_token: string;
  token_type: "bearer";
  expires_at: string;
}

export interface Profile {
  id: string;
  email: string;
  created_at: string;
}

export interface Language {
  code: string;
  name: string;
}

export interface Enrollment {
  language_code: string;
  language_name: string;
  initial_level: Level;
  goal: string;
  enrolled_at: string;
}

export interface Competency {
  code: string;
  name: string;
}

export interface Topic {
  id: string;
  language_code: string;
  slug: string;
  title: string;
  illustrative: boolean;
  reference_level: Level | null;
  prerequisite_ids: string[];
}

export interface Note {
  id: string;
  language_code: string;
  title: string;
  body: string;
  created_at: string;
}

export interface LearningError {
  id: string;
  language_code: string;
  context: string;
  incorrect_answer: string;
  correction: string;
  source: string;
  classification: Classification;
  occurred_at: string;
  topic_ids: string[];
}

export interface Deck {
  id: string;
  language_code: string;
  name: string;
  created_at: string;
}

export interface Flashcard {
  id: string;
  language_code: string;
  deck_id: string;
  front: string;
  back: string;
  context: string | null;
  error_id: string | null;
  note_id: string | null;
  card_type: "text";
  origin: "manual" | "error" | "note";
  created_at: string;
  next_review_at: string;
  interval_days: number;
}

export interface Review {
  event_id: string;
  flashcard_id: string;
  language_code: string;
  rating: Rating;
  reviewed_at: string;
  interval_days: number;
  next_review_at: string;
}

export interface CardSource {
  origin: "note" | "error";
  id: string;
  languageCode?: string;
  front?: string;
  back?: string;
  context?: string;
}

export interface CardIntent {
  mode: "create" | "review";
  source?: CardSource;
  draft?: CardDraft;
  reviewTopicId?: string;
}

export interface CardDraft {
  front: string;
  back: string;
  context: string;
}

export interface StudySession {
  id: string;
  language_code: string;
  source: string;
  activity: string;
  duration_minutes: number;
  studied_at: string;
  kind: StudyKind;
}

export interface ProgressSummary {
  language_code: string;
  start_at: string;
  end_at: string;
  errors_by_topic: {
    topic_id: string;
    title: string;
    classification: Classification;
    occurrences: number;
  }[];
  recurring_errors: {
    incorrect_answer: string;
    correction: string;
    occurrences: number;
  }[];
  topic_difficulties: {
    topic_id: string;
    title: string;
    occurrences: number;
    last_seen: string;
  }[];
  sessions_by_source: {
    source: string;
    sessions: number;
    total_minutes: number;
  }[];
  activities: {
    notes: number;
    errors: number;
    cards: number;
    reviews: number;
    sessions: number;
    total: number;
  };
}

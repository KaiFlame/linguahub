import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Api } from "../../services/api";
import type { CardSource, Classification } from "../../types/api";
import type { TutorIntent } from "../Tutor";

export type NotebookProps = {
  api: Api;
  languageCode: string;
  initialAction?: "note" | "error";
  initialErrorId?: string;
  initialErrorTopicId?: string;
  tutorNoteRevision: number;
  onCreateCard: (source: CardSource) => void;
  onAskTutor: (intent: TutorIntent) => void;
};

export const PAGE_SIZE = 8;
const MAX_OFFSET = 10000;
const dateFormatter = new Intl.DateTimeFormat("pt-BR", { dateStyle: "medium" });

export const classifications: Record<Classification, string> = {
  grammar: "Gramática",
  vocabulary: "Vocabulário",
  spelling: "Ortografia",
  other: "Outra",
};

export function formatDate(value: string) {
  return dateFormatter.format(new Date(value));
}

export function ClassificationOptions() {
  return Object.entries(classifications).map(([value, label]) => (
    <option key={value} value={value}>
      {label}
    </option>
  ));
}

export function useNotebookWrite() {
  const pending = useRef<AbortController | null>(null);
  const intent = useRef<{ body: string; key: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => () => pending.current?.abort(), []);

  function keyFor(body: object) {
    const signature = JSON.stringify(body);
    if (intent.current?.body !== signature) {
      intent.current = { body: signature, key: crypto.randomUUID() };
    }
    return intent.current.key;
  }

  async function run<T>(
    request: (signal: AbortSignal) => Promise<T>,
    done: (result: T) => void,
  ) {
    if (pending.current !== null) return;
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setError(null);
    try {
      const result = await request(controller.signal);
      if (!controller.signal.aborted) done(result);
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure);
    } finally {
      pending.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  return { busy, error, keyFor, run };
}

export type ListProps = {
  api: Api;
  languageCode: string;
  revision: number;
  onOpen: (id: string) => void;
};

export function Pagination({
  offset,
  hasNext,
  onChange,
}: {
  offset: number;
  hasNext: boolean;
  onChange: (offset: number) => void;
}) {
  if (!offset && !hasNext) return null;
  return (
    <nav className="notebook-pagination" aria-label="Paginação dos registros">
      <button
        type="button"
        className="button button-secondary"
        disabled={!offset}
        onClick={() => onChange(offset - PAGE_SIZE)}
      >
        <ChevronLeft size={17} aria-hidden="true" /> Anterior
      </button>
      <span className="muted" aria-current="page">
        Página {Math.floor(offset / PAGE_SIZE) + 1}
      </span>
      <button
        type="button"
        className="button button-secondary"
        disabled={!hasNext || offset + PAGE_SIZE > MAX_OFFSET}
        onClick={() => onChange(offset + PAGE_SIZE)}
      >
        Próxima <ChevronRight size={17} aria-hidden="true" />
      </button>
    </nav>
  );
}

import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Dialog, EmptyState, ErrorNotice, Loading } from "../components/ui";
import type { Api } from "../services/api";
import type { CardDraft } from "../types/api";
import { SourceDetails } from "./GrammarLibrary";
import type { LinguisticSource } from "./GrammarLibrary";
import { NoteForm } from "./notebook/Notes";
import { useNotebookWrite } from "./notebook/shared";

export interface TutorIntent {
  question?: string;
  topicId?: string;
  errorId?: string;
  noteId?: string;
}

interface TutorAnswer {
  status: "answered" | "insufficient_evidence";
  explanation: string;
  example: string;
  review_suggestion: string;
  context_used: boolean;
  citations: {
    chunk_id: string;
    topic: string;
    url: string;
    quote: string;
    version: string;
    source: LinguisticSource;
  }[];
}

export default function Tutor({
  api,
  language,
  intent,
  onClose,
  onNoteSaved,
  onPlan,
  onCard,
}: {
  api: Api;
  language: string;
  intent: TutorIntent;
  onClose: () => void;
  onNoteSaved: () => void;
  onPlan: () => void;
  onCard: (draft: CardDraft) => void;
}) {
  const [question, setQuestion] = useState(intent.question ?? "");
  const [answerLanguage, setAnswerLanguage] = useState("pt");
  const [history, setHistory] = useState(false);
  const [result, setResult] = useState<TutorAnswer>();
  const [draftQuestion, setDraftQuestion] = useState("");
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(false);
  const answerHeading = useRef<HTMLHeadingElement>(null);
  const write = useNotebookWrite();

  useEffect(() => {
    if (result?.status === "answered") answerHeading.current?.focus();
  }, [result]);

  function ask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (write.busy) return;
    setResult(undefined);
    setSaved(false);
    const asked = question.trim();
    void write.run(
      (signal) =>
        api<TutorAnswer>("/tutor", {
          method: "POST",
          signal,
          body: {
            question: asked,
            language_code: language,
            answer_language: answerLanguage,
            topic_id: intent.topicId,
            error_id: intent.errorId,
            note_id: intent.noteId,
            include_history: history,
          },
        }),
      (answer) => {
        setDraftQuestion(asked);
        setResult(answer);
      },
    );
  }

  const sources =
    result?.citations
      .map((item) => `${item.source.title} · ${item.topic} · ${item.url}`)
      .join("\n") ?? "";
  const explanation = result
    ? [result.explanation, result.example].filter(Boolean).join("\n\n")
    : "";
  return (
    <Dialog title="Tutor contextual" onClose={onClose}>
      <div className="stack">
        {editing ? (
          <>
            <h3>Revise a anotação antes de salvar</h3>
            <NoteForm
              api={api}
              languageCode={language}
              draft={{
                title: draftQuestion.slice(0, 160),
                body: `${explanation}\n\n${sources}`.slice(0, 5000),
              }}
              onCancel={() => setEditing(false)}
              onSaved={() => {
                setEditing(false);
                setSaved(true);
                onNoteSaved();
              }}
            />
          </>
        ) : (
          <>
            <form className="stack" onSubmit={ask}>
              {(intent.errorId || intent.noteId) && (
                <p className="muted">
                  Esta consulta inclui o registro selecionado no caderno e é
                  processada pelo modelo local.
                </p>
              )}
              <label className="field">
                Pergunta
                <textarea
                  autoFocus
                  required
                  minLength={5}
                  maxLength={600}
                  value={question}
                  onChange={(event) => setQuestion(event.target.value)}
                  disabled={write.busy}
                />
              </label>
              <label className="field">
                Idioma da resposta
                <select
                  value={answerLanguage}
                  onChange={(event) => setAnswerLanguage(event.target.value)}
                  disabled={write.busy}
                >
                  <option value="pt">Português</option>
                  <option value="de">Alemão</option>
                </select>
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={history}
                  disabled={write.busy}
                  onChange={(event) => setHistory(event.target.checked)}
                />{" "}
                Considerar meu objetivo e histórico relevante
              </label>
              <button
                className="button button-primary"
                type="submit"
                disabled={write.busy || question.trim().length < 5}
              >
                Consultar fontes e explicar
              </button>
            </form>
            <button
              className="button button-secondary"
              type="button"
              onClick={onPlan}
            >
              Abrir plano de aprendizagem
            </button>
            {write.busy && (
              <Loading label="Consultando fontes e gerando a explicação local…" />
            )}
            <ErrorNotice error={write.error} />
            {result?.status === "insufficient_evidence" && (
              <EmptyState
                title="Evidência insuficiente"
                detail="As fontes do currículo não sustentam uma explicação para esta pergunta."
              />
            )}
            {result?.status === "answered" && (
              <section className="panel stack" aria-label="Explicação do tutor">
                <h3 ref={answerHeading} tabIndex={-1}>
                  Explicação
                </h3>
                <p>{result.explanation}</p>
                {result.example && (
                  <p>
                    <strong>Exemplo</strong> {result.example}
                  </p>
                )}
                {result.review_suggestion && (
                  <p>
                    <strong>Para revisar</strong> {result.review_suggestion}
                  </p>
                )}
                {result.context_used && (
                  <p className="muted">Contexto de estudo considerado.</p>
                )}
                <h3>Fontes recuperadas</h3>
                {result.citations.map((item) => (
                  <div className="stack" key={`${item.chunk_id}:${item.quote}`}>
                    <p lang="de">“{item.quote}”</p>
                    <SourceDetails source={item.source} url={item.url} />
                  </div>
                ))}
                {saved && (
                  <p className="notice notice-success" role="status">
                    Anotação salva.
                  </p>
                )}
                <div className="actions">
                  <button
                    type="button"
                    className="button button-secondary"
                    disabled={saved}
                    onClick={() => setEditing(true)}
                  >
                    Preparar anotação
                  </button>
                  <button
                    type="button"
                    className="button button-secondary"
                    onClick={() =>
                      onCard({
                        front: draftQuestion.slice(0, 1000),
                        back: explanation.slice(0, 1000),
                        context: sources.slice(0, 2000),
                      })
                    }
                  >
                    Preparar flashcard
                  </button>
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </Dialog>
  );
}

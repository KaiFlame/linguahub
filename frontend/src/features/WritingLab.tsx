import { useState } from "react";
import type { FormEvent } from "react";
import { Dialog, ErrorNotice, Loading } from "../components/ui";
import type { Api } from "../services/api";
import type { CardDraft, Enrollment } from "../types/api";
import { ErrorForm } from "./notebook/ErrorEditor";
import { NoteForm } from "./notebook/Notes";
import { useNotebookWrite } from "./notebook/shared";
import type { TutorAnswer } from "./TutorResponse";
import "./writing.css";

const TEXT_LIMIT = 480;
const labels = {
  grammar: "Sugestão gramatical",
  style: "Sugestão de estilo",
  uncertain: "Interpretação incerta",
};

interface Suggestion {
  kind: keyof typeof labels;
  original: string;
  replacement: string | null;
  explanation: string;
  citations: TutorAnswer["citations"];
  topic_id: string | null;
}

interface Review {
  status: "reviewed" | "insufficient_evidence";
  original: string;
  suggested: string;
  context_used: boolean;
  suggestions: Suggestion[];
}

type DraftView = { kind: "note" } | { kind: "error"; item?: Suggestion };

export default function WritingLab({
  api,
  enrollments,
  activeLanguage,
  onClose,
  onNoteSaved,
  onCard,
  onErrorSaved,
}: {
  api: Api;
  enrollments: Enrollment[];
  activeLanguage: string;
  onClose: () => void;
  onNoteSaved: () => void;
  onCard: (language: string, draft: CardDraft) => void;
  onErrorSaved: (language: string, id: string, topicId?: string) => void;
}) {
  const [language, setLanguage] = useState(activeLanguage);
  const [text, setText] = useState("");
  const [history, setHistory] = useState(false);
  const [review, setReview] = useState<Review>();
  const [draft, setDraft] = useState<DraftView>();
  const [sent, setSent] = useState(false);
  const [noteSaved, setNoteSaved] = useState(false);
  const write = useNotebookWrite();

  function edit() {
    setReview(undefined);
    setSent(false);
    setNoteSaved(false);
  }

  function requestReview(event: FormEvent) {
    event.preventDefault();
    if (!text.trim() || write.busy || review || language !== "de") return;
    setSent(true);
    void write.run(
      (signal) =>
        api<Review>("/writing/review", {
          method: "POST",
          signal,
          body: { text, language_code: language, include_history: history },
        }),
      setReview,
    );
  }

  const validText = !!text.trim();
  return (
    <Dialog title="Laboratório de escrita" onClose={onClose}>
      <div className="stack writing-lab">
        {draft?.kind === "note" ? (
          <>
            <h3>Revise a anotação</h3>
            <NoteForm
              api={api}
              languageCode={language}
              draft={{
                title: "Texto de escrita · " + text.trim().slice(0, 130),
                body:
                  review && review.suggested !== text
                    ? `Original:\n${text}\n\nVersão sugerida:\n${review.suggested}`
                    : text,
              }}
              onCancel={() => setDraft(undefined)}
              onSaved={() => {
                setDraft(undefined);
                setNoteSaved(true);
                onNoteSaved();
              }}
            />
          </>
        ) : draft?.kind === "error" ? (
          <>
            <h3>Confirme a dificuldade</h3>
            <ErrorForm
              api={api}
              languageCode={language}
              draft={{
                context: text,
                incorrect_answer: draft.item?.original ?? text,
                correction: draft.item?.replacement ?? "",
                source: "Laboratório de escrita",
              }}
              onCancel={() => setDraft(undefined)}
              onSaved={(id) =>
                onErrorSaved(language, id, draft.item?.topic_id ?? undefined)
              }
            />
          </>
        ) : (
          <>
            <form className="stack" onSubmit={requestReview}>
              <label className="field">
                Idioma de estudo
                <select
                  value={language}
                  disabled={write.busy}
                  onChange={(event) => {
                    setLanguage(event.target.value);
                    edit();
                  }}
                >
                  {enrollments.map((item) => (
                    <option key={item.language_code} value={item.language_code}>
                      {item.language_name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                Seu texto
                <textarea
                  autoFocus
                  rows={5}
                  maxLength={TEXT_LIMIT}
                  required
                  value={text}
                  disabled={write.busy}
                  onChange={(event) => {
                    setText(event.target.value);
                    edit();
                  }}
                />
                <small className="muted">
                  {text.length}/{TEXT_LIMIT} caracteres
                </small>
              </label>
              {language === "de" ? (
                <label>
                  <input
                    type="checkbox"
                    checked={history}
                    disabled={write.busy}
                    onChange={(event) => {
                      setHistory(event.target.checked);
                      edit();
                    }}
                  />{" "}
                  Considerar meu objetivo e evidências de estudo
                </label>
              ) : (
                <p className="muted">
                  A revisão por IA está disponível no piloto de alemão.
                </p>
              )}
              <button
                className="button button-primary"
                type="submit"
                disabled={
                  !validText || write.busy || !!review || language !== "de"
                }
              >
                Revisar com o tutor
              </button>
            </form>
            {write.busy && (
              <Loading label="Consultando fontes e revisando o texto localmente…" />
            )}
            {sent && <ErrorNotice error={write.error} />}
            {review && (
              <section
                className="stack"
                aria-label="Resultado da revisão"
                aria-live="polite"
              >
                <div className="writing-comparison">
                  <div className="panel stack">
                    <h3>Texto original</h3>
                    <p lang={language}>{review.original}</p>
                  </div>
                  <div className="panel stack" data-tone="study">
                    <h3>Versão sugerida</h3>
                    <p lang={language}>{review.suggested}</p>
                  </div>
                </div>
                {review.context_used && (
                  <p className="muted">
                    Evidências de estudo autorizadas foram consideradas.
                  </p>
                )}
                {review.suggestions.length ? (
                  <p className="muted">
                    Confira as sugestões e suas fontes antes de usar a revisão.
                  </p>
                ) : (
                  <p className="muted">
                    As fontes disponíveis não sustentaram mudanças para este
                    texto.
                  </p>
                )}
                {review.suggestions.map((item, index) => (
                  <article className="panel stack" key={index}>
                    <h3>{labels[item.kind]}</h3>
                    <p lang={language}>
                      {item.replacement ? (
                        <>
                          <del>{item.original}</del>
                          {" → "}
                          <ins>{item.replacement}</ins>
                        </>
                      ) : (
                        item.original
                      )}
                    </p>
                    <p>{item.explanation}</p>
                    {item.citations.map((citation) => (
                      <a
                        key={citation.chunk_id}
                        href={citation.url}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {citation.source.title} · {citation.topic}
                      </a>
                    ))}
                    {item.replacement && (
                      <div className="actions">
                        {item.kind === "grammar" && (
                          <button
                            type="button"
                            className="button button-secondary"
                            onClick={() => setDraft({ kind: "error", item })}
                          >
                            Registrar esta dificuldade
                          </button>
                        )}
                        <button
                          type="button"
                          className="button button-secondary"
                          onClick={() =>
                            onCard(language, {
                              front: item.original,
                              back: item.replacement ?? "",
                              context: [
                                item.explanation,
                                ...item.citations.map((entry) => entry.url),
                              ]
                                .join("\n")
                                .slice(0, 2000),
                            })
                          }
                        >
                          Preparar flashcard da alteração
                        </button>
                      </div>
                    )}
                  </article>
                ))}
              </section>
            )}
            {noteSaved && (
              <p className="notice notice-success" role="status">
                Anotação salva.
              </p>
            )}
            <div className="actions">
              <button
                type="button"
                className="button button-secondary"
                disabled={!validText || noteSaved || write.busy}
                onClick={() => setDraft({ kind: "note" })}
              >
                Preparar anotação
              </button>
              <button
                type="button"
                className="button button-secondary"
                disabled={!validText || write.busy}
                onClick={() => setDraft({ kind: "error" })}
              >
                Registrar dificuldade manual
              </button>
              <button
                type="button"
                className="button button-secondary"
                disabled={!validText || write.busy}
                onClick={() =>
                  onCard(language, {
                    front: text,
                    back: "",
                    context: "Laboratório de escrita",
                  })
                }
              >
                Preparar flashcard manual
              </button>
            </div>
          </>
        )}
      </div>
    </Dialog>
  );
}

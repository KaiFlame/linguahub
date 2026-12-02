import { useState } from "react";
import type { FormEvent } from "react";
import { Dialog, ErrorNotice, Loading } from "../components/ui";
import type { Api } from "../services/api";
import type { CardDraft, Enrollment } from "../types/api";
import TutorResponse, { tutorMaterial } from "./TutorResponse";
import type { TutorAnswer } from "./TutorResponse";
import { ErrorForm } from "./notebook/ErrorEditor";
import { NoteForm } from "./notebook/Notes";
import { useNotebookWrite } from "./notebook/shared";
import "./companion.css";

export default function Companion({
  api,
  enrollments,
  activeLanguage,
  onClose,
  onNoteSaved,
  onWriting,
  onCard,
  onErrorSaved,
}: {
  api: Api;
  enrollments: Enrollment[];
  activeLanguage: string;
  onClose: () => void;
  onNoteSaved: () => void;
  onWriting: () => void;
  onCard: (language: string, draft: CardDraft) => void;
  onErrorSaved: (language: string, id: string) => void;
}) {
  const [language, setLanguage] = useState(activeLanguage);
  const [text, setText] = useState("");
  const [context, setContext] = useState("");
  const [source, setSource] = useState("");
  const [view, setView] = useState<"query" | "note" | "error">("query");
  const [answer, setAnswer] = useState<TutorAnswer>();
  const [requested, setRequested] = useState(false);
  const [noteSaved, setNoteSaved] = useState(false);
  const write = useNotebookWrite();

  const excerpt = text.trim();
  const contextText = context.trim();
  const sourceText = source.trim();
  const details = [
    contextText && `Contexto: ${contextText}`,
    sourceText && `Origem: ${sourceText}`,
  ]
    .filter(Boolean)
    .join("\n");
  const { explanation, sources } = tutorMaterial(answer);

  function edit(set: (value: string) => void, value: string) {
    set(value);
    setAnswer(undefined);
    setRequested(false);
    setNoteSaved(false);
  }

  function ask(event: FormEvent) {
    event.preventDefault();
    if (!excerpt || answer || write.busy) return;
    setRequested(true);
    const question = [`Explique o trecho em estudo: ${excerpt}`, details]
      .filter(Boolean)
      .join("\n");
    void write.run(
      (signal) =>
        api<TutorAnswer>("/tutor", {
          method: "POST",
          body: { question, language_code: language, answer_language: "pt" },
          signal,
        }),
      setAnswer,
    );
  }

  return (
    <Dialog title="LinguaHub Companion" onClose={onClose}>
      <div className="stack companion">
        {view === "note" && (
          <>
            <h3>Revise a anotação</h3>
            <NoteForm
              api={api}
              languageCode={language}
              draft={{
                title: excerpt.slice(0, 160),
                body: [excerpt, details, explanation, sources]
                  .filter(Boolean)
                  .join("\n\n"),
              }}
              onCancel={() => setView("query")}
              onSaved={() => {
                setView("query");
                setNoteSaved(true);
                onNoteSaved();
              }}
            />
          </>
        )}
        {view === "error" && (
          <>
            <h3>Confirme a dificuldade</h3>
            <ErrorForm
              api={api}
              languageCode={language}
              draft={{
                incorrect_answer: excerpt,
                context: contextText || "Trecho encontrado durante o estudo.",
                source: sourceText || "Registro manual",
              }}
              onCancel={() => setView("query")}
              onSaved={(id) => onErrorSaved(language, id)}
            />
          </>
        )}
        {view === "query" && (
          <>
            <form className="stack" onSubmit={ask}>
              <label className="field">
                Idioma de estudo
                <select
                  value={language}
                  disabled={write.busy}
                  onChange={(e) => edit(setLanguage, e.target.value)}
                >
                  {enrollments.map((item) => (
                    <option key={item.language_code} value={item.language_code}>
                      {item.language_name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                Palavra, frase ou dificuldade
                <textarea
                  autoFocus
                  required
                  rows={3}
                  maxLength={300}
                  value={text}
                  disabled={write.busy}
                  onChange={(e) => edit(setText, e.target.value)}
                />
              </label>
              <details className="companion-details">
                <summary>Contexto e origem (opcionais)</summary>
                <div className="stack">
                  <label className="field">
                    Contexto
                    <textarea
                      rows={2}
                      maxLength={160}
                      value={context}
                      disabled={write.busy}
                      onChange={(e) => edit(setContext, e.target.value)}
                    />
                  </label>
                  <label className="field">
                    Origem
                    <input
                      maxLength={80}
                      value={source}
                      placeholder="Duolingo, livro ou site"
                      disabled={write.busy}
                      onChange={(e) => edit(setSource, e.target.value)}
                    />
                  </label>
                </div>
              </details>
              <button
                className="button button-primary"
                type="submit"
                disabled={!excerpt || write.busy || !!answer}
              >
                Explicar com o tutor
              </button>
            </form>
            {write.busy && (
              <Loading label="Consultando fontes e gerando a explicação local…" />
            )}
            {requested && <ErrorNotice error={write.error} />}
            <TutorResponse answer={answer} />
            {noteSaved && (
              <p role="status" className="notice notice-success">
                Anotação salva.
              </p>
            )}
            <div className="actions">
              <button
                className="button button-secondary"
                type="button"
                disabled={!excerpt || write.busy || noteSaved}
                onClick={() => setView("note")}
              >
                Preparar anotação
              </button>
              <button
                className="button button-secondary"
                type="button"
                disabled={!excerpt || write.busy}
                onClick={() =>
                  onCard(language, {
                    front: excerpt,
                    back: explanation.slice(0, 1000),
                    context: [details, sources]
                      .filter(Boolean)
                      .join("\n\n")
                      .slice(0, 2000),
                  })
                }
              >
                Preparar flashcard
              </button>
              <button
                className="button button-secondary"
                type="button"
                disabled={!excerpt || write.busy}
                onClick={() => setView("error")}
              >
                Registrar dificuldade
              </button>
            </div>
            <button
              type="button"
              className="button button-secondary"
              onClick={onWriting}
            >
              Abrir laboratório de escrita
            </button>
            <a
              href="https://translate.google.com/"
              target="_blank"
              rel="noopener noreferrer"
            >
              Abrir Google Tradutor em outra aba
            </a>
          </>
        )}
      </div>
    </Dialog>
  );
}

import { useState } from "react";
import type { FormEvent } from "react";
import { Dialog, ErrorNotice, Loading } from "../components/ui";
import type { Api } from "../services/api";
import type { CardDraft } from "../types/api";
import TutorResponse, { tutorMaterial } from "./TutorResponse";
import type { TutorAnswer } from "./TutorResponse";
import { NoteForm } from "./notebook/Notes";
import { useNotebookWrite } from "./notebook/shared";

export interface TutorIntent {
  question?: string;
  topicId?: string;
  errorId?: string;
  noteId?: string;
}

export default function Tutor({
  api,
  language,
  intent,
  onClose,
  onNoteSaved,
  onPlan,
  onWriting,
  onCard,
}: {
  api: Api;
  language: string;
  intent: TutorIntent;
  onClose: () => void;
  onNoteSaved: () => void;
  onPlan: () => void;
  onWriting: () => void;
  onCard: (draft: CardDraft) => void;
}) {
  const [question, setQuestion] = useState(intent.question ?? "");
  const [answerLanguage, setAnswerLanguage] = useState("pt");
  const [history, setHistory] = useState(false);
  const [result, setResult] = useState<TutorAnswer>();
  const [draftQuestion, setDraftQuestion] = useState("");
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(false);
  const write = useNotebookWrite();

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

  const { explanation, sources } = tutorMaterial(result);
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
            <div className="actions">
              <button
                type="button"
                className="button button-secondary"
                onClick={onPlan}
              >
                Abrir plano de aprendizagem
              </button>
              <button
                type="button"
                className="button button-secondary"
                onClick={onWriting}
              >
                Abrir laboratório de escrita
              </button>
            </div>
            {write.busy && (
              <Loading label="Consultando fontes e gerando a explicação local…" />
            )}
            <ErrorNotice error={write.error} />
            <TutorResponse answer={result}>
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
            </TutorResponse>
          </>
        )}
      </div>
    </Dialog>
  );
}

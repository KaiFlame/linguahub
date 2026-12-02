import { BookOpen, Plus, RotateCcw } from "lucide-react";
import { useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { Dialog } from "../components/ui";
import { useResource } from "../hooks/useResource";
import { collect } from "../services/api";
import type { Topic } from "../types/api";
import { ErrorDetails, ErrorForm } from "./notebook/ErrorEditor";
import { ErrorsList } from "./notebook/Errors";
import { NoteDetails, NoteForm, NotesList } from "./notebook/Notes";
import type { NotebookProps } from "./notebook/shared";
import "./notebook.css";

type Tab = "notes" | "errors";
type NotebookDialog =
  { kind: "new-note" | "new-error" } | { kind: "note" | "error"; id: string };

export default function Notebook({
  api,
  languageCode,
  initialAction,
  initialErrorId,
  initialErrorTopicId,
  tutorNoteRevision,
  onCreateCard,
  onAskTutor,
}: NotebookProps) {
  const [tab, setTab] = useState<Tab>(
    initialErrorId || initialAction === "error" ? "errors" : "notes",
  );
  const [dialog, setDialog] = useState<NotebookDialog | null>(
    initialErrorId
      ? { kind: "error", id: initialErrorId }
      : initialAction === "note"
        ? { kind: "new-note" }
        : initialAction === "error"
          ? { kind: "new-error" }
          : null,
  );
  const [revision, setRevision] = useState(0);
  const [feedback, setFeedback] = useState("");
  const tabs = useRef<HTMLDivElement>(null);
  const topics = useResource(
    (signal) =>
      tab === "errors"
        ? collect<Topic>(
            api,
            "/topics",
            { language_code: languageCode },
            signal,
          )
        : Promise.resolve([]),
    [api, tab, languageCode],
  );

  function close() {
    setDialog(null);
  }

  function changed(message?: string) {
    setRevision((value) => value + 1);
    if (message) setFeedback(message);
  }

  function switchTab(target: Tab) {
    setTab(target);
    setFeedback("");
  }

  function handleTabKey(event: KeyboardEvent<HTMLDivElement>) {
    const target =
      event.key === "Home"
        ? "notes"
        : event.key === "End"
          ? "errors"
          : event.key === "ArrowLeft" || event.key === "ArrowRight"
            ? tab === "notes"
              ? "errors"
              : "notes"
            : null;
    if (!target) return;
    event.preventDefault();
    switchTab(target);
    tabs.current
      ?.querySelector<HTMLButtonElement>("#notebook-tab-" + target)
      ?.focus();
  }

  return (
    <div className="notebook-view stack">
      <header className="notebook-header">
        <div>
          <h1>Caderno e dificuldades</h1>
          <p className="muted">
            Guarde suas anotações e transforme erros em material de revisão.
          </p>
        </div>
        <button
          className="button button-primary"
          type="button"
          onClick={() =>
            setDialog({ kind: tab === "notes" ? "new-note" : "new-error" })
          }
        >
          <Plus size={18} aria-hidden="true" />
          {tab === "notes" ? "Nova anotação" : "Registrar erro"}
        </button>
      </header>
      <div
        className="tabs"
        role="tablist"
        aria-label="Registros de estudo"
        ref={tabs}
        onKeyDown={handleTabKey}
      >
        {(["notes", "errors"] as const).map((item) => (
          <button
            key={item}
            id={"notebook-tab-" + item}
            type="button"
            role="tab"
            className="tab"
            aria-selected={tab === item}
            aria-controls={"notebook-panel-" + item}
            tabIndex={tab === item ? 0 : -1}
            onClick={() => switchTab(item)}
          >
            {item === "notes" ? (
              <BookOpen size={18} aria-hidden="true" />
            ) : (
              <RotateCcw size={17} aria-hidden="true" />
            )}
            {item === "notes" ? "Meu caderno" : "Histórico de erros"}
          </button>
        ))}
      </div>
      <div
        role="status"
        className={feedback ? "notice notice-success" : "sr-only"}
      >
        {feedback}
      </div>
      <section
        id="notebook-panel-notes"
        role="tabpanel"
        aria-labelledby="notebook-tab-notes"
        hidden={tab !== "notes"}
        tabIndex={0}
        className="stack"
      >
        {tab === "notes" && (
          <NotesList
            api={api}
            languageCode={languageCode}
            revision={revision + tutorNoteRevision}
            onOpen={(id) => setDialog({ kind: "note", id })}
          />
        )}
      </section>
      <section
        id="notebook-panel-errors"
        role="tabpanel"
        aria-labelledby="notebook-tab-errors"
        hidden={tab !== "errors"}
        tabIndex={0}
        className="stack"
      >
        {tab === "errors" && (
          <ErrorsList
            api={api}
            languageCode={languageCode}
            revision={revision}
            topics={topics.data ?? []}
            onOpen={(id) => setDialog({ kind: "error", id })}
          />
        )}
      </section>

      {dialog?.kind === "new-note" && (
        <Dialog title="Nova anotação" onClose={close}>
          <NoteForm
            api={api}
            languageCode={languageCode}
            onCancel={close}
            onSaved={() => {
              changed("Anotação salva.");
              close();
            }}
          />
        </Dialog>
      )}
      {dialog?.kind === "note" && (
        <NoteDetails
          api={api}
          id={dialog.id}
          onClose={close}
          onCreateCard={onCreateCard}
          onAskTutor={(intent) => {
            close();
            onAskTutor(intent);
          }}
          onSaved={() => {
            changed("Anotação atualizada.");
            close();
          }}
          onDeleted={() => {
            changed("Anotação excluída.");
            close();
          }}
        />
      )}
      {dialog?.kind === "new-error" && (
        <Dialog title="Registrar erro" onClose={close}>
          <ErrorForm
            api={api}
            languageCode={languageCode}
            onCancel={close}
            onSaved={(id) => {
              changed("Erro registrado.");
              setDialog({ kind: "error", id });
            }}
          />
        </Dialog>
      )}
      {dialog?.kind === "error" && (
        <Dialog title="Detalhes do erro" onClose={close}>
          <ErrorDetails
            api={api}
            id={dialog.id}
            topics={topics.data ?? []}
            initialTopicId={
              dialog.id === initialErrorId ? initialErrorTopicId : undefined
            }
            topicsError={topics.error}
            onRetryTopics={topics.reload}
            onChange={changed}
            onCreateCard={onCreateCard}
            onAskTutor={(intent) => {
              close();
              onAskTutor(intent);
            }}
          />
        </Dialog>
      )}
    </div>
  );
}

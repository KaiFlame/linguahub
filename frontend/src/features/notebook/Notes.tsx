import {
  ArrowRight,
  BookOpen,
  Layers,
  Pencil,
  Search,
  Trash2,
} from "lucide-react";
import { useState } from "react";
import type { FormEvent } from "react";
import { Dialog, EmptyState, ErrorNotice } from "../../components/ui";
import { useResource } from "../../hooks/useResource";
import { query } from "../../services/api";
import type { Api } from "../../services/api";
import type { Note } from "../../types/api";
import { formatDate, PAGE_SIZE, Pagination, useNotebookWrite } from "./shared";
import type { ListProps, NotebookProps } from "./shared";

const languageNames = new Intl.DisplayNames(["pt-BR"], { type: "language" });

export function NotesList({ api, languageCode, revision, onOpen }: ListProps) {
  const [search, setSearch] = useState("");
  const [term, setTerm] = useState("");
  const [allLanguages, setAllLanguages] = useState(false);
  const [offset, setOffset] = useState(0);
  const endpoint =
    "/notes" +
    query({
      language_code: allLanguages ? undefined : languageCode,
      q: term || undefined,
      limit: PAGE_SIZE + 1,
      offset,
    });
  const notes = useResource(
    (signal) => api<Note[]>(endpoint, { signal }),
    [api, endpoint, revision],
  );

  function findNotes(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setTerm(search.trim());
    setOffset(0);
  }

  return (
    <>
      <form
        className="notebook-filters"
        onSubmit={findNotes}
        role="search"
        aria-label="Pesquisar no caderno"
      >
        <label className="field notebook-filter-wide">
          Pesquisar anotações
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            maxLength={80}
            placeholder="Título ou conteúdo"
          />
        </label>
        <label className="field">
          Idioma
          <select
            value={allLanguages ? "all" : "current"}
            onChange={(event) => {
              setAllLanguages(event.target.value === "all");
              setOffset(0);
            }}
          >
            <option value="current">Idioma atual</option>
            <option value="all">Todos os meus idiomas</option>
          </select>
        </label>
        <button
          className="button button-secondary notebook-filter-button"
          type="submit"
        >
          <Search size={17} aria-hidden="true" /> Buscar
        </button>
        {term && (
          <button
            type="button"
            className="button button-secondary notebook-filter-button"
            onClick={() => {
              setSearch("");
              setTerm("");
              setOffset(0);
            }}
          >
            Limpar busca
          </button>
        )}
      </form>
      {notes.loading && (
        <p role="status" className="muted">
          Carregando anotações…
        </p>
      )}
      {notes.error ? (
        <ErrorNotice error={notes.error} onRetry={notes.reload} />
      ) : null}
      {!notes.loading && notes.data?.length === 0 && (
        <EmptyState
          title={
            term ? "Nenhuma anotação encontrada" : "Seu caderno está vazio"
          }
          detail={
            term
              ? "Tente outro termo na busca."
              : "Salve um exemplo, um resumo ou uma expressão que deseja lembrar."
          }
        />
      )}
      {notes.data && (
        <>
          {notes.data.length > 0 && (
            <div className="notebook-notes">
              {notes.data.slice(0, PAGE_SIZE).map((note) => (
                <article key={note.id} className="panel notebook-note">
                  <div className="notebook-record-meta">
                    <BookOpen size={17} aria-hidden="true" />
                    <span>
                      {allLanguages
                        ? (languageNames.of(note.language_code) ??
                          note.language_code)
                        : "Anotação"}
                    </span>
                    <time dateTime={note.created_at}>
                      {formatDate(note.created_at)}
                    </time>
                  </div>
                  <h2>{note.title}</h2>
                  <p className="muted notebook-note-preview">{note.body}</p>
                  <button
                    className="button button-secondary"
                    type="button"
                    onClick={() => onOpen(note.id)}
                    aria-label={"Abrir anotação " + note.title}
                  >
                    Abrir anotação <ArrowRight size={16} aria-hidden="true" />
                  </button>
                </article>
              ))}
            </div>
          )}
          <Pagination
            offset={offset}
            hasNext={notes.data.length > PAGE_SIZE}
            onChange={setOffset}
          />
        </>
      )}
    </>
  );
}

export function NoteForm({
  api,
  languageCode,
  initial,
  draft,
  onCancel,
  onSaved,
}: {
  api: Api;
  languageCode: string;
  initial?: Note;
  draft?: Pick<Note, "title" | "body">;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const [title, setTitle] = useState(initial?.title ?? draft?.title ?? "");
  const [body, setBody] = useState(initial?.body ?? draft?.body ?? "");
  const write = useNotebookWrite();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const content = { title: title.trim(), body: body.trim() };
    if (!content.title || !content.body) return;
    const request = initial
      ? content
      : { ...content, language_code: languageCode };
    void write.run(
      (signal) =>
        api<Note>(initial ? "/notes/" + initial.id : "/notes", {
          method: initial ? "PUT" : "POST",
          body: request,
          key: initial ? undefined : write.keyFor(request),
          signal,
        }),
      onSaved,
    );
  }

  return (
    <form className="stack" onSubmit={submit}>
      <label className="field">
        Título
        <input
          autoFocus
          required
          maxLength={160}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
        />
      </label>
      <label className="field">
        Conteúdo
        <textarea
          required
          rows={6}
          maxLength={5000}
          value={body}
          onChange={(event) => setBody(event.target.value)}
        />
      </label>
      {write.error ? <ErrorNotice error={write.error} /> : null}
      <div className="actions">
        <button
          className="button button-secondary"
          type="button"
          onClick={onCancel}
        >
          Cancelar
        </button>
        <button
          className="button button-primary"
          type="submit"
          disabled={write.busy || !title.trim() || !body.trim()}
        >
          {write.busy ? "Salvando…" : "Salvar anotação"}
        </button>
      </div>
    </form>
  );
}

export function NoteDetails({
  api,
  id,
  onClose,
  onSaved,
  onDeleted,
  onCreateCard,
  onAskTutor,
}: Pick<NotebookProps, "api" | "onCreateCard" | "onAskTutor"> & {
  id: string;
  onClose: () => void;
  onSaved: () => void;
  onDeleted: () => void;
}) {
  const [mode, setMode] = useState<"view" | "edit" | "delete">("view");
  const note = useResource(
    (signal) => api<Note>("/notes/" + id, { signal }),
    [api, id],
  );
  const write = useNotebookWrite();
  const record = note.data;

  return (
    <Dialog
      title={
        mode === "edit"
          ? "Editar anotação"
          : mode === "delete"
            ? "Excluir anotação"
            : "Anotação"
      }
      onClose={onClose}
    >
      {note.loading && (
        <p role="status" className="muted">
          Carregando anotação…
        </p>
      )}
      {note.error ? (
        <ErrorNotice error={note.error} onRetry={note.reload} />
      ) : null}
      {record && mode === "view" && (
        <div className="stack notebook-note-detail">
          <div>
            <p className="muted">
              <time dateTime={record.created_at}>
                {formatDate(record.created_at)}
              </time>
            </p>
            <h3>{record.title}</h3>
          </div>
          <p className="notebook-prewrap">{record.body}</p>
          <div className="actions">
            <button
              type="button"
              className="button button-secondary"
              onClick={() =>
                onAskTutor({
                  noteId: record.id,
                  question: `Qual regra gramatical se relaciona à anotação “${record.title}”?`,
                })
              }
            >
              Consultar regra
            </button>
            <button
              type="button"
              className="button button-secondary"
              onClick={() => setMode("edit")}
            >
              <Pencil size={16} aria-hidden="true" /> Editar anotação
            </button>
            <button
              type="button"
              className="button button-primary"
              onClick={() =>
                onCreateCard({
                  origin: "note",
                  id: record.id,
                  languageCode: record.language_code,
                  front: record.title,
                  back: record.body.length <= 1000 ? record.body : undefined,
                })
              }
            >
              <Layers size={16} aria-hidden="true" /> Criar flashcard
            </button>
            <button
              type="button"
              className="button button-secondary notebook-delete-link"
              onClick={() => setMode("delete")}
            >
              <Trash2 size={16} aria-hidden="true" /> Excluir anotação
            </button>
          </div>
        </div>
      )}
      {record && mode === "edit" && (
        <NoteForm
          api={api}
          languageCode={record.language_code}
          initial={record}
          onCancel={() => setMode("view")}
          onSaved={onSaved}
        />
      )}
      {record && mode === "delete" && (
        <div className="stack">
          <p>
            Deseja excluir <strong>{record.title}</strong>? A anotação excluída
            não pode ser recuperada.
          </p>
          {write.error ? <ErrorNotice error={write.error} /> : null}
          <div className="actions">
            <button
              autoFocus
              type="button"
              className="button button-secondary"
              disabled={write.busy}
              onClick={() => setMode("view")}
            >
              Cancelar
            </button>
            <button
              type="button"
              className="button button-danger"
              disabled={write.busy}
              onClick={() =>
                void write.run(
                  (signal) =>
                    api<void>("/notes/" + id, { method: "DELETE", signal }),
                  onDeleted,
                )
              }
            >
              {write.busy ? "Excluindo…" : "Confirmar exclusão"}
            </button>
          </div>
        </div>
      )}
    </Dialog>
  );
}

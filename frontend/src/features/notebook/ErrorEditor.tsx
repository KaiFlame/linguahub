import { Layers, X } from "lucide-react";
import { useState } from "react";
import type { FormEvent } from "react";
import { ErrorNotice } from "../../components/ui";
import { useResource } from "../../hooks/useResource";
import type { Classification, LearningError, Topic } from "../../types/api";
import AdaptiveDiagnosis from "../adaptive/AdaptiveDiagnosis";
import { ErrorComparison } from "./Errors";
import { ClassificationOptions, formatDate, useNotebookWrite } from "./shared";
import type { NotebookProps } from "./shared";

export function ErrorForm({
  api,
  languageCode,
  draft,
  onCancel,
  onSaved,
}: Pick<NotebookProps, "api" | "languageCode"> & {
  draft?: Pick<LearningError, "context" | "incorrect_answer" | "source"> &
    Partial<Pick<LearningError, "correction">>;
  onCancel: () => void;
  onSaved: (id: string) => void;
}) {
  const [form, setForm] = useState({
    context: draft?.context ?? "",
    incorrect_answer: draft?.incorrect_answer ?? "",
    correction: draft?.correction ?? "",
    source: draft?.source ?? "",
    classification: "grammar" as Classification,
    occurred_at: "",
  });
  const write = useNotebookWrite();
  const [validation, setValidation] = useState("");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const {
      context,
      incorrect_answer,
      correction,
      source,
      classification,
      occurred_at,
    } = form;
    const eventTime = occurred_at ? new Date(occurred_at) : null;
    if (
      eventTime &&
      (!Number.isFinite(eventTime.getTime()) ||
        eventTime.getFullYear() > 9999 ||
        eventTime.getFullYear() < 1)
    ) {
      setValidation("Informe uma data e hora válidas.");
      return;
    }
    const request = {
      language_code: languageCode,
      context: context.trim(),
      incorrect_answer: incorrect_answer.trim(),
      correction: correction.trim(),
      source: source.trim(),
      classification,
      occurred_at: eventTime?.toISOString() ?? null,
    };
    if (
      !request.context ||
      !request.incorrect_answer ||
      !request.correction ||
      !request.source ||
      request.incorrect_answer === request.correction
    ) {
      setValidation(
        "Preencha os campos e informe uma correção diferente da resposta incorreta.",
      );
      return;
    }
    setValidation("");
    void write.run(
      (signal) =>
        api<LearningError>("/errors", {
          method: "POST",
          body: request,
          key: write.keyFor(request),
          signal,
        }),
      (created) => onSaved(created.id),
    );
  }

  return (
    <form className="stack" onSubmit={submit}>
      <label className="field">
        Contexto ou enunciado
        <textarea
          autoFocus
          required
          rows={3}
          maxLength={2000}
          value={form.context}
          onChange={(event) =>
            setForm({ ...form, context: event.target.value })
          }
        />
      </label>
      <div className="notebook-form-grid">
        <label className="field">
          Resposta incorreta
          <textarea
            required
            rows={2}
            maxLength={1000}
            value={form.incorrect_answer}
            onChange={(event) =>
              setForm({ ...form, incorrect_answer: event.target.value })
            }
          />
        </label>
        <label className="field">
          Correção
          <textarea
            required
            rows={2}
            maxLength={1000}
            value={form.correction}
            onChange={(event) =>
              setForm({ ...form, correction: event.target.value })
            }
          />
        </label>
        <label className="field">
          Origem
          <input
            required
            maxLength={80}
            value={form.source}
            onChange={(event) =>
              setForm({ ...form, source: event.target.value })
            }
            placeholder="Ex.: exercício em aula"
          />
        </label>
        <label className="field">
          Classificação
          <select
            value={form.classification}
            onChange={(event) =>
              setForm({
                ...form,
                classification: event.target.value as Classification,
              })
            }
          >
            <ClassificationOptions />
          </select>
        </label>
      </div>
      <label className="field">
        Data e hora do erro{" "}
        <span className="muted">
          Opcional. O horário atual é usado por padrão.
        </span>
        <input
          type="datetime-local"
          value={form.occurred_at}
          onChange={(event) =>
            setForm({ ...form, occurred_at: event.target.value })
          }
        />
      </label>
      {validation && (
        <p role="alert" className="notebook-delete-link">
          {validation}
        </p>
      )}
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
          disabled={write.busy}
        >
          {write.busy ? "Salvando…" : "Salvar erro"}
        </button>
      </div>
    </form>
  );
}

type ErrorDetailsProps = Pick<
  NotebookProps,
  "api" | "onCreateCard" | "onAskTutor"
> & {
  id: string;
  topics: Topic[];
  initialTopicId?: string;
  topicsError: unknown;
  onRetryTopics: () => void;
  onChange: () => void;
};

export function ErrorDetails({ id, ...props }: ErrorDetailsProps) {
  const { api } = props;
  const error = useResource(
    (signal) => api<LearningError>("/errors/" + id, { signal }),
    [api, id],
  );
  if (error.loading)
    return (
      <p role="status" className="muted">
        Carregando erro…
      </p>
    );
  if (error.error)
    return <ErrorNotice error={error.error} onRetry={error.reload} />;
  if (!error.data) return null;
  return <ErrorEditor key={id} initial={error.data} {...props} />;
}

function ErrorEditor({
  api,
  initial,
  initialTopicId,
  topics,
  topicsError,
  onRetryTopics,
  onChange,
  onCreateCard,
  onAskTutor,
}: Omit<ErrorDetailsProps, "id"> & { initial: LearningError }) {
  const [record, setRecord] = useState(initial);
  const [classification, setClassification] = useState(record.classification);
  const [topic, setTopic] = useState(initialTopicId ?? "");
  const [feedback, setFeedback] = useState("");
  const write = useNotebookWrite();
  const endpoint = "/errors/" + record.id;
  const remaining = topics.filter(
    (option) => !record.topic_ids.includes(option.id),
  );
  const topicNames = new Map(topics.map((option) => [option.id, option.title]));

  function classify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void write.run(
      (signal) =>
        api<LearningError>(endpoint + "/classification", {
          method: "PATCH",
          body: { classification },
          signal,
        }),
      (updated) => {
        setRecord(updated);
        setFeedback("Classificação atualizada.");
        onChange();
      },
    );
  }

  function updateTopic(id: string, attach: boolean) {
    if (!id) return;
    void write.run(
      (signal) =>
        api<void>(endpoint + "/topics/" + id, {
          method: attach ? "PUT" : "DELETE",
          signal,
        }),
      () => {
        setRecord((current) => ({
          ...current,
          topic_ids: attach
            ? [...current.topic_ids, id]
            : current.topic_ids.filter((value) => value !== id),
        }));
        setTopic("");
        setFeedback(attach ? "Tópico associado." : "Tópico removido.");
        onChange();
      },
    );
  }

  return (
    <div className="stack notebook-error-detail">
      <p className="muted">
        {record.source} ·{" "}
        <time dateTime={record.occurred_at}>
          {formatDate(record.occurred_at)}
        </time>
      </p>
      <div>
        <h3>Contexto</h3>
        <p className="notebook-prewrap">{record.context}</p>
      </div>
      <ErrorComparison error={record} />
      <AdaptiveDiagnosis
        api={api}
        error={record}
        onUse={(suggestion) => {
          setClassification(suggestion.suggested_classification);
          if (
            suggestion.topic_id &&
            remaining.some((item) => item.id === suggestion.topic_id)
          ) {
            setTopic(suggestion.topic_id);
          }
          setFeedback(
            "Confira os campos e confirme as alterações que deseja salvar.",
          );
        }}
      />
      <form className="notebook-inline-form" onSubmit={classify}>
        <label className="field">
          Classificação
          <select
            value={classification}
            onChange={(event) =>
              setClassification(event.target.value as Classification)
            }
            disabled={write.busy}
          >
            <ClassificationOptions />
          </select>
        </label>
        <button
          className="button button-secondary"
          type="submit"
          disabled={write.busy || classification === record.classification}
        >
          Salvar classificação
        </button>
      </form>
      <section
        className="notebook-topic-editor"
        aria-labelledby="notebook-associated-topics"
      >
        <h3 id="notebook-associated-topics">Tópicos associados</h3>
        {record.topic_ids.length ? (
          <ul className="notebook-topics">
            {record.topic_ids.map((id) => (
              <li key={id}>
                <span>{topicNames.get(id) ?? "Tópico do currículo"}</span>
                <button
                  className="notebook-topic-remove"
                  type="button"
                  aria-label={
                    "Remover tópico " + (topicNames.get(id) ?? "associado")
                  }
                  disabled={write.busy}
                  onClick={() => updateTopic(id, false)}
                >
                  <X size={17} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">Nenhum tópico associado.</p>
        )}
        {topicsError ? (
          <ErrorNotice error={topicsError} onRetry={onRetryTopics} />
        ) : null}
        {remaining.length > 0 && (
          <form
            className="notebook-inline-form"
            onSubmit={(event) => {
              event.preventDefault();
              updateTopic(topic, true);
            }}
          >
            <label className="field">
              Selecionar tópico
              <select
                value={topic}
                disabled={write.busy}
                onChange={(event) => setTopic(event.target.value)}
              >
                <option value="">Escolha um tópico</option>
                {remaining.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.title}
                  </option>
                ))}
              </select>
            </label>
            <button
              className="button button-secondary"
              type="submit"
              disabled={write.busy || !topic}
            >
              Associar tópico
            </button>
          </form>
        )}
      </section>
      <div
        role="status"
        className={feedback ? "notice notice-success" : "sr-only"}
      >
        {feedback}
      </div>
      {write.error ? <ErrorNotice error={write.error} /> : null}
      <div className="actions">
        <button
          type="button"
          className="button button-secondary"
          onClick={() =>
            onAskTutor({
              errorId: record.id,
              topicId: record.topic_ids[0],
              question: `Por que “${record.correction.slice(0, 180)}” substitui “${record.incorrect_answer.slice(0, 180)}”?`,
            })
          }
        >
          Explicar com IA
        </button>
        <button
          type="button"
          className="button button-primary"
          disabled={write.busy}
          onClick={() =>
            onCreateCard({
              origin: "error",
              id: record.id,
              languageCode: record.language_code,
              front: record.incorrect_answer,
              back: record.correction,
              context: record.context,
            })
          }
        >
          <Layers size={17} aria-hidden="true" /> Criar flashcard
        </button>
      </div>
    </div>
  );
}

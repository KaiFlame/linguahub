import { ArrowRight, Search } from "lucide-react";
import { useState } from "react";
import type { FormEvent } from "react";
import { EmptyState, ErrorNotice } from "../../components/ui";
import { useResource } from "../../hooks/useResource";
import { query } from "../../services/api";
import type { LearningError, ProgressSummary, Topic } from "../../types/api";
import {
  classifications,
  ClassificationOptions,
  formatDate,
  PAGE_SIZE,
  Pagination,
} from "./shared";
import type { ListProps } from "./shared";

function errorDateLimit(value: string, inclusiveEnd = false) {
  if (!value) return undefined;
  const local = new Date(value + "T00:00:00");
  if (Number.isNaN(local.getTime())) return undefined;
  if (inclusiveEnd) local.setDate(local.getDate() + 1);
  return local.toISOString();
}

type ErrorFilters = {
  classification: string;
  source: string;
  topic: string;
  start: string;
  end: string;
};
const emptyFilters: ErrorFilters = {
  classification: "",
  source: "",
  topic: "",
  start: "",
  end: "",
};

export function ErrorsList({
  api,
  languageCode,
  revision,
  topics,
  onOpen,
}: ListProps & { topics: Topic[] }) {
  const [draft, setDraft] = useState<ErrorFilters>(emptyFilters);
  const [filters, setFilters] = useState<ErrorFilters>(emptyFilters);
  const [offset, setOffset] = useState(0);
  const endpoint =
    "/errors" +
    query({
      language_code: languageCode,
      classification: filters.classification || undefined,
      source: filters.source.trim() || undefined,
      topic_id: filters.topic || undefined,
      start_at: errorDateLimit(filters.start),
      end_at: errorDateLimit(filters.end, true),
      limit: PAGE_SIZE + 1,
      offset,
    });
  const errors = useResource(
    (signal) => api<LearningError[]>(endpoint, { signal }),
    [api, endpoint, revision],
  );
  const summary = useResource(
    (signal) =>
      api<ProgressSummary>(
        "/progress" + query({ language_code: languageCode, limit: 5 }),
        { signal },
      ),
    [api, languageCode, revision],
  );

  function setFilter(name: keyof ErrorFilters, value: string) {
    setDraft((current) => ({ ...current, [name]: value }));
  }

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFilters(draft);
    setOffset(0);
  }

  const recurring = summary.data?.recurring_errors;
  const hasFilters = Object.values(filters).some(Boolean);

  return (
    <>
      <form
        className="notebook-filters notebook-error-filters"
        onSubmit={applyFilters}
        aria-label="Filtrar histórico de erros"
      >
        <label className="field">
          Classificação
          <select
            value={draft.classification}
            onChange={(event) =>
              setFilter("classification", event.target.value)
            }
          >
            <option value="">Todas</option>
            <ClassificationOptions />
          </select>
        </label>
        <label className="field">
          Origem
          <input
            value={draft.source}
            maxLength={80}
            onChange={(event) => setFilter("source", event.target.value)}
            placeholder="Ex.: leitura"
          />
        </label>
        <label className="field">
          Tópico
          <select
            value={draft.topic}
            onChange={(event) => setFilter("topic", event.target.value)}
          >
            <option value="">Todos</option>
            {topics.map((topic) => (
              <option key={topic.id} value={topic.id}>
                {topic.title}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Data inicial
          <input
            type="date"
            value={draft.start}
            max={draft.end || undefined}
            onChange={(event) => setFilter("start", event.target.value)}
          />
        </label>
        <label className="field">
          Data final
          <input
            type="date"
            value={draft.end}
            min={draft.start || undefined}
            onChange={(event) => setFilter("end", event.target.value)}
          />
        </label>
        <div className="notebook-filter-actions">
          <button className="button button-secondary" type="submit">
            <Search size={17} aria-hidden="true" /> Filtrar
          </button>
          {hasFilters && (
            <button
              className="button button-secondary"
              type="button"
              onClick={() => {
                setDraft(emptyFilters);
                setFilters(emptyFilters);
                setOffset(0);
              }}
            >
              Limpar filtros
            </button>
          )}
        </div>
      </form>
      <section
        className="panel notebook-recurring"
        data-tone="difficulty"
        aria-labelledby="recurring-errors"
      >
        <div>
          <h2 id="recurring-errors">Dificuldades recorrentes</h2>
          <p className="muted">Últimos 30 dias</p>
        </div>
        {summary.loading && (
          <p role="status" className="muted">
            Consultando recorrências…
          </p>
        )}
        {summary.error ? (
          <ErrorNotice error={summary.error} onRetry={summary.reload} />
        ) : null}
        {recurring &&
          (recurring.length ? (
            <ul>
              {recurring.map((item) => (
                <li
                  key={JSON.stringify([item.incorrect_answer, item.correction])}
                >
                  <span>
                    {item.incorrect_answer} <span aria-hidden="true">→</span>
                    <span className="sr-only">, corrigido para </span>{" "}
                    {item.correction}
                  </span>
                  <strong>{item.occurrences} ocorrências</strong>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">As respostas repetidas aparecerão aqui.</p>
          ))}
      </section>
      {errors.loading && (
        <p className="muted" role="status">
          Carregando histórico…
        </p>
      )}
      {errors.error ? (
        <ErrorNotice error={errors.error} onRetry={errors.reload} />
      ) : null}
      {!errors.loading && errors.data?.length === 0 && (
        <EmptyState
          title={
            hasFilters
              ? "Nenhum erro corresponde aos filtros"
              : "Ainda não há erros registrados"
          }
          detail={
            hasFilters
              ? "Ajuste os filtros para ampliar os resultados."
              : "Registre uma dificuldade para encontrá-la e revisar depois."
          }
        />
      )}
      {errors.data && (
        <>
          {errors.data.slice(0, PAGE_SIZE).map((item) => (
            <article key={item.id} className="panel notebook-error-row">
              <div className="notebook-record-meta">
                <span>{classifications[item.classification]}</span>
                <span>{item.source}</span>
                <time dateTime={item.occurred_at}>
                  {formatDate(item.occurred_at)}
                </time>
              </div>
              <div className="notebook-error-line">
                <div>
                  <ErrorComparison error={item} />
                  <p className="muted notebook-context-preview">
                    {item.context}
                  </p>
                  {item.topic_ids.length > 0 && (
                    <p className="muted notebook-context-preview">
                      {topics
                        .filter((topic) => item.topic_ids.includes(topic.id))
                        .map((topic) => topic.title)
                        .join(" · ")}
                    </p>
                  )}
                </div>
                <button
                  className="button button-secondary"
                  type="button"
                  onClick={() => onOpen(item.id)}
                >
                  Ver detalhes <ArrowRight size={16} aria-hidden="true" />
                </button>
              </div>
            </article>
          ))}
          <Pagination
            offset={offset}
            hasNext={errors.data.length > PAGE_SIZE}
            onChange={setOffset}
          />
        </>
      )}
    </>
  );
}

export function ErrorComparison({ error }: { error: LearningError }) {
  return (
    <dl className="notebook-comparison">
      <div className="notebook-incorrect">
        <dt>Resposta incorreta</dt>
        <dd>{error.incorrect_answer}</dd>
      </div>
      <div className="notebook-correction">
        <dt>Correção</dt>
        <dd>{error.correction}</dd>
      </div>
    </dl>
  );
}

import { CalendarDays, Clock3, Layers3, Plus, TrendingUp } from "lucide-react";
import { useId, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Dialog, EmptyState, ErrorNotice, Loading } from "../components/ui";
import { useResource } from "../hooks/useResource";
import { ApiError, collect, query } from "../services/api";
import type { Api } from "../services/api";
import {
  count,
  dateBoundary,
  daysAgo,
  formatDate,
  localDay,
} from "../services/dates";
import type {
  Enrollment,
  ProgressSummary,
  Rating,
  Review,
  StudyKind,
  StudySession,
} from "../types/api";

const kindLabels: Record<StudyKind, string> = {
  internal: "Interna",
  external: "Externa",
  unspecified: "Não especificada",
};
const ratingLabels: Record<Rating, string> = {
  again: "Repetir",
  hard: "Difícil",
  good: "Bom",
  easy: "Fácil",
};
const pageSize = 8;

function SessionForm({
  api,
  language,
  onClose,
  onSaved,
}: {
  api: Api;
  language: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const kindLabelId = useId();
  const intent = useRef<{ json: string; key: string } | null>(null);
  const inFlight = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    const values = new FormData(event.currentTarget);
    const stamp = String(values.get("date") ?? "");
    const body = {
      language_code: language,
      source: String(values.get("source") ?? "").trim(),
      activity: String(values.get("activity") ?? "").trim(),
      duration_minutes: Number(values.get("duration")),
      kind: String(values.get("kind") ?? "unspecified"),
      ...(stamp ? { studied_at: new Date(stamp).toISOString() } : {}),
    };
    if (!body.source || !body.activity) {
      setError(
        new ApiError(
          422,
          "validation_error",
          "Informe a origem e a atividade.",
        ),
      );
      return;
    }
    const signature = JSON.stringify(body);
    if (intent.current?.json !== signature)
      intent.current = { json: signature, key: crypto.randomUUID() };
    inFlight.current = true;
    setPending(true);
    setError(null);
    try {
      await api<StudySession>("/study-sessions", {
        method: "POST",
        body,
        key: intent.current.key,
      });
      onSaved();
    } catch (failure) {
      setError(failure);
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  return (
    <Dialog
      title="Registrar sessão de estudo"
      onClose={() => {
        if (!inFlight.current) onClose();
      }}
    >
      <form onSubmit={submit} className="stack">
        <ErrorNotice error={error} />
        <label className="field">
          Origem
          <input
            name="source"
            required
            maxLength={80}
            placeholder="Ex.: aula, livro ou Duolingo"
            disabled={pending}
          />
        </label>
        <label className="field">
          Atividade
          <input name="activity" required maxLength={200} disabled={pending} />
        </label>
        <div className="form-columns">
          <label className="field">
            Duração (minutos)
            <input
              name="duration"
              type="number"
              min={1}
              max={720}
              step={1}
              required
              disabled={pending}
            />
          </label>
          <label className="field">
            <span id={kindLabelId}>Modalidade</span>
            <select
              aria-labelledby={kindLabelId}
              name="kind"
              defaultValue="unspecified"
              disabled={pending}
            >
              {Object.entries(kindLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="field">
          Data e hora{" "}
          <small className="muted">Opcional. O padrão é agora.</small>
          <input
            name="date"
            type="datetime-local"
            max={`${localDay(new Date())}T23:59`}
            disabled={pending}
          />
        </label>
        <div className="actions">
          <button
            type="button"
            className="button button-secondary"
            disabled={pending}
            onClick={onClose}
          >
            Cancelar
          </button>
          <button
            className="button button-primary"
            type="submit"
            disabled={pending}
          >
            {pending ? "Registrando…" : "Salvar sessão"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

export default function Progress({
  api,
  active,
}: {
  api: Api;
  active: Enrollment;
}) {
  const [start, setStart] = useState(() => localDay(daysAgo(29)));
  const [end, setEnd] = useState(() => localDay(new Date()));
  const [period, setPeriod] = useState({ start, end });
  const [periodError, setPeriodError] = useState("");
  const [kind, setKind] = useState<"all" | StudyKind>("all");
  const [page, setPage] = useState(0);
  const [recording, setRecording] = useState(false);
  const [notice, setNotice] = useState("");
  const language = active.language_code;
  const stats = useResource(
    async (signal) => {
      const values = {
        language_code: language,
        start_at: dateBoundary(period.start),
        end_at: dateBoundary(period.end, true),
      };
      const [summary, sessions, reviews] = await Promise.all([
        api<ProgressSummary>("/progress" + query({ ...values, limit: 20 }), {
          signal,
        }),
        collect<StudySession>(api, "/study-sessions", values, signal),
        api<Review[]>("/reviews" + query({ ...values, limit: 12 }), { signal }),
      ]);
      const sources = new Map<string, { minutes: number; sessions: number }>();
      for (const session of sessions) {
        const source = sources.get(session.source) ?? {
          minutes: 0,
          sessions: 0,
        };
        sources.set(session.source, {
          minutes: source.minutes + session.duration_minutes,
          sessions: source.sessions + 1,
        });
      }
      return {
        summary,
        sessions,
        reviews,
        sources: [...sources].sort((a, b) => b[1].minutes - a[1].minutes),
      };
    },
    [api, language, period.start, period.end],
  );

  function applyPeriod(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const span =
      new Date(dateBoundary(end, true)).valueOf() -
      new Date(dateBoundary(start)).valueOf();
    if (span <= 0 || span > 366 * 86400000) {
      setPeriodError("Selecione um período válido de até 366 dias.");
      return;
    }
    setPeriodError("");
    setPage(0);
    setPeriod({ start, end });
  }

  const data = stats.data;
  const filtered =
    data?.sessions.filter((item) => kind === "all" || item.kind === kind) ?? [];
  return (
    <div className="progress-page stack">
      <header className="feature-heading">
        <div>
          <h1>Progresso</h1>
          <p className="muted">
            Acompanhe a atividade registrada em {active.language_name}.
          </p>
        </div>
        <button
          type="button"
          className="button button-primary"
          onClick={() => setRecording(true)}
        >
          <Plus size={19} aria-hidden="true" /> Registrar sessão
        </button>
      </header>
      <form className="panel progress-filters toolbar" onSubmit={applyPeriod}>
        <label className="field">
          De
          <input
            type="date"
            required
            value={start}
            onChange={(event) => setStart(event.target.value)}
          />
        </label>
        <label className="field">
          Até
          <input
            type="date"
            required
            value={end}
            onChange={(event) => setEnd(event.target.value)}
          />
        </label>
        <button className="button button-secondary" type="submit">
          Aplicar período
        </button>
        {periodError && (
          <p className="form-error" role="alert">
            {periodError}
          </p>
        )}
      </form>
      {notice && (
        <div className="notice notice-success" role="status">
          {notice}
        </div>
      )}
      {stats.loading && <Loading label="Consultando o período…" />}
      <ErrorNotice error={stats.error} onRetry={stats.reload} />
      {data && (
        <>
          <section
            className="metrics progress-metrics"
            aria-label="Resumo do período"
          >
            {[
              {
                label: "Atividades realizadas",
                value: count(data.summary.activities.total),
                Icon: TrendingUp,
                tone: "study",
              },
              {
                label: "Sessões registradas",
                value: count(data.summary.activities.sessions),
                Icon: CalendarDays,
                tone: "study",
              },
              {
                label: "Tempo registrado",
                value: `${count(data.sessions.reduce((sum, item) => sum + item.duration_minutes, 0))} min`,
                Icon: Clock3,
                tone: "study",
              },
              {
                label: "Revisões",
                value: count(data.summary.activities.reviews),
                Icon: Layers3,
                tone: "review",
              },
            ].map(({ label, value, Icon, tone }) => (
              <div className="metric panel" key={label} data-tone={tone}>
                <span className="metric-icon">
                  <Icon size={20} aria-hidden="true" />
                </span>
                <div>
                  <strong>{value}</strong>
                  <div>{label}</div>
                </div>
              </div>
            ))}
          </section>
          <div className="progress-columns">
            <section className="panel" data-tone="study">
              <h2>Tempo por origem</h2>
              {data.sources.length ? (
                <ul className="source-chart">
                  {data.sources.map(([source, metric]) => (
                    <li key={source}>
                      <div>
                        <span>{source}</span>
                        <strong>
                          {count(metric.minutes)} min · {count(metric.sessions)}{" "}
                          {metric.sessions === 1 ? "sessão" : "sessões"}
                        </strong>
                      </div>
                      <div className="source-track" aria-hidden="true">
                        <i
                          style={{
                            width: `${(metric.minutes / (data.sources[0]?.[1].minutes || 1)) * 100}%`,
                          }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState
                  title="Sem sessões neste período"
                  detail="Registre uma aula, leitura ou outra atividade de estudo."
                />
              )}
            </section>
            <section className="panel" data-tone="difficulty">
              <h2>Dificuldades e recorrências</h2>
              {data.summary.topic_difficulties.length > 0 && (
                <ul className="topic-counts">
                  {data.summary.topic_difficulties.map((item) => (
                    <li key={item.topic_id}>
                      <span>{item.title}</span>
                      <strong>{count(item.occurrences)}</strong>
                    </li>
                  ))}
                </ul>
              )}
              {data.summary.recurring_errors.length > 0 && (
                <ul className="progress-recurrences">
                  {data.summary.recurring_errors.map((item) => (
                    <li
                      key={JSON.stringify([
                        item.incorrect_answer,
                        item.correction,
                      ])}
                    >
                      <span>
                        <del>{item.incorrect_answer}</del>
                        <br />
                        {item.correction}
                      </span>
                      <strong>{count(item.occurrences)} ocorrências</strong>
                    </li>
                  ))}
                </ul>
              )}
              {!data.summary.topic_difficulties.length &&
                !data.summary.recurring_errors.length && (
                  <EmptyState title="Sem tópicos ou recorrências no período" />
                )}
            </section>
          </div>
          <section className="panel session-history">
            <div className="panel-heading">
              <h2>Central de estudos</h2>
              <label className="field compact-field">
                Modalidade
                <select
                  value={kind}
                  onChange={(event) => {
                    setKind(event.target.value as typeof kind);
                    setPage(0);
                  }}
                >
                  <option value="all">Todas</option>
                  {Object.entries(kindLabels).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {filtered.length ? (
              <>
                <ul className="session-list">
                  {filtered
                    .slice(page * pageSize, page * pageSize + pageSize)
                    .map((item) => (
                      <li key={item.id}>
                        <div>
                          <strong>{item.activity}</strong>
                          <p className="muted">
                            {item.source} · {kindLabels[item.kind]}
                          </p>
                        </div>
                        <div>
                          <strong>{item.duration_minutes} min</strong>
                          <p className="muted">{formatDate(item.studied_at)}</p>
                        </div>
                      </li>
                    ))}
                </ul>
                {filtered.length > pageSize && (
                  <div className="pagination actions">
                    <button
                      type="button"
                      className="button button-secondary"
                      disabled={!page}
                      onClick={() => setPage(page - 1)}
                    >
                      Anterior
                    </button>
                    <span>Página {page + 1}</span>
                    <button
                      type="button"
                      className="button button-secondary"
                      disabled={(page + 1) * pageSize >= filtered.length}
                      onClick={() => setPage(page + 1)}
                    >
                      Próxima
                    </button>
                  </div>
                )}
              </>
            ) : (
              <EmptyState title="Nenhuma sessão para este filtro" />
            )}
          </section>
          <section className="panel">
            <h2>Revisões recentes no período</h2>
            {data.reviews.length ? (
              <ul className="session-list">
                {data.reviews.map((item) => (
                  <li key={item.event_id}>
                    <div>
                      <strong>{ratingLabels[item.rating]}</strong>
                      <p className="muted">
                        {formatDate(item.reviewed_at, true)}
                      </p>
                    </div>
                    <p>Próxima em {formatDate(item.next_review_at)}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title="Nenhuma revisão neste período" />
            )}
          </section>
        </>
      )}
      {recording && (
        <SessionForm
          api={api}
          language={language}
          onClose={() => setRecording(false)}
          onSaved={() => {
            setRecording(false);
            setPage(0);
            stats.reload();
            setNotice("Sessão de estudo registrada.");
          }}
        />
      )}
    </div>
  );
}

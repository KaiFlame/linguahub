import {
  ArrowDownRight,
  BookOpenCheck,
  CalendarDays,
  Clock3,
  FilePlus2,
  Layers3,
  Plus,
  Target,
  TriangleAlert,
} from "lucide-react";
import { useResource } from "../hooks/useResource";
import { LanguageMark } from "../components/LanguageMark";
import { StudyArt } from "../components/StudyArt";
import { EmptyState, ErrorNotice, Loading } from "../components/ui";
import { collect, query } from "../services/api";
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
  Flashcard,
  LearningError,
  Note,
  ProgressSummary,
  Review,
  StudySession,
} from "../types/api";

function StudyChart({ sessions }: { sessions: StudySession[] }) {
  const week = Array.from({ length: 7 }, (_, index) => {
    const day = daysAgo(6 - index);
    const key = localDay(day);
    const minutes = sessions
      .filter((session) => localDay(new Date(session.studied_at)) === key)
      .reduce((total, item) => total + item.duration_minutes, 0);
    return { day, key, minutes };
  });
  const top = Math.max(1, ...week.map((item) => item.minutes));
  const labels = new Intl.DateTimeFormat("pt-BR", { weekday: "short" });
  return (
    <figure
      className="study-chart"
      aria-label="Minutos de estudo registrados nos últimos sete dias"
    >
      <ol className="chart-columns">
        {week.map(({ day, key, minutes }) => (
          <li key={key}>
            <span className="chart-track">
              <span
                className="chart-bar"
                style={{ height: `${(minutes / top) * 100}%` }}
              />
            </span>
            <span aria-hidden="true">
              {labels.format(day).replace(".", "")}
            </span>
            <span className="sr-only">
              {formatDate(day.toISOString())}: {minutes} minutos
            </span>
          </li>
        ))}
      </ol>
      <figcaption>Últimos 7 dias · minutos registrados</figcaption>
    </figure>
  );
}

function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Bom dia";
  return hour < 18 ? "Boa tarde" : "Boa noite";
}

export default function Dashboard({
  api,
  active,
  enrollments,
  onLanguage,
  onProgress,
  onNote,
  onError,
  onCard,
  onReview,
}: {
  api: Api;
  active: Enrollment;
  enrollments: Enrollment[];
  onLanguage: () => void;
  onProgress: () => void;
  onNote: () => void;
  onError: () => void;
  onCard: () => void;
  onReview: () => void;
}) {
  const language = active.language_code;
  const dashboard = useResource(
    async (signal) => {
      const filters = { language_code: language };
      const period = {
        ...filters,
        start_at: dateBoundary(localDay(daysAgo(29))),
        end_at: dateBoundary(localDay(new Date()), true),
      };
      const [summary, cards, queue, sessions, notes, errors, reviews] =
        await Promise.all([
          api<ProgressSummary>("/progress" + query({ ...period, limit: 5 }), {
            signal,
          }),
          collect<Flashcard>(api, "/flashcards", filters, signal),
          collect<Flashcard>(api, "/review-queue", filters, signal),
          collect<StudySession>(api, "/study-sessions", period, signal),
          api<Note[]>("/notes" + query({ ...filters, limit: 3 }), { signal }),
          api<LearningError[]>("/errors" + query({ ...filters, limit: 3 }), {
            signal,
          }),
          api<Review[]>("/reviews" + query({ ...period, limit: 3 }), {
            signal,
          }),
        ]);
      const activity = [
        ...notes.map((item) => ({
          id: item.id,
          title: item.title,
          label: "Anotação",
          date: item.created_at,
        })),
        ...errors.map((item) => ({
          id: item.id,
          title: item.context,
          label: "Dificuldade",
          date: item.occurred_at,
        })),
        ...reviews.map((item) => ({
          id: item.event_id,
          title: "Cartão revisado",
          label: "Revisão",
          date: item.reviewed_at,
        })),
        ...sessions.slice(0, 3).map((item) => ({
          id: item.id,
          title: item.activity,
          label: "Sessão de estudo",
          date: item.studied_at,
        })),
      ]
        .sort(
          (first, second) => Date.parse(second.date) - Date.parse(first.date),
        )
        .slice(0, 5);
      return {
        cards: cards.length,
        due: queue.length,
        difficulties: summary.activities.errors,
        minutes: sessions.reduce((sum, item) => sum + item.duration_minutes, 0),
        sessions,
        activity,
        topics: summary.topic_difficulties.slice(0, 3),
      };
    },
    [api, language],
  );

  const data = dashboard.data;
  const metrics = data
    ? [
        {
          icon: Layers3,
          value: count(data.cards),
          label: "Flashcards",
          note: "No idioma ativo",
        },
        {
          icon: BookOpenCheck,
          value: count(data.due),
          label: "Para revisar",
          note: "Disponíveis agora",
        },
        {
          icon: Clock3,
          value: `${count(data.minutes)} min`,
          label: "Tempo de estudo",
          note: "Nos últimos 30 dias",
        },
        {
          icon: TriangleAlert,
          value: count(data.difficulties),
          label: "Dificuldades",
          note: "Nos últimos 30 dias",
        },
      ]
    : [];
  return (
    <div className="overview stack">
      <section className="overview-hero">
        <StudyArt code={language} />
        <div className="hero-content">
          <p className="hero-greeting">
            {greeting()}! <span aria-hidden="true">·</span>{" "}
            {active.language_name}
          </p>
          <h1>Aprenda no seu ritmo.</h1>
          <p className="hero-goal">
            <Target size={17} aria-hidden="true" />
            <span>{active.goal}</span>
          </p>
          <button
            className="button hero-button"
            type="button"
            onClick={onReview}
          >
            <BookOpenCheck size={19} aria-hidden="true" /> Iniciar revisão
          </button>
        </div>
      </section>
      {dashboard.loading && <Loading label="Carregando sua atividade…" />}
      <ErrorNotice error={dashboard.error} onRetry={dashboard.reload} />
      {data && (
        <>
          <section className="metrics" aria-label="Indicadores de estudo">
            {metrics.map(({ icon: Icon, value, label, note }) => (
              <div className="metric panel" key={label}>
                <span className="metric-icon">
                  <Icon size={20} aria-hidden="true" />
                </span>
                <div>
                  <strong>{value}</strong>
                  <div>{label}</div>
                  <small className="muted">{note}</small>
                </div>
              </div>
            ))}
          </section>
          <div className="overview-columns">
            <section className="panel overview-chart">
              <div className="panel-heading">
                <div>
                  <h2>Atividade de estudo</h2>
                  <p className="muted">
                    {count(data.sessions.length)}{" "}
                    {data.sessions.length === 1 ? "sessão" : "sessões"} nos
                    últimos 30 dias
                  </p>
                </div>
                <button
                  type="button"
                  className="icon-button"
                  aria-label="Ver progresso"
                  onClick={onProgress}
                >
                  <ArrowDownRight size={20} aria-hidden="true" />
                </button>
              </div>
              <StudyChart sessions={data.sessions} />
            </section>
            <section className="panel overview-languages">
              <div className="panel-heading">
                <h2>Seus idiomas</h2>
              </div>
              <ul className="overview-language-list">
                {enrollments.map((item) => (
                  <li key={item.language_code}>
                    <LanguageMark code={item.language_code} />
                    <div>
                      <strong>{item.language_name}</strong>
                      <p className="muted">
                        {item.initial_level} · autodeclarado
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                className="button button-secondary"
                onClick={onLanguage}
              >
                <Plus size={19} aria-hidden="true" /> Gerenciar idiomas
              </button>
            </section>
          </div>
        </>
      )}
      <section className="panel quick-actions">
        <h2>O que vamos estudar hoje?</h2>
        <div className="overview-shortcuts">
          <button
            type="button"
            className="button button-secondary"
            onClick={onError}
          >
            <TriangleAlert size={18} aria-hidden="true" /> Registrar erro
          </button>
          <button
            type="button"
            className="button button-secondary"
            onClick={onNote}
          >
            <FilePlus2 size={18} aria-hidden="true" /> Criar anotação
          </button>
          <button
            type="button"
            className="button button-secondary"
            onClick={onCard}
          >
            <Layers3 size={18} aria-hidden="true" /> Criar cartão
          </button>
        </div>
      </section>
      {data && (
        <div className="overview-columns">
          <section className="panel">
            <h2>Atividades recentes</h2>
            {data.activity.length ? (
              <ul className="activity-list">
                {data.activity.map((item) => (
                  <li key={item.id}>
                    <CalendarDays size={18} aria-hidden="true" />
                    <div>
                      <strong>{item.title}</strong>
                      <p className="muted">
                        {item.label} · {formatDate(item.date)}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState
                title="Sua jornada começa aqui"
                detail="Registre uma anotação ou dificuldade para acompanhar sua atividade."
              />
            )}
          </section>
          <section className="panel">
            <h2>Tópicos com dificuldades</h2>
            {data.topics.length ? (
              <ul className="topic-counts">
                {data.topics.map((topic) => (
                  <li key={topic.topic_id}>
                    <span>{topic.title}</span>
                    <strong>{count(topic.occurrences)}</strong>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState
                title="Sem tópicos registrados"
                detail="Associe um tópico a um erro para acompanhar suas dificuldades."
              />
            )}
          </section>
        </div>
      )}
    </div>
  );
}

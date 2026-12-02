import {
  ArrowRight,
  BookOpenCheck,
  CalendarDays,
  Clock3,
  FilePlus2,
  Layers3,
  ChevronRight,
  Target,
  TriangleAlert,
} from "lucide-react";
import { useResource } from "../hooks/useResource";
import { LanguageMark } from "../components/LanguageMark";
import { StudyArt } from "../components/StudyArt";
import { EmptyState, ErrorNotice, Loading } from "../components/ui";
import { StudyActivity } from "./StudyActivity";
import { collect, query } from "../services/api";
import type { Api } from "../services/api";
import type { AdaptivePlan } from "../types/adaptive";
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
  adaptiveRevision,
  onAdaptive,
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
  adaptiveRevision: number;
  onAdaptive: () => void;
}) {
  const language = active.language_code;
  const plan = useResource(
    (signal) => api<AdaptivePlan>(`/adaptive/${language}/plan`, { signal }),
    [api, language, active.goal, adaptiveRevision],
  );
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
        sessionCount: summary.activities.sessions,
        recurring: summary.recurring_errors.slice(0, 3),
        minutes: sessions.reduce((sum, item) => sum + item.duration_minutes, 0),
        sessions,
        activity,
        topics: summary.topic_difficulties.slice(0, 3),
      };
    },
    [api, language],
  );

  const data = dashboard.data;
  const firstCard = data?.cards === 0;
  const nextAction = data?.due
    ? "Iniciar revisão"
    : firstCard
      ? "Criar primeiro cartão"
      : "Abrir fila de revisão";
  const metrics = data
    ? [
        {
          icon: Layers3,
          tone: "cards",
          value: count(data.cards),
          label: "Flashcards",
          note: "Total no idioma ativo",
        },
        {
          icon: Clock3,
          tone: "study",
          value: `${count(data.minutes)} min`,
          label: "Tempo de estudo",
          note: `${count(data.sessionCount)} ${data.sessionCount === 1 ? "sessão" : "sessões"} em 30 dias`,
        },
        {
          icon: TriangleAlert,
          tone: "difficulty",
          value: count(data.difficulties),
          label: "Dificuldades registradas",
          note: "Últimos 30 dias",
        },
      ]
    : [];

  return (
    <div className="overview stack">
      <div className="overview-lead">
        <section className="overview-hero">
          <StudyArt code={language} />
          <div className="hero-content">
            <p className="hero-greeting">
              <LanguageMark code={language} />
              {active.language_name}
            </p>
            <h1>{greeting()}!</h1>
            <div className="hero-goal">
              <Target size={17} aria-hidden="true" />
              <p>
                <strong>Seu objetivo</strong>
                {active.goal}
              </p>
            </div>
          </div>
        </section>
        <section
          className="panel next-activity"
          data-tone="review"
          aria-labelledby="next-activity"
        >
          <span className="module-icon">
            <BookOpenCheck size={21} aria-hidden="true" />
          </span>
          <div>
            <h2 id="next-activity">Próxima atividade</h2>
            {data ? (
              <p className="review-availability">
                {data.due ? (
                  <>
                    <strong>{count(data.due)}</strong>{" "}
                    {data.due === 1
                      ? "cartão disponível para revisão"
                      : "cartões disponíveis para revisão"}
                  </>
                ) : firstCard ? (
                  "Crie um cartão para começar a revisar."
                ) : (
                  "A fila de revisão está em dia."
                )}
              </p>
            ) : dashboard.loading ? (
              <Loading label="Consultando revisões…" />
            ) : (
              <p>Fila de revisão indisponível.</p>
            )}
          </div>
          <button
            className={`button ${data ? "button-primary" : "button-secondary"}`}
            type="button"
            onClick={firstCard ? onCard : onReview}
          >
            {nextAction}
            <ArrowRight size={16} aria-hidden="true" />
          </button>
        </section>
      </div>
      <section
        className="panel next-activity"
        data-tone="study"
        aria-labelledby="adaptive-next"
      >
        <span className="module-icon">
          <Target size={21} aria-hidden="true" />
        </span>
        <div>
          <h2 id="adaptive-next">Sugestão do seu plano</h2>
          {plan.data?.next ? (
            <>
              <strong>{plan.data.next.title}</strong>
              <p>{plan.data.next.reason}</p>
            </>
          ) : plan.loading ? (
            <Loading label="Consultando seu plano…" />
          ) : (
            <p>Confira sua trilha e as preferências de estudo.</p>
          )}
        </div>
        <button
          className="button button-secondary"
          type="button"
          onClick={onAdaptive}
        >
          Abrir meu plano <ArrowRight size={16} aria-hidden="true" />
        </button>
      </section>
      <section className="quick-actions" aria-labelledby="quick-actions">
        <h2 id="quick-actions">Ações rápidas</h2>
        <div className="overview-shortcuts">
          <button
            type="button"
            className="button button-secondary"
            data-tone="difficulty"
            onClick={onError}
          >
            <TriangleAlert size={18} aria-hidden="true" /> Registrar erro
          </button>
          <button
            type="button"
            className="button button-secondary"
            data-tone="study"
            onClick={onNote}
          >
            <FilePlus2 size={18} aria-hidden="true" /> Criar anotação
          </button>
          <button
            type="button"
            className="button button-secondary"
            data-tone="cards"
            onClick={onCard}
          >
            <Layers3 size={18} aria-hidden="true" /> Criar cartão
          </button>
        </div>
      </section>
      <ErrorNotice error={dashboard.error} onRetry={dashboard.reload} />
      {data && (
        <>
          <section
            className="metrics overview-metrics"
            aria-label="Indicadores de estudo"
          >
            {metrics.map(({ icon: Icon, tone, value, label, note }) => (
              <div className="metric panel" data-tone={tone} key={label}>
                <span className="module-icon">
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
          <section className="panel overview-chart" data-tone="study">
            <div className="panel-heading">
              <h2>Atividade de estudo</h2>
              <button
                type="button"
                className="button chart-progress"
                onClick={onProgress}
              >
                Ver progresso <ChevronRight size={16} aria-hidden="true" />
              </button>
            </div>
            <StudyActivity sessions={data.sessions} />
          </section>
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
                  title="Sem atividade registrada"
                  detail="Crie uma anotação ou registre uma dificuldade para começar."
                />
              )}
            </section>
            <section
              className="panel overview-difficulties"
              data-tone="difficulty"
            >
              <h2>Dificuldades</h2>
              <p className="muted">Últimos 30 dias</p>
              {data.recurring.length > 0 && (
                <ul
                  className="topic-counts"
                  role="list"
                  aria-label="Dificuldades recorrentes"
                >
                  {data.recurring.map((item) => (
                    <li
                      key={JSON.stringify([
                        item.incorrect_answer,
                        item.correction,
                      ])}
                    >
                      <span>
                        {item.incorrect_answer}{" "}
                        <span aria-hidden="true">→</span>
                        <span className="sr-only">, corrigido para </span>{" "}
                        {item.correction}
                      </span>
                      <strong>{count(item.occurrences)} ocorrências</strong>
                    </li>
                  ))}
                </ul>
              )}
              {data.topics.length > 0 && (
                <ul
                  className="topic-counts"
                  role="list"
                  aria-label="Tópicos com dificuldades"
                >
                  {data.topics.map((topic) => (
                    <li key={topic.topic_id}>
                      <span>{topic.title}</span>
                      <strong>{count(topic.occurrences)}</strong>
                    </li>
                  ))}
                </ul>
              )}
              {data.recurring.length === 0 && data.topics.length === 0 && (
                <EmptyState
                  title="Sem recorrências ou tópicos registrados"
                  detail="Associe um tópico a uma dificuldade para acompanhá-la aqui."
                />
              )}
            </section>
          </div>
        </>
      )}
      <section className="panel overview-languages">
        <div>
          <h2>Seus idiomas</h2>
          <ul className="overview-language-list">
            {enrollments.map((item) => (
              <li key={item.language_code}>
                <LanguageMark code={item.language_code} />
                <span>
                  <strong>{item.language_name}</strong>{" "}
                  <small className="muted">
                    · {item.initial_level} autodeclarado
                  </small>
                </span>
              </li>
            ))}
          </ul>
        </div>
        <button
          type="button"
          className="button button-secondary"
          onClick={onLanguage}
        >
          Gerenciar idiomas <ChevronRight size={16} aria-hidden="true" />
        </button>
      </section>
    </div>
  );
}

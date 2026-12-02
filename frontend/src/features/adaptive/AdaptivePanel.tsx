import { useState } from "react";
import { Dialog, EmptyState, ErrorNotice, Loading } from "../../components/ui";
import { useResource } from "../../hooks/useResource";
import type { Api } from "../../services/api";
import type {
  AdaptivePlan,
  AdaptiveView,
  PlanItem,
  ReviewPreparation,
} from "../../types/adaptive";
import type { Classification } from "../../types/api";
import { classifications, useNotebookWrite } from "../notebook/shared";
import AdaptivePractice from "./AdaptivePractice";
import LearningProfile from "./LearningProfile";
import "./adaptive.css";

const actions = {
  practice: "Praticar",
  study: "Ler a regra",
  review: "Preparar revisão",
};
const statuses = {
  proposed: "Proposta",
  accepted: "Aceita",
  ignored: "Ignorada",
  completed: "Concluída",
  superseded: "Substituída",
};

type Props = {
  api: Api;
  language: string;
  initialView: AdaptiveView;
  initialTopic?: string;
  onClose: () => void;
  onChange: () => void;
  onReview: (topic: string) => void;
  onCard: (error: string) => void;
  onRead: (topic: string) => void;
};

export default function AdaptivePanel({
  api,
  language,
  initialView,
  initialTopic,
  onClose,
  onChange,
  onReview,
  onCard,
  onRead,
}: Props) {
  const [view, setView] = useState<AdaptiveView | "review">(initialView);
  const [topic, setTopic] = useState(initialTopic);
  function prepare(target: string, kind: "practice" | "review") {
    setTopic(target);
    setView(kind);
  }
  return (
    <Dialog title="Meu plano de aprendizagem" onClose={onClose}>
      <div className="stack adaptive-panel">
        <div className="actions" role="group" aria-label="Seções do plano">
          <button
            className="button button-secondary"
            type="button"
            aria-pressed={view === "plan"}
            onClick={() => setView("plan")}
          >
            Próxima atividade
          </button>
          <button
            className="button button-secondary"
            type="button"
            aria-pressed={view === "profile"}
            onClick={() => setView("profile")}
          >
            Perfil e trilha
          </button>
        </div>
        {view === "plan" && (
          <PlanView
            api={api}
            language={language}
            onChange={onChange}
            onStart={(item) =>
              item.kind === "study"
                ? onRead(item.topic_id)
                : prepare(item.topic_id, item.kind)
            }
          />
        )}
        {view === "profile" && (
          <LearningProfile
            api={api}
            language={language}
            onChange={onChange}
            onPractice={(id) => prepare(id, "practice")}
            onRead={onRead}
          />
        )}
        {view === "practice" && topic && (
          <AdaptivePractice
            key={topic}
            api={api}
            language={language}
            topic={topic}
            onAttempt={onChange}
          />
        )}
        {view === "review" && topic && (
          <ReviewView
            api={api}
            language={language}
            topic={topic}
            onReview={() => onReview(topic)}
            onCard={onCard}
            onPractice={() => prepare(topic, "practice")}
          />
        )}
      </div>
    </Dialog>
  );
}

function PlanView({
  api,
  language,
  onChange,
  onStart,
}: {
  api: Api;
  language: string;
  onChange: () => void;
  onStart: (item: PlanItem) => void;
}) {
  const write = useNotebookWrite();
  const base = `/adaptive/${language}`;
  const plan = useResource(
    (signal) => api<AdaptivePlan>(base + "/plan", { signal }),
    [api, base],
  );
  const item = plan.data?.next;
  function decide(status: "accepted" | "ignored") {
    if (!item) return;
    void write.run(
      async (signal) => {
        const saved = item.id
          ? item
          : (
              await api<AdaptivePlan>("/adaptive/actions", {
                method: "POST",
                body: { intent: "recommend", language_code: language },
                signal,
              })
            ).next;
        if (
          saved?.id &&
          saved.topic_id === item.topic_id &&
          saved.kind === item.kind
        ) {
          await api<void>(`${base}/recommendations/${saved.id}`, {
            method: "PATCH",
            body: { status },
            signal,
          });
          return saved;
        }
        return null;
      },
      (saved) => {
        plan.reload();
        onChange();
        if (status === "accepted" && saved) onStart(saved);
      },
    );
  }
  return (
    <>
      {plan.loading && <Loading label="Consultando recomendações…" />}
      <ErrorNotice error={plan.error} onRetry={plan.reload} />
      {item && (
        <section
          className="panel stack"
          data-tone={item.kind === "review" ? "review" : "study"}
        >
          <h3>{item.title}</h3>
          <p>{item.reason}</p>
          <p className="muted">
            {item.evidence.errors} erro(s) · {item.evidence.struggles}{" "}
            dificuldade(s) · {item.evidence.successes} acerto(s) no período
          </p>
          {item.matched_terms.length > 0 && (
            <p>
              Termos em comum com suas preferências{" "}
              {item.matched_terms.join(", ")}
            </p>
          )}
          <div className="actions">
            <button
              className="button button-primary"
              type="button"
              disabled={write.busy}
              onClick={() =>
                item.status === "accepted" ? onStart(item) : decide("accepted")
              }
            >
              {actions[item.kind]}
            </button>
            <button
              className="button button-secondary"
              type="button"
              disabled={write.busy}
              onClick={() => decide("ignored")}
            >
              Escolher outra sugestão
            </button>
          </div>
        </section>
      )}
      {plan.data && !item && (
        <EmptyState
          title="Nenhuma sugestão disponível"
          detail="Confira a trilha e suas preferências de estudo."
        />
      )}
      <ErrorNotice error={write.error} />
      {plan.data && plan.data.history.length > 0 && (
        <section className="panel stack">
          <h3>Histórico do plano</h3>
          <ul className="adaptive-list">
            {plan.data.history.map((entry) => (
              <li key={entry.id}>
                {entry.title} · {entry.status && statuses[entry.status]}
              </li>
            ))}
          </ul>
        </section>
      )}
      <DifficultyPatterns api={api} language={language} />
    </>
  );
}

function DifficultyPatterns({ api, language }: { api: Api; language: string }) {
  type Pattern = {
    title: string | null;
    topic_id: string | null;
    classification: Classification;
    source: string;
    occurrences: number;
  };
  const patterns = useResource(
    (signal) =>
      api<Pattern[]>(`/adaptive/${language}/difficulties`, { signal }),
    [api, language],
  );
  if (patterns.error)
    return <ErrorNotice error={patterns.error} onRetry={patterns.reload} />;
  if (!patterns.data?.length) return null;
  return (
    <section className="panel stack" data-tone="difficulty">
      <h3>Dificuldades por tópico e origem</h3>
      <ul className="adaptive-list">
        {patterns.data.slice(0, 6).map((item) => (
          <li
            key={JSON.stringify([
              item.topic_id,
              item.classification,
              item.source,
            ])}
          >
            <strong>{item.title ?? "Tópico em aberto"}</strong>
            <div>
              {item.occurrences} ocorrência(s) ·{" "}
              {classifications[item.classification]} · {item.source}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ReviewView({
  api,
  language,
  topic,
  onPractice,
  onReview,
  onCard,
}: {
  api: Api;
  language: string;
  topic: string;
  onPractice: () => void;
  onReview: () => void;
  onCard: (error: string) => void;
}) {
  const review = useResource(
    (signal) =>
      api<ReviewPreparation>("/adaptive/actions", {
        method: "POST",
        body: {
          intent: "prepare_review",
          language_code: language,
          topic_id: topic,
        },
        signal,
      }),
    [api, language, topic],
  );
  if (review.loading) return <Loading label="Preparando revisão…" />;
  if (!review.data)
    return <ErrorNotice error={review.error} onRetry={review.reload} />;
  const { due_cards, exercise_available, error_id } = review.data;
  return (
    <section className="panel stack" data-tone="review">
      <h3>Revisão focada</h3>
      <p>{due_cards} cartão(ões) disponíveis para o tópico.</p>
      <div className="actions">
        {due_cards > 0 && (
          <button
            className="button button-primary"
            type="button"
            onClick={onReview}
          >
            Revisar cartões do tópico
          </button>
        )}
        {exercise_available && (
          <button
            className="button button-secondary"
            type="button"
            onClick={onPractice}
          >
            Fazer exercício
          </button>
        )}
        {error_id && (
          <button
            className="button button-secondary"
            type="button"
            onClick={() => onCard(error_id)}
          >
            Preparar cartão de uma dificuldade
          </button>
        )}
      </div>
    </section>
  );
}

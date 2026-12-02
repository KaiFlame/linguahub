import { useState } from "react";
import type { FormEvent } from "react";
import { ErrorNotice, Loading } from "../../components/ui";
import { useResource } from "../../hooks/useResource";
import type { Api } from "../../services/api";
import { masteryLabels } from "../../types/adaptive";
import type {
  AdaptivePreferences,
  AdaptiveProfile,
  AdaptiveTopic,
  Mastery,
} from "../../types/adaptive";
import { useNotebookWrite } from "../notebook/shared";

export default function LearningProfile({
  api,
  language,
  onChange,
  onPractice,
  onRead,
}: {
  api: Api;
  language: string;
  onChange: () => void;
  onPractice: (topic: string) => void;
  onRead: (topic: string) => void;
}) {
  const base = `/adaptive/${language}`;
  const profile = useResource(
    (signal) => api<AdaptiveProfile>(base + "/profile", { signal }),
    [api, base],
  );
  if (profile.loading)
    return <Loading label="Consultando perfil de aprendizagem…" />;
  if (!profile.data)
    return <ErrorNotice error={profile.error} onRetry={profile.reload} />;
  return (
    <ProfileEditor
      api={api}
      base={base}
      profile={profile.data}
      onPractice={onPractice}
      onRead={onRead}
      onChange={() => {
        profile.reload();
        onChange();
      }}
    />
  );
}

function ProfileEditor({
  api,
  base,
  profile,
  onChange,
  onPractice,
  onRead,
}: {
  api: Api;
  base: string;
  profile: AdaptiveProfile;
  onChange: () => void;
  onPractice: (topic: string) => void;
  onRead: (topic: string) => void;
}) {
  const [settings, setSettings] = useState(profile.preferences);
  const write = useNotebookWrite();
  const names = new Map(profile.topics.map((topic) => [topic.id, topic.title]));
  function save(event: FormEvent) {
    event.preventDefault();
    void write.run(
      (signal) =>
        api(base + "/preferences", { method: "PUT", body: settings, signal }),
      onChange,
    );
  }
  return (
    <div className="stack">
      <section className="panel stack">
        <h3>Objetivo e nível declarados</h3>
        <p>{profile.goal}</p>
        <p className="muted">
          {profile.initial_level} · {profile.activities} atividade(s) em{" "}
          {profile.window_days} dias
        </p>
      </section>
      <form className="panel stack" onSubmit={save}>
        <h3>Preferências de estudo</h3>
        <label>
          <input
            type="checkbox"
            checked={settings.enabled}
            disabled={write.busy}
            onChange={(event) =>
              setSettings({ ...settings, enabled: event.target.checked })
            }
          />{" "}
          Usar meu histórico nas recomendações adaptativas
        </label>
        <label className="field">
          Prioridade
          <select
            value={settings.focus}
            disabled={write.busy}
            onChange={(event) =>
              setSettings({
                ...settings,
                focus: event.target.value as AdaptivePreferences["focus"],
              })
            }
          >
            <option value="balanced">Equilibrar prática e revisão</option>
            <option value="review">Priorizar revisões</option>
            <option value="practice">Priorizar exercícios</option>
          </select>
        </label>
        <label className="field">
          Interesses
          <input
            value={settings.interests}
            maxLength={240}
            disabled={write.busy}
            onChange={(event) =>
              setSettings({ ...settings, interests: event.target.value })
            }
          />
        </label>
        <button
          className="button button-primary"
          type="submit"
          disabled={write.busy}
        >
          Salvar preferências
        </button>
        <ErrorNotice error={write.error} />
      </form>
      <section className="stack">
        <h3>Trilha e evidências por tópico</h3>
        <p className="muted">
          Recorte de {profile.window_days} dias. Cada estimativa descreve um
          tópico e suas evidências.
        </p>
        {profile.topics.length === 0 && (
          <p className="muted">Este idioma ainda não tem trilha publicada.</p>
        )}
        {profile.topics.map((topic) => (
          <TopicMemory
            key={topic.id}
            topic={topic}
            names={names}
            api={api}
            endpoint={`${base}/topics/${topic.id}/memory`}
            onChange={onChange}
            onPractice={onPractice}
            onRead={onRead}
          />
        ))}
      </section>
    </div>
  );
}

function TopicMemory({
  topic,
  names,
  api,
  endpoint,
  onChange,
  onPractice,
  onRead,
}: {
  topic: AdaptiveTopic;
  names: Map<string, string>;
  api: Api;
  endpoint: string;
  onChange: () => void;
  onPractice: (topic: string) => void;
  onRead: (topic: string) => void;
}) {
  const [state, setState] = useState(topic.state);
  const [confirm, setConfirm] = useState(false);
  const write = useNotebookWrite();
  function update(remove: boolean) {
    void write.run(
      (signal) =>
        api<void>(endpoint, {
          method: remove ? "DELETE" : "PUT",
          body: remove ? undefined : { state },
          signal,
        }),
      onChange,
    );
  }
  return (
    <details className="panel adaptive-topic">
      <summary>
        <strong>{topic.title}</strong>
        {" · "}
        {topic.origin === "excluded"
          ? "Fora da personalização"
          : masteryLabels[topic.state]}
      </summary>
      <div className="stack">
        <p>
          {topic.pilot_band && `Faixa piloto ${topic.pilot_band} · `}
          {topic.eligible
            ? "Pré-requisitos atendidos"
            : "Pré-requisitos sem evidência suficiente"}
        </p>
        {topic.prerequisites.length > 0 && (
          <p>
            Pré-requisitos{" "}
            {topic.prerequisites
              .map((id) => names.get(id))
              .filter(Boolean)
              .join(", ")}
          </p>
        )}
        {topic.origin !== "excluded" && (
          <p>
            {topic.evidence.errors} erro(s), {topic.evidence.successes}{" "}
            acerto(s) e {topic.evidence.struggles} tentativa(s) ou revisão(ões)
            com dificuldade.{" "}
            {topic.origin === "student"
              ? "Estado corrigido pelo estudante."
              : "Estimativa por registros de estudo."}
            {topic.updated_at &&
              ` Atualizado em ${new Date(topic.updated_at).toLocaleDateString("pt-BR")}.`}
          </p>
        )}
        <label className="field">
          Corrigir estimativa
          <select
            value={state}
            disabled={write.busy}
            onChange={(event) => setState(event.target.value as Mastery)}
          >
            {Object.entries(masteryLabels).map(([value, label]) => (
              <option value={value} key={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <div className="actions">
          <button
            className="button button-secondary"
            type="button"
            disabled={write.busy}
            onClick={() => update(false)}
          >
            Salvar correção
          </button>
          {topic.origin !== "excluded" && (
            <button
              className="button button-secondary"
              type="button"
              disabled={write.busy}
              onClick={() => setConfirm(true)}
            >
              Remover da memória
            </button>
          )}
          {topic.exercise_available && (
            <button
              className="button button-primary"
              type="button"
              disabled={write.busy}
              onClick={() => onPractice(topic.id)}
            >
              Praticar
            </button>
          )}
          {topic.pilot_band && (
            <button
              className="button button-secondary"
              type="button"
              disabled={write.busy}
              onClick={() => onRead(topic.id)}
            >
              Ler regra
            </button>
          )}
        </div>
        {confirm && (
          <div className="notice stack">
            <p>Excluir a inferência e tirar este tópico da personalização?</p>
            <div className="actions">
              <button
                className="button button-secondary"
                type="button"
                disabled={write.busy}
                onClick={() => setConfirm(false)}
              >
                Cancelar
              </button>
              <button
                className="button button-danger"
                type="button"
                disabled={write.busy}
                onClick={() => update(true)}
              >
                Confirmar remoção
              </button>
            </div>
          </div>
        )}
        <ErrorNotice error={write.error} />
      </div>
    </details>
  );
}

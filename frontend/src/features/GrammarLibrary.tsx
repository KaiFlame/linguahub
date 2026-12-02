import { useState } from "react";
import { Dialog, EmptyState, ErrorNotice, Loading } from "../components/ui";
import { useResource } from "../hooks/useResource";
import { collect } from "../services/api";
import type { Api } from "../services/api";
import type { Topic } from "../types/api";

export interface LinguisticSource {
  title: string;
  author: string;
  institution: string;
  license: string;
  license_url: string;
  edition: string;
  accessed_on: string;
  adaptation: string;
}

interface TopicGuide extends Topic {
  pilot_band: "A1" | "A2";
  objective: string;
  category: string;
  rule: string;
  examples: string;
  section_url: string;
  source: LinguisticSource;
}

export function SourceDetails({
  source,
  url,
}: {
  source: LinguisticSource;
  url: string;
}) {
  return (
    <div>
      <p>
        <a href={url} target="_blank" rel="noreferrer">
          {source.title} — consultar seção original
        </a>
      </p>
      <p className="muted">
        {source.author} · {source.institution} · {source.edition}
      </p>
      <p className="muted">
        <a href={source.license_url} target="_blank" rel="noreferrer">
          {source.license}
        </a>
      </p>
      <p className="muted">{source.adaptation}</p>
    </div>
  );
}

export default function GrammarLibrary({
  api,
  language,
  initialTopic,
  onClose,
  onAsk,
}: {
  api: Api;
  language: string;
  initialTopic?: string;
  onClose: () => void;
  onAsk: (request: { topicId: string; question: string }) => void;
}) {
  const [selected, setSelected] = useState(initialTopic);
  const [search, setSearch] = useState("");
  const [band, setBand] = useState("");
  const catalog = useResource(
    (signal) =>
      collect<TopicGuide>(
        api,
        "/curriculum",
        { language_code: language },
        signal,
      ),
    [api, language],
  );
  const topics = catalog.data ?? [];
  const current = topics.find((topic) => topic.id === selected);
  const visible = topics.filter(
    (topic) =>
      (!band || topic.pilot_band === band) &&
      `${topic.title} ${topic.category} ${topic.objective}`
        .toLocaleLowerCase("pt-BR")
        .includes(search.trim().toLocaleLowerCase("pt-BR")),
  );

  return (
    <Dialog title="Biblioteca gramatical" onClose={onClose}>
      <div className="stack">
        {catalog.loading && <Loading label="Consultando o currículo…" />}
        <ErrorNotice error={catalog.error} onRetry={catalog.reload} />
        {current ? (
          <>
            <button
              className="button button-secondary"
              type="button"
              onClick={() => setSelected(undefined)}
            >
              Voltar aos tópicos
            </button>
            <header>
              <p className="muted">
                Faixa piloto {current.pilot_band} · Proposta em revisão
              </p>
              <h3>{current.title}</h3>
              <p>{current.objective}</p>
            </header>
            <section className="panel stack" lang="de">
              <p>{current.rule}</p>
              <p>
                <strong>Beispiele</strong> {current.examples}
              </p>
            </section>
            {current.prerequisite_ids.length > 0 && (
              <section>
                <h3>Pré-requisitos</h3>
                <div className="actions">
                  {current.prerequisite_ids.map((id) => {
                    const prerequisite = topics.find(
                      (topic) => topic.id === id,
                    );
                    return (
                      prerequisite && (
                        <button
                          className="button button-secondary"
                          key={id}
                          type="button"
                          onClick={() => setSelected(id)}
                        >
                          {prerequisite.title}
                        </button>
                      )
                    );
                  })}
                </div>
              </section>
            )}
            <SourceDetails source={current.source} url={current.section_url} />
            <button
              className="button button-primary"
              type="button"
              onClick={() =>
                onAsk({
                  topicId: current.id,
                  question: `Explique o tópico “${current.title}” com um exemplo.`,
                })
              }
            >
              Consultar o tutor
            </button>
          </>
        ) : (
          catalog.data && (
            <>
              <p className="muted">
                Faixas de estudo provisórias, com referências consultáveis.
              </p>
              <div className="form-columns">
                <label className="field">
                  Buscar tópico
                  <input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                  />
                </label>
                <label className="field">
                  Faixa piloto
                  <select
                    value={band}
                    onChange={(event) => setBand(event.target.value)}
                  >
                    <option value="">Todas</option>
                    <option>A1</option>
                    <option>A2</option>
                  </select>
                </label>
              </div>
              {!visible.length && (
                <EmptyState title="Nenhum tópico encontrado" />
              )}
              {(["A1", "A2"] as const).map(
                (level) =>
                  visible.some((topic) => topic.pilot_band === level) && (
                    <section className="stack" key={level}>
                      <h3>{level}</h3>
                      <ul className="stack">
                        {visible
                          .filter((topic) => topic.pilot_band === level)
                          .map((topic) => (
                            <li key={topic.id}>
                              <button
                                type="button"
                                className="button button-secondary"
                                onClick={() => setSelected(topic.id)}
                              >
                                {topic.title}
                              </button>
                            </li>
                          ))}
                      </ul>
                    </section>
                  ),
              )}
            </>
          )
        )}
      </div>
    </Dialog>
  );
}

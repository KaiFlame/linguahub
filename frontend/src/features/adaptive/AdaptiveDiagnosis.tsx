import { useState } from "react";
import { ErrorNotice } from "../../components/ui";
import type { Api } from "../../services/api";
import type { Diagnosis } from "../../types/adaptive";
import type { LearningError } from "../../types/api";
import { classifications, useNotebookWrite } from "../notebook/shared";

export default function AdaptiveDiagnosis({
  api,
  error,
  onUse,
}: {
  api: Api;
  error: LearningError;
  onUse: (suggestion: Diagnosis) => void;
}) {
  const [suggestion, setSuggestion] = useState<Diagnosis>();
  const write = useNotebookWrite();
  function ask(useModel: boolean) {
    void write.run(
      (signal) =>
        api<Diagnosis>("/adaptive/actions", {
          method: "POST",
          body: {
            intent: "diagnose",
            language_code: error.language_code,
            error_id: error.id,
            use_model: useModel,
          },
          signal,
        }),
      setSuggestion,
    );
  }
  return (
    <details className="panel stack">
      <summary>Diagnóstico da dificuldade</summary>
      <div className="stack">
        <div className="actions">
          <button
            className="button button-secondary"
            type="button"
            disabled={write.busy}
            onClick={() => ask(false)}
          >
            Consultar regra
          </button>
          <button
            className="button button-secondary"
            type="button"
            disabled={write.busy}
            onClick={() => ask(true)}
          >
            Consultar modelo local
          </button>
        </div>
        {write.busy && <p role="status">Analisando a dificuldade…</p>}
        <ErrorNotice error={write.error} />
        {suggestion && (
          <>
            <p>
              <strong>Sugestão </strong>
              {classifications[suggestion.suggested_classification]}
              {suggestion.topic && ` · ${suggestion.topic}`}
            </p>
            <p>{suggestion.reason}</p>
            {suggestion.model_status === "unavailable" && (
              <p>
                Modelo local indisponível. A sugestão usa os registros e as
                regras disponíveis.
              </p>
            )}
            {suggestion.model_status === "rejected" && (
              <p>Sugestão do modelo descartada na validação.</p>
            )}
            {suggestion.source_url && (
              <a href={suggestion.source_url} target="_blank" rel="noreferrer">
                Conferir referência do tópico
              </a>
            )}
            <button
              className="button button-secondary"
              type="button"
              onClick={() => onUse(suggestion)}
            >
              Preencher campos para revisar
            </button>
          </>
        )}
      </div>
    </details>
  );
}

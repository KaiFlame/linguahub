import { useState } from "react";
import type { FormEvent } from "react";
import { ErrorNotice, Loading } from "../../components/ui";
import { useResource } from "../../hooks/useResource";
import type { Api } from "../../services/api";
import type { AttemptResult, ExercisePrompt } from "../../types/adaptive";
import { useNotebookWrite } from "../notebook/shared";

export default function AdaptivePractice({
  api,
  language,
  topic,
  onAttempt,
}: {
  api: Api;
  language: string;
  topic: string;
  onAttempt: () => void;
}) {
  const [round, setRound] = useState(0);
  const prompt = useResource(
    (signal) =>
      api<ExercisePrompt>("/adaptive/actions", {
        method: "POST",
        body: {
          intent: "generate_exercise",
          language_code: language,
          topic_id: topic,
        },
        signal,
      }),
    [api, language, topic, round],
  );
  if (prompt.loading) return <Loading label="Preparando a questão…" />;
  if (!prompt.data)
    return <ErrorNotice error={prompt.error} onRetry={prompt.reload} />;
  return (
    <Exercise
      key={round}
      prompt={prompt.data}
      api={api}
      language={language}
      onAttempt={onAttempt}
      onNext={() => setRound(round + 1)}
    />
  );
}

function Exercise({
  prompt,
  api,
  language,
  onAttempt,
  onNext,
}: {
  prompt: ExercisePrompt;
  api: Api;
  language: string;
  onAttempt: () => void;
  onNext: () => void;
}) {
  const [choice, setChoice] = useState<number>();
  const [result, setResult] = useState<AttemptResult>();
  const [eventId, setEventId] = useState("");
  const write = useNotebookWrite();

  function submit(event: FormEvent) {
    event.preventDefault();
    if (choice === undefined || write.busy || result) return;
    const id = eventId || crypto.randomUUID();
    setEventId(id);
    void write.run(
      (signal) =>
        api<AttemptResult>(`/adaptive/${language}/attempts`, {
          method: "POST",
          body: { event_id: id, exercise_code: prompt.code, choice },
          signal,
        }),
      (answer) => {
        setResult(answer);
        onAttempt();
      },
    );
  }

  return (
    <section className="stack">
      <h3>{prompt.topic}</h3>
      <p lang={language} className="adaptive-sentence panel">
        {prompt.sentence}
      </p>
      <form className="stack" onSubmit={submit}>
        <fieldset className="adaptive-options">
          <legend>Complete a lacuna</legend>
          {prompt.options.map((option, index) => (
            <label key={option} lang={language}>
              <input
                name="exercise-option"
                type="radio"
                checked={choice === index}
                disabled={write.busy || !!eventId || !!result}
                onChange={() => setChoice(index)}
              />
              {option}
            </label>
          ))}
        </fieldset>
        {!result && (
          <button
            className="button button-primary"
            type="submit"
            disabled={choice === undefined || write.busy}
          >
            {write.busy ? "Registrando…" : "Conferir resposta"}
          </button>
        )}
      </form>
      <ErrorNotice error={write.error} />
      {result && (
        <div
          className="panel stack"
          data-tone={result.correct ? "review" : "difficulty"}
        >
          <p role="status">
            <strong>
              {result.correct ? "Resposta correta." : "Resposta esperada"}{" "}
            </strong>
            <span lang={language}>{result.correct_option}</span>
          </p>
          <p>{result.explanation}</p>
          <button
            type="button"
            className="button button-secondary"
            onClick={onNext}
          >
            Próximo exercício
          </button>
        </div>
      )}
      <a href={prompt.source_url} target="_blank" rel="noreferrer">
        Consultar a referência gramatical
      </a>
    </section>
  );
}

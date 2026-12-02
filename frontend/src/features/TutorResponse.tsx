import { useEffect, useRef } from "react";
import type { ReactNode } from "react";
import { EmptyState } from "../components/ui";
import { SourceDetails } from "./GrammarLibrary";
import type { LinguisticSource } from "./GrammarLibrary";

export interface TutorAnswer {
  status: "answered" | "insufficient_evidence";
  explanation: string;
  example: string;
  review_suggestion: string;
  context_used: boolean;
  citations: {
    chunk_id: string;
    topic: string;
    url: string;
    quote: string;
    version: string;
    source: LinguisticSource;
  }[];
}

export function tutorMaterial(answer?: TutorAnswer) {
  if (answer?.status !== "answered") return { explanation: "", sources: "" };
  return {
    explanation: [answer.explanation, answer.example]
      .filter(Boolean)
      .join("\n\n"),
    sources: answer.citations
      .map((item) => `${item.source.title} · ${item.topic} · ${item.url}`)
      .join("\n"),
  };
}

export default function TutorResponse({
  answer,
  children,
}: {
  answer?: TutorAnswer;
  children?: ReactNode;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (answer?.status === "answered") heading.current?.focus();
  }, [answer]);

  if (!answer) return null;
  if (answer.status === "insufficient_evidence")
    return (
      <EmptyState
        title="Evidência insuficiente"
        detail="As fontes do currículo não sustentam uma explicação para este texto."
      />
    );

  return (
    <section className="panel stack" aria-label="Explicação do tutor">
      <h3 ref={heading} tabIndex={-1}>
        Explicação
      </h3>
      <p>{answer.explanation}</p>
      {answer.example && (
        <p>
          <strong>Exemplo</strong> {answer.example}
        </p>
      )}
      {answer.review_suggestion && (
        <p>
          <strong>Para revisar</strong> {answer.review_suggestion}
        </p>
      )}
      {answer.context_used && (
        <p className="muted">Contexto de estudo considerado.</p>
      )}
      <p className="muted">
        Confira a explicação gerada nas fontes recuperadas.
      </p>
      <h3>Fontes recuperadas</h3>
      {answer.citations.map((item) => (
        <div className="stack" key={item.chunk_id}>
          <p lang="de">“{item.quote}”</p>
          <SourceDetails source={item.source} url={item.url} />
        </div>
      ))}
      {children}
    </section>
  );
}

import {
  ArrowRight,
  BookOpen,
  CornerDownRight,
  Globe2,
  Headphones,
  MessageCircle,
  Mic,
  PenLine,
  Pencil,
  Plus,
  Target,
} from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import type { FormEvent } from "react";

import { Dialog, EmptyState, ErrorNotice } from "../components/ui";
import { useResource } from "../hooks/useResource";
import { ApiError, collect } from "../services/api";
import type { Api } from "../services/api";
import type {
  Competency,
  Enrollment,
  Language,
  Level,
  Topic,
} from "../types/api";
import { languageIdentity } from "../types/languages";
import "./languages.css";

const levels = [
  "A1",
  "A2",
  "B1",
  "B2",
  "C1",
  "C2",
] as const satisfies readonly Level[];

type LanguagesProps = {
  api: Api;
  catalog: Language[];
  enrollments: Enrollment[];
  languageCode: string;
  onSelect: (code: string) => void;
  onOpenLibrary?: (topicId?: string) => void;
  onAskTutor?: () => void;
  onLearningProfile?: () => void;
  onEnrollmentChange: (enrollment: Enrollment) => void;
  onboarding?: boolean;
};

type EditorProps = {
  api: Api;
  available: Language[];
  enrollment?: Enrollment;
  preferredCode?: string;
  onSave: (enrollment: Enrollment) => void;
  onClose?: () => void;
};

type EditorSelection =
  | { mode: "create"; preferredCode?: string }
  | { mode: "edit"; enrollment: Enrollment };

const competencyIcons: Record<string, typeof BookOpen> = {
  reading: BookOpen,
  writing: PenLine,
  listening: Headphones,
  speaking: Mic,
  interaction: MessageCircle,
};

function LanguageSwatch({ code }: { code: string }) {
  return (
    <span className="language-swatch" aria-hidden="true">
      {languageIdentity(code).colors.map((color, index) => (
        <span key={`${color}-${index}`} style={{ backgroundColor: color }} />
      ))}
    </span>
  );
}

function EnrollmentEditor({
  api,
  available,
  enrollment,
  preferredCode,
  onSave,
  onClose,
}: EditorProps) {
  const fieldId = useId();
  const activeRequest = useRef<AbortController | null>(null);
  const intent = useRef<{ payload: string; key: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    return () => activeRequest.current?.abort();
  }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (activeRequest.current) return;

    const fields = new FormData(event.currentTarget);
    const selected = fields.get("language_code");
    const level = levels.find(
      (choice) => choice === fields.get("initial_level"),
    );
    const goalEntry = fields.get("goal");
    const goal = typeof goalEntry === "string" ? goalEntry.trim() : "";
    const code = enrollment?.language_code ?? selected;
    if (typeof code !== "string" || !level || !goal) {
      setError(
        new ApiError(
          422,
          "validation_error",
          "Preencha o idioma, o nível e um objetivo de aprendizagem.",
        ),
      );
      return;
    }

    const settings = { initial_level: level, goal };
    const body = enrollment ? settings : { language_code: code, ...settings };
    const payload = JSON.stringify(body);
    if (!enrollment && intent.current?.payload !== payload) {
      intent.current = { payload, key: crypto.randomUUID() };
    }

    const controller = new AbortController();
    activeRequest.current = controller;
    setSaving(true);
    setError(null);

    try {
      const result = await api<Enrollment>(
        enrollment
          ? `/study-languages/${encodeURIComponent(code)}`
          : "/study-languages",
        {
          method: enrollment ? "PUT" : "POST",
          body,
          signal: controller.signal,
          key: enrollment ? undefined : intent.current?.key,
        },
      );
      if (!controller.signal.aborted) onSave(result);
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure);
    } finally {
      if (activeRequest.current === controller) activeRequest.current = null;
      if (!controller.signal.aborted) setSaving(false);
    }
  }

  const defaultCode =
    preferredCode &&
    available.some((language) => language.code === preferredCode)
      ? preferredCode
      : available.length === 1
        ? available[0]?.code
        : "";

  const form =
    !enrollment && available.length === 0 ? (
      <EmptyState
        title="Nenhum idioma disponível para inscrição"
        detail="Os idiomas do catálogo aparecem aqui quando ficam disponíveis."
      />
    ) : (
      <form
        className="stack language-editor"
        onSubmit={save}
        aria-busy={saving}
      >
        {error ? <ErrorNotice error={error} /> : null}
        {!enrollment ? (
          <label className="field" htmlFor={`${fieldId}-language`}>
            <span id={`${fieldId}-language-label`}>Idioma</span>
            <select
              id={`${fieldId}-language`}
              aria-labelledby={`${fieldId}-language-label`}
              name="language_code"
              defaultValue={defaultCode}
              required
              disabled={saving}
            >
              <option value="" disabled>
                Selecione um idioma
              </option>
              {available.map((language) => (
                <option key={language.code} value={language.code}>
                  {language.name}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <label className="field" htmlFor={`${fieldId}-level`}>
          <span id={`${fieldId}-level-label`}>Nível autodeclarado</span>
          <select
            id={`${fieldId}-level`}
            aria-labelledby={`${fieldId}-level-label`}
            name="initial_level"
            required
            defaultValue={enrollment?.initial_level ?? ""}
            disabled={saving}
          >
            <option value="" disabled>
              Selecione seu nível
            </option>
            {levels.map((level) => (
              <option key={level} value={level}>
                {level}
              </option>
            ))}
          </select>
        </label>
        <label className="field" htmlFor={`${fieldId}-goal`}>
          Objetivo de aprendizagem
          <textarea
            id={`${fieldId}-goal`}
            name="goal"
            rows={3}
            defaultValue={enrollment?.goal}
            maxLength={500}
            placeholder="Ex.: conversar com mais confiança em viagens"
            required
            disabled={saving}
          />
        </label>
        <div className="actions">
          {onClose ? (
            <button
              className="button button-secondary"
              type="button"
              onClick={onClose}
              disabled={saving}
            >
              Cancelar
            </button>
          ) : null}
          <button
            className="button button-primary"
            type="submit"
            disabled={saving}
          >
            {saving
              ? "Salvando…"
              : enrollment
                ? "Salvar alterações"
                : "Começar a estudar"}
            {!saving && !enrollment ? (
              <ArrowRight size={17} aria-hidden="true" />
            ) : null}
          </button>
        </div>
      </form>
    );

  if (onClose) {
    return (
      <Dialog
        title={
          enrollment
            ? `Editar ${enrollment.language_name}`
            : "Começar novo idioma"
        }
        onClose={() => {
          if (!activeRequest.current) onClose();
        }}
      >
        {form}
      </Dialog>
    );
  }

  return form;
}

function Curriculum({
  api,
  enrollment,
  onOpenLibrary,
}: {
  api: Api;
  enrollment: Enrollment;
  onOpenLibrary?: (topicId?: string) => void;
}) {
  const topics = useResource(
    (signal) =>
      collect<Topic>(
        api,
        "/topics",
        { language_code: enrollment.language_code },
        signal,
      ),
    [api, enrollment.language_code],
  );
  const data = topics.data ?? [];
  const titles = new Map(data.map((topic) => [topic.id, topic.title]));
  const idPrefix = useId();
  const topicElement = (id: string) => `${idPrefix}-topic-${id}`;

  return (
    <section
      className="panel language-curriculum"
      aria-label={`Currículo de ${enrollment.language_name}`}
    >
      <div className="language-section-heading">
        <BookOpen size={21} aria-hidden="true" />
        <div>
          <h2>Currículo de {enrollment.language_name}</h2>
          <p className="muted">Explore os tópicos e seus pré-requisitos.</p>
        </div>
      </div>
      {topics.loading ? (
        <p role="status" className="muted">
          Carregando tópicos…
        </p>
      ) : null}
      {topics.error ? (
        <ErrorNotice error={topics.error} onRetry={topics.reload} />
      ) : null}
      {!topics.loading && !topics.error ? (
        data.length > 0 ? (
          <ul className="language-topic-list">
            {data.map((topic) => (
              <li key={topic.id} id={topicElement(topic.id)} tabIndex={-1}>
                <div className="language-topic-title">
                  <h3>{topic.title}</h3>
                  {onOpenLibrary && (
                    <button
                      className="button button-secondary"
                      type="button"
                      onClick={() => onOpenLibrary(topic.id)}
                    >
                      Consultar regra
                    </button>
                  )}
                  {topic.reference_level ? (
                    <span className="language-label">
                      Referência {topic.reference_level}
                    </span>
                  ) : null}
                  {topic.illustrative ? (
                    <span className="language-label">Ilustrativo</span>
                  ) : null}
                </div>
                {topic.prerequisite_ids.length > 0 ? (
                  <div className="language-prerequisites">
                    <CornerDownRight size={16} aria-hidden="true" />
                    <div>
                      <span>Pré-requisitos</span>
                      <ul>
                        {topic.prerequisite_ids.map((id) => (
                          <li key={id}>
                            {titles.has(id) ? (
                              <button
                                className="language-topic-link"
                                type="button"
                                onClick={() =>
                                  document
                                    .getElementById(topicElement(id))
                                    ?.focus()
                                }
                              >
                                {titles.get(id)}
                              </button>
                            ) : (
                              <span>
                                Uma referência adicional consta no currículo.
                              </span>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            title="O currículo deste idioma está vazio"
            detail="Quando houver tópicos no catálogo, eles aparecerão aqui."
          />
        )
      ) : null}
    </section>
  );
}

function Competencies({ api }: { api: Api }) {
  const competencies = useResource(
    (signal) => api<Competency[]>("/competencies", { signal }),
    [api],
  );
  const data = competencies.data ?? [];

  return (
    <section
      className="panel language-competencies"
      aria-label="Dimensões de competência"
    >
      <div className="language-section-heading">
        <Target size={21} aria-hidden="true" />
        <div>
          <h2>Dimensões de competência</h2>
          <p className="muted">Áreas de estudo no catálogo curricular.</p>
        </div>
      </div>
      {competencies.loading ? (
        <p role="status" className="muted">
          Carregando competências…
        </p>
      ) : null}
      {competencies.error ? (
        <ErrorNotice error={competencies.error} onRetry={competencies.reload} />
      ) : null}
      {!competencies.loading && !competencies.error ? (
        data.length > 0 ? (
          <ul className="language-competency-list">
            {data.map((competency) => {
              const Icon = competencyIcons[competency.code] ?? Target;
              return (
                <li key={competency.code}>
                  <Icon size={19} aria-hidden="true" />
                  {competency.name}
                </li>
              );
            })}
          </ul>
        ) : (
          <EmptyState title="O catálogo de competências está vazio" />
        )
      ) : null}
    </section>
  );
}

export default function Languages({
  api,
  catalog,
  enrollments,
  languageCode,
  onSelect,
  onEnrollmentChange,
  onOpenLibrary,
  onAskTutor,
  onLearningProfile,
  onboarding,
}: LanguagesProps) {
  const [editor, setEditor] = useState<EditorSelection | null>(null);
  const enrolledCodes = new Set(
    enrollments.map((enrollment) => enrollment.language_code),
  );
  const available = catalog.filter(
    (language) => !enrolledCodes.has(language.code),
  );
  const current = enrollments.find(
    (enrollment) => enrollment.language_code === languageCode,
  );

  function saveEnrollment(enrollment: Enrollment) {
    onEnrollmentChange(enrollment);
    if (!enrolledCodes.has(enrollment.language_code))
      onSelect(enrollment.language_code);
    setEditor(null);
  }

  if (onboarding) {
    return (
      <section className="panel language-onboarding">
        <div className="language-onboarding-heading">
          <span className="language-onboarding-icon" aria-hidden="true">
            <Globe2 size={25} />
          </span>
          <h1>Seu primeiro idioma</h1>
          <p className="muted">
            Escolha um idioma para iniciar seu espaço de estudos.
          </p>
        </div>
        <EnrollmentEditor
          api={api}
          available={available}
          onSave={saveEnrollment}
        />
      </section>
    );
  }

  return (
    <div className="stack language-page">
      <header className="toolbar language-page-heading">
        <div>
          <h1>Meus idiomas</h1>
          <p className="muted">
            Escolha o idioma ativo e acompanhe seus objetivos.
          </p>
        </div>
        <button
          className="button button-primary"
          type="button"
          disabled={available.length === 0}
          onClick={() => setEditor({ mode: "create" })}
        >
          <Plus size={18} aria-hidden="true" />
          Começar novo idioma
        </button>
      </header>

      {enrollments.length === 0 ? (
        <EmptyState
          title="Você ainda não iniciou um idioma"
          detail="Escolha uma opção do catálogo para começar."
        />
      ) : (
        <div className="card-grid language-card-grid">
          {enrollments.map((enrollment) => {
            const active = enrollment.language_code === languageCode;
            const identity = languageIdentity(enrollment.language_code);
            return (
              <article
                className="panel language-card"
                key={enrollment.language_code}
              >
                <div className="language-card-top">
                  <LanguageSwatch code={enrollment.language_code} />
                  <span
                    className="language-card-greeting"
                    lang={identity.locale}
                  >
                    {identity.greeting}
                  </span>
                  {active ? (
                    <span className="language-active-label">Idioma ativo</span>
                  ) : null}
                </div>
                <h2>{enrollment.language_name}</h2>
                <dl className="language-settings">
                  <div>
                    <dt>Nível autodeclarado</dt>
                    <dd>{enrollment.initial_level}</dd>
                  </div>
                  <div>
                    <dt>Objetivo de aprendizagem</dt>
                    <dd>{enrollment.goal}</dd>
                  </div>
                </dl>
                <div className="actions">
                  {active ? null : (
                    <button
                      className="button button-primary"
                      type="button"
                      onClick={() => onSelect(enrollment.language_code)}
                      aria-label={`Selecionar ${enrollment.language_name}`}
                    >
                      Selecionar
                    </button>
                  )}
                  <button
                    className="button button-secondary"
                    type="button"
                    onClick={() => setEditor({ mode: "edit", enrollment })}
                  >
                    <Pencil size={16} aria-hidden="true" />
                    Editar objetivo e nível
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {current ? (
        <div className="language-learning-grid">
          <Curriculum
            key={current.language_code}
            api={api}
            enrollment={current}
            onOpenLibrary={onOpenLibrary}
          />
          <Competencies api={api} />
        </div>
      ) : null}

      {onOpenLibrary && onAskTutor && (
        <section className="panel stack" aria-label="Apoio gramatical">
          <h2>Apoio gramatical</h2>
          <div className="actions">
            <button
              className="button button-secondary"
              type="button"
              onClick={() => onOpenLibrary()}
            >
              Biblioteca gramatical
            </button>
            <button
              className="button button-primary"
              type="button"
              onClick={onAskTutor}
            >
              Tutor contextual
            </button>
            {onLearningProfile && (
              <button
                className="button button-secondary"
                type="button"
                onClick={onLearningProfile}
              >
                Ver trilha e evidências
              </button>
            )}
          </div>
        </section>
      )}

      <section
        className="panel language-catalog"
        aria-label="Catálogo de idiomas"
      >
        <div className="language-section-heading">
          <Globe2 size={21} aria-hidden="true" />
          <div>
            <h2>Catálogo de idiomas</h2>
            {available.length === 0 ? (
              <p className="muted">
                {catalog.length > 0
                  ? "Você já estuda os idiomas disponíveis."
                  : "Nenhum idioma está disponível no momento."}
              </p>
            ) : null}
          </div>
        </div>
        {available.length > 0 ? (
          <ul>
            {available.map((language) => (
              <li key={language.code}>
                <LanguageSwatch code={language.code} />
                <span>{language.name}</span>
                <button
                  className="button button-secondary"
                  type="button"
                  onClick={() =>
                    setEditor({ mode: "create", preferredCode: language.code })
                  }
                  aria-label={`Começar a estudar ${language.name}`}
                >
                  Começar
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      {editor ? (
        <EnrollmentEditor
          key={
            editor.mode === "edit"
              ? editor.enrollment.language_code
              : (editor.preferredCode ?? "create")
          }
          api={api}
          available={available}
          enrollment={editor.mode === "edit" ? editor.enrollment : undefined}
          preferredCode={
            editor.mode === "create" ? editor.preferredCode : undefined
          }
          onSave={saveEnrollment}
          onClose={() => setEditor(null)}
        />
      ) : null}
    </div>
  );
}

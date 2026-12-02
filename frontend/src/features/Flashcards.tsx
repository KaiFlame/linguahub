import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Layers,
  Pencil,
  Play,
  Plus,
  Trash2,
} from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import type { FormEvent, KeyboardEvent } from "react";
import { Dialog, EmptyState, ErrorNotice } from "../components/ui";
import { useResource } from "../hooks/useResource";
import { ApiError, collect, query } from "../services/api";
import type { Api } from "../services/api";
import type {
  CardIntent,
  CardSource,
  Deck,
  Flashcard,
  LearningError,
  Note,
  Rating,
  Review,
} from "../types/api";
import "./flashcards.css";

const pageSize = 12;
const reviewBatch = 24;
const dateFormat = new Intl.DateTimeFormat("pt-BR", { dateStyle: "medium" });
const dateTimeFormat = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "medium",
  timeStyle: "short",
});

const tabs = [
  { id: "collection", label: "Baralhos e cartões" },
  { id: "queue", label: "Para revisar" },
  { id: "history", label: "Histórico" },
] as const;
type Tab = (typeof tabs)[number]["id"];

const ratings = [
  { value: "again", label: "Repetir" },
  { value: "hard", label: "Difícil" },
  { value: "good", label: "Bom" },
  { value: "easy", label: "Fácil" },
] satisfies { value: Rating; label: string }[];

const originLabels = {
  manual: "Criação manual",
  note: "Do caderno",
  error: "De uma dificuldade",
};

type CardSeed = Pick<CardIntent, "source" | "draft">;

type Editor =
  | { kind: "deck"; deck?: Deck; thenCard?: CardSeed }
  | ({ kind: "card"; card?: Flashcard; deck?: Deck } & CardSeed)
  | { kind: "detail"; cardId: string }
  | { kind: "deleteDeck"; deck: Deck }
  | { kind: "deleteCard"; card: Flashcard };

function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);

  async function run(work: (signal: AbortSignal) => Promise<void>) {
    if (controller.current) return;
    const request = new AbortController();
    controller.current = request;
    setBusy(true);
    setError(null);
    try {
      await work(request.signal);
    } catch (problem) {
      if (!request.signal.aborted) setError(problem);
    } finally {
      controller.current = null;
      if (!request.signal.aborted) setBusy(false);
    }
  }

  return { busy, error, run, canClose: () => !controller.current };
}

function useCreationKey() {
  const previous = useRef<{ payload: string; key: string } | null>(null);
  return (body: object) => {
    const payload = JSON.stringify(body);
    if (!previous.current || previous.current.payload !== payload) {
      previous.current = { payload, key: crypto.randomUUID() };
    }
    return previous.current.key;
  };
}

function PageNav({
  page,
  count,
  onPage,
}: {
  page: number;
  count: number;
  onPage: (page: number) => void;
}) {
  const next = count > pageSize && (page + 1) * pageSize <= 10_000;
  if (page === 0 && !next) return null;
  return (
    <nav aria-label="Paginação" className="flashcards-pagination">
      <button
        type="button"
        className="button button-secondary"
        disabled={page === 0}
        onClick={() => onPage(page - 1)}
      >
        <ChevronLeft size={16} aria-hidden="true" /> Anterior
      </button>
      <span className="muted">Página {page + 1}</span>
      <button
        type="button"
        className="button button-secondary"
        disabled={!next}
        onClick={() => onPage(page + 1)}
      >
        Próxima <ChevronRight size={16} aria-hidden="true" />
      </button>
    </nav>
  );
}

function DeckEditor({
  api,
  languageCode,
  deck,
  firstForCard,
  onClose,
  onSaved,
}: {
  api: Api;
  languageCode: string;
  deck?: Deck;
  firstForCard: boolean;
  onClose: () => void;
  onSaved: (deck: Deck) => void;
}) {
  const [name, setName] = useState(deck?.name ?? "");
  const action = useAction();
  const keyFor = useCreationKey();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void action.run(async (signal) => {
      if (!name.trim()) {
        throw new ApiError(
          422,
          "validation_error",
          "Informe o nome do baralho.",
        );
      }
      const body = deck
        ? { name: name.trim() }
        : { name: name.trim(), language_code: languageCode };
      const saved = await api<Deck>(deck ? "/decks/" + deck.id : "/decks", {
        method: deck ? "PUT" : "POST",
        body,
        key: deck ? undefined : keyFor(body),
        signal,
      });
      if (!signal.aborted) onSaved(saved);
    });
  }

  return (
    <Dialog
      title={deck ? "Renomear baralho" : "Novo baralho"}
      onClose={() => {
        if (action.canClose()) onClose();
      }}
    >
      <form className="stack" onSubmit={submit}>
        {firstForCard && (
          <p className="muted">Crie um baralho para guardar seu cartão.</p>
        )}
        <label className="field">
          Nome do baralho
          <input
            autoFocus
            required
            disabled={action.busy}
            maxLength={120}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        {action.error != null && <ErrorNotice error={action.error} />}
        <div className="actions">
          <button
            type="button"
            className="button button-secondary"
            disabled={action.busy}
            onClick={onClose}
          >
            Cancelar
          </button>
          <button
            type="submit"
            className="button button-primary"
            disabled={action.busy}
          >
            {action.busy ? "Salvando…" : deck ? "Salvar nome" : "Criar baralho"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

type SourceOption = CardSource & { label: string };

function SourcePicker({
  api,
  languageCode,
  origin,
  value,
  disabled,
  onChange,
}: {
  api: Api;
  languageCode: string;
  origin: CardSource["origin"];
  value: string;
  disabled: boolean;
  onChange: (source?: CardSource) => void;
}) {
  const [page, setPage] = useState(0);
  const tail = query({
    language_code: languageCode,
    limit: pageSize + 1,
    offset: page * pageSize,
  });
  const result = useResource(
    async (signal) => {
      if (origin === "note") {
        const notes = await api<Note[]>("/notes" + tail, { signal });
        return notes.map((note): SourceOption => ({
          origin,
          id: note.id,
          front: note.title,
          context: note.body.slice(0, 2_000),
          label: note.title,
        }));
      }
      const errors = await api<LearningError[]>("/errors" + tail, { signal });
      return errors.map((error): SourceOption => ({
        origin,
        id: error.id,
        front: error.incorrect_answer,
        back: error.correction,
        context: error.context,
        label: error.incorrect_answer + " → " + error.correction,
      }));
    },
    [api, origin, tail],
  );
  const options = result.data?.slice(0, pageSize) ?? [];
  const selectedOnAnotherPage = Boolean(
    value && !options.some((option) => option.id === value),
  );

  return (
    <>
      <label className="field">
        {origin === "note" ? "Anotação vinculada" : "Dificuldade vinculada"}
        <select
          required
          value={value}
          disabled={disabled || result.loading || Boolean(result.error)}
          onChange={(event) =>
            onChange(options.find((option) => option.id === event.target.value))
          }
        >
          <option value="">
            {result.loading ? "Carregando…" : "Selecione um registro"}
          </option>
          {selectedOnAnotherPage && (
            <option value={value}>Registro selecionado</option>
          )}
          {options.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
      {result.error != null && (
        <ErrorNotice error={result.error} onRetry={result.reload} />
      )}
      {!result.loading && !result.error && options.length === 0 && (
        <p className="muted">Nenhum registro deste tipo no idioma ativo.</p>
      )}
      <PageNav page={page} count={result.data?.length ?? 0} onPage={setPage} />
    </>
  );
}

function CardEditor({
  api,
  languageCode,
  decks,
  preferredDeck,
  card,
  source: initialSource,
  draft,
  onClose,
  onSaved,
}: {
  api: Api;
  languageCode: string;
  decks: Deck[];
  preferredDeck?: string;
  card?: Flashcard;
  source?: CardSource;
  draft?: CardIntent["draft"];
  onClose: () => void;
  onSaved: () => void;
}) {
  const deckLabelId = useId();
  const [deckId, setDeckId] = useState(
    card?.deck_id ?? preferredDeck ?? decks[0]?.id ?? "",
  );
  const [front, setFront] = useState(
    card?.front ?? initialSource?.front ?? draft?.front ?? "",
  );
  const [back, setBack] = useState(
    card?.back ?? initialSource?.back ?? draft?.back ?? "",
  );
  const [context, setContext] = useState(
    card?.context ??
      initialSource?.context?.slice(0, 2_000) ??
      draft?.context ??
      "",
  );
  const [source, setSource] = useState(initialSource);
  const [origin, setOrigin] = useState<Flashcard["origin"]>(
    initialSource?.origin ?? "manual",
  );
  const action = useAction();
  const keyFor = useCreationKey();
  const deriveFromError = !card && origin === "error" && Boolean(source);

  function chooseSource(next?: CardSource) {
    setSource(next);
    if (!next) return;
    if (!front.trim()) setFront(next.front ?? "");
    if (!back.trim()) setBack(next.back ?? "");
    if (!context.trim()) setContext(next.context?.slice(0, 2_000) ?? "");
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void action.run(async (signal) => {
      if (!deckId || (!card && origin !== "manual" && !source)) {
        throw new ApiError(
          422,
          "validation_error",
          "Selecione o baralho e o registro de origem.",
        );
      }
      const frontText = front.trim();
      const backText = back.trim();
      if (!deriveFromError && (!frontText || !backText)) {
        throw new ApiError(422, "validation_error", "Preencha frente e verso.");
      }
      const body = {
        deck_id: deckId,
        front: frontText || null,
        back: backText || null,
        context: context.trim() || null,
        ...(!card && source?.origin === "note" ? { note_id: source.id } : {}),
        ...(!card && source?.origin === "error" ? { error_id: source.id } : {}),
      };
      await api<Flashcard>(card ? "/flashcards/" + card.id : "/flashcards", {
        method: card ? "PUT" : "POST",
        body,
        key: card ? undefined : keyFor(body),
        signal,
      });
      if (!signal.aborted) onSaved();
    });
  }

  return (
    <Dialog
      title={card ? "Editar cartão" : "Criar cartão"}
      onClose={() => {
        if (action.canClose()) onClose();
      }}
    >
      <form className="stack" onSubmit={submit}>
        <label className="field">
          <span id={deckLabelId}>Baralho</span>
          <select
            aria-labelledby={deckLabelId}
            autoFocus
            required
            disabled={action.busy}
            value={deckId}
            onChange={(event) => setDeckId(event.target.value)}
          >
            <option value="">Selecione um baralho</option>
            {decks.map((deck) => (
              <option key={deck.id} value={deck.id}>
                {deck.name}
              </option>
            ))}
          </select>
        </label>
        {card ? (
          <p className="muted">{originLabels[card.origin]}</p>
        ) : (
          <label className="field">
            Origem
            <select
              disabled={action.busy}
              value={origin}
              onChange={(event) => {
                setOrigin(event.target.value as Flashcard["origin"]);
                setSource(undefined);
              }}
            >
              <option value="manual">Criação manual</option>
              <option value="note">Anotação do caderno</option>
              <option value="error">Dificuldade registrada</option>
            </select>
          </label>
        )}
        {!card &&
          origin !== "manual" &&
          (initialSource && initialSource.id === source?.id ? (
            <p className="flashcards-source">
              <Check size={16} aria-hidden="true" />
              {origin === "note"
                ? "Anotação vinculada ao cartão."
                : "Dificuldade vinculada ao cartão."}
            </p>
          ) : (
            <SourcePicker
              key={origin}
              api={api}
              languageCode={languageCode}
              origin={origin}
              value={source?.id ?? ""}
              disabled={action.busy}
              onChange={chooseSource}
            />
          ))}
        <div className="flashcards-form-pair">
          <label className="field">
            Frente
            <textarea
              rows={3}
              disabled={action.busy}
              required={!deriveFromError}
              maxLength={1000}
              value={front}
              onChange={(event) => setFront(event.target.value)}
            />
          </label>
          <label className="field">
            Verso
            <textarea
              rows={3}
              disabled={action.busy}
              required={!deriveFromError}
              maxLength={1000}
              value={back}
              onChange={(event) => setBack(event.target.value)}
            />
          </label>
        </div>
        {deriveFromError && (
          <p className="muted">
            Campos vazios recebem a resposta original e a correção da
            dificuldade.
          </p>
        )}
        <label className="field">
          Contexto (opcional)
          <textarea
            rows={2}
            disabled={action.busy}
            maxLength={2000}
            value={context}
            onChange={(event) => setContext(event.target.value)}
          />
        </label>
        {action.error != null && <ErrorNotice error={action.error} />}
        <div className="actions">
          <button
            type="button"
            className="button button-secondary"
            disabled={action.busy}
            onClick={onClose}
          >
            Cancelar
          </button>
          <button
            type="submit"
            className="button button-primary"
            disabled={action.busy}
          >
            {action.busy
              ? "Salvando…"
              : card
                ? "Salvar cartão"
                : "Criar cartão"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function DeletionDialog({
  api,
  target,
  onClose,
  onDeleted,
}: {
  api: Api;
  target: Extract<Editor, { kind: "deleteDeck" | "deleteCard" }>;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const action = useAction();
  const isDeck = target.kind === "deleteDeck";
  const label = isDeck ? "baralho" : "cartão";
  const name = isDeck ? target.deck.name : target.card.front;
  const path = isDeck
    ? "/decks/" + target.deck.id
    : "/flashcards/" + target.card.id;
  const conflict =
    action.error instanceof ApiError && action.error.status === 409;

  return (
    <Dialog
      title={"Excluir " + label}
      onClose={() => {
        if (action.canClose()) onClose();
      }}
    >
      <div className="stack">
        <p className="flashcards-wrap">
          Deseja excluir <strong>{name}</strong>?
        </p>
        <p className="muted">
          {isDeck
            ? "Apenas baralhos vazios podem ser excluídos."
            : "Apenas cartões sem histórico de revisão podem ser excluídos."}
        </p>
        {conflict && (
          <p>
            {isDeck
              ? "O baralho ainda contém cartões. Mova os cartões para outro baralho."
              : "Este cartão está vinculado a revisões. O histórico foi preservado."}
          </p>
        )}
        {action.error != null && <ErrorNotice error={action.error} />}
        <div className="actions">
          <button
            type="button"
            className="button button-secondary"
            autoFocus
            disabled={action.busy}
            onClick={onClose}
          >
            Cancelar
          </button>
          <button
            type="button"
            className="button button-danger"
            disabled={action.busy}
            onClick={() =>
              void action.run(async (signal) => {
                await api<void>(path, { method: "DELETE", signal });
                if (!signal.aborted) onDeleted();
              })
            }
          >
            {action.busy ? "Excluindo…" : "Confirmar exclusão"}
          </button>
        </div>
      </div>
    </Dialog>
  );
}

function CardDetail({
  api,
  cardId,
  onClose,
  onEdit,
}: {
  api: Api;
  cardId: string;
  onClose: () => void;
  onEdit: (card: Flashcard) => void;
}) {
  const result = useResource(
    (signal) => api<Flashcard>("/flashcards/" + cardId, { signal }),
    [api, cardId],
  );
  const card = result.data;
  return (
    <Dialog title="Detalhes do cartão" onClose={onClose}>
      {result.loading && <p role="status">Carregando cartão…</p>}
      {result.error != null && (
        <ErrorNotice error={result.error} onRetry={result.reload} />
      )}
      {card && (
        <div className="stack">
          <dl className="flashcards-card-detail">
            <div>
              <dt>Frente</dt>
              <dd>{card.front}</dd>
            </div>
            <div>
              <dt>Verso</dt>
              <dd>{card.back}</dd>
            </div>
            {card.context && (
              <div>
                <dt>Contexto</dt>
                <dd>{card.context}</dd>
              </div>
            )}
            <div>
              <dt>Origem</dt>
              <dd>{originLabels[card.origin]}</dd>
            </div>
            <div>
              <dt>Próxima revisão</dt>
              <dd>
                <time dateTime={card.next_review_at}>
                  {dateTimeFormat.format(new Date(card.next_review_at))}
                </time>
              </dd>
            </div>
          </dl>
          <div className="actions">
            <button
              className="button button-secondary"
              onClick={() => onEdit(card)}
            >
              <Pencil size={16} aria-hidden="true" />
              Editar cartão
            </button>
          </div>
        </div>
      )}
    </Dialog>
  );
}

function ReviewSession({
  api,
  cards,
  onClose,
}: {
  api: Api;
  cards: Flashcard[];
  onClose: () => void;
}) {
  const action = useAction();
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [lastReview, setLastReview] = useState<Review>();
  const heading = useRef<HTMLHeadingElement>(null);
  const responseHeading = useRef<HTMLHeadingElement>(null);
  const pendingReview = useRef<{ event_id: string; rating: Rating } | null>(
    null,
  );
  const card = cards[index];

  useEffect(() => {
    heading.current?.focus();
  }, [index]);
  useEffect(() => {
    if (revealed) responseHeading.current?.focus();
  }, [revealed]);

  function rate(rating: Rating) {
    if (!card || !revealed) return;
    void action.run(async (signal) => {
      pendingReview.current ??= { event_id: crypto.randomUUID(), rating };
      const reviewed = await api<Review>(
        "/flashcards/" + card.id + "/reviews",
        {
          method: "POST",
          body: pendingReview.current,
          signal,
        },
      );
      if (signal.aborted) return;
      pendingReview.current = null;
      setLastReview(reviewed);
      setRevealed(false);
      setIndex((current) => current + 1);
    });
  }

  function handleKeys(event: KeyboardEvent<HTMLElement>) {
    if (
      event.repeat ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      !revealed ||
      action.busy ||
      action.error ||
      event.target instanceof HTMLButtonElement
    )
      return;
    const rating = ratings[Number(event.key) - 1];
    if (rating) {
      event.preventDefault();
      rate(rating.value);
    }
  }

  if (!card)
    return (
      <section className="flashcards-review-complete panel" data-tone="review">
        <span className="flashcards-round-icon">
          <Check size={25} aria-hidden="true" />
        </span>
        <h1 ref={heading} tabIndex={-1}>
          Revisão concluída
        </h1>
        <p>
          {index === 1 ? "1 cartão revisado" : index + " cartões revisados"}{" "}
          nesta sessão.
        </p>
        {lastReview && (
          <p className="muted">
            Último cartão agendado para{" "}
            {dateTimeFormat.format(new Date(lastReview.next_review_at))}.
          </p>
        )}
        <button
          type="button"
          className="button button-primary"
          onClick={onClose}
        >
          Voltar aos flashcards
        </button>
      </section>
    );

  const retry = pendingReview.current;
  return (
    <section
      className="flashcards-review"
      data-tone="review"
      aria-label="Sessão de revisão"
      onKeyDown={handleKeys}
    >
      <header className="flashcards-review-header">
        <button
          type="button"
          className="button button-secondary"
          disabled={action.busy}
          onClick={onClose}
        >
          <ArrowLeft size={17} aria-hidden="true" /> Encerrar sessão
        </button>
        <div>
          <span>
            Cartão {index + 1} de {cards.length}
          </span>
          <progress
            value={index}
            max={cards.length}
            aria-label="Cartões revisados na sessão"
          />
        </div>
      </header>
      <article className="flashcards-study-card">
        <p className="flashcards-card-side">Frente</p>
        <h1 className="flashcards-wrap" ref={heading} tabIndex={-1}>
          {card.front}
        </h1>
        {revealed && (
          <>
            <div className="flashcards-revealed-answer">
              <h2 ref={responseHeading} tabIndex={-1}>
                Verso
              </h2>
              <p className="flashcards-wrap">{card.back}</p>
              {card.context && (
                <p className="flashcards-context flashcards-wrap">
                  {card.context}
                </p>
              )}
            </div>
          </>
        )}
      </article>
      <div className="flashcards-review-controls">
        {!revealed ? (
          <button
            type="button"
            className="button button-primary"
            onClick={() => setRevealed(true)}
          >
            Revelar resposta <ArrowRight size={17} aria-hidden="true" />
          </button>
        ) : (
          <div
            className="flashcards-ratings"
            aria-label="Avaliação do cartão"
            role="group"
          >
            {ratings.map((item, position) => (
              <button
                key={item.value}
                type="button"
                className="button button-secondary"
                disabled={action.busy || Boolean(action.error)}
                aria-keyshortcuts={String(position + 1)}
                onClick={() => rate(item.value)}
              >
                <kbd aria-hidden="true">{position + 1}</kbd> {item.label}
              </button>
            ))}
          </div>
        )}
      </div>
      {action.busy && (
        <p className="flashcards-review-feedback" role="status">
          Registrando avaliação…
        </p>
      )}
      {action.error != null && (
        <ErrorNotice
          error={action.error}
          onRetry={retry ? () => rate(retry.rating) : undefined}
        />
      )}
      {lastReview && (
        <p className="flashcards-review-feedback" aria-live="polite">
          Última avaliação registrada. Próxima revisão desse cartão em{" "}
          {dateTimeFormat.format(new Date(lastReview.next_review_at))}.
        </p>
      )}
    </section>
  );
}

export default function Flashcards({
  api,
  languageCode,
  initialIntent,
}: {
  api: Api;
  languageCode: string;
  initialIntent?: CardIntent;
}) {
  const tabId = useId();
  const [tab, setTab] = useState<Tab>(
    initialIntent?.mode === "review" ? "queue" : "collection",
  );
  const [deckId, setDeckId] = useState("");
  const [cardPage, setCardPage] = useState(0);
  const [historyPage, setHistoryPage] = useState(0);
  const [editor, setEditor] = useState<Editor>();
  const [notice, setNotice] = useState("");
  const [session, setSession] = useState<Flashcard[]>();
  const [reviewTopic, setReviewTopic] = useState(initialIntent?.reviewTopicId);
  const sourceLanguage = initialIntent?.source?.languageCode;
  const intent = useRef(
    !sourceLanguage || sourceLanguage === languageCode
      ? initialIntent
      : undefined,
  );
  const decks = useResource(
    (signal) =>
      collect<Deck>(api, "/decks", { language_code: languageCode }, signal),
    [api, languageCode],
  );
  const search = query({
    language_code: languageCode,
    limit: pageSize + 1,
    offset: cardPage * pageSize,
    deck_id: deckId || undefined,
  });
  const historySearch = query({
    language_code: languageCode,
    limit: pageSize + 1,
    offset: historyPage * pageSize,
  });
  const cards = useResource(
    (signal) =>
      tab === "collection"
        ? api<Flashcard[]>("/flashcards" + search, { signal })
        : Promise.resolve([]),
    [api, search, tab],
  );
  const queue = useResource(
    (signal) =>
      api<Flashcard[]>(
        "/review-queue" +
          query({
            language_code: languageCode,
            topic_id: reviewTopic,
            limit: reviewBatch + 1,
          }),
        { signal },
      ),
    [api, languageCode, reviewTopic],
  );
  const history = useResource(
    (signal) =>
      tab === "history"
        ? api<Review[]>("/reviews" + historySearch, { signal })
        : Promise.resolve([]),
    [api, historySearch, tab],
  );

  useEffect(() => {
    const pending = intent.current;
    if (pending?.mode === "create" && !decks.loading && decks.data) {
      intent.current = undefined;
      setEditor(
        decks.data.length
          ? { kind: "card", source: pending.source, draft: pending.draft }
          : {
              kind: "deck",
              thenCard: { source: pending.source, draft: pending.draft },
            },
      );
    }
    if (pending?.mode === "review" && !queue.loading && queue.data) {
      intent.current = undefined;
      if (queue.data.length) setSession(queue.data.slice(0, reviewBatch));
    }
  }, [decks.data, decks.loading, queue.data, queue.loading]);

  const currentDeck = decks.data?.find((deck) => deck.id === deckId);
  const available = queue.data?.slice(0, reviewBatch) ?? [];
  const directAction = (currentTab: Tab) => {
    setTab(currentTab);
    setNotice("");
  };

  function flipTab(event: KeyboardEvent<HTMLButtonElement>, position: number) {
    const last = tabs.length - 1;
    const positions: Record<string, number> = {
      ArrowRight: (position + 1) % tabs.length,
      ArrowLeft: (position + last) % tabs.length,
      Home: 0,
      End: last,
    };
    const next = tabs[positions[event.key] ?? -1];
    if (!next) return;
    event.preventDefault();
    directAction(next.id);
    document.getElementById(tabId + "-" + next.id)?.focus();
  }

  function openCard() {
    if (!decks.data) return;
    setEditor(
      decks.data.length ? { kind: "card" } : { kind: "deck", thenCard: {} },
    );
  }

  function closeEditor() {
    setEditor(undefined);
  }
  function refreshLearning() {
    cards.reload();
    queue.reload();
    history.reload();
  }

  if (session)
    return (
      <ReviewSession
        api={api}
        cards={session}
        onClose={() => {
          setSession(undefined);
          queue.reload();
          cards.reload();
          history.reload();
        }}
      />
    );

  return (
    <div className="flashcards-page stack" data-tone="cards">
      <header className="flashcards-page-title">
        <div>
          <h1>Flashcards</h1>
          <p className="muted">Organize seus cartões e revise no seu ritmo.</p>
        </div>
        <div className="actions">
          <button
            type="button"
            className="button button-secondary"
            onClick={() => setEditor({ kind: "deck" })}
          >
            <Layers size={17} aria-hidden="true" /> Novo baralho
          </button>
          <button
            type="button"
            className="button button-primary"
            onClick={openCard}
            disabled={!decks.data}
          >
            <Plus size={18} aria-hidden="true" /> Criar cartão
          </button>
        </div>
      </header>
      <div
        className="tabs flashcards-tabs"
        role="tablist"
        aria-label="Área de flashcards"
      >
        {tabs.map((item, index) => (
          <button
            type="button"
            key={item.id}
            id={tabId + "-" + item.id}
            className="tab"
            data-tone={item.id === "queue" ? "review" : undefined}
            role="tab"
            aria-selected={tab === item.id}
            aria-controls={tabId + "-panel"}
            tabIndex={tab === item.id ? 0 : -1}
            onClick={() => directAction(item.id)}
            onKeyDown={(event) => flipTab(event, index)}
          >
            {item.label}
          </button>
        ))}
      </div>
      {notice && (
        <p className="notice notice-success flashcards-notice" role="status">
          <Check size={17} aria-hidden="true" />
          {notice}
        </p>
      )}
      <div
        id={tabId + "-panel"}
        role="tabpanel"
        aria-labelledby={tabId + "-" + tab}
        className="stack"
      >
        {tab === "collection" && (
          <div className="flashcards-layout">
            <section className="panel flashcards-decks">
              <h2>
                <Layers size={19} aria-hidden="true" /> Baralhos
              </h2>
              {decks.loading && (
                <p role="status" className="muted">
                  Carregando baralhos…
                </p>
              )}
              {decks.error != null && (
                <ErrorNotice error={decks.error} onRetry={decks.reload} />
              )}
              {decks.data && decks.data.length === 0 && (
                <p className="muted">
                  Crie um baralho para organizar seus cartões.
                </p>
              )}
              {decks.data && decks.data.length > 0 && (
                <div className="flashcards-deck-list">
                  <button
                    type="button"
                    className="flashcards-deck-choice"
                    aria-pressed={!deckId}
                    onClick={() => {
                      setDeckId("");
                      setCardPage(0);
                    }}
                  >
                    <Layers size={17} aria-hidden="true" /> Todos os cartões
                  </button>
                  {decks.data.map((deck) => (
                    <button
                      type="button"
                      key={deck.id}
                      className="flashcards-deck-choice flashcards-wrap"
                      aria-pressed={deckId === deck.id}
                      onClick={() => {
                        setDeckId(deck.id);
                        setCardPage(0);
                      }}
                    >
                      <BookOpen size={17} aria-hidden="true" /> {deck.name}
                    </button>
                  ))}
                </div>
              )}
            </section>
            <section className="panel flashcards-collection">
              <header className="flashcards-collection-header">
                <h2 className="flashcards-wrap">
                  {currentDeck?.name ?? "Meus cartões"}
                </h2>
                {currentDeck && (
                  <div className="actions">
                    <button
                      type="button"
                      className="button button-secondary"
                      onClick={() =>
                        setEditor({ kind: "deck", deck: currentDeck })
                      }
                    >
                      <Pencil size={16} aria-hidden="true" /> Renomear baralho
                    </button>
                    <button
                      type="button"
                      className="button button-secondary"
                      onClick={() =>
                        setEditor({ kind: "deleteDeck", deck: currentDeck })
                      }
                    >
                      <Trash2 size={16} aria-hidden="true" /> Excluir baralho
                    </button>
                  </div>
                )}
              </header>
              {cards.loading && (
                <p role="status" className="muted">
                  Carregando cartões…
                </p>
              )}
              {cards.error != null && (
                <ErrorNotice error={cards.error} onRetry={cards.reload} />
              )}
              {cards.data &&
                !cards.loading &&
                !cards.error &&
                (cards.data.length === 0 ? (
                  <EmptyState
                    title={
                      cardPage
                        ? "Nenhum cartão nesta página"
                        : "Nenhum cartão neste espaço"
                    }
                    detail={
                      cardPage
                        ? "Volte à página anterior para ver outros cartões."
                        : "Transforme uma frase, uma anotação ou uma dificuldade em um cartão para revisar."
                    }
                    action={
                      cardPage ? (
                        <button
                          type="button"
                          className="button button-secondary"
                          onClick={() => setCardPage(cardPage - 1)}
                        >
                          Página anterior
                        </button>
                      ) : undefined
                    }
                  />
                ) : (
                  <>
                    <ul className="flashcards-card-grid">
                      {cards.data.slice(0, pageSize).map((card) => (
                        <li
                          key={card.id}
                          className="flashcards-collection-card"
                        >
                          <span className="flashcards-origin">
                            {originLabels[card.origin]}
                          </span>
                          <h3 className="flashcards-wrap">{card.front}</h3>
                          <p className="flashcards-wrap flashcards-preview">
                            {card.back}
                          </p>
                          <div className="flashcards-card-actions">
                            <button
                              type="button"
                              className="button button-secondary"
                              onClick={() =>
                                setEditor({ kind: "detail", cardId: card.id })
                              }
                            >
                              Ver cartão
                            </button>
                            <button
                              type="button"
                              className="button button-secondary"
                              aria-label={"Editar cartão " + card.front}
                              title="Editar cartão"
                              onClick={() => setEditor({ kind: "card", card })}
                            >
                              <Pencil size={16} aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              className="button button-secondary"
                              aria-label={"Excluir cartão " + card.front}
                              title="Excluir cartão"
                              onClick={() =>
                                setEditor({ kind: "deleteCard", card })
                              }
                            >
                              <Trash2 size={16} aria-hidden="true" />
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                    <PageNav
                      page={cardPage}
                      count={cards.data.length}
                      onPage={setCardPage}
                    />
                  </>
                ))}
            </section>
          </div>
        )}
        {tab === "queue" && (
          <section className="panel flashcards-queue" data-tone="review">
            <header className="flashcards-collection-header">
              <div>
                <h2>Cartões disponíveis</h2>
                <p className="muted">
                  A próxima revisão é agendada após cada avaliação.
                </p>
              </div>
              {available.length > 0 && !queue.loading && !queue.error && (
                <button
                  type="button"
                  className="button button-primary"
                  onClick={() => setSession(available)}
                >
                  <Play size={17} aria-hidden="true" /> Iniciar revisão
                </button>
              )}
            </header>
            {reviewTopic && (
              <button
                className="button button-secondary"
                type="button"
                onClick={() => setReviewTopic(undefined)}
              >
                Ver fila completa
              </button>
            )}
            {queue.loading && (
              <p role="status" className="muted">
                Carregando fila de revisão…
              </p>
            )}
            {queue.error != null && (
              <ErrorNotice error={queue.error} onRetry={queue.reload} />
            )}
            {queue.data &&
              !queue.loading &&
              !queue.error &&
              (available.length === 0 ? (
                <EmptyState
                  title="Nenhum cartão disponível agora"
                  detail="Novos cartões entram na fila. Cartões revisados voltam na data agendada."
                  action={
                    <button
                      type="button"
                      className="button button-secondary"
                      onClick={() => directAction("collection")}
                    >
                      Ver meus cartões
                    </button>
                  }
                />
              ) : (
                <ul className="flashcards-simple-list">
                  {available.map((card) => (
                    <li key={card.id}>
                      <BookOpen size={17} aria-hidden="true" />
                      <strong className="flashcards-wrap">{card.front}</strong>
                      <span className="muted">{originLabels[card.origin]}</span>
                    </li>
                  ))}
                </ul>
              ))}
            {queue.data && queue.data.length > reviewBatch && (
              <p className="muted">
                Cada sessão reúne até {reviewBatch} cartões.
              </p>
            )}
          </section>
        )}
        {tab === "history" && (
          <section className="panel flashcards-history">
            <header>
              <h2>Histórico de revisões</h2>
              <p className="muted">Últimos 30 dias</p>
            </header>
            {history.loading && (
              <p role="status" className="muted">
                Carregando histórico…
              </p>
            )}
            {history.error != null && (
              <ErrorNotice error={history.error} onRetry={history.reload} />
            )}
            {history.data &&
              !history.loading &&
              !history.error &&
              (history.data.length === 0 ? (
                <EmptyState
                  title="Nenhuma revisão neste período"
                  detail="As avaliações concluídas aparecem aqui."
                />
              ) : (
                <>
                  <ul className="flashcards-simple-list">
                    {history.data.slice(0, pageSize).map((item) => (
                      <li key={item.event_id}>
                        <Clock3 size={17} aria-hidden="true" />
                        <div>
                          <strong>
                            {ratings.find(
                              (rating) => rating.value === item.rating,
                            )?.label ?? item.rating}
                          </strong>
                          <small className="muted">
                            {" "}
                            ·{" "}
                            <time dateTime={item.reviewed_at}>
                              {dateTimeFormat.format(
                                new Date(item.reviewed_at),
                              )}
                            </time>
                          </small>
                          <div className="muted">
                            Próxima revisão em{" "}
                            {dateFormat.format(new Date(item.next_review_at))}
                          </div>
                        </div>
                        <button
                          type="button"
                          className="button button-secondary"
                          onClick={() =>
                            setEditor({
                              kind: "detail",
                              cardId: item.flashcard_id,
                            })
                          }
                        >
                          Ver cartão revisado
                        </button>
                      </li>
                    ))}
                  </ul>
                  <PageNav
                    page={historyPage}
                    count={history.data.length}
                    onPage={setHistoryPage}
                  />
                </>
              ))}
          </section>
        )}
      </div>

      {editor?.kind === "deck" && (
        <DeckEditor
          api={api}
          languageCode={languageCode}
          deck={editor.deck}
          firstForCard={Boolean(editor.thenCard)}
          onClose={closeEditor}
          onSaved={(saved) => {
            decks.reload();
            setNotice(
              editor.deck ? "Nome do baralho atualizado." : "Baralho criado.",
            );
            setEditor(
              editor.thenCard
                ? { kind: "card", deck: saved, ...editor.thenCard }
                : undefined,
            );
            if (!editor.deck) {
              setTab("collection");
              setDeckId(saved.id);
              setCardPage(0);
            }
          }}
        />
      )}
      {editor?.kind === "card" && (
        <CardEditor
          api={api}
          languageCode={languageCode}
          card={editor.card}
          source={editor.source}
          draft={editor.draft}
          preferredDeck={editor.deck?.id ?? (deckId || undefined)}
          decks={
            editor.deck &&
            !decks.data?.some((deck) => deck.id === editor.deck?.id)
              ? [editor.deck, ...(decks.data ?? [])]
              : (decks.data ?? [])
          }
          onClose={closeEditor}
          onSaved={() => {
            setNotice(editor.card ? "Cartão atualizado." : "Cartão criado.");
            closeEditor();
            refreshLearning();
          }}
        />
      )}
      {editor?.kind === "detail" && (
        <CardDetail
          api={api}
          cardId={editor.cardId}
          onClose={closeEditor}
          onEdit={(card) => setEditor({ kind: "card", card })}
        />
      )}
      {(editor?.kind === "deleteDeck" || editor?.kind === "deleteCard") && (
        <DeletionDialog
          api={api}
          target={editor}
          onClose={closeEditor}
          onDeleted={() => {
            if (editor.kind === "deleteDeck") {
              setDeckId("");
              setCardPage(0);
              decks.reload();
            }
            setNotice(
              editor.kind === "deleteDeck"
                ? "Baralho excluído."
                : "Cartão excluído.",
            );
            closeEditor();
            refreshLearning();
          }}
        />
      )}
    </div>
  );
}

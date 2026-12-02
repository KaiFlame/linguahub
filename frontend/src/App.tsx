import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Brand } from "./components/Brand";
import { ErrorNotice, Loading } from "./components/ui";
import Auth from "./features/Auth";
import Companion from "./features/Companion";
import Dashboard from "./features/Dashboard";
import Flashcards from "./features/Flashcards";
import GrammarLibrary from "./features/GrammarLibrary";
import Languages from "./features/Languages";
import Notebook from "./features/Notebook";
import Progress from "./features/Progress";
import Tutor from "./features/Tutor";
import type { TutorIntent } from "./features/Tutor";
import WritingLab from "./features/WritingLab";
import AdaptivePanel from "./features/adaptive/AdaptivePanel";
import { useResource } from "./hooks/useResource";
import StudyLayout from "./layouts/StudyLayout";
import type { Page } from "./layouts/StudyLayout";
import { ApiError, collect, createApi } from "./services/api";
import type { Api } from "./services/api";
import type { AdaptiveView } from "./types/adaptive";
import type {
  CardIntent,
  CardDraft,
  CardSource,
  Enrollment,
  Language,
  Profile,
  Session,
} from "./types/api";

interface ActiveSession {
  id: string;
  data: Session;
  requests: AbortController;
}

interface Location {
  page: Page;
  visit: number;
  noteAction?: "note" | "error";
  cardIntent?: CardIntent;
  errorId?: string;
  errorTopicId?: string;
}

function StudySpace({ api, onLogout }: { api: Api; onLogout: () => void }) {
  const bootstrap = useResource(
    async (signal) => {
      const [profile, catalog, enrollments] = await Promise.all([
        api<Profile>("/me", { signal }),
        collect<Language>(api, "/languages", {}, signal),
        collect<Enrollment>(api, "/study-languages", {}, signal),
      ]);
      return { profile, catalog, enrollments };
    },
    [api],
  );
  if (bootstrap.loading || bootstrap.error || !bootstrap.data) {
    return (
      <main className="bootstrap-screen">
        <Brand />
        {bootstrap.loading ? (
          <Loading label="Abrindo seu espaço de estudos…" />
        ) : (
          <>
            <ErrorNotice error={bootstrap.error} onRetry={bootstrap.reload} />
            <button
              type="button"
              className="button button-secondary"
              onClick={onLogout}
            >
              Sair da conta
            </button>
          </>
        )}
      </main>
    );
  }
  return <StudyRoutes api={api} onLogout={onLogout} {...bootstrap.data} />;
}

function StudyRoutes({
  api,
  profile,
  catalog,
  enrollments: initialEnrollments,
  onLogout,
}: {
  api: Api;
  profile: Profile;
  catalog: Language[];
  enrollments: Enrollment[];
  onLogout: () => void;
}) {
  const [enrollments, setEnrollments] = useState(initialEnrollments);
  const [languageCode, setLanguageCode] = useState(
    initialEnrollments[0]?.language_code ?? "",
  );
  const [location, setLocation] = useState<Location>({
    page: "overview",
    visit: 0,
  });
  const mainPage = useRef(location.page);
  const [overlay, setOverlay] = useState<
    | { kind: "library"; topic?: string }
    | { kind: "tutor"; intent: TutorIntent }
    | { kind: "adaptive"; view: AdaptiveView; topic?: string }
    | { kind: "companion" }
    | { kind: "writing" }
  >();
  const [tutorNoteRevision, setTutorNoteRevision] = useState(0);
  const [adaptiveRevision, setAdaptiveRevision] = useState(0);
  const active =
    enrollments.find((item) => item.language_code === languageCode) ??
    enrollments[0];

  function navigate(
    page: Page,
    action: Omit<Partial<Location>, "page" | "visit"> = {},
  ) {
    if (
      mainPage.current === page &&
      !action.noteAction &&
      !action.cardIntent &&
      !action.errorId
    )
      return;
    mainPage.current = page;
    setOverlay(undefined);
    setLocation((previous) => ({ page, visit: previous.visit + 1, ...action }));
    window.scrollTo({ top: 0 });
    requestAnimationFrame(() =>
      document.getElementById("conteudo")?.focus({ preventScroll: true }),
    );
  }

  function selectLanguage(code: string) {
    if (code === languageCode) return;
    setOverlay(undefined);
    setLanguageCode(code);
    setLocation((previous) => ({
      page: previous.page,
      visit: previous.visit + 1,
    }));
  }

  function updateEnrollment(updated: Enrollment) {
    setEnrollments((previous) =>
      previous.some((item) => item.language_code === updated.language_code)
        ? previous.map((item) =>
            item.language_code === updated.language_code ? updated : item,
          )
        : [...previous, updated],
    );
    setLanguageCode((previous) => previous || updated.language_code);
  }

  function createCard(source?: CardSource) {
    if (source?.languageCode) setLanguageCode(source.languageCode);
    navigate("flashcards", { cardIntent: { mode: "create", source } });
  }

  function openCardDraft(language: string, draft: CardDraft) {
    setLanguageCode(language);
    navigate("flashcards", { cardIntent: { mode: "create", draft } });
  }

  function openSavedDifficulty(
    language: string,
    errorId: string,
    errorTopicId?: string,
  ) {
    setLanguageCode(language);
    navigate("notebook", { errorId, errorTopicId });
  }

  function noteSaved() {
    setTutorNoteRevision((revision) => revision + 1);
  }

  function openWriting() {
    setOverlay({ kind: "writing" });
  }

  function openAdaptive(view: AdaptiveView, topic?: string) {
    setOverlay({ kind: "adaptive", view, topic });
  }

  if (!active) {
    return (
      <main className="onboarding-screen">
        <header>
          <Brand />
          <button
            type="button"
            className="button button-secondary"
            onClick={onLogout}
          >
            Sair da conta
          </button>
        </header>
        <div className="onboarding-content">
          <Languages
            api={api}
            catalog={catalog}
            enrollments={enrollments}
            languageCode={languageCode}
            onSelect={setLanguageCode}
            onEnrollmentChange={updateEnrollment}
            onboarding
          />
        </div>
      </main>
    );
  }

  const screenKey = `${active.language_code}:${location.visit}`;
  return (
    <StudyLayout
      page={location.page}
      profile={profile}
      enrollments={enrollments}
      languageCode={active.language_code}
      onNavigate={navigate}
      onSelect={selectLanguage}
      onLogout={onLogout}
      onLearningProfile={() => openAdaptive("profile")}
      onCompanion={() => setOverlay({ kind: "companion" })}
    >
      {location.page === "overview" && (
        <Dashboard
          key={screenKey}
          api={api}
          active={active}
          enrollments={enrollments}
          onLanguage={() => navigate("languages")}
          onProgress={() => navigate("progress")}
          onNote={() => navigate("notebook", { noteAction: "note" })}
          onError={() => navigate("notebook", { noteAction: "error" })}
          onCard={() => createCard()}
          adaptiveRevision={adaptiveRevision}
          onAdaptive={() => openAdaptive("plan")}
          onReview={() =>
            navigate("flashcards", { cardIntent: { mode: "review" } })
          }
        />
      )}
      {location.page === "languages" && (
        <Languages
          key={location.visit}
          api={api}
          catalog={catalog}
          enrollments={enrollments}
          languageCode={active.language_code}
          onSelect={setLanguageCode}
          onEnrollmentChange={updateEnrollment}
          onOpenLibrary={(topic) => setOverlay({ kind: "library", topic })}
          onAskTutor={() => setOverlay({ kind: "tutor", intent: {} })}
          onLearningProfile={() => openAdaptive("profile")}
        />
      )}
      {location.page === "notebook" && (
        <Notebook
          key={screenKey}
          api={api}
          languageCode={active.language_code}
          initialAction={location.noteAction}
          initialErrorId={location.errorId}
          initialErrorTopicId={location.errorTopicId}
          tutorNoteRevision={tutorNoteRevision}
          onCreateCard={createCard}
          onAskTutor={(intent) => setOverlay({ kind: "tutor", intent })}
        />
      )}
      {location.page === "flashcards" && (
        <Flashcards
          key={screenKey}
          api={api}
          languageCode={active.language_code}
          initialIntent={location.cardIntent}
        />
      )}
      {location.page === "progress" && (
        <Progress key={screenKey} api={api} active={active} />
      )}
      {overlay?.kind === "library" && (
        <GrammarLibrary
          api={api}
          language={active.language_code}
          initialTopic={overlay.topic}
          onClose={() => setOverlay(undefined)}
          onAsk={(intent) => setOverlay({ kind: "tutor", intent })}
        />
      )}
      {overlay?.kind === "tutor" && (
        <Tutor
          api={api}
          language={active.language_code}
          intent={overlay.intent}
          onClose={() => setOverlay(undefined)}
          onNoteSaved={noteSaved}
          onPlan={() => openAdaptive("plan")}
          onWriting={openWriting}
          onCard={(draft) => openCardDraft(active.language_code, draft)}
        />
      )}
      {overlay?.kind === "companion" && (
        <Companion
          api={api}
          enrollments={enrollments}
          activeLanguage={active.language_code}
          onClose={() => setOverlay(undefined)}
          onNoteSaved={noteSaved}
          onWriting={openWriting}
          onCard={openCardDraft}
          onErrorSaved={openSavedDifficulty}
        />
      )}
      {overlay?.kind === "writing" && (
        <WritingLab
          api={api}
          enrollments={enrollments}
          activeLanguage={active.language_code}
          onClose={() => setOverlay(undefined)}
          onNoteSaved={noteSaved}
          onCard={openCardDraft}
          onErrorSaved={openSavedDifficulty}
        />
      )}
      {overlay?.kind === "adaptive" && (
        <AdaptivePanel
          api={api}
          language={active.language_code}
          initialView={overlay.view}
          initialTopic={overlay.topic}
          onClose={() => setOverlay(undefined)}
          onChange={() => setAdaptiveRevision((revision) => revision + 1)}
          onReview={(topic) =>
            navigate("flashcards", {
              cardIntent: { mode: "review", reviewTopicId: topic },
            })
          }
          onCard={(id) =>
            createCard({
              origin: "error",
              id,
              languageCode: active.language_code,
            })
          }
          onRead={(topic) => setOverlay({ kind: "library", topic })}
        />
      )}
    </StudyLayout>
  );
}

export default function App() {
  const [session, setSession] = useState<ActiveSession | null>(null);
  const [notice, setNotice] = useState("");
  const active = useRef<ActiveSession | null>(null);

  const endSession = useCallback((current: ActiveSession, message: string) => {
    if (active.current !== current) return;
    active.current = null;
    current.requests.abort();
    setSession(null);
    setNotice(message);
  }, []);

  const privateApi = useMemo(
    () =>
      session
        ? createApi(session.data.access_token, session.requests.signal, () =>
            endSession(
              session,
              "Sua sessão terminou. Entre novamente para continuar.",
            ),
          )
        : null,
    [session, endSession],
  );

  useEffect(() => {
    if (!session) return;
    const expiry = new Date(session.data.expires_at).getTime();
    const timer = window.setTimeout(
      () => endSession(session, "Sua sessão expirou. Entre novamente."),
      Math.max(0, expiry - Date.now()),
    );
    return () => window.clearTimeout(timer);
  }, [session, endSession]);

  function login(data: Session) {
    const current = {
      id: crypto.randomUUID(),
      data,
      requests: new AbortController(),
    };
    active.current?.requests.abort();
    active.current = current;
    setNotice("");
    setSession(current);
  }

  function logout() {
    const current = active.current;
    if (!current) return;
    endSession(current, "Você saiu da sua conta.");
    void createApi(current.data.access_token)<void>("/auth/logout", {
      method: "POST",
      signal: AbortSignal.timeout(6500),
    }).catch((error: unknown) => {
      if (
        !active.current &&
        !(error instanceof ApiError && error.status === 401)
      ) {
        setNotice(
          "Você saiu neste dispositivo. A revogação no servidor não pôde ser confirmada.",
        );
      }
    });
  }

  return session && privateApi ? (
    <StudySpace key={session.id} api={privateApi} onLogout={logout} />
  ) : (
    <Auth onLogin={login} notice={notice} />
  );
}

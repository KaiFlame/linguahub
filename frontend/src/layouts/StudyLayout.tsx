import {
  BookOpen,
  ChartNoAxesCombined,
  ChevronDown,
  Globe2,
  Layers3,
  LayoutGrid,
  LogOut,
  MessageSquareText,
  NotebookPen,
  UserRound,
} from "lucide-react";
import { useState } from "react";
import type { ReactNode } from "react";
import { Brand } from "../components/Brand";
import { LanguageMark } from "../components/LanguageMark";
import { Dialog } from "../components/ui";
import { formatDate } from "../services/dates";
import type { Enrollment, Profile } from "../types/api";

const navigation = [
  { page: "overview", label: "Visão geral", short: "Início", icon: LayoutGrid },
  { page: "languages", label: "Meus idiomas", short: "Idiomas", icon: Globe2 },
  {
    page: "notebook",
    label: "Caderno e dificuldades",
    short: "Caderno",
    icon: NotebookPen,
  },
  { page: "flashcards", label: "Flashcards", short: "Cartões", icon: Layers3 },
  {
    page: "progress",
    label: "Progresso",
    short: "Progresso",
    icon: ChartNoAxesCombined,
  },
] as const;

export type Page = (typeof navigation)[number]["page"];

export default function StudyLayout({
  page,
  profile,
  enrollments,
  languageCode,
  onNavigate,
  onSelect,
  onLogout,
  onLearningProfile,
  onCompanion,
  children,
}: {
  page: Page;
  profile: Profile;
  enrollments: Enrollment[];
  languageCode: string;
  onNavigate: (page: Page) => void;
  onSelect: (code: string) => void;
  onLogout: () => void;
  onLearningProfile: () => void;
  onCompanion: () => void;
  children: ReactNode;
}) {
  const [profileOpen, setProfileOpen] = useState(false);
  const title = navigation.find((item) => item.page === page)?.label;
  return (
    <div className="study-layout">
      <a href="#conteudo" className="skip-link">
        Ir para o conteúdo
      </a>
      <aside className="sidebar">
        <div className="sidebar-brand">
          <Brand />
        </div>
        <nav aria-label="Meus estudos" className="navigation">
          {navigation.map(({ page: target, label, short, icon: Icon }) => (
            <button
              key={target}
              type="button"
              className="nav-button"
              aria-current={target === page ? "page" : undefined}
              aria-label={label}
              onClick={() => onNavigate(target)}
            >
              <Icon aria-hidden="true" size={20} />
              <span className="nav-full">{label}</span>
              <span className="nav-compact">{short}</span>
            </button>
          ))}
          <button
            type="button"
            className="nav-button"
            aria-label="Companion"
            aria-haspopup="dialog"
            onClick={onCompanion}
          >
            <MessageSquareText aria-hidden="true" size={20} />
            <span className="nav-full">Companion</span>
            <span className="nav-compact">Consulta</span>
          </button>
        </nav>
        <div className="sidebar-signature">
          <BookOpen aria-hidden="true" size={19} />
          <span>
            Seu aprendizado,
            <br />
            conectado.
          </span>
        </div>
      </aside>
      <div className="study-workspace">
        <header className="topbar">
          <div className="mobile-brand">
            <Brand />
          </div>
          <span className="page-title">{title}</span>
          <div className="topbar-actions">
            {enrollments.length > 0 && (
              <div className="language-picker">
                <LanguageMark code={languageCode} />
                <select
                  aria-label="Idioma ativo"
                  value={languageCode}
                  onChange={(event) => onSelect(event.target.value)}
                >
                  {enrollments.map((enrollment) => (
                    <option
                      key={enrollment.language_code}
                      value={enrollment.language_code}
                    >
                      {enrollment.language_name}
                    </option>
                  ))}
                </select>
                <ChevronDown size={16} aria-hidden="true" />
              </div>
            )}
            <button
              type="button"
              className="profile-button"
              aria-label="Perfil"
              onClick={() => setProfileOpen(true)}
            >
              <UserRound size={20} aria-hidden="true" />
            </button>
          </div>
        </header>
        <main id="conteudo" className="workspace-content" tabIndex={-1}>
          {new URLSearchParams(window.location.search).get("demonstracao") ===
            "1" && <p className="demo-flag">Dados de demonstração</p>}
          {children}
        </main>
      </div>
      {profileOpen && (
        <Dialog title="Seu perfil" onClose={() => setProfileOpen(false)}>
          <div className="stack">
            <div>
              <span className="muted">E-mail</span>
              <p className="profile-email">{profile.email}</p>
            </div>
            <div>
              <span className="muted">Conta criada em</span>
              <p>{formatDate(profile.created_at)}</p>
            </div>
            <button
              type="button"
              className="button button-secondary"
              onClick={() => {
                setProfileOpen(false);
                onLearningProfile();
              }}
            >
              Perfil de aprendizagem
            </button>
            <button
              type="button"
              className="button button-secondary"
              onClick={onLogout}
            >
              <LogOut size={18} aria-hidden="true" /> Sair da conta
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

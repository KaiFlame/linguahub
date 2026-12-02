import { BookOpen, Eye, EyeOff, LogIn, UserPlus } from "lucide-react";
import { useRef, useState } from "react";
import type { FormEvent } from "react";
import { Brand } from "../components/Brand";
import { StudyArt } from "../components/StudyArt";
import { ErrorNotice } from "../components/ui";
import { createApi } from "../services/api";
import type { Session } from "../types/api";

const publicApi = createApi();

export default function Auth({
  onLogin,
  notice,
}: {
  onLogin: (session: Session) => void;
  notice: string;
}) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState<unknown>(null);
  const submitting = useRef(false);
  const isRegister = mode === "register";

  function changeMode(next: typeof mode) {
    if (submitting.current) return;
    setMode(next);
    setPassword("");
    setVisible(false);
    setError(null);
    setMessage("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    setPending(true);
    setError(null);
    setMessage("");
    const body = { email: email.trim(), password };
    try {
      if (isRegister) {
        await publicApi<{ id: string }>("/auth/register", {
          method: "POST",
          body,
        });
        setMode("login");
        setMessage("Sua conta foi criada. Entre para configurar seu idioma.");
        setPassword("");
        setVisible(false);
      } else {
        const session = await publicApi<Session>("/auth/login", {
          method: "POST",
          body,
        });
        setPassword("");
        onLogin(session);
      }
    } catch (failure) {
      setError(failure);
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }

  return (
    <main className="auth-layout">
      <section
        className="auth-visual"
        aria-label="LinguaHub — Seu aprendizado, conectado."
      >
        <Brand />
        <div className="auth-illustration">
          <StudyArt />
        </div>
        <p>
          Seu aprendizado,
          <br />
          conectado.
        </p>
      </section>
      <section className="auth-sheet">
        <div className="auth-form-wrapper">
          <span className="auth-symbol">
            <BookOpen aria-hidden="true" size={25} />
          </span>
          <h1>{isRegister ? "Crie sua conta" : "Entre na sua conta"}</h1>
          <p className="muted">
            {isRegister
              ? "Escolha seu primeiro idioma depois do cadastro."
              : "Acesse suas anotações, cartões e sessões de estudo."}
          </p>
          <div
            className="auth-switch tabs"
            role="group"
            aria-label="Acesso à conta"
          >
            <button
              type="button"
              className="tab"
              aria-pressed={!isRegister}
              disabled={pending}
              onClick={() => changeMode("login")}
            >
              Entrar
            </button>
            <button
              type="button"
              className="tab"
              aria-pressed={isRegister}
              disabled={pending}
              onClick={() => changeMode("register")}
            >
              Cadastro
            </button>
          </div>
          {(message || notice) && (
            <div
              className={message ? "notice notice-success" : "notice"}
              role="status"
            >
              {message || notice}
            </div>
          )}
          <ErrorNotice error={error} />
          <form className="stack auth-form" onSubmit={submit}>
            <label className="field">
              E-mail
              <input
                type="email"
                autoComplete="email"
                maxLength={254}
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="voce@exemplo.com"
              />
            </label>
            <label className="field" htmlFor="auth-password">
              Senha
            </label>
            <div className="password-field">
              <input
                id="auth-password"
                type={visible ? "text" : "password"}
                autoComplete={isRegister ? "new-password" : "current-password"}
                aria-describedby={isRegister ? "password-guide" : undefined}
                required
                minLength={12}
                maxLength={128}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
              <button
                type="button"
                className="icon-button"
                aria-label={visible ? "Ocultar senha" : "Mostrar senha"}
                aria-controls="auth-password"
                aria-pressed={visible}
                onClick={() => setVisible(!visible)}
              >
                {visible ? (
                  <EyeOff aria-hidden="true" size={18} />
                ) : (
                  <Eye aria-hidden="true" size={18} />
                )}
              </button>
            </div>
            {isRegister && (
              <small id="password-guide" className="muted">
                Use de 12 a 128 caracteres.
              </small>
            )}
            <button
              className="button button-primary auth-submit"
              disabled={pending}
              type="submit"
            >
              {isRegister ? (
                <UserPlus aria-hidden="true" size={18} />
              ) : (
                <LogIn aria-hidden="true" size={18} />
              )}
              {pending ? "Aguarde…" : isRegister ? "Criar conta" : "Entrar"}
            </button>
          </form>
        </div>
      </section>
    </main>
  );
}

import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";

const messages = {
  checking: "Verificando a API e o banco…",
  ready: "API conectada ao PostgreSQL.",
  unavailable: "API ou PostgreSQL indisponível.",
};

async function checkHealth(signal: AbortSignal): Promise<boolean> {
  const response = await fetch("/api/health", {
    signal,
    cache: "no-store",
    headers: { Accept: "application/json" },
  });
  if (!response.ok) return false;

  const result: unknown = await response.json();
  return (
    typeof result === "object" &&
    result !== null &&
    "status" in result &&
    result.status === "ok"
  );
}

function HealthPage() {
  const [status, setStatus] = useState<keyof typeof messages>("checking");

  useEffect(() => {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 5000);
    let mounted = true;

    void checkHealth(controller.signal)
      .then((ready) => {
        if (mounted) setStatus(ready ? "ready" : "unavailable");
      })
      .catch(() => {
        if (mounted) setStatus("unavailable");
      })
      .finally(() => window.clearTimeout(timeout));

    return () => {
      mounted = false;
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, []);

  return (
    <main>
      <h1>LinguaHub</h1>
      <h2>Saúde do ambiente</h2>
      <p role="status" data-status={status}>
        {messages[status]}
      </p>
      <a href="/api/health">Consultar resposta da API</a>
    </main>
  );
}

const root = document.getElementById("root");
if (!root) throw new Error("Elemento raiz indisponível.");
createRoot(root).render(<HealthPage />);

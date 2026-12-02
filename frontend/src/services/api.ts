interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  signal?: AbortSignal;
  key?: string;
}

export type Api = <T>(path: string, options?: RequestOptions) => Promise<T>;

const defaultMessages: Record<string, string> = {
  unauthorized: "Sua sessão terminou. Entre novamente para continuar.",
  not_found: "Este recurso não está disponível.",
  conflict: "A operação conflita com os dados atuais.",
  validation_error: "Revise os dados informados.",
  rate_limited: "Muitas tentativas. Aguarde alguns minutos e tente novamente.",
  service_unavailable:
    "O serviço está temporariamente indisponível. Tente novamente.",
  network_error:
    "Não foi possível conectar. Confira a conexão e tente novamente.",
};

const fieldNames: Record<string, string> = {
  email: "e-mail",
  password: "senha",
  language_code: "idioma",
  initial_level: "nível",
  goal: "objetivo",
  title: "título",
  body: "anotação",
  start_at: "início do período",
  end_at: "fim do período",
  duration_minutes: "duração",
  front: "frente",
  back: "verso",
};

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly detail: unknown,
    readonly requestId?: string,
    readonly retryAfter?: string,
  ) {
    super(defaultMessages[code] ?? "Não foi possível concluir a operação.");
    this.name = "ApiError";
  }
}

export function describeError(error: unknown): string {
  if (!(error instanceof ApiError)) {
    return "Não foi possível concluir a operação. Tente novamente.";
  }
  if (typeof error.detail === "string" && error.detail) return error.detail;
  if (Array.isArray(error.detail)) {
    const fields = error.detail.flatMap((issue: unknown) => {
      if (
        !issue ||
        typeof issue !== "object" ||
        !("loc" in issue) ||
        !Array.isArray(issue.loc)
      ) {
        return [];
      }
      const name = fieldNames[String(issue.loc.at(-1))];
      return name ? [name] : [];
    });
    if (fields.length)
      return `Revise os seguintes campos: ${[...new Set(fields)].join(", ")}.`;
  }
  return error.message;
}

export function createApi(
  token?: string,
  lifetime?: AbortSignal,
  onUnauthorized?: () => void,
): Api {
  return async <T>(path: string, options: RequestOptions = {}): Promise<T> => {
    const headers = new Headers({ Accept: "application/json" });
    if (token) headers.set("Authorization", `Bearer ${token}`);
    if (options.key) headers.set("Idempotency-Key", options.key);
    if (options.body !== undefined)
      headers.set("Content-Type", "application/json");
    const signals = [lifetime, options.signal].filter(
      (signal) => signal !== undefined,
    );
    const signal = signals.length ? AbortSignal.any(signals) : undefined;
    let response: Response;
    try {
      response = await fetch(`/api${path}`, {
        method: options.method ?? "GET",
        headers,
        body:
          options.body === undefined ? undefined : JSON.stringify(options.body),
        cache: "no-store",
        credentials: "omit",
        signal,
      });
    } catch (error) {
      if (signal?.aborted) throw error;
      throw new ApiError(0, "network_error", undefined);
    }
    if (response.status === 204) return undefined as T;
    const payload: unknown = await response.json().catch(() => undefined);
    if (!response.ok) {
      if (response.status === 401) onUnauthorized?.();
      const content = payload && typeof payload === "object" ? payload : {};
      const code =
        "code" in content && typeof content.code === "string"
          ? content.code
          : response.status >= 500
            ? "service_unavailable"
            : "request_error";
      throw new ApiError(
        response.status,
        code,
        "detail" in content ? content.detail : undefined,
        response.headers.get("X-Request-ID") ?? undefined,
        response.headers.get("Retry-After") ?? undefined,
      );
    }
    if (payload === undefined) {
      throw new ApiError(response.status, "service_unavailable", undefined);
    }
    return payload as T;
  };
}

type QueryValue = string | number | boolean | null | undefined;

export function query(values: Record<string, QueryValue>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (value !== null && value !== undefined && value !== "")
      params.set(key, String(value));
  }
  const encoded = params.toString();
  return encoded ? `?${encoded}` : "";
}

export async function collect<T>(
  api: Api,
  path: string,
  filters: Record<string, QueryValue>,
  signal: AbortSignal,
): Promise<T[]> {
  const records: T[] = [];
  for (let offset = 0; offset <= 10000; offset += 100) {
    const page = await api<T[]>(
      path + query({ ...filters, offset, limit: 100 }),
      { signal },
    );
    records.push(...page);
    if (page.length < 100) return records;
  }
  throw new ApiError(
    422,
    "validation_error",
    "Muitos registros. Selecione um período menor.",
  );
}

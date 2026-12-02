import { useCallback, useEffect, useEffectEvent, useState } from "react";

interface ResourceState<T> {
  signature: readonly unknown[];
  data: T | null;
  error: unknown;
}

export function useResource<T>(
  load: (signal: AbortSignal) => Promise<T>,
  dependencies: readonly unknown[],
) {
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<ResourceState<T> | null>(null);
  const signature = [...dependencies, revision];
  const run = useEffectEvent(load);
  useEffect(() => {
    const controller = new AbortController();
    void run(controller.signal).then(
      (data) => {
        if (!controller.signal.aborted)
          setResult({ signature, data, error: null });
      },
      (error: unknown) => {
        if (!controller.signal.aborted)
          setResult({ signature, data: null, error });
      },
    );
    return () => controller.abort();
    // The caller supplies the explicit request identity, like a query key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, signature);

  const current =
    result?.signature.length === signature.length &&
    signature.every((part, index) => Object.is(part, result.signature[index]));
  const reload = useCallback(() => setRevision((previous) => previous + 1), []);
  return {
    data: current ? result.data : null,
    error: current ? result.error : null,
    loading: !current,
    reload,
  };
}

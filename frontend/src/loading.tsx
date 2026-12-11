import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { api } from "./api";

export function Spinner({ children }: { children: ReactNode }) {
  return <span className="loading-status" role="status"><span className="spinner" aria-hidden="true" />{children}</span>;
}

export function LoadError({ message, retry }: { message: string; retry: () => void }) {
  return <div className="error-box" role="alert">{message} <button className="link" onClick={retry}>Retry</button></div>;
}

// Keep the last successful read visible during a refresh. Ignore responses
// for a previous path or a read that was superseded by a successful write.
export function useResource<T>(path: string | null, enabled = true, revision = 0) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ path: string; key: string; data?: T; error?: string }>();
  const sequence = useRef(0);
  const key = revision + "/" + attempt;
  const current = result?.path === path ? result : undefined;
  const pending = Boolean(path && enabled && current?.key !== key);

  useEffect(() => {
    if (!pending || !path) return;
    const controller = new AbortController();
    const read = ++sequence.current;
    api<T>(path, { signal: controller.signal }).then((data) => {
      if (read === sequence.current) setResult({ path, key, data });
    }).catch((e: Error) => {
      if (read === sequence.current && !controller.signal.aborted) {
        setResult((old) => ({ path, key, data: old?.path === path ? old.data : undefined, error: e.message }));
      }
    });
    return () => { sequence.current++; controller.abort(); };
  }, [path, pending, key]);

  function replace(data: T) {
    if (!path) return;
    sequence.current++;
    setResult({ path, key, data });
  }
  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { data: current?.data, error: pending ? undefined : current?.error, pending, retry, replace };
}

export function DeferredSection<T>({ title, path, revision = 0, defaultOpen = false, children }: {
  title: string; path: string; revision?: number; defaultOpen?: boolean;
  children: (data: T, replace: (data: T) => void) => ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const resource = useResource<T>(path, open, revision);
  return (
    <details className="card deferred" open={defaultOpen || undefined} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>{title}</summary>
      {resource.pending && <Spinner>Loading {title.toLowerCase()}…</Spinner>}
      {resource.error && <LoadError message={resource.error} retry={resource.retry} />}
      {resource.data !== undefined && children(resource.data, resource.replace)}
    </details>
  );
}

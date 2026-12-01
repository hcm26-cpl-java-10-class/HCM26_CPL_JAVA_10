import { useLayoutEffect, useRef, type ReactNode } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import { GitActivityUrlContext } from "./git-activity-url-context";

/**
 * Shared ref preserves multiple filter changes made in the same interaction.
 * WS-GH-03: wraps the development-insight views of the GitHub tab (their `git*` parameters).
 */
export function GitActivityUrlState({ children }: { children: ReactNode }) {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const latest = useRef(new URLSearchParams(params));
  useLayoutEffect(() => {
    latest.current = new URLSearchParams(params);
  }, [params]);
  const write = (key: string, value: string | null) => {
    const next = new URLSearchParams(latest.current);
    if (value == null || value === "") next.delete(key); else next.set(key, value);
    latest.current = next;
    setParams(next, { replace: !key.endsWith("Detail"), state: location.state });
  };
  return <GitActivityUrlContext.Provider value={{ params, write }}>{children}</GitActivityUrlContext.Provider>;
}

import { Component, Suspense, type ErrorInfo, type ReactNode } from "react";

/**
 * After a new LootDen version is deployed, a page that was open still asks for the old build's
 * page files, which are gone. Reloading once picks up the new build; the flag stops a loop when
 * the server really is down.
 */
const RELOADED = "lootden-chunk-reload";

function isStaleBuild(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /dynamically imported module|Importing a module script failed|error loading dynamically imported|Failed to fetch dynamically/i.test(msg);
}

function reloadForNewBuild(): boolean {
  try {
    if (sessionStorage.getItem(RELOADED)) return false;
    sessionStorage.setItem(RELOADED, "1");
  } catch {
    return false;
  }
  location.reload();
  return true;
}

/** Vite's own signal that a page file failed to load. */
export function watchForNewBuild(): void {
  window.addEventListener("vite:preloadError", (e) => {
    if (reloadForNewBuild()) e.preventDefault();
  });
  // A page that loads fine means this build works; a later stale build may reload again.
  window.addEventListener("load", () => setTimeout(() => sessionStorage.removeItem(RELOADED), 10_000));
}

interface Props {
  children: ReactNode;
  /** Whole app: no layout around it, so the screen offers a reload only. */
  whole?: boolean;
  /** A new value (the next page) clears a failure. */
  resetKey?: string;
}

/**
 * Catches a page that fails to draw, so one bad game entry or a bug shows a friendly screen with
 * a way out instead of a blank window. Moving to another page (resetKey) clears it.
 */
export class Boundary extends Component<Props, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidUpdate(prev: Props) {
    if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: null });
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    if (isStaleBuild(error) && reloadForNewBuild()) return;
    console.error("[LootDen] A page failed to draw", error, info.componentStack);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    const stale = isStaleBuild(error);
    return (
      <div className="page-error" role="alert">
        <div className="page-error-icon" aria-hidden="true">
          🦝
        </div>
        <h2>{stale ? "LootDen was updated" : "Something went wrong"}</h2>
        <p className="muted">
          {stale ? "Reload to get the new version." : "This page hit a snag. Going back or reloading usually sorts it out."}
        </p>
        <div className="page-error-actions">
          {!this.props.whole && !stale && (
            <button className="ghost" autoFocus onClick={() => (history.length > 1 ? history.back() : location.assign("/"))}>
              Back
            </button>
          )}
          <button className="primary" autoFocus={this.props.whole || stale} onClick={() => location.reload()}>
            Reload
          </button>
        </div>
        {!stale && (
          <details className="page-error-details">
            <summary>Details</summary>
            <code>{error.message}</code>
          </details>
        )}
      </div>
    );
  }
}

/** Placeholder while a page's code arrives (pages other than Home, Library and a game's page load on first use). */
export function PageLoading() {
  return (
    <div className="page-loading" role="status" aria-label="Loading">
      <span className="spinner" aria-hidden="true" />
    </div>
  );
}

/** A page's error boundary and loading state together. */
export function PageFrame({ children, resetKey }: { children: ReactNode; resetKey?: string }) {
  return (
    <Boundary resetKey={resetKey}>
      <Suspense fallback={<PageLoading />}>{children}</Suspense>
    </Boundary>
  );
}

import type { ReactNode } from "react";

/** Cover-shaped placeholders while a list of games loads, laid out like the real grid. */
export function CoverSkeletons({ count = 12, label = "Loading games" }: { count?: number; label?: string }) {
  return (
    <div className="grid" role="status" aria-label={label}>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} aria-hidden="true">
          <div className="skeleton skeleton-card" />
          <div className="skeleton skeleton-line" style={{ width: `${55 + ((i * 17) % 35)}%` }} />
        </div>
      ))}
    </div>
  );
}

/** Row-shaped placeholders for lists (downloads, panels). */
export function RowSkeletons({ count = 3, label = "Loading" }: { count?: number; label?: string }) {
  return (
    <div role="status" aria-label={label}>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="skeleton skeleton-row" aria-hidden="true" />
      ))}
    </div>
  );
}

/** "Couldn't load" in place of the part that failed, with a way to try again. */
export function LoadError({ what, message, onRetry }: { what: string; message?: string; onRetry?: () => void }) {
  return (
    <div className="load-error" role="alert">
      <span className="load-error-text">
        Couldn't load {what}.{message && <small>{message}</small>}
      </span>
      {onRetry && (
        <button className="secondary small" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}

/** Nothing to show, said kindly, with what to do about it. */
export function EmptyState({ icon = "🦝", title, children }: { icon?: string; title: string; children?: ReactNode }) {
  return (
    <div className="empty-state">
      <div className="empty-state-icon" aria-hidden="true">
        {icon}
      </div>
      <p className="empty-state-title">{title}</p>
      {children && <div className="empty-state-body muted">{children}</div>}
    </div>
  );
}

import { ReactNode, useEffect, useMemo, useState } from "react";
import { getAdminLoginTheme, LoginTheme, timeGreeting } from "./loginThemes";

export { timeGreeting } from "./loginThemes";

export type NavItem<T extends string> = {
  id: T;
  label: string;
  caption?: string;
};

export function AdminShell<T extends string>({
  page,
  items,
  onNavigate,
  onLock,
  children,
}: {
  page: T;
  items: NavItem<T>[];
  onNavigate: (page: T) => void;
  onLock: () => void;
  children: ReactNode;
}) {
  return (
    <div className="app-shell">
      <aside className="premium-sidebar">
        <div className="brand brand-block">
          <div className="brand-mark">LM</div>
          <div>
            <h1>Limitless</h1>
            <p>Admin</p>
          </div>
        </div>
        <nav className="nav-stack">
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              className={page === item.id ? "active" : ""}
              onClick={() => onNavigate(item.id)}
            >
              <span>{item.label}</span>
              {item.caption && <small>{item.caption}</small>}
            </button>
          ))}
        </nav>
        <div className="sidebar-foot">
          <button type="button" className="btn btn-secondary" onClick={onLock}>
            Lock admin
          </button>
        </div>
      </aside>
      <main className="main">
        <div className="main-shell">{children}</div>
      </main>
    </div>
  );
}

export function GatePage({
  title,
  lede,
  heroTitle,
  heroCopy,
  children,
  badge = "Admin access only",
  theme,
}: {
  title: string;
  lede: string;
  heroTitle?: string;
  heroCopy: string;
  children: ReactNode;
  badge?: string;
  theme?: LoginTheme;
}) {
  const active = theme || getAdminLoginTheme();
  const greeting = useMemo(() => heroTitle || timeGreeting(), [heroTitle]);
  const tone = active.brandTone || "navy";
  const unlockLook = /unlock/i.test(title) && !/create|setup/i.test(title);
  // Keep the glass unlock card; rotate the wallpaper with each lock.
  const layout = unlockLook ? "fullbleed-center" : active.layout;

  return (
    <div
      className={`gate gate-themed gate-${layout} tone-${tone}${unlockLook ? " gate-unlock" : ""}`}
      style={{ ["--gate-photo" as string]: `url(${active.image})` }}
      data-theme={active.id}
    >
      <div className="gate-photo" aria-hidden="true" />
      {!unlockLook && (
        <div className="gate-sky">
          <h2 className="gate-sky-title">{greeting}</h2>
          <p className="gate-sky-copy">{heroCopy}</p>
        </div>
      )}
      {!unlockLook && (
        <aside className="gate-aside">
          <div className="brand brand-block brand-plain">
            <div className="brand-mark">LM</div>
            <div>
              <h1>Limitless</h1>
              <p>Admin</p>
            </div>
          </div>
          <span className="eyebrow-pill">{badge}</span>
          <h2>{greeting}</h2>
          <p>{heroCopy}</p>
        </aside>
      )}
      <div className="gate-panel">
        <div className="gate-card">
          <div className="gate-crest" aria-hidden="true">
            <span className="gate-crest-mark">LM</span>
            <span className="gate-crest-rule" />
          </div>
          {!unlockLook && <p className="gate-product">Limitless Admin</p>}
          <h2 className="gate-title">{title}</h2>
          {unlockLook ? (
            <p className="gate-pin-only">
              <span>PIN only</span>
            </p>
          ) : (
            <p className="gate-lede">{lede}</p>
          )}
          <div className="gate-form">{children}</div>
          <p className="gate-foot">
            <span className="gate-lock" aria-hidden="true" />
            {badge}
          </p>
        </div>
      </div>
    </div>
  );
}

export function PageHero({
  eyebrow,
  title,
  lede,
  actions,
}: {
  eyebrow?: string;
  title: string;
  lede: string;
  actions?: ReactNode;
}) {
  return (
    <section className="page-hero">
      <div>
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h2 className="page-title">{title}</h2>
        <p className="page-lede">{lede}</p>
      </div>
      {actions && <div className="page-hero-actions">{actions}</div>}
    </section>
  );
}

export function SectionCard({
  title,
  lede,
  aside,
  children,
  className = "",
}: {
  title?: string;
  lede?: string;
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`card section-card ${className}`.trim()}>
      {(title || lede || aside) && (
        <div className="section-heading">
          <div>
            {title && <h3>{title}</h3>}
            {lede && <p>{lede}</p>}
          </div>
          {aside}
        </div>
      )}
      {children}
    </section>
  );
}

export function MetricGrid({ children }: { children: ReactNode }) {
  return <div className="stats-grid">{children}</div>;
}

export function MetricCard({
  label,
  value,
  detail,
  accent,
}: {
  label: string;
  value: string | number;
  detail?: string;
  accent?: "blue" | "green";
}) {
  return (
    <div className={`stat-card ${accent ? `accent-${accent}` : ""}`.trim()}>
      <div className="label">{label}</div>
      <div className="value">{value}</div>
      {detail && <div className="stat-detail">{detail}</div>}
    </div>
  );
}

export function EmptyState({ title, body }: { title: string; body: string }) {
  return (
    <div className="empty">
      <strong>{title}</strong>
      <span>{body}</span>
    </div>
  );
}

export function SegmentedTabs<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: Array<{ id: T; label: string }>;
  onChange: (value: T) => void;
}) {
  return (
    <div className="tab-row segmented-tabs">
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          className={value === option.id ? "tab active" : "tab"}
          onClick={() => onChange(option.id)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function PagedTable({
  headers,
  rows,
  empty,
  pageSize = 8,
}: {
  headers: string[];
  rows: ReactNode[][];
  empty?: ReactNode;
  pageSize?: number;
}) {
  const [page, setPage] = useState(0);
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));

  useEffect(() => {
    setPage(0);
  }, [rows.length, pageSize]);

  const slice = useMemo(
    () => rows.slice(page * pageSize, page * pageSize + pageSize),
    [rows, page, pageSize],
  );

  if (!rows.length) {
    return <>{empty || <EmptyState title="Nothing here" body="No rows yet." />}</>;
  }

  return (
    <>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              {headers.map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {slice.map((row, i) => (
              <tr key={i}>
                {row.map((cell, j) => (
                  <td key={j}>{cell}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <div className="actions pager">
          <button
            type="button"
            className="btn btn-secondary"
            disabled={page === 0}
            onClick={() => setPage((p) => p - 1)}
          >
            Previous
          </button>
          <span className="muted">
            Page {page + 1} / {pages}
          </span>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={page >= pages - 1}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </button>
        </div>
      )}
    </>
  );
}

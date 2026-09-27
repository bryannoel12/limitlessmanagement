import { ReactNode, useEffect, useMemo, useState } from "react";
import { getSchoolLoginTheme, LoginTheme, timeGreeting } from "./loginThemes";

export { timeGreeting } from "./loginThemes";

export type NavItem<T extends string> = {
  id: T;
  label: string;
  caption?: string;
};

export function SchoolShell<T extends string>({
  schoolName,
  userMeta,
  page,
  items,
  onNavigate,
  onSignOut,
  mobile,
  mobileHeader,
  children,
  bottomNav,
}: {
  schoolName: string;
  userMeta: string;
  page: T;
  items: NavItem<T>[];
  onNavigate: (page: T) => void;
  onSignOut: () => void;
  mobile: boolean;
  mobileHeader?: ReactNode;
  children: ReactNode;
  bottomNav?: ReactNode;
}) {
  const active = items.find((item) => item.id === page);

  return (
    <div className={`app-shell ${mobile ? "phone" : ""}`}>
      {!mobile && (
        <aside className="sidebar premium-sidebar">
          <div className="brand brand-block">
            <div className="brand-mark">LM</div>
            <div>
              <h1>Limitless</h1>
              <p>{schoolName}</p>
            </div>
          </div>

          <div className="sidebar-highlight school-highlight">
            <strong>{active?.label || "Dashboard"}</strong>
            <span>{active?.caption || userMeta}</span>
          </div>

          <p className="meta">{userMeta}</p>

          <nav className="nav-stack">
            {items.map((item) => (
              <button
                key={item.id}
                className={page === item.id ? "active" : ""}
                onClick={() => onNavigate(item.id)}
              >
                <span>{item.label}</span>
                {item.caption && <small>{item.caption}</small>}
              </button>
            ))}
          </nav>

          <div className="sidebar-foot">
            <div className="sidebar-mini-card">
              <strong>School desktop</strong>
              <span>Records stay on this computer unless you restore a backup.</span>
            </div>
            <button className="btn btn-secondary btn-block" onClick={onSignOut}>Sign out</button>
          </div>
        </aside>
      )}

      <div className="phone-column">
        {mobileHeader}
        <main className="main main-shell">{children}</main>
      </div>
      {bottomNav}
    </div>
  );
}

export function GatePage({
  title,
  lede,
  heroTitle,
  heroCopy,
  children,
  badge,
  theme,
}: {
  title: string;
  lede: string;
  heroTitle?: string;
  heroCopy: string;
  children: ReactNode;
  badge: string;
  theme?: LoginTheme;
}) {
  const active = theme || getSchoolLoginTheme();
  const greeting = useMemo(() => heroTitle || timeGreeting(), [heroTitle]);
  const tone = active.brandTone || "navy";

  return (
    <div
      className={`gate gate-themed gate-${active.layout} tone-${tone}`}
      style={{ ["--gate-photo" as string]: `url(${active.image})` }}
      data-theme={active.id}
    >
      <div className="gate-photo" aria-hidden="true" />
      <div className="gate-sky">
        <h2 className="gate-sky-title">{greeting}</h2>
        <p className="gate-sky-copy">Limitless Management School, Ghana</p>
      </div>
      <aside className="gate-aside">
        <div className="brand brand-block brand-plain">
          <div className="brand-mark">LM</div>
          <div>
            <h1>Limitless</h1>
            <p>Management</p>
          </div>
        </div>
        <span className="eyebrow-pill">{badge}</span>
        <h2>{greeting}</h2>
        <p>{heroCopy}</p>
      </aside>
      <div className="gate-panel">
        <div className="gate-card">
          <div className="gate-crest" aria-hidden="true">
            <span className="gate-crest-mark">LM</span>
            <span className="gate-crest-rule" />
          </div>
          <p className="gate-product">Limitless Management School</p>
          <h2 className="gate-title">{title}</h2>
          <span className="gate-title-rule" aria-hidden="true" />
          {lede ? <p className="gate-lede">{lede}</p> : null}
          <div className="gate-form">{children}</div>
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
          {aside && <div className="section-aside">{aside}</div>}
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
  accent = "gold",
}: {
  label: string;
  value: ReactNode;
  detail?: ReactNode;
  accent?: "gold" | "blue" | "green";
}) {
  return (
    <div className={`stat-card accent-${accent}`}>
      <div className="label">{label}</div>
      <div className="value">{value}</div>
      {detail && <div className="stat-detail">{detail}</div>}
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
          className={value === option.id ? "tab active" : "tab"}
          onClick={() => onChange(option.id)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function EmptyState({
  title,
  body,
}: {
  title: string;
  body: string;
}) {
  return (
    <div className="empty">
      <strong>{title}</strong>
      {body}
    </div>
  );
}

export function PagedTable({
  headers,
  rows,
  empty,
  pageSizeOptions = [8, 12, 24],
  defaultPageSize = 12,
}: {
  headers: ReactNode[];
  rows: ReactNode[][];
  empty: ReactNode;
  pageSizeOptions?: number[];
  defaultPageSize?: number;
}) {
  const [pageSize, setPageSize] = useState(defaultPageSize);
  const [page, setPage] = useState(1);

  useEffect(() => {
    setPage(1);
  }, [rows.length, pageSize]);

  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const current = Math.min(page, pages);
  const start = (current - 1) * pageSize;
  const visible = useMemo(() => rows.slice(start, start + pageSize), [rows, start, pageSize]);

  return (
    <>
      {rows.length > 0 && (
        <div className="table-meta">
          <span>
            Showing {start + 1}-{Math.min(start + pageSize, rows.length)} of {rows.length}
          </span>
          <label className="table-size">
            <span>Rows</span>
            <select value={pageSize} onChange={(e) => setPageSize(parseInt(e.target.value, 10))}>
              {pageSizeOptions.map((size) => (
                <option key={size} value={size}>{size}</option>
              ))}
            </select>
          </label>
        </div>
      )}

      <div className="table-wrap premium-table">
        <table>
          <thead>
            <tr>{headers.map((header, i) => <th key={i}>{header}</th>)}</tr>
          </thead>
          <tbody>
            {visible.map((row, i) => (
              <tr key={i}>
                {row.map((cell, j) => <td key={j}>{cell}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && empty}
      </div>

      {rows.length > pageSize && (
        <div className="pager">
          <button className="btn btn-secondary" onClick={() => setPage(current - 1)} disabled={current === 1}>Previous</button>
          <span>Page {current} of {pages}</span>
          <button className="btn btn-secondary" onClick={() => setPage(current + 1)} disabled={current === pages}>Next</button>
        </div>
      )}
    </>
  );
}

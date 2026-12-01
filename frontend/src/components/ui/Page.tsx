import type { ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { IconButton } from "./Button";
import { classNames, formatNumber } from "../../lib/format";

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  meta,
  className,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  meta?: ReactNode;
  className?: string;
}) {
  return (
    <header className={classNames("page-head", className)}>
      <div className="page-head__main">
        {eyebrow ? <div className="page-head__eyebrow">{eyebrow}</div> : null}
        <h1 className="page-head__title">{title}</h1>
        {description ? <p className="page-head__description">{description}</p> : null}
        {meta ? <div className="page-head__meta">{meta}</div> : null}
      </div>
      {actions ? <div className="page-head__actions">{actions}</div> : null}
    </header>
  );
}

export function KeyChip({ children }: { children: ReactNode }) {
  return <span className="key-chip mono">{children}</span>;
}

export function MetaItem({
  icon,
  label,
  children,
}: {
  icon?: ReactNode;
  label: string;
  children: ReactNode;
}) {
  return (
    <span className="meta-item">
      {icon ? <span className="meta-item__icon">{icon}</span> : null}
      <span className="meta-item__label">{label}</span>
      <span className="meta-item__value">{children}</span>
    </span>
  );
}

export function Pagination({
  page,
  totalPages,
  totalElements,
  onChange,
  noun = "items",
}: {
  page: number;
  totalPages: number;
  totalElements: number;
  onChange: (page: number) => void;
  noun?: string;
}) {
  if (totalPages <= 1 && totalElements === 0) return null;
  return (
    <nav className="pagination" aria-label="Pagination">
      <span className="pagination__summary">
        Page {page + 1} of {Math.max(totalPages, 1)} · {formatNumber(totalElements)} {noun}
      </span>
      <div className="pagination__controls">
        <IconButton
          label="Previous page"
          size="sm"
          variant="secondary"
          disabled={page <= 0}
          onClick={() => onChange(page - 1)}
        >
          <ChevronLeft size={15} />
        </IconButton>
        <IconButton
          label="Next page"
          size="sm"
          variant="secondary"
          disabled={page >= totalPages - 1}
          onClick={() => onChange(page + 1)}
        >
          <ChevronRight size={15} />
        </IconButton>
      </div>
    </nav>
  );
}

export function Toolbar({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return <div className={classNames("toolbar", className)}>{children}</div>;
}

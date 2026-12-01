import type { HTMLAttributes, ReactNode } from "react";
import { classNames } from "../../lib/format";

export function Card({ className, children, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={classNames("card", className)} {...props}>
      {children}
    </div>
  );
}

export function CardHeader({
  title,
  description,
  eyebrow,
  action,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  eyebrow?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={classNames("card__header", className)}>
      <div className="card__heading">
        {eyebrow ? <span className="eyebrow">{eyebrow}</span> : null}
        <h2 className="card__title">{title}</h2>
        {description ? <p className="card__description">{description}</p> : null}
      </div>
      {action ? <div className="card__action">{action}</div> : null}
    </div>
  );
}

export function MetricCard({
  label,
  value,
  hint,
  icon,
  tone = "neutral",
  footer,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
  tone?: "neutral" | "accent" | "success" | "danger" | "warning" | "info";
  footer?: ReactNode;
}) {
  return (
    <div className={classNames("metric", `metric--${tone}`)}>
      <div className="metric__top">
        <span className="metric__label">{label}</span>
        {icon ? <span className="metric__icon">{icon}</span> : null}
      </div>
      <div className="metric__value">{value}</div>
      {hint ? <div className="metric__hint">{hint}</div> : null}
      {footer ? <div className="metric__footer">{footer}</div> : null}
    </div>
  );
}

export function Panel({
  title,
  action,
  children,
  className,
  flush = false,
}: {
  title?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  flush?: boolean;
}) {
  return (
    <section className={classNames("panel", flush && "panel--flush", className)}>
      {title ? (
        <header className="panel__head">
          <h2 className="panel__title">{title}</h2>
          {action}
        </header>
      ) : null}
      <div className="panel__body">{children}</div>
    </section>
  );
}

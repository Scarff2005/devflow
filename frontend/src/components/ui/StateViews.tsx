import type { ReactNode } from "react";
import { AlertTriangle, Inbox, Loader2, RefreshCw, WifiOff } from "lucide-react";
import { ApiRequestError } from "../../lib/api";
import { classNames } from "../../lib/format";
import { Button } from "./Button";

export function Skeleton({
  width,
  height = 14,
  className,
}: {
  width?: number | string;
  height?: number | string;
  className?: string;
}) {
  return (
    <span
      className={classNames("skeleton", className)}
      style={{ width: width ?? "100%", height }}
      aria-hidden="true"
    />
  );
}

export function PageSkeleton({ metrics = 4, panels = 2 }: { metrics?: number; panels?: number }) {
  return (
    <div className="page-skeleton" aria-busy="true" aria-label="Loading">
      <div className="page-skeleton__head">
        <Skeleton width={92} height={10} />
        <Skeleton width={280} height={30} />
        <Skeleton width={420} height={13} />
      </div>
      <div className="metric-grid">
        {Array.from({ length: metrics }, (_, index) => (
          <div className="metric" key={index}>
            <Skeleton width={90} height={10} />
            <Skeleton width={64} height={30} className="skeleton--gap" />
            <Skeleton width={120} height={11} />
          </div>
        ))}
      </div>
      <div className={classNames("split", panels > 1 && "split--sidebar")}>
        {Array.from({ length: panels }, (_, index) => (
          <div className="card" key={index}>
            <Skeleton width={160} height={14} />
            <Skeleton width="100%" height={120} className="skeleton--gap" />
            <Skeleton width="80%" height={12} />
          </div>
        ))}
      </div>
    </div>
  );
}

export function LoadingBlock({ label = "Loading" }: { label?: string }) {
  return (
    <div className="loading-block" role="status">
      <Loader2 size={18} className="spin" aria-hidden="true" />
      <span>{label}…</span>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
  icon,
  compact = false,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  icon?: ReactNode;
  compact?: boolean;
}) {
  return (
    <div className={classNames("empty", compact && "empty--compact")}>
      <span className="empty__icon" aria-hidden="true">
        {icon ?? <Inbox size={20} />}
      </span>
      <h3>{title}</h3>
      {description ? <p>{description}</p> : null}
      {action ? <div className="empty__action">{action}</div> : null}
    </div>
  );
}

export function ErrorState({
  title = "Could not load this view",
  error,
  onRetry,
}: {
  title?: string;
  error?: unknown;
  onRetry?: () => void;
}) {
  const isNetwork = error instanceof ApiRequestError && error.status === 0;
  const message =
    error instanceof ApiRequestError
      ? error.message
      : error instanceof Error
        ? error.message
        : "An unexpected error occurred while loading data.";
  return (
    <div className="error-state" role="alert">
      <span className="error-state__icon" aria-hidden="true">
        {isNetwork ? <WifiOff size={20} /> : <AlertTriangle size={20} />}
      </span>
      <div>
        <h3>{title}</h3>
        <p>{message}</p>
        {error instanceof ApiRequestError && error.requestId ? (
          <p className="error-state__ref mono">Request {error.requestId}</p>
        ) : null}
        {onRetry ? (
          <Button
            size="sm"
            variant="secondary"
            icon={<RefreshCw size={14} />}
            onClick={onRetry}
            className="error-state__retry"
          >
            Try again
          </Button>
        ) : null}
      </div>
    </div>
  );
}

export function InlineMessage({
  tone = "info",
  children,
}: {
  tone?: "info" | "warning" | "danger" | "success";
  children: ReactNode;
}) {
  return <div className={classNames("inline-message", `inline-message--${tone}`)}>{children}</div>;
}

import type { ReactNode } from "react";
import { classNames, formatNumber, percentage } from "../../lib/format";
import { TONE_COLOR, type Tone } from "../../lib/constants";

export function ProgressBar({
  value,
  tone = "accent",
  size = "md",
  label,
}: {
  value: number;
  tone?: Tone;
  size?: "sm" | "md";
  label?: string;
}) {
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <div
      className={classNames("progress", size === "sm" && "progress--sm")}
      role="progressbar"
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label ?? "Progress"}
    >
      <span
        className="progress__fill"
        style={{ width: `${clamped}%`, background: TONE_COLOR[tone] }}
      />
    </div>
  );
}

export function CompletionRing({
  value,
  size = 128,
  label = "Complete",
  sublabel,
}: {
  value: number;
  size?: number;
  label?: string;
  sublabel?: string;
}) {
  const clamped = Math.max(0, Math.min(100, value));
  const stroke = 8;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  return (
    <div className="completion-ring" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${label}: ${clamped}%`}>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--border)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--accent)"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${(clamped / 100) * circumference} ${circumference}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <div className="completion-ring__label">
        <strong>{clamped}%</strong>
        <span>{sublabel ?? label}</span>
      </div>
    </div>
  );
}

export interface DonutDatum {
  label: string;
  value: number;
  tone?: Tone;
  color?: string;
}

export function DonutChart({
  data,
  total,
  centerLabel,
  size = 156,
}: {
  data: DonutDatum[];
  total?: number;
  centerLabel?: string;
  size?: number;
}) {
  const sum = total ?? data.reduce((accumulator, item) => accumulator + item.value, 0);
  const stroke = 14;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <div className="donut-wrap">
      <div className="donut" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label="Distribution chart">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="var(--border)"
            strokeWidth={stroke}
            opacity={0.55}
          />
          {sum > 0
            ? data
                .filter((item) => item.value > 0)
                .map((item) => {
                  const length = (item.value / sum) * circumference;
                  const dash = `${Math.max(length - 3, 0.5)} ${circumference}`;
                  const element = (
                    <circle
                      key={item.label}
                      cx={size / 2}
                      cy={size / 2}
                      r={radius}
                      fill="none"
                      stroke={item.color ?? TONE_COLOR[item.tone ?? "neutral"]}
                      strokeWidth={stroke}
                      strokeDasharray={dash}
                      strokeDashoffset={-offset}
                      transform={`rotate(-90 ${size / 2} ${size / 2})`}
                    />
                  );
                  offset += length;
                  return element;
                })
            : null}
        </svg>
        <div className="donut__center">
          <strong>{formatNumber(sum)}</strong>
          <span>{centerLabel ?? "total"}</span>
        </div>
      </div>
      <ul className="donut-legend">
        {data.map((item) => (
          <li key={item.label}>
            <span
              className="donut-legend__dot"
              style={{ background: item.color ?? TONE_COLOR[item.tone ?? "neutral"] }}
              aria-hidden="true"
            />
            <span className="donut-legend__label">{item.label}</span>
            <span className="donut-legend__value">{formatNumber(item.value)}</span>
            <span className="donut-legend__pct">{percentage(item.value, sum)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function BarList({
  items,
  emptyLabel = "No data yet",
}: {
  items: Array<{ label: string; value: number; tone?: Tone; color?: string; detail?: ReactNode }>;
  emptyLabel?: string;
}) {
  if (items.length === 0) {
    return <p className="bar-list__empty">{emptyLabel}</p>;
  }
  const max = Math.max(...items.map((item) => item.value), 1);
  return (
    <div className="bar-list">
      {items.map((item) => (
        <div className="bar-list__row" key={item.label}>
          <div className="bar-list__meta">
            <span className="bar-list__label">{item.label}</span>
            <span className="bar-list__value">
              {formatNumber(item.value)}
              {item.detail ? <span className="bar-list__detail">{item.detail}</span> : null}
            </span>
          </div>
          <span className="bar-list__track">
            <span
              className="bar-list__bar"
              style={{
                width: `${Math.max((item.value / max) * 100, item.value > 0 ? 2 : 0)}%`,
                background: item.color ?? TONE_COLOR[item.tone ?? "accent"],
              }}
            />
          </span>
        </div>
      ))}
    </div>
  );
}

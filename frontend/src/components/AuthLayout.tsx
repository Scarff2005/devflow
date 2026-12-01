import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Brand } from "./Brand";

function PipelineIllustration() {
  const stages = ["Scope", "Build", "Review", "Ship"];
  return (
    <div className="auth-pipeline" aria-hidden="true">
      <svg viewBox="0 0 440 150" role="presentation">
        <defs>
          <linearGradient id="pipe-fade" x1="0" x2="1">
            <stop offset="0" stopColor="#e08a4e" stopOpacity="0.15" />
            <stop offset="0.55" stopColor="#e08a4e" stopOpacity="0.9" />
            <stop offset="1" stopColor="#e08a4e" stopOpacity="0.15" />
          </linearGradient>
        </defs>
        <path d="M42 72h356" stroke="#2b323b" strokeWidth="1.5" />
        <path d="M42 72h356" stroke="url(#pipe-fade)" strokeWidth="1.5" strokeDasharray="3 7" />
        {stages.map((stage, index) => {
          const x = 42 + index * 118;
          const active = index < 2;
          return (
            <g key={stage}>
              <circle
                cx={x}
                cy="72"
                r="15"
                fill={active ? "#221a14" : "#151a20"}
                stroke={active ? "#e08a4e" : "#37404b"}
                strokeWidth="1.5"
              />
              <circle cx={x} cy="72" r="4" fill={active ? "#e08a4e" : "#4b5563"} />
              <text
                x={x}
                y="112"
                textAnchor="middle"
                fill="#8b939e"
                fontSize="9.5"
                fontFamily="'JetBrains Mono Variable', monospace"
                letterSpacing="1.6"
              >
                {stage.toUpperCase()}
              </text>
            </g>
          );
        })}
        <path
          d="M160 72c0-22 18-34 39-34h31"
          fill="none"
          stroke="#37404b"
          strokeWidth="1"
          strokeDasharray="2 5"
        />
        <path
          d="M160 72c0 22 18 34 39 34h31"
          fill="none"
          stroke="#37404b"
          strokeWidth="1"
          strokeDasharray="2 5"
        />
        <rect x="230" y="28" width="92" height="20" rx="4" fill="#151a20" stroke="#2b323b" />
        <text x="276" y="41" textAnchor="middle" fill="#646d78" fontSize="8.5" fontFamily="'JetBrains Mono Variable', monospace">
          feature/flow
        </text>
        <rect x="230" y="96" width="92" height="20" rx="4" fill="#151a20" stroke="#2b323b" />
        <text x="276" y="109" textAnchor="middle" fill="#646d78" fontSize="8.5" fontFamily="'JetBrains Mono Variable', monospace">
          pull_request
        </text>
      </svg>
    </div>
  );
}

export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="auth">
      <aside className="auth__aside">
        <Link to="/" className="auth__brand" aria-label="DevFlow home">
          <Brand />
        </Link>
        <div className="auth__statement">
          <span className="eyebrow">Software delivery, in one place</span>
          <h1>
            Ship deliberately.
            <br />
            Learn visibly.
          </h1>
          <p>
            DevFlow joins the board, the sprint, the review and the release into one
            workspace — with an audit trail you can actually read.
          </p>
        </div>
        <PipelineIllustration />
        <div className="auth__aside-footer">
          <span className="mono">LOCAL-FIRST</span>
          <span>Your data stays in your SQL Server instance.</span>
        </div>
      </aside>
      <main className="auth__main">
        <div className="auth__panel">{children}</div>
        <p className="auth__legal mono">DEVFLOW · DELIVERY OS · v0.1.0</p>
      </main>
    </div>
  );
}

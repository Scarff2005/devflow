import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowRight, LockKeyhole, ShieldCheck } from "lucide-react";
import { AuthLayout } from "../components/AuthLayout";
import { Button } from "../components/ui/Button";
import { Field, FormAlert, Input, PasswordInput } from "../components/ui/Form";
import { useSession } from "../context/SessionContext";
import { useDocumentTitle } from "../lib/hooks";
import { ApiRequestError } from "../lib/api";

export function LoginPage() {
  useDocumentTitle("Sign in");
  const session = useSession();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const nextParam = searchParams.get("next");
  const next = nextParam && nextParam.startsWith("/") && !nextParam.startsWith("//")
    ? nextParam
    : "/workspaces";
  const invite = searchParams.get("invite");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<unknown>(null);
  const [submitting, setSubmitting] = useState(false);

  if (session.isAuthenticated) {
    return <Navigate to={next} replace />;
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await session.signIn(email.trim(), password);
      navigate(next, { replace: true });
    } catch (caught) {
      setError(caught);
      setSubmitting(false);
    }
  };

  const fillDemo = () => {
    setEmail("owner@devflow.local");
    setPassword("Demo!Pass2026");
    setError(null);
  };

  const fieldError = (field: string) =>
    error instanceof ApiRequestError ? error.fieldError(field) : undefined;

  return (
    <AuthLayout>
      <div className="auth-form">
        <div className="auth-form__head">
          <span className="eyebrow">Welcome back</span>
          <h2>Sign in to DevFlow</h2>
          <p>Use your workspace account to pick up where the team left off.</p>
        </div>

        {invite ? (
          <div className="auth-callout">
            <ShieldCheck size={16} aria-hidden="true" />
            <p>You have an invitation waiting. Sign in to accept it.</p>
          </div>
        ) : null}

        <FormAlert error={error} title="Could not sign in" />

        <form onSubmit={submit} className="form" noValidate>
          <Field label="Email address" htmlFor="login-email" error={fieldError("email")}>
            <Input
              id="login-email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="you@company.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
              autoFocus
            />
          </Field>
          <Field label="Password" htmlFor="login-password" error={fieldError("password")}>
            <PasswordInput
              id="login-password"
              name="password"
              autoComplete="current-password"
              placeholder="Enter your password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </Field>
          <Button
            type="submit"
            variant="primary"
            block
            loading={submitting}
            iconAfter={<ArrowRight size={15} />}
          >
            Sign in
          </Button>
        </form>

        <div className="demo-credentials">
          <div className="demo-credentials__head">
            <span className="demo-credentials__label">
              <LockKeyhole size={13} aria-hidden="true" />
              Seeded demo account
            </span>
            <button type="button" className="text-button" onClick={fillDemo}>
              Fill credentials
            </button>
          </div>
          <dl className="demo-credentials__grid mono">
            <div>
              <dt>email</dt>
              <dd>owner@devflow.local</dd>
            </div>
            <div>
              <dt>password</dt>
              <dd>Demo!Pass2026</dd>
            </div>
          </dl>
          <p className="demo-credentials__note">
            Local development data only. Never use these credentials for a real deployment.
          </p>
        </div>

        <p className="auth-form__switch">
          New to DevFlow? <Link to={invite ? `/register?invite=${encodeURIComponent(invite)}` : "/register"}>Create an account</Link>
        </p>
      </div>
    </AuthLayout>
  );
}

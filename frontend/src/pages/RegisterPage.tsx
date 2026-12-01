import { useMemo, useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowRight, Check, Circle, Mail } from "lucide-react";
import { AuthLayout } from "../components/AuthLayout";
import { Button } from "../components/ui/Button";
import { Field, FormAlert, Input, PasswordInput } from "../components/ui/Form";
import { useSession } from "../context/SessionContext";
import { useDocumentTitle } from "../lib/hooks";
import { ApiRequestError } from "../lib/api";
import { classNames } from "../lib/format";

export function RegisterPage() {
  useDocumentTitle("Create account");
  const session = useSession();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const invitationToken = searchParams.get("invite") ?? undefined;

  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<unknown>(null);
  const [submitting, setSubmitting] = useState(false);

  const policy = useMemo(
    () => [
      { label: "At least 10 characters", met: password.length >= 10 },
      { label: "Upper and lower case", met: /[A-Z]/.test(password) && /[a-z]/.test(password) },
      { label: "A number", met: /\d/.test(password) },
      { label: "A symbol", met: /[^A-Za-z0-9\s]/.test(password) },
      { label: "No spaces", met: password.length > 0 && !/\s/.test(password) },
    ],
    [password],
  );
  const policyMet = policy.every((rule) => rule.met);

  if (session.isAuthenticated) {
    return <Navigate to="/workspaces" replace />;
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (password !== confirmPassword) {
      setError(new Error("The passwords do not match."));
      return;
    }
    if (!policyMet) {
      setError(new Error("Choose a password that meets every requirement."));
      return;
    }
    setSubmitting(true);
    try {
      await session.signUp({
        displayName: displayName.trim(),
        email: email.trim(),
        password,
        confirmPassword,
        invitationToken,
      });
      navigate("/workspaces", { replace: true });
    } catch (caught) {
      setError(caught);
      setSubmitting(false);
    }
  };

  const fieldError = (field: string) =>
    error instanceof ApiRequestError ? error.fieldError(field) : undefined;

  return (
    <AuthLayout>
      <div className="auth-form">
        <div className="auth-form__head">
          <span className="eyebrow">Start with a clean slate</span>
          <h2>Create your account</h2>
          <p>Set up your profile, then create or join a delivery workspace.</p>
        </div>

        {invitationToken ? (
          <div className="auth-callout">
            <Mail size={16} aria-hidden="true" />
            <p>Your invitation will be accepted when this account is created.</p>
          </div>
        ) : null}

        <FormAlert error={error} title="Could not create the account" />

        <form onSubmit={submit} className="form" noValidate>
          <Field label="Display name" htmlFor="register-name" error={fieldError("displayName")}>
            <Input
              id="register-name"
              name="name"
              autoComplete="name"
              placeholder="Naledi Mokoena"
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              required
              autoFocus
            />
          </Field>
          <Field label="Work email" htmlFor="register-email" error={fieldError("email")}>
            <Input
              id="register-email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="you@company.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </Field>
          <div className="form-row">
            <Field label="Password" htmlFor="register-password" error={fieldError("password")}>
              <PasswordInput
                id="register-password"
                name="password"
                autoComplete="new-password"
                placeholder="Create a password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
            </Field>
            <Field
              label="Confirm password"
              htmlFor="register-confirm"
              error={fieldError("confirmPassword")}
            >
              <PasswordInput
                id="register-confirm"
                name="confirmPassword"
                autoComplete="new-password"
                placeholder="Repeat the password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                required
              />
            </Field>
          </div>

          <div className="password-policy" aria-label="Password requirements">
            {policy.map((rule) => (
              <span
                key={rule.label}
                className={classNames("password-policy__item", rule.met && "is-met")}
              >
                {rule.met ? <Check size={12} /> : <Circle size={9} />}
                {rule.label}
              </span>
            ))}
          </div>

          <Button
            type="submit"
            variant="primary"
            block
            loading={submitting}
            iconAfter={<ArrowRight size={15} />}
          >
            Create account
          </Button>
        </form>

        <p className="auth-form__switch">
          Already have an account?{" "}
          <Link
            to={
              invitationToken
                ? `/login?invite=${encodeURIComponent(invitationToken)}&next=${encodeURIComponent(`/invitations/${invitationToken}`)}`
                : "/login"
            }
          >
            Sign in
          </Link>
        </p>
      </div>
    </AuthLayout>
  );
}

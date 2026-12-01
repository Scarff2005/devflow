import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  Check,
  KeyRound,
  LockKeyhole,
  LogOut,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { PageHeader } from "../components/ui/Page";
import { Card, CardHeader } from "../components/ui/Card";
import { Avatar } from "../components/ui/Avatar";
import { Badge, RoleBadge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { Field, FormAlert, Input, PasswordInput } from "../components/ui/Form";
import { useSession } from "../context/SessionContext";
import { useWorkspace } from "../context/WorkspaceContext";
import { useToast } from "../context/ToastContext";
import { useDocumentTitle } from "../lib/hooks";
import { authApi } from "../lib/api";
import { formatDate } from "../lib/format";

export function ProfilePage() {
  useDocumentTitle("Profile");
  const session = useSession();
  const { membership } = useWorkspace();
  const toast = useToast();
  const user = session.user;

  const [displayName, setDisplayName] = useState(user?.displayName ?? "");
  const [jobTitle, setJobTitle] = useState(user?.jobTitle ?? "");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordError, setPasswordError] = useState<unknown>(null);
  const [passwordDone, setPasswordDone] = useState(false);

  const profile = useMutation({
    mutationFn: () =>
      authApi.updateProfile({
        displayName: displayName.trim(),
        jobTitle: jobTitle.trim() || undefined,
      }),
    onSuccess: async () => {
      await session.refresh();
      toast.success("Profile updated");
    },
  });

  const password = useMutation({
    mutationFn: () =>
      authApi.changePassword({
        currentPassword,
        newPassword,
        confirmPassword,
      }),
    onSuccess: async () => {
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordError(null);
      setPasswordDone(true);
      toast.success("Password changed", "All sessions were ended. Sign in again.");
      // The server expires every session for this account, including this one.
      await session.signOut().catch(() => undefined);
      window.location.assign("/login");
    },
    onError: (error) => {
      setPasswordDone(false);
      setPasswordError(error);
    },
  });

  const submitPassword = () => {
    setPasswordDone(false);
    setPasswordError(null);
    if (newPassword !== confirmPassword) {
      setPasswordError(new Error("The new passwords do not match."));
      return;
    }
    if (newPassword.length < 10) {
      setPasswordError(new Error("The new password must be at least 10 characters."));
      return;
    }
    password.mutate();
  };

  const handleSignOut = async () => {
    await session.signOut();
    window.location.assign("/login");
  };

  if (!user) return null;

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="Account"
        title="Your profile"
        description="How you appear to the rest of the workspace, and how your session is protected."
        actions={
          <Button variant="ghost" icon={<LogOut size={15} />} onClick={handleSignOut}>
            Sign out
          </Button>
        }
      />

      <div className="profile-hero">
        <Avatar name={user.displayName} size="lg" />
        <div className="profile-hero__identity">
          <h2>{user.displayName}</h2>
          <p>{user.jobTitle || "No job title set"}</p>
          <span className="mono">{user.email}</span>
        </div>
        <div className="profile-hero__meta">
          <RoleBadge role={membership.role} />
          <span className="muted-text">Member since {formatDate(user.createdAt)}</span>
        </div>
      </div>

      <div className="split">
        <Card>
          <CardHeader
            eyebrow="Identity"
            title="Profile details"
            description="Your display name is shown on comments, activity and assignments."
          />
          <FormAlert error={profile.error} title="Could not save your profile" />
          <form
            className="form"
            onSubmit={(event) => {
              event.preventDefault();
              profile.mutate();
            }}
          >
            <Field label="Display name" htmlFor="profile-name" required>
              <Input
                id="profile-name"
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                required
              />
            </Field>
            <Field label="Job title" htmlFor="profile-job" hint="Optional. For example, Staff Engineer.">
              <Input
                id="profile-job"
                value={jobTitle}
                onChange={(event) => setJobTitle(event.target.value)}
                maxLength={120}
              />
            </Field>
            <Field label="Email address" htmlFor="profile-email" hint="Email changes are not supported in this build.">
              <Input id="profile-email" value={user.email} disabled />
            </Field>
            <div className="form-actions">
              <span className="muted-text">
                <UserRound size={12} /> Account #{user.id}
              </span>
              <Button type="submit" variant="primary" loading={profile.isPending}>
                Save profile
              </Button>
            </div>
          </form>
        </Card>

        <Card>
          <CardHeader
            eyebrow="Security"
            title="Password"
            description="Passwords are hashed with BCrypt at rest and never returned by the API."
          />
          <FormAlert error={passwordError} title="Could not change the password" />
          {passwordDone ? (
            <div className="inline-message inline-message--success">
              <Check size={14} /> Password changed. Your current session stays signed in.
            </div>
          ) : null}
          <form
            className="form"
            onSubmit={(event) => {
              event.preventDefault();
              submitPassword();
            }}
          >
            <Field label="Current password" htmlFor="profile-current" required>
              <PasswordInput
                id="profile-current"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(event) => setCurrentPassword(event.target.value)}
                required
              />
            </Field>
            <Field
              label="New password"
              htmlFor="profile-new"
              required
              hint="At least 10 characters, upper and lower case, a number and a symbol."
            >
              <PasswordInput
                id="profile-new"
                autoComplete="new-password"
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                required
              />
            </Field>
            <Field label="Confirm new password" htmlFor="profile-confirm" required>
              <PasswordInput
                id="profile-confirm"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                required
              />
            </Field>
            <Button
              type="submit"
              variant="secondary"
              icon={<KeyRound size={15} />}
              loading={password.isPending}
            >
              Change password
            </Button>
          </form>
        </Card>
      </div>

      <div className="split">
        <Card>
          <CardHeader
            eyebrow="Access"
            title="Workspaces"
            description="Your membership and role in each workspace."
            action={
              <Link to="/workspaces" className="text-link">
                Switch workspace
              </Link>
            }
          />
          <ul className="membership-list">
            {session.workspaces.map((membership) => (
              <li key={membership.id}>
                <span className="membership-list__mark">{membership.name.slice(0, 1)}</span>
                <span className="membership-list__body">
                  <strong>{membership.name}</strong>
                  <small className="mono">/{membership.slug}</small>
                </span>
                <RoleBadge role={membership.role} />
              </li>
            ))}
          </ul>
        </Card>

        <Card>
          <CardHeader
            eyebrow="Session"
            title="How sign-in works"
            description="This build uses a server-side session, not a token in local storage."
          />
          <ul className="check-list">
            <li>
              <ShieldCheck size={15} />
              <span>
                The <span className="mono">DEVFLOW_SESSION</span> cookie is HttpOnly,
                SameSite=Lax, and scoped to the app.
              </span>
            </li>
            <li>
              <LockKeyhole size={15} />
              <span>
                State-changing requests require a CSRF token stored in the{" "}
                <span className="mono">XSRF-TOKEN</span> cookie and sent as{" "}
                <span className="mono">X-XSRF-TOKEN</span>.
              </span>
            </li>
            <li>
              <ShieldCheck size={15} />
              <span>
                Login attempts are rate-limited per client, and every workspace request is
                re-authorised on the server.
              </span>
            </li>
          </ul>
          <p className="panel-footnote">
            <Badge tone="neutral">Local build</Badge> Cookies are not marked Secure in local
            development; set <span className="mono">SESSION_COOKIE_SECURE=true</span> behind
            HTTPS.
          </p>
          <Button variant="ghost" icon={<LogOut size={14} />} onClick={handleSignOut}>
            Sign out of DevFlow
          </Button>
        </Card>
      </div>
    </div>
  );
}

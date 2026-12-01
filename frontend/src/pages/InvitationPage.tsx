import { useMutation, useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowRight, CheckCircle2, Mail, ShieldCheck, XCircle } from "lucide-react";
import { AuthLayout } from "../components/AuthLayout";
import { Button } from "../components/ui/Button";
import { RoleBadge } from "../components/ui/Badge";
import { Avatar } from "../components/ui/Avatar";
import { FormAlert } from "../components/ui/Form";
import { ErrorState } from "../components/ui/StateViews";
import { useSession } from "../context/SessionContext";
import { useToast } from "../context/ToastContext";
import { useDocumentTitle } from "../lib/hooks";
import { invitationApi } from "../lib/api";
import { formatDate } from "../lib/format";

export function InvitationPage() {
  useDocumentTitle("Workspace invitation");
  const { token = "" } = useParams();
  const session = useSession();
  const toast = useToast();
  const navigate = useNavigate();

  const previewQuery = useQuery({
    queryKey: ["invitation", token],
    queryFn: () => invitationApi.preview(token),
    enabled: Boolean(token),
    retry: false,
  });

  const accept = useMutation({
    mutationFn: () => invitationApi.accept(token),
    onSuccess: async (result) => {
      await session.refresh();
      toast.success("Invitation accepted", `You joined ${result.workspaceName}.`);
      navigate(`/w/${result.workspaceId}/dashboard`, { replace: true });
    },
  });

  const preview = previewQuery.data;
  const loginHref = `/login?next=${encodeURIComponent(`/invitations/${token}`)}&invite=${encodeURIComponent(token)}`;
  const registerHref = `/register?invite=${encodeURIComponent(token)}`;

  const switchAccount = async () => {
    await session.signOut();
    navigate(loginHref, { replace: true });
  };

  return (
    <AuthLayout>
      <div className="auth-form">
        <div className="auth-form__head">
          <span className="eyebrow">Workspace invitation</span>
          <h2>Join the team</h2>
          <p>Invitations are single-use and tied to the email address they were issued to.</p>
        </div>

        {previewQuery.isPending ? (
          <div className="loading-block">Checking the invitation…</div>
        ) : previewQuery.isError ? (
          <ErrorState
            title="This invitation is not available"
            error={previewQuery.error}
            onRetry={() => void previewQuery.refetch()}
          />
        ) : preview ? (
          <>
            <div className="invitation-card">
              <span className="invitation-card__mark">
                {preview.workspaceName.slice(0, 1).toUpperCase()}
              </span>
              <div className="invitation-card__body">
                <span className="eyebrow">You are invited to</span>
                <h3>{preview.workspaceName}</h3>
                <p className="mono">/{preview.workspaceSlug}</p>
              </div>
              <RoleBadge role={preview.role} />
            </div>

            <dl className="invitation-facts">
              <div>
                <dt>Issued to</dt>
                <dd className="mono">{preview.email}</dd>
              </div>
              <div>
                <dt>Expires</dt>
                <dd>{formatDate(preview.expiresAt)}</dd>
              </div>
            </dl>

            {preview.accepted ? (
              <div className="inline-message inline-message--success">
                <CheckCircle2 size={14} /> This invitation has already been used.
                {session.isAuthenticated ? (
                  <Link to="/workspaces" className="text-link">
                    Go to your workspaces <ArrowRight size={12} />
                  </Link>
                ) : null}
              </div>
            ) : preview.expired ? (
              <div className="inline-message inline-message--danger">
                <XCircle size={14} /> This invitation expired. Ask a workspace owner to send a
                new one.
              </div>
            ) : session.isAuthenticated ? (
              <>
                <div className="auth-callout">
                  <Avatar name={session.user?.displayName} size="sm" />
                  <p>
                    Signed in as <strong>{session.user?.email}</strong>. The invitation must
                    match this address.
                  </p>
                </div>
                <FormAlert error={accept.error} title="Could not accept the invitation" />
                <Button
                  variant="primary"
                  block
                  loading={accept.isPending}
                  onClick={() => accept.mutate()}
                  icon={<ShieldCheck size={15} />}
                >
                  Join {preview.workspaceName}
                </Button>
                <button type="button" className="text-button auth-form__center" onClick={switchAccount}>
                  Use a different account
                </button>
              </>
            ) : (
              <>
                <div className="auth-callout">
                  <Mail size={16} />
                  <p>Sign in or create an account to accept this invitation.</p>
                </div>
                <div className="auth-actions">
                  <Link to={registerHref} className="btn btn--primary btn--block">
                    <span>Create an account</span>
                    <ArrowRight size={15} />
                  </Link>
                  <Link to={loginHref} className="btn btn--secondary btn--block">
                    Sign in to accept
                  </Link>
                </div>
              </>
            )}

            <p className="auth-form__switch">
              <Link to="/login">Back to sign in</Link>
            </p>
          </>
        ) : null}
      </div>
    </AuthLayout>
  );
}

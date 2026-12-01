import { useEffect } from "react";
import { Navigate, Outlet, Route, Routes, useLocation, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { Brand } from "./components/Brand";
import { AppShell } from "./components/AppShell";
import { Button } from "./components/ui/Button";
import { ErrorState } from "./components/ui/StateViews";
import { SessionProvider, useSession } from "./context/SessionContext";
import { ToastProvider } from "./context/ToastContext";
import { WorkspaceProvider } from "./context/WorkspaceContext";
import { useNotificationStream } from "./lib/hooks";
import { workspaceApi } from "./lib/api";
import { LoginPage } from "./pages/LoginPage";
import { RegisterPage } from "./pages/RegisterPage";
import { WorkspaceSelectPage } from "./pages/WorkspaceSelectPage";
import { DashboardPage } from "./pages/DashboardPage";
import { ProjectsPage } from "./pages/ProjectsPage";
import { ProjectOverviewPage } from "./pages/ProjectOverviewPage";
import { BoardPage } from "./pages/BoardPage";
import { TaskDetailPage } from "./pages/TaskDetailPage";
import { TaskCreatePage } from "./pages/TaskCreatePage";
import { TaskEditPage } from "./pages/TaskEditPage";
import { SprintsPage } from "./pages/SprintsPage";
import { AnalyticsPage } from "./pages/AnalyticsPage";
import { ProjectSettingsPage } from "./pages/ProjectSettingsPage";
import { TeamPage } from "./pages/TeamPage";
import { GithubSettingsPage } from "./pages/GithubSettingsPage";
import { RepositoryPage } from "./pages/RepositoryPage";
import { NotificationsPage } from "./pages/NotificationsPage";
import { ProfilePage } from "./pages/ProfilePage";
import { WorkspaceSettingsPage } from "./pages/WorkspaceSettingsPage";
import { InvitationPage } from "./pages/InvitationPage";
import { NotFoundPage } from "./pages/NotFoundPage";
import type { Workspace } from "./types/api";

function BootScreen({ label = "Opening DevFlow" }: { label?: string }) {
  return (
    <div className="boot">
      <Brand />
      <span className="boot__status">
        <Loader2 size={15} className="spin" /> {label}…
      </span>
    </div>
  );
}

function RequireAuth() {
  const session = useSession();
  const location = useLocation();

  if (session.isLoading) {
    return <BootScreen />;
  }

  if (!session.isAuthenticated) {
    const next = encodeURIComponent(`${location.pathname}${location.search}`);
    return <Navigate to={`/login?next=${next}`} replace />;
  }

  return <Outlet />;
}

function RootRedirect() {
  const session = useSession();
  if (session.isLoading) return <BootScreen />;
  if (!session.isAuthenticated) return <Navigate to="/login" replace />;
  const last = window.localStorage.getItem("devflow.lastWorkspace");
  const known = session.workspaces.find(
    (workspace) => workspace.slug === last || String(workspace.id) === last,
  );
  if (known) return <Navigate to={`/w/${known.slug}/dashboard`} replace />;
  return <Navigate to="/workspaces" replace />;
}

function WorkspaceUnavailable() {
  const session = useSession();
  return (
    <div className="boot">
      <Brand />
      <div className="boot__panel">
        <h1>Workspace not available</h1>
        <p>
          This workspace does not exist, or your account is not a member. DevFlow does not
          reveal which of the two applies.
        </p>
        <div className="button-row">
          <Button variant="primary" onClick={() => window.location.assign("/workspaces")}>
            Choose a workspace
          </Button>
          <Button
            variant="ghost"
            onClick={async () => {
              await session.signOut();
              window.location.assign("/login");
            }}
          >
            Sign out
          </Button>
        </div>
      </div>
    </div>
  );
}

function WorkspaceLayout() {
  const { workspaceKey = "" } = useParams();
  const session = useSession();
  const membership = session.workspaces.find(
    (workspace) => workspace.slug === workspaceKey || String(workspace.id) === workspaceKey,
  );

  const workspaceQuery = useQuery<Workspace>({
    queryKey: ["workspace", membership?.id, "detail"],
    queryFn: () => workspaceApi.get(membership?.id as number),
    enabled: Boolean(membership?.id),
  });

  useNotificationStream(Boolean(membership));

  useEffect(() => {
    if (workspaceQuery.data) {
      window.localStorage.setItem("devflow.lastWorkspace", workspaceQuery.data.slug);
    }
  }, [workspaceQuery.data]);

  if (!membership) {
    return <WorkspaceUnavailable />;
  }

  if (workspaceQuery.isPending) {
    return <BootScreen label="Loading workspace" />;
  }

  if (workspaceQuery.isError) {
    return (
      <div className="boot">
        <Brand />
        <div className="boot__panel">
          <ErrorState
            title="Could not load this workspace"
            error={workspaceQuery.error}
            onRetry={() => void workspaceQuery.refetch()}
          />
        </div>
      </div>
    );
  }

  return (
    <WorkspaceProvider workspace={workspaceQuery.data} membership={membership}>
      <AppShell />
    </WorkspaceProvider>
  );
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/invitations/:token" element={<InvitationPage />} />

      <Route element={<RequireAuth />}>
        <Route path="/workspaces" element={<WorkspaceSelectPage />} />
        <Route path="/w/:workspaceKey" element={<WorkspaceLayout />}>
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<DashboardPage />} />
          <Route path="projects" element={<ProjectsPage />} />
          <Route path="projects/:projectId" element={<ProjectOverviewPage />} />
          <Route path="projects/:projectId/board" element={<BoardPage />} />
          <Route path="projects/:projectId/sprints" element={<SprintsPage />} />
          <Route path="projects/:projectId/analytics" element={<AnalyticsPage />} />
          <Route path="projects/:projectId/settings" element={<ProjectSettingsPage />} />
          <Route path="projects/:projectId/tasks/new" element={<TaskCreatePage />} />
          <Route path="projects/:projectId/tasks/:taskId" element={<TaskDetailPage />} />
          <Route path="projects/:projectId/tasks/:taskId/edit" element={<TaskEditPage />} />
          <Route path="team" element={<TeamPage />} />
          <Route path="github" element={<GithubSettingsPage />} />
          <Route path="github/repositories/:repositoryId" element={<RepositoryPage />} />
          <Route path="notifications" element={<NotificationsPage />} />
          <Route path="profile" element={<ProfilePage />} />
          <Route path="settings" element={<WorkspaceSettingsPage />} />
        </Route>
      </Route>

      <Route path="/" element={<RootRedirect />} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <SessionProvider>
        <AppRoutes />
      </SessionProvider>
    </ToastProvider>
  );
}

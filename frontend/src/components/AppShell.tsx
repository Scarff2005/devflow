import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  Bell,
  Building2,
  ChevronDown,
  ChevronsUpDown,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Settings,
  UserRound,
  Users,
  X,
} from "lucide-react";
import { Brand, GitHubMark } from "./Brand";
import { Avatar } from "./ui/Avatar";
import { Badge } from "./ui/Badge";
import { Dropdown, DropdownItem, DropdownLabel, DropdownSeparator } from "./ui/Dropdown";
import { useSession } from "../context/SessionContext";
import { useWorkspace } from "../context/WorkspaceContext";
import { useNotificationStream } from "../lib/hooks";
import { notificationApi } from "../lib/api";
import { classNames, roleLabel } from "../lib/format";

const SECTION_LABELS: Record<string, string> = {
  dashboard: "Dashboard",
  projects: "Projects",
  team: "Team",
  github: "GitHub",
  notifications: "Notifications",
  settings: "Settings",
  profile: "Profile",
  board: "Board",
  sprints: "Sprints",
  analytics: "Analytics",
  tasks: "Tasks",
};

function SidebarNavLink({
  to,
  icon,
  label,
  end = false,
  badge,
}: {
  to: string;
  icon: React.ReactNode;
  label: string;
  end?: boolean;
  badge?: number;
}) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) => classNames("sidebar__link", isActive && "is-active")}
    >
      <span className="sidebar__link-icon">{icon}</span>
      <span className="sidebar__link-label">{label}</span>
      {badge ? <span className="sidebar__badge">{badge > 99 ? "99+" : badge}</span> : null}
    </NavLink>
  );
}

export function AppShell() {
  const { workspace, membership, projects, projectsLoading } = useWorkspace();
  const { workspaces, user, signOut } = useSession();
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  useNotificationStream(Boolean(user));

  const unreadQuery = useQuery({
    queryKey: ["notifications", "unread"],
    queryFn: notificationApi.unreadCount,
    staleTime: 30_000,
    refetchInterval: 60_000,
  });
  const unread = unreadQuery.data?.count ?? 0;

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  const projectMatch = location.pathname.match(/\/projects\/(\d+)/);
  const project = projectMatch
    ? projects.find((candidate) => candidate.id === Number(projectMatch[1]))
    : undefined;
  const tail = location.pathname.split("/").filter(Boolean).pop() ?? "dashboard";
  const onRepository = location.pathname.includes("/github/repositories/");
  const sectionLabel = onRepository
    ? "Repository"
    : project
      ? `${project.name}${SECTION_LABELS[tail] && tail !== String(project.id) ? ` / ${SECTION_LABELS[tail]}` : ""}`
      : (SECTION_LABELS[tail] ?? "Workspace");

  const handleSignOut = async () => {
    await signOut();
    navigate("/login", { replace: true });
  };

  const side = (
    <aside className={classNames("sidebar", mobileOpen && "sidebar--open")} aria-label="Primary">
      <div className="sidebar__top">
        <Link to={`/w/${workspace.slug}/dashboard`} className="sidebar__brand">
          <Brand />
        </Link>
        <button
          type="button"
          className="sidebar__mobile-close"
          aria-label="Close navigation"
          onClick={() => setMobileOpen(false)}
        >
          <X size={18} />
        </button>
      </div>

      <Dropdown
        className="workspace-switcher"
        align="start"
        label="Switch workspace"
        trigger={
          <span className="workspace-switcher__trigger">
            <span className="workspace-switcher__mark" aria-hidden="true">
              {workspace.name.slice(0, 1).toUpperCase()}
            </span>
            <span className="workspace-switcher__text">
              <span className="workspace-switcher__name">{workspace.name}</span>
              <span className="workspace-switcher__role">{roleLabel(membership.role)}</span>
            </span>
            <ChevronsUpDown size={14} className="workspace-switcher__chevron" />
          </span>
        }
      >
        {(close) => (
          <>
            <DropdownLabel>Workspaces</DropdownLabel>
            {workspaces.map((item) => (
              <Link
                key={item.id}
                to={`/w/${item.slug}/dashboard`}
                className={classNames(
                  "dropdown__item",
                  item.id === workspace.id && "is-current",
                )}
                onClick={close}
              >
                <span className="workspace-menu__mark">{item.name.slice(0, 1)}</span>
                <span className="workspace-menu__text">
                  <span>{item.name}</span>
                  <small>{roleLabel(item.role)}</small>
                </span>
              </Link>
            ))}
            <DropdownSeparator />
            <Link to="/workspaces" className="dropdown__item" onClick={close}>
              <Building2 size={15} />
              <span>All workspaces</span>
            </Link>
            <Link to="/workspaces?create=1" className="dropdown__item" onClick={close}>
              <Plus size={15} />
              <span>New workspace</span>
            </Link>
          </>
        )}
      </Dropdown>

      <nav className="sidebar__nav">
        <div className="sidebar__group">
          <span className="sidebar__label">Workspace</span>
          <SidebarNavLink
            to={`/w/${workspace.slug}/dashboard`}
            icon={<LayoutDashboard size={16} />}
            label="Dashboard"
            end
          />
          <NavLink
            to={`/w/${workspace.slug}/projects`}
            className={classNames(
              "sidebar__link",
              location.pathname === `/w/${workspace.slug}/projects` && "is-active",
            )}
          >
            <span className="sidebar__link-icon">
              <FolderKanban size={16} />
            </span>
            <span className="sidebar__link-label">Projects</span>
            {projectsLoading ? null : <span className="sidebar__count">{projects.length}</span>}
          </NavLink>
          <SidebarNavLink
            to={`/w/${workspace.slug}/team`}
            icon={<Users size={16} />}
            label="Team"
          />
          <SidebarNavLink
            to={`/w/${workspace.slug}/github`}
            icon={<GitHubMark size={16} />}
            label="GitHub"
          />
          <SidebarNavLink
            to={`/w/${workspace.slug}/notifications`}
            icon={<Bell size={16} />}
            label="Notifications"
            badge={unread}
          />
        </div>

        <div className="sidebar__group sidebar__group--projects">
          <span className="sidebar__label">
            Projects
            <Link to={`/w/${workspace.slug}/projects`} className="sidebar__label-link">
              All
            </Link>
          </span>
          {projectsLoading ? (
            <div className="sidebar__projects-skeleton">
              <span />
              <span />
              <span />
            </div>
          ) : projects.length === 0 ? (
            <p className="sidebar__empty">No projects yet.</p>
          ) : (
            projects.slice(0, 6).map((item) => (
              <NavLink
                key={item.id}
                to={`/w/${workspace.slug}/projects/${item.id}`}
                className={({ isActive }) =>
                  classNames("sidebar__project", isActive && "is-active")
                }
              >
                <span className="sidebar__project-key mono">{item.key}</span>
                <span className="sidebar__project-name">{item.name}</span>
              </NavLink>
            ))
          )}
        </div>

        <div className="sidebar__group sidebar__group--bottom">
          <SidebarNavLink
            to={`/w/${workspace.slug}/settings`}
            icon={<Settings size={16} />}
            label="Workspace settings"
          />
        </div>
      </nav>

      <div className="sidebar__footer">
        <Dropdown
          align="start"
          className="user-switcher"
          label="Account menu"
          trigger={
            <span className="user-switcher__trigger">
              <Avatar name={user?.displayName} size="sm" />
              <span className="user-switcher__text">
                <span className="user-switcher__name">{user?.displayName ?? "Signed in"}</span>
                <span className="user-switcher__email">{user?.email}</span>
              </span>
              <ChevronsUpDown size={14} />
            </span>
          }
        >
          {(close) => (
            <>
              <DropdownLabel>Signed in</DropdownLabel>
              <Link
                to={`/w/${workspace.slug}/profile`}
                className="dropdown__item"
                onClick={close}
              >
                <UserRound size={15} />
                <span>Your profile</span>
              </Link>
              <DropdownSeparator />
              <DropdownItem icon={<LogOut size={15} />} onClick={handleSignOut}>
                Sign out
              </DropdownItem>
            </>
          )}
        </Dropdown>
        <span className="sidebar__build mono">v0.1.0 · local</span>
      </div>
    </aside>
  );

  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link">
        Skip to content
      </a>
      {mobileOpen ? (
        <button
          type="button"
          className="sidebar-backdrop"
          aria-label="Close navigation"
          onClick={() => setMobileOpen(false)}
        />
      ) : null}
      {side}
      <div className="app-main">
        <header className="topbar">
          <div className="topbar__left">
            <button
              type="button"
              className="topbar__menu"
              aria-label="Open navigation"
              onClick={() => setMobileOpen(true)}
            >
              <Menu size={18} />
            </button>
            <div className="breadcrumbs" aria-label="Breadcrumb">
              <Link to={`/w/${workspace.slug}/dashboard`} className="breadcrumbs__root">
                {workspace.name}
              </Link>
              <ChevronDown size={12} className="breadcrumbs__sep" aria-hidden="true" />
              <span className="breadcrumbs__current">{sectionLabel}</span>
            </div>
          </div>
          <div className="topbar__right">
            <Badge tone={membership.role === "WORKSPACE_OWNER" ? "accent" : "neutral"} mono>
              {roleLabel(membership.role)}
            </Badge>
            <Link
              to={`/w/${workspace.slug}/notifications`}
              className="topbar__icon-link"
              aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
            >
              <Bell size={17} />
              {unread ? <span className="topbar__dot">{unread > 9 ? "9+" : unread}</span> : null}
            </Link>
            <Link
              to={`/w/${workspace.slug}/profile`}
              className="topbar__avatar"
              aria-label="Open your profile"
            >
              <Avatar name={user?.displayName} size="sm" />
            </Link>
          </div>
        </header>
        <main id="main-content" className="page">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

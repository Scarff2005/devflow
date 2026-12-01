import { BarChart3, LayoutDashboard, ListTodo, Settings, Timer } from "lucide-react";
import { NavLink } from "react-router-dom";

const tabs = [
  { label: "Overview", segment: "", icon: LayoutDashboard, end: true },
  { label: "Board", segment: "/board", icon: ListTodo },
  { label: "Sprints", segment: "/sprints", icon: Timer },
  { label: "Analytics", segment: "/analytics", icon: BarChart3 },
  { label: "Settings", segment: "/settings", icon: Settings },
];

export function ProjectTabs({
  workspaceSlug,
  projectId,
}: {
  workspaceSlug: string;
  projectId: number;
}) {
  const base = `/w/${workspaceSlug}/projects/${projectId}`;
  return (
    <nav className="project-tabs" aria-label="Project sections">
      {tabs.map((tab) => {
        const Icon = tab.icon;
        return (
          <NavLink
            key={tab.label}
            to={`${base}${tab.segment}`}
            end={tab.end}
            className={({ isActive }) => `project-tabs__tab${isActive ? " is-active" : ""}`}
          >
            <Icon size={14} aria-hidden="true" />
            {tab.label}
          </NavLink>
        );
      })}
    </nav>
  );
}

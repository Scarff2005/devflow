import { createContext, useContext, useMemo, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { projectApi, workspaceApi } from "../lib/api";
import { isManager, isOwner } from "../lib/constants";
import type {
  Member,
  ProjectSummary,
  Workspace,
  WorkspaceMembership,
} from "../types/api";

interface WorkspaceValue {
  workspace: Workspace;
  membership: WorkspaceMembership;
  members: Member[];
  membersLoading: boolean;
  projects: ProjectSummary[];
  projectsLoading: boolean;
  canManage: boolean;
  canOwn: boolean;
  refreshWorkspace: () => void;
}

const WorkspaceContext = createContext<WorkspaceValue | undefined>(undefined);

export function WorkspaceProvider({
  workspace,
  membership,
  children,
}: {
  workspace: Workspace;
  membership: WorkspaceMembership;
  children: ReactNode;
}) {
  const workspaceId = workspace.id;

  const membersQuery = useQuery({
    queryKey: ["workspace", workspaceId, "members"],
    queryFn: () => workspaceApi.members(workspaceId),
    staleTime: 60_000,
  });

  const projectsQuery = useQuery({
    queryKey: ["workspace", workspaceId, "projects"],
    queryFn: () => projectApi.list(workspaceId, { size: 100, page: 0 }),
    staleTime: 30_000,
  });

  const value = useMemo<WorkspaceValue>(
    () => ({
      workspace,
      membership,
      members: membersQuery.data ?? [],
      membersLoading: membersQuery.isPending,
      projects: projectsQuery.data?.content ?? [],
      projectsLoading: projectsQuery.isPending,
      canManage: isManager(membership.role),
      canOwn: isOwner(membership.role),
      refreshWorkspace: () => {
        void membersQuery.refetch();
        void projectsQuery.refetch();
      },
    }),
    [workspace, membership, membersQuery, projectsQuery],
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace(): WorkspaceValue {
  const context = useContext(WorkspaceContext);
  if (!context) {
    throw new Error("useWorkspace must be used inside WorkspaceProvider");
  }
  return context;
}

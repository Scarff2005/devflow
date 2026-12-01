import type { QueryClient } from "@tanstack/react-query";

/** Invalidate every cached surface that can show a task after a write. */
export function invalidateProjectWork(
  queryClient: QueryClient,
  workspaceId: number,
  projectId: number,
  taskId?: number,
): void {
  const keys: unknown[][] = [
    ["board", workspaceId, projectId],
    ["project", workspaceId, projectId],
    ["dashboard", workspaceId],
    ["project-activity", workspaceId, projectId],
    ["project-analytics", workspaceId, projectId],
    ["project-pull-requests", workspaceId, projectId],
    ["sprints", workspaceId, projectId],
    ["workspace", workspaceId, "projects"],
  ];
  if (taskId) {
    keys.push(["task", workspaceId, projectId, taskId]);
  }
  for (const key of keys) {
    void queryClient.invalidateQueries({ queryKey: key });
  }
}

export function invalidateNotifications(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({ queryKey: ["notifications"] });
}

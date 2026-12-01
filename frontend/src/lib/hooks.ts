import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { API_BASE, projectApi, workspaceApi } from "./api";
import type { Member, ProjectDetail, Workspace } from "../types/api";

export function useDocumentTitle(title?: string): void {
  useEffect(() => {
    document.title = title ? `${title} — DevFlow` : "DevFlow";
    return () => {
      document.title = "DevFlow";
    };
  }, [title]);
}

export function useProject(workspaceId: number, projectId: number | undefined) {
  return useQuery<ProjectDetail>({
    queryKey: ["project", workspaceId, projectId],
    queryFn: () => projectApi.get(workspaceId, projectId as number),
    enabled: Boolean(projectId),
  });
}

export function useWorkspaceMembers(workspaceId: number) {
  return useQuery<Member[]>({
    queryKey: ["workspace", workspaceId, "members"],
    queryFn: () => workspaceApi.members(workspaceId),
    staleTime: 60_000,
  });
}

export function useWorkspaceDetail(workspaceId: number) {
  return useQuery<Workspace>({
    queryKey: ["workspace", workspaceId, "detail"],
    queryFn: () => workspaceApi.get(workspaceId),
    staleTime: 30_000,
  });
}

/**
 * Notifications are pushed over Server-Sent Events. The stream is a signal to
 * refetch, not a second source of truth, so a dropped connection is harmless.
 */
export function useNotificationStream(enabled: boolean): void {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!enabled || typeof EventSource === "undefined") return;
    const source = new EventSource(`${API_BASE}/notifications/stream`, {
      withCredentials: true,
    });
    const onNotification = () => {
      void queryClient.invalidateQueries({ queryKey: ["notifications"] });
    };
    source.addEventListener("notification", onNotification);
    return () => {
      source.removeEventListener("notification", onNotification);
      source.close();
    };
  }, [enabled, queryClient]);
}

export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(
    () => typeof window !== "undefined" && window.matchMedia(query).matches,
  );

  useEffect(() => {
    const media = window.matchMedia(query);
    const update = () => setMatches(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, [query]);

  return matches;
}

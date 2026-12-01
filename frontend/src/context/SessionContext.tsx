import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  type ReactNode,
} from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { authApi, isApiError } from "../lib/api";
import type { CurrentUserResponse, UserProfile, WorkspaceMembership } from "../types/api";

export const SESSION_KEY = ["session"] as const;

interface RegisterInput {
  email: string;
  displayName: string;
  password: string;
  confirmPassword: string;
  invitationToken?: string;
}

interface SessionValue {
  user: UserProfile | null;
  workspaces: WorkspaceMembership[];
  isLoading: boolean;
  error: Error | null;
  isAuthenticated: boolean;
  signIn: (email: string, password: string) => Promise<CurrentUserResponse>;
  signUp: (input: RegisterInput) => Promise<CurrentUserResponse>;
  signOut: () => Promise<void>;
  refresh: () => Promise<unknown>;
}

const SessionContext = createContext<SessionValue | undefined>(undefined);

export function SessionProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();

  const query = useQuery<CurrentUserResponse | null>({
    queryKey: SESSION_KEY,
    queryFn: async () => {
      try {
        return await authApi.me();
      } catch (error) {
        // A 401 simply means "not signed in", not an application failure.
        if (isApiError(error, 401)) return null;
        throw error;
      }
    },
    staleTime: 60_000,
    retry: false,
  });

  const signIn = useCallback(
    async (email: string, password: string) => {
      const data = await authApi.login(email, password);
      queryClient.setQueryData(SESSION_KEY, data);
      return data;
    },
    [queryClient],
  );

  const signUp = useCallback(
    async (input: RegisterInput) => {
      const data = await authApi.register(input);
      queryClient.setQueryData(SESSION_KEY, data);
      return data;
    },
    [queryClient],
  );

  const signOut = useCallback(async () => {
    try {
      await authApi.logout();
    } finally {
      queryClient.clear();
      queryClient.setQueryData(SESSION_KEY, null);
    }
  }, [queryClient]);

  const refresh = useCallback(() => query.refetch(), [query]);

  const value = useMemo<SessionValue>(
    () => ({
      user: query.data?.user ?? null,
      workspaces: query.data?.workspaces ?? [],
      isLoading: query.isPending,
      error: query.error instanceof Error ? query.error : null,
      isAuthenticated: Boolean(query.data?.user),
      signIn,
      signUp,
      signOut,
      refresh,
    }),
    [query.data, query.error, query.isPending, refresh, signIn, signOut, signUp],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionValue {
  const context = useContext(SessionContext);
  if (!context) {
    throw new Error("useSession must be used inside SessionProvider");
  }
  return context;
}

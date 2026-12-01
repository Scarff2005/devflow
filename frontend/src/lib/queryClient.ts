import { QueryClient } from "@tanstack/react-query";
import { ApiRequestError } from "./api";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 20_000,
      refetchOnWindowFocus: false,
      retry: (failureCount, error) => {
        if (error instanceof ApiRequestError) {
          if (error.status === 401 || error.status === 403 || error.status === 404) return false;
          if (error.status === 0) return failureCount < 1;
        }
        return failureCount < 2;
      },
    },
    mutations: {
      retry: false,
    },
  },
});

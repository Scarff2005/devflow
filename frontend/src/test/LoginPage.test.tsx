import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { LoginPage } from "../pages/LoginPage";
import { SessionProvider } from "../context/SessionContext";

function response(status: number, body?: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => (body === undefined ? "" : JSON.stringify(body)),
    json: async () => body,
  } as unknown as Response;
}

const currentUser = {
  user: {
    id: 1,
    email: "owner@devflow.local",
    displayName: "Naledi Mokoena",
    jobTitle: "Head of Engineering",
    createdAt: "2026-09-02T08:00:00Z",
  },
  workspaces: [
    { id: 1, name: "Northstar Labs", slug: "northstar-labs", role: "WORKSPACE_OWNER" },
  ],
};

function renderLogin() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/login"]}>
        <SessionProvider>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/workspaces" element={<div>Workspace list</div>} />
          </Routes>
        </SessionProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("LoginPage", () => {
  it("fills the seeded demo credentials on request", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response(401, { code: "UNAUTHORIZED" })));
    const user = userEvent.setup();
    renderLogin();

    await user.click(await screen.findByRole("button", { name: "Fill credentials" }));

    expect(screen.getByLabelText("Email address")).toHaveValue("owner@devflow.local");
    expect(screen.getByLabelText("Password")).toHaveValue("Demo!Pass2026");
  });

  it("submits the entered credentials and navigates after sign-in", async () => {
    document.cookie = "XSRF-TOKEN=test-token; path=/";
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/auth/me")) return response(401, { code: "UNAUTHORIZED" });
      if (url.endsWith("/auth/login")) return response(200, currentUser);
      return response(404);
    });
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    renderLogin();

    await user.click(await screen.findByRole("button", { name: "Fill credentials" }));
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByText("Workspace list")).toBeInTheDocument();
    const loginCall = fetchMock.mock.calls.find(([url]) => String(url).endsWith("/auth/login"));
    expect(loginCall).toBeDefined();
    const init = (loginCall as unknown[] | undefined)?.[1] as RequestInit;
    expect(JSON.parse(String(init.body))).toEqual({
      email: "owner@devflow.local",
      password: "Demo!Pass2026",
    });
    expect((init.headers as Headers).get("X-XSRF-TOKEN")).toBe("test-token");
  });

  it("shows the API error message when credentials are rejected", async () => {
    document.cookie = "XSRF-TOKEN=test-token; path=/";
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/auth/me")) return response(401, { code: "UNAUTHORIZED" });
      if (url.endsWith("/auth/login")) {
        return response(401, {
          status: 401,
          code: "INVALID_CREDENTIALS",
          message: "Incorrect email or password.",
          fieldErrors: [],
        });
      }
      return response(404);
    });
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    renderLogin();

    await user.click(await screen.findByRole("button", { name: "Fill credentials" }));
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    await waitFor(() =>
      expect(screen.getByText("Incorrect email or password.")).toBeInTheDocument(),
    );
    expect(screen.queryByText("Workspace list")).not.toBeInTheDocument();
  });
});

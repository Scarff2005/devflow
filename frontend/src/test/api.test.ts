import { describe, expect, it, vi } from "vitest";
import { authApi, ApiRequestError, ensureCsrf } from "../lib/api";

function response(status: number, body?: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => (body === undefined ? "" : JSON.stringify(body)),
    json: async () => body,
  } as unknown as Response;
}

function setCsrfCookie(value: string) {
  document.cookie = `XSRF-TOKEN=${value}; path=/`;
}

function headerOf(call: unknown[] | undefined, name: string) {
  const init = call?.[1] as RequestInit | undefined;
  const headers = init?.headers;
  return headers instanceof Headers ? headers.get(name) : null;
}

describe("API client", () => {
  it("includes credentials and accepts JSON on authenticated GETs", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      response(200, {
        user: { id: 1, email: "owner@devflow.local", displayName: "Naledi" },
        workspaces: [],
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await authApi.me();

    expect(result.user.displayName).toBe("Naledi");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toBe("/api/auth/me");
    expect(fetchMock.mock.calls[0][1]?.credentials).toBe("include");
  });

  it("sends the CSRF cookie value as a header on mutations", async () => {
    setCsrfCookie("test-token");
    const fetchMock = vi.fn().mockResolvedValue(
      response(200, {
        user: { id: 1, email: "owner@devflow.local", displayName: "Naledi" },
        workspaces: [],
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await authApi.login("owner@devflow.local", "Demo!Pass2026");

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toBe("/api/auth/login");
    expect(init?.method).toBe("POST");
    expect(headerOf(fetchMock.mock.calls[0], "X-XSRF-TOKEN")).toBe("test-token");
    expect(headerOf(fetchMock.mock.calls[0], "Content-Type")).toBe("application/json");
    expect(JSON.parse(String(init?.body))).toEqual({
      email: "owner@devflow.local",
      password: "Demo!Pass2026",
    });
  });

  it("refreshes the CSRF token once after a 403 and retries the request", async () => {
    setCsrfCookie("stale-token");
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(response(403, { code: "FORBIDDEN" }))
      .mockImplementationOnce(async () => {
        setCsrfCookie("fresh-token");
        return response(204);
      })
      .mockResolvedValueOnce(
        response(200, {
          user: { id: 1, email: "owner@devflow.local", displayName: "Naledi" },
          workspaces: [],
        }),
      );
    vi.stubGlobal("fetch", fetchMock);

    await authApi.login("owner@devflow.local", "Demo!Pass2026");

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(String(fetchMock.mock.calls[1][0])).toBe("/api/auth/csrf");
    expect(headerOf(fetchMock.mock.calls[0], "X-XSRF-TOKEN")).toBe("stale-token");
    expect(headerOf(fetchMock.mock.calls[2], "X-XSRF-TOKEN")).toBe("fresh-token");
  });

  it("does not fetch a CSRF token when the cookie already exists", async () => {
    setCsrfCookie("existing-token");
    const fetchMock = vi.fn().mockResolvedValue(response(200, {}));
    vi.stubGlobal("fetch", fetchMock);

    await ensureCsrf();

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("surfaces API error codes and field errors", async () => {
    setCsrfCookie("test-token");
    const fetchMock = vi.fn().mockResolvedValue(
      response(400, {
        status: 400,
        code: "VALIDATION_ERROR",
        message: "Validation failed.",
        fieldErrors: [{ field: "title", message: "Task title is required." }],
        requestId: "req-123",
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const failure = await authApi.login("owner@devflow.local", "x").catch((error) => error);

    expect(failure).toBeInstanceOf(ApiRequestError);
    expect(failure.status).toBe(400);
    expect(failure.code).toBe("VALIDATION_ERROR");
    expect(failure.requestId).toBe("req-123");
    expect(failure.fieldError("title")).toBe("Task title is required.");
  });
});

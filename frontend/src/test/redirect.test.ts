import { describe, expect, it } from "vitest";
import { safeNextPath } from "../lib/redirect";

describe("safeNextPath", () => {
  it("accepts same-origin absolute paths with query and hash", () => {
    expect(safeNextPath("/w/northstar-labs/dashboard")).toBe("/w/northstar-labs/dashboard");
    expect(safeNextPath("/invitations/token?next=%2Fw%2Falpha")).toBe(
      "/invitations/token?next=%2Fw%2Falpha",
    );
    expect(safeNextPath("/login#top")).toBe("/login#top");
  });

  it("rejects protocol-relative, absolute and scheme URLs", () => {
    expect(safeNextPath("//evil.example")).toBe("/workspaces");
    expect(safeNextPath("https://evil.example")).toBe("/workspaces");
    expect(safeNextPath("javascript:alert(1)")).toBe("/workspaces");
    expect(safeNextPath("\\\\evil.example")).toBe("/workspaces");
  });

  it("rejects encoded backslashes and control characters", () => {
    expect(safeNextPath("/%5Cevil.example")).toBe("/workspaces");
    expect(safeNextPath("/w/%0d%0aSet-Cookie:evil=1")).toBe("/workspaces");
  });

  it("falls back for empty or malformed input", () => {
    expect(safeNextPath(null)).toBe("/workspaces");
    expect(safeNextPath("")).toBe("/workspaces");
    expect(safeNextPath("%E0%A4%A")).toBe("/workspaces");
  });
});

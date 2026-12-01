import { describe, expect, it } from "vitest";
import { canTransition, TASK_STATUS_ORDER, TASK_TRANSITIONS } from "../lib/constants";

describe("task workflow rules", () => {
  it("allows the documented forward path", () => {
    expect(canTransition("BACKLOG", "TODO")).toBe(true);
    expect(canTransition("TODO", "IN_PROGRESS")).toBe(true);
    expect(canTransition("IN_PROGRESS", "IN_REVIEW")).toBe(true);
    expect(canTransition("IN_REVIEW", "DONE")).toBe(true);
  });

  it("allows blocked from every active stage and unblocks into work", () => {
    expect(canTransition("TODO", "BLOCKED")).toBe(true);
    expect(canTransition("IN_PROGRESS", "BLOCKED")).toBe(true);
    expect(canTransition("IN_REVIEW", "BLOCKED")).toBe(true);
    expect(canTransition("BLOCKED", "IN_PROGRESS")).toBe(true);
  });

  it("rejects skipping review or reopening directly into done", () => {
    expect(canTransition("TODO", "DONE")).toBe(false);
    expect(canTransition("BACKLOG", "IN_REVIEW")).toBe(false);
    expect(canTransition("BLOCKED", "DONE")).toBe(false);
    expect(canTransition("DONE", "TODO")).toBe(false);
  });

  it("keeps every column represented in the transition map", () => {
    expect(Object.keys(TASK_TRANSITIONS).sort()).toEqual([...TASK_STATUS_ORDER].sort());
  });
});

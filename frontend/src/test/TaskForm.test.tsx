import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { TaskForm } from "../components/TaskForm";
import { ApiRequestError } from "../lib/api";
import type { Label, Member, Sprint } from "../types/api";

const members: Member[] = [
  {
    id: 1,
    role: "DEVELOPER",
    joinedAt: "2026-09-01T10:00:00Z",
    user: {
      id: 4,
      displayName: "Ayesha Patel",
      email: "dev2@devflow.local",
      jobTitle: "Frontend Engineer",
    },
  },
];

const labels: Label[] = [
  { id: 1, name: "bug", color: "#EF6A6A" },
  { id: 2, name: "feature", color: "#5B9BD5" },
];

const sprints: Sprint[] = [
  {
    id: 2,
    projectId: 1,
    name: "Sprint 14 — Reliability",
    status: "ACTIVE",
    startDate: "2026-11-27",
    endDate: "2026-12-10",
    totalTasks: 5,
    doneTasks: 2,
    blockedTasks: 1,
    progress: 40,
    createdAt: "2026-11-20T09:00:00Z",
  },
];

describe("TaskForm", () => {
  it("submits the entered title, classification and labels", async () => {
    const onSubmit = vi.fn();
    const user = userEvent.setup();
    render(
      <TaskForm
        members={members}
        labels={labels}
        sprints={sprints}
        submitLabel="Create task"
        loading={false}
        error={null}
        onSubmit={onSubmit}
        onCancel={() => {}}
        createMode
      />,
    );

    await user.type(screen.getByLabelText(/^Title/), "Validate card expiry");
    await user.type(screen.getByLabelText("Description"), "Reject expired cards.");
    await user.selectOptions(screen.getByLabelText(/^Priority/), "HIGH");
    await user.selectOptions(screen.getByLabelText("Assignee"), "4");
    await user.selectOptions(screen.getByLabelText("Sprint"), "2");
    fireEvent.change(screen.getByLabelText("Due date"), {
      target: { value: "2026-12-20" },
    });
    await user.click(screen.getByRole("button", { name: /feature/i }));
    await user.click(screen.getByRole("button", { name: "Create task" }));

    expect(onSubmit).toHaveBeenCalledWith({
      title: "Validate card expiry",
      description: "Reject expired cards.",
      priority: "HIGH",
      assigneeId: 4,
      sprintId: 2,
      dueDate: "2026-12-20",
      labelIds: [2],
    });
  });

  it("shows a server field error next to the title", () => {
    render(
      <TaskForm
        members={members}
        labels={labels}
        sprints={sprints}
        submitLabel="Save changes"
        loading={false}
        error={
          new ApiRequestError(400, {
            message: "Validation failed.",
            code: "VALIDATION_ERROR",
            fieldErrors: [{ field: "title", message: "Task title is required." }],
          })
        }
        onSubmit={() => {}}
        onCancel={() => {}}
      />,
    );

    expect(screen.getByText("Task title is required.")).toBeInTheDocument();
    expect(screen.getByText("Could not save the task")).toBeInTheDocument();
  });
});

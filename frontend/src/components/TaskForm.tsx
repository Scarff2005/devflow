import { useState, type FormEvent } from "react";
import { Check, Tag, X } from "lucide-react";
import type { Label, Member, Sprint, TaskPriority } from "../types/api";
import type { TaskWriteInput } from "../lib/api";
import { Button } from "./ui/Button";
import { Field, FormAlert, Input, Select, Textarea } from "./ui/Form";
import { ApiRequestError } from "../lib/api";
import { TASK_PRIORITY_META, TASK_PRIORITY_ORDER } from "../lib/constants";
import { formatShortDate } from "../lib/format";

export interface TaskFormInitial {
  title?: string;
  description?: string | null;
  priority?: TaskPriority;
  assigneeId?: number | null;
  sprintId?: number | null;
  dueDate?: string | null;
  labelIds?: number[];
}

export function TaskForm({
  initial,
  members,
  labels,
  sprints,
  submitLabel,
  loading,
  error,
  onSubmit,
  onCancel,
  createMode = false,
}: {
  initial?: TaskFormInitial;
  members: Member[];
  labels: Label[];
  sprints: Sprint[];
  submitLabel: string;
  loading: boolean;
  error: unknown;
  onSubmit: (input: TaskWriteInput) => void;
  onCancel: () => void;
  createMode?: boolean;
}) {
  const [title, setTitle] = useState(initial?.title ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [priority, setPriority] = useState<TaskPriority>(initial?.priority ?? "MEDIUM");
  const [assigneeId, setAssigneeId] = useState(
    initial?.assigneeId ? String(initial.assigneeId) : "",
  );
  const [sprintId, setSprintId] = useState(initial?.sprintId ? String(initial.sprintId) : "");
  const [dueDate, setDueDate] = useState(initial?.dueDate ?? "");
  const [labelIds, setLabelIds] = useState<number[]>(initial?.labelIds ?? []);

  const toggleLabel = (labelId: number) => {
    setLabelIds((current) =>
      current.includes(labelId)
        ? current.filter((id) => id !== labelId)
        : [...current, labelId],
    );
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit({
      title: title.trim(),
      description: description.trim() || undefined,
      priority,
      assigneeId: assigneeId ? Number(assigneeId) : null,
      sprintId: sprintId ? Number(sprintId) : null,
      dueDate: dueDate || null,
      labelIds,
    });
  };

  const fieldError = (field: string) =>
    error instanceof ApiRequestError ? error.fieldError(field) : undefined;

  return (
    <form className="task-form" onSubmit={submit}>
      <FormAlert error={error} title="Could not save the task" />
      <div className="task-form__main">
        <div className="card">
          <div className="form">
            <Field
              label="Title"
              htmlFor="task-title"
              required
              error={fieldError("title")}
              hint="A clear, specific outcome. The project key is added automatically."
            >
              <Input
                id="task-title"
                placeholder="Validate card expiry on the server"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                maxLength={240}
                required
                autoFocus
              />
            </Field>
            <Field
              label="Description"
              htmlFor="task-description"
              error={fieldError("description")}
              hint="Context, acceptance criteria, links. Plain text is preserved."
            >
              <Textarea
                id="task-description"
                rows={9}
                placeholder="What needs to happen, and how will we know it is done?"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
              />
            </Field>
          </div>
        </div>

        <div className="card">
          <div className="form">
            <div className="form-row">
              <Field label="Priority" htmlFor="task-priority" required error={fieldError("priority")}>
                <Select
                  id="task-priority"
                  value={priority}
                  onChange={(event) => setPriority(event.target.value as TaskPriority)}
                >
                  {TASK_PRIORITY_ORDER.map((value) => (
                    <option key={value} value={value}>
                      {TASK_PRIORITY_META[value].label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Assignee" htmlFor="task-assignee">
                <Select
                  id="task-assignee"
                  value={assigneeId}
                  onChange={(event) => setAssigneeId(event.target.value)}
                >
                  <option value="">Unassigned</option>
                  {members.map((member) => (
                    <option key={member.user.id} value={member.user.id}>
                      {member.user.displayName}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <div className="form-row">
              <Field
                label="Sprint"
                htmlFor="task-sprint"
                hint={createMode ? "An active sprint places the task in To do." : undefined}
              >
                <Select
                  id="task-sprint"
                  value={sprintId}
                  onChange={(event) => setSprintId(event.target.value)}
                >
                  <option value="">Backlog (no sprint)</option>
                  {sprints.map((sprint) => (
                    <option key={sprint.id} value={sprint.id}>
                      {sprint.name} · {sprint.status.toLowerCase()} · ends {formatShortDate(sprint.endDate)}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Due date" htmlFor="task-due">
                <Input
                  id="task-due"
                  type="date"
                  value={dueDate}
                  onChange={(event) => setDueDate(event.target.value)}
                />
              </Field>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="task-form__labels-head">
            <span className="eyebrow">
              <Tag size={12} /> Labels
            </span>
            <span className="muted-text">{labelIds.length} selected</span>
          </div>
          {labels.length === 0 ? (
            <p className="muted-text">
              No labels are configured for this project. Add labels in project settings.
            </p>
          ) : (
            <div className="label-picker">
              {labels.map((label) => {
                const selected = labelIds.includes(label.id);
                return (
                  <button
                    key={label.id}
                    type="button"
                    className={`label-option${selected ? " is-selected" : ""}`}
                    onClick={() => toggleLabel(label.id)}
                    aria-pressed={selected}
                  >
                    <span className="label-option__dot" style={{ background: label.color }} />
                    {label.name}
                    {selected ? <Check size={12} /> : <X size={12} className="label-option__add" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <div className="task-form__actions">
        <Button variant="ghost" onClick={onCancel} disabled={loading}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" loading={loading}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}

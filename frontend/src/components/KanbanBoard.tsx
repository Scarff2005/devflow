import { useMemo, useState } from "react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  closestCorners,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import type { TaskStatus, TaskSummary } from "../types/api";
import { TASK_STATUS_META, TASK_STATUS_ORDER, canTransition } from "../lib/constants";
import { statusLabel } from "../lib/format";
import { useToast } from "../context/ToastContext";
import { TaskCard } from "./TaskCard";
import { classNames } from "../lib/format";

function DraggableTask({
  task,
  workspaceSlug,
  canEdit,
}: {
  task: TaskSummary;
  workspaceSlug: string;
  canEdit: boolean;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `task-${task.id}`,
    data: { task },
    disabled: !canEdit,
  });
  return (
    <div
      ref={setNodeRef}
      className={classNames("kanban__card", isDragging && "kanban__card--dragging")}
      {...listeners}
      {...attributes}
    >
      <TaskCard task={task} workspaceSlug={workspaceSlug} />
    </div>
  );
}

function Column({
  status,
  tasks,
  workspaceSlug,
  canEdit,
  activeStatus,
}: {
  status: TaskStatus;
  tasks: TaskSummary[];
  workspaceSlug: string;
  canEdit: boolean;
  activeStatus?: TaskStatus;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: `column:${status}`,
    data: { status },
  });
  const meta = TASK_STATUS_META[status];
  const isTarget = Boolean(activeStatus && activeStatus !== status);
  const validTarget = activeStatus ? canTransition(activeStatus, status) : false;

  return (
    <section
      ref={setNodeRef}
      className={classNames(
        "kanban__column",
        isOver && "kanban__column--over",
        isTarget && validTarget && "kanban__column--valid",
        isTarget && !validTarget && "kanban__column--invalid",
      )}
      aria-label={`${meta.label} column, ${tasks.length} tasks`}
    >
      <header className="kanban__column-head">
        <span className={classNames("status-dot", `status-dot--${meta.tone}`)} aria-hidden="true" />
        <span className="kanban__column-title">{meta.label}</span>
        <span className="kanban__count">{tasks.length}</span>
      </header>
      <div className="kanban__cards">
        {tasks.map((task) => (
          <DraggableTask
            key={task.id}
            task={task}
            workspaceSlug={workspaceSlug}
            canEdit={canEdit}
          />
        ))}
        {tasks.length === 0 ? (
          <p className="kanban__empty">Drop a task here</p>
        ) : null}
      </div>
    </section>
  );
}

export function KanbanBoard({
  tasks,
  workspaceSlug,
  canEdit = true,
  onMove,
}: {
  tasks: TaskSummary[];
  workspaceSlug: string;
  canEdit?: boolean;
  onMove: (task: TaskSummary, status: TaskStatus) => void;
}) {
  const [activeTask, setActiveTask] = useState<TaskSummary | null>(null);
  const toast = useToast();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
  );

  const grouped = useMemo(() => {
    const map = new Map<TaskStatus, TaskSummary[]>();
    for (const status of TASK_STATUS_ORDER) map.set(status, []);
    for (const task of tasks) {
      map.get(task.status)?.push(task);
    }
    return map;
  }, [tasks]);

  const onDragStart = (event: DragStartEvent) => {
    const task = event.active.data.current?.task as TaskSummary | undefined;
    if (task) setActiveTask(task);
  };

  const onDragEnd = (event: DragEndEvent) => {
    setActiveTask(null);
    const task = event.active.data.current?.task as TaskSummary | undefined;
    const overId = event.over?.id;
    if (!task || !overId) return;
    const raw = String(overId);
    if (!raw.startsWith("column:")) return;
    const next = raw.slice("column:".length) as TaskStatus;
    if (!TASK_STATUS_ORDER.includes(next) || next === task.status) return;
    if (!canTransition(task.status, next)) {
      toast.error(
        "That move is not allowed",
        `${statusLabel(task.status)} can move to ${TASK_STATUS_ORDER.filter((status) =>
          canTransition(task.status, status),
        )
          .map(statusLabel)
          .join(", ")}. The workflow keeps review and blocked states meaningful.`,
      );
      return;
    }
    onMove(task, next);
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDragCancel={() => setActiveTask(null)}
    >
      <div className="kanban" aria-label="Kanban board">
        {TASK_STATUS_ORDER.map((status) => (
          <Column
            key={status}
            status={status}
            tasks={grouped.get(status) ?? []}
            workspaceSlug={workspaceSlug}
            canEdit={canEdit}
            activeStatus={activeTask?.status}
          />
        ))}
      </div>
      <DragOverlay dropAnimation={{ duration: 160, easing: "cubic-bezier(0.2, 0, 0, 1)" }}>
        {activeTask ? (
          <div className="kanban__overlay">
            <TaskCard task={activeTask} workspaceSlug={workspaceSlug} overlay />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}

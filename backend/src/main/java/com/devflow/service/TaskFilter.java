package com.devflow.service;

import com.devflow.entity.enums.TaskPriority;
import com.devflow.entity.enums.TaskStatus;

public record TaskFilter(
        TaskStatus status,
        TaskPriority priority,
        Long assigneeId,
        boolean unassigned,
        Long labelId,
        Long sprintId,
        String query,
        boolean archived,
        boolean overdue
) {
}

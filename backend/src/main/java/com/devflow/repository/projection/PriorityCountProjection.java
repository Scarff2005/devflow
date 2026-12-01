package com.devflow.repository.projection;

import com.devflow.entity.enums.TaskPriority;

public interface PriorityCountProjection {

    TaskPriority getPriority();

    long getTaskCount();
}

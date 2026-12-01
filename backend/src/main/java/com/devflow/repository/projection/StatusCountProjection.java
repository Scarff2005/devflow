package com.devflow.repository.projection;

import com.devflow.entity.enums.TaskStatus;

public interface StatusCountProjection {

    TaskStatus getStatus();

    long getTaskCount();
}

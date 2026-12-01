package com.devflow.repository.projection;

import java.time.Instant;

public interface CompletionIntervalProjection {

    Instant getCreatedAt();

    Instant getCompletedAt();
}

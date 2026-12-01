package com.devflow.exception;

import java.util.List;

public record ApiError(
        String timestamp,
        int status,
        String code,
        String message,
        String path,
        String requestId,
        List<FieldError> fieldErrors
) {
    public record FieldError(String field, String message) {
    }

    public static ApiError of(int status, String code, String message, String path,
                              String requestId, List<FieldError> fieldErrors) {
        return new ApiError(java.time.Instant.now().toString(), status, code, message,
                path, requestId, fieldErrors == null ? List.of() : fieldErrors);
    }
}

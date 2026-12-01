package com.devflow.dto.common;

import com.devflow.entity.User;

public record UserRef(Long id, String displayName, String email, String jobTitle) {

    public static UserRef from(User user) {
        if (user == null) {
            return null;
        }
        return new UserRef(user.getId(), user.getDisplayName(), user.getEmail(), user.getJobTitle());
    }
}

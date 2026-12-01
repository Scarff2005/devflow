package com.devflow.validation;

import com.devflow.exception.BusinessRuleException;

import java.util.Locale;

public final class PasswordPolicy {

    private PasswordPolicy() {
    }

    /**
     * Additional server-side check that needs the email address, which a
     * field-level constraint cannot see: the password must not contain the
     * local part of the user's email.
     */
    public static void ensureNotBasedOnEmail(String password, String email) {
        if (password == null || email == null || !email.contains("@")) {
            return;
        }
        String localPart = email.substring(0, email.indexOf('@')).toLowerCase(Locale.ROOT);
        if (localPart.length() >= 4 && password.toLowerCase(Locale.ROOT).contains(localPart)) {
            throw new BusinessRuleException("Password must not contain your email address.");
        }
    }
}

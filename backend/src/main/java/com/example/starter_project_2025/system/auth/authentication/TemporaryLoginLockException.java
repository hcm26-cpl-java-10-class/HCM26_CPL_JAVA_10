package com.example.starter_project_2025.system.auth.authentication;

import org.springframework.security.authentication.LockedException;

public class TemporaryLoginLockException extends LockedException {

    public TemporaryLoginLockException(String message) {
        super(message);
    }
}

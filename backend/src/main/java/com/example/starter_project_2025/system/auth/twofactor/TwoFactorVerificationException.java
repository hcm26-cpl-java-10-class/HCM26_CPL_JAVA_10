package com.example.starter_project_2025.system.auth.twofactor;

public class TwoFactorVerificationException extends RuntimeException {

    private final int attemptsRemaining;

    public TwoFactorVerificationException(int attemptsRemaining) {
        super("Invalid or expired verification code");
        this.attemptsRemaining = attemptsRemaining;
    }

    public int getAttemptsRemaining() {
        return attemptsRemaining;
    }
}

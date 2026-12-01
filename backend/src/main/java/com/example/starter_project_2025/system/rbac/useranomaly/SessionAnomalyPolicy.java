package com.example.starter_project_2025.system.rbac.useranomaly;

public final class SessionAnomalyPolicy {

    public boolean isRefreshTokenReuse(boolean revoked, String revokedReason) {
        return revoked && "ROTATED".equalsIgnoreCase(revokedReason);
    }

    public boolean shouldAlertForSensitiveAction(boolean deviceKnown, boolean deviceTrusted) {
        return !deviceKnown || !deviceTrusted;
    }

    public boolean shouldAlertOnSuccessfulLogin(boolean deviceKnown) {
        return false;
    }
}

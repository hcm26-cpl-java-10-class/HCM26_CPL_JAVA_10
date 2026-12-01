package com.example.starter_project_2025.system.auth.authentication;

import jakarta.validation.constraints.Min;
import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;
import org.springframework.validation.annotation.Validated;

@Getter
@Setter
@Component
@Validated
@ConfigurationProperties(prefix = "app.auth.login-lockout")
public class LoginLockoutProperties {

    @Min(1)
    private int maxFailedAttempts = 5;

    @Min(1)
    private long failureWindowMinutes = 15;

    @Min(1)
    private long lockDurationMinutes = 15;
}

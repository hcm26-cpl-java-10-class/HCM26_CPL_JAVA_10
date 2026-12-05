package com.example.starter_project_2025.system.interview.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

public record RecordedInterviewViolationRequest(
        @NotBlank @Pattern(regexp = "TAB_SWITCH|CAMERA_DISABLED|CAMERA_UNAVAILABLE|FULLSCREEN_EXIT")
        String type
) { }

package com.example.starter_project_2025.system.interview.dto;

import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;

import java.util.List;

public record RecordedInterviewBulkPublishRequest(
        @NotEmpty @Size(max = 100) List<Long> invitationIds
) { }

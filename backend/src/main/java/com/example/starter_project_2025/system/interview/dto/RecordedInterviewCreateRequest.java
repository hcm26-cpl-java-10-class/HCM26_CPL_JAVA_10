package com.example.starter_project_2025.system.interview.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.List;

public record RecordedInterviewCreateRequest(
        @NotNull Long interviewTypeId,
        @NotEmpty @Size(max = 100) List<@NotNull @Valid Recipient> recipients
) {
    public record Recipient(
            Long userId,
            @Email @Size(max = 254) String email,
            @Size(max = 160) String name
    ) { }
}

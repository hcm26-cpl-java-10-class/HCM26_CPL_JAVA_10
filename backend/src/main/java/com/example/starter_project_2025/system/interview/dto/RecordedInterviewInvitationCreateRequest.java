package com.example.starter_project_2025.system.interview.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;

import java.util.List;

public record RecordedInterviewInvitationCreateRequest(
        @NotBlank @Size(max = 120) String title,
        @NotEmpty @Size(max = 50) List<@Valid QuestionSource> questions,
        @NotEmpty @Size(max = 100) List<@Valid Recipient> recipients,
        Long reviewerUserId
) {
    public record QuestionSource(Long questionBankId, @Size(max = 2000) String prompt) { }

    public record Recipient(
            Long userId,
            @Email @Size(max = 254) String email,
            @Size(max = 160) String name
    ) { }
}

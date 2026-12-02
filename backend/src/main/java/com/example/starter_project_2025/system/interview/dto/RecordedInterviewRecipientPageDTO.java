package com.example.starter_project_2025.system.interview.dto;

import java.util.List;

public record RecordedInterviewRecipientPageDTO(
        List<InterviewUserOptionDTO> content,
        int page,
        int size,
        long totalElements,
        int totalPages
) { }

package com.example.starter_project_2025.system.interview.dto;

import java.util.List;

public record RecordedInterviewPublicDTO(
        String recipientName,
        String interviewTypeName,
        List<String> questions,
        String status
) { }

package com.example.starter_project_2025.system.interview.dto;

public record RecordedInterviewAnswerRequest(
        int questionNumber,
        String answer,
        boolean submitted
) { }

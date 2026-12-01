package com.example.starter_project_2025.system.interview.dto;

import com.example.starter_project_2025.system.question.core.domain.Difficulty;

public record RecordedInterviewQuestionOptionDTO(
        Long id,
        String content,
        Difficulty difficulty,
        String topic
) { }

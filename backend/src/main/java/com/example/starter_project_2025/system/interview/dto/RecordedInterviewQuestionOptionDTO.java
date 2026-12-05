package com.example.starter_project_2025.system.interview.dto;

import com.example.starter_project_2025.system.question.core.domain.Difficulty;
import com.example.starter_project_2025.system.question.core.domain.QuestionType;

import java.util.List;

public record RecordedInterviewQuestionOptionDTO(
        Long id,
        String content,
        QuestionType type,
        Difficulty difficulty,
        String topic,
        List<String> options
) { }

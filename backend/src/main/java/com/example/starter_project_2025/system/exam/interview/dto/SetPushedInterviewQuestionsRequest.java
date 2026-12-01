package com.example.starter_project_2025.system.exam.interview.dto;

import java.util.List;

public record SetPushedInterviewQuestionsRequest(
        List<Long> questionIds
) {
}

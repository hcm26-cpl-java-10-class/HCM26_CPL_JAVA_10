package com.example.starter_project_2025.system.exam.interview.dto;

import java.util.List;

public record StudentInterviewSessionDTO(
        Long examId,
        String examTitle,
        Long attemptId,
        String attemptStatus,
        StudentInterviewQuestionDTO activeQuestion,
        List<StudentInterviewQuestionDTO> questions
) {
}

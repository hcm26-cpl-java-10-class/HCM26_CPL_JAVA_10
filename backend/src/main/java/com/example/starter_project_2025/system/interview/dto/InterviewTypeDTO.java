package com.example.starter_project_2025.system.interview.dto;

import java.math.BigDecimal;
import java.util.List;

public record InterviewTypeDTO(
        Long id,
        Long version,
        String name,
        String description,
        Integer durationMinutes,
        List<CompetencyDTO> competencies,
        List<QuestionDTO> questions) {

    public record CompetencyDTO(
            Long id,
            String name,
            String description,
            BigDecimal weight,
            Integer maxScore,
            Integer displayOrder) {
    }

    public record QuestionDTO(
            Long id,
            String prompt,
            Long competencyId,
            String competencyName,
            Integer displayOrder) {
    }
}

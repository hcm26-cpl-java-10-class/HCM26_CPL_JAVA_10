package com.example.starter_project_2025.system.interview.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.util.List;

public record InterviewTypeRequest(
        Long version,
        @NotBlank @Size(max = 120) String name,
        @Size(max = 1000) String description,
        @NotNull @Min(15) @Max(480) Integer durationMinutes,
        @NotEmpty @Size(max = 20) List<@Valid CompetencyRequest> competencies,
        @NotEmpty @Size(max = 50) List<@Valid QuestionRequest> questions) {

    public record CompetencyRequest(
            @NotBlank @Size(max = 120) String name,
            @Size(max = 500) String description,
            @NotNull @DecimalMin("0.01") BigDecimal weight,
            @NotNull @Min(1) @Max(100) Integer maxScore) {
    }

    public record QuestionRequest(
            @NotBlank @Size(max = 2000) String prompt,
            @Size(max = 120) String competencyName) {
    }
}

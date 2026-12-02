package com.example.starter_project_2025.system.management.studenttransfer;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;
import java.util.List;

public record StudentTransferRequest(
        @NotNull Long studentId,
        Long newDepartmentId,
        Long newClassId,
        @NotBlank @Size(max = 1000) String detailedExplanation,
        LocalDate effectiveDate
) {
    public record Bulk(List<@NotNull Long> studentIds,
                       Long newDepartmentId,
                       Long newClassId,
                       @NotBlank @Size(max = 1000) String detailedExplanation,
                       LocalDate effectiveDate) {}
}

package com.example.starter_project_2025.system.demo.certificate;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

/**
 * Supplemental DTOs for student certificate progress tracking, revocation lifecycle, and eligibility sync.
 */
public final class CertificateExtrasDTO {

    private CertificateExtrasDTO() {
    }

    public record StudentCertificateProgressItem(
            Long enrollmentId,
            Long courseId,
            String courseName,
            String instructorName,
            int completedLessons,
            int totalLessons,
            double progressPercent,
            String examStatus,
            BigDecimal overallExamScore,
            boolean assessmentPlanReady,
            boolean eligibleToIssue,
            List<String> missingRequirements,
            LocalDateTime lastAccessedAt
    ) {
    }

    public record RevokeCertificateRequest(
            @NotBlank(message = "Revocation reason is required")
            @Size(max = 500, message = "Revocation reason must not exceed 500 characters")
            String reason
    ) {
    }

    public record SyncEligibleResponse(
            int checkedEnrollments,
            int newlyIssuedCount,
            LocalDateTime syncedAt
    ) {
    }
}

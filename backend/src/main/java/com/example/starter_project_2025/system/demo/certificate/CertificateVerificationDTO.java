package com.example.starter_project_2025.system.demo.certificate;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

public record CertificateVerificationDTO(
        UUID verificationToken,
        String courseName,
        String studentName,
        LocalDate issuedAt,
        boolean valid,
        CertificateStatus status,
        String credentialCode,
        String instructorName,
        String courseLevel,
        List<String> skills,
        Long totalDurationMinutes,
        LocalDateTime revokedAt,
        String revokedReason
) {
}

package com.example.starter_project_2025.system.demo.certificate;

import com.example.starter_project_2025.base.crud.dto.BaseDTO;
import com.example.starter_project_2025.base.crud.dto.OnCreate;
import jakarta.validation.constraints.NotNull;
import lombok.*;
import lombok.experimental.FieldDefaults;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
public class CertificateDTO extends BaseDTO {
    @NotNull(groups = OnCreate.class, message = "Course is required")
    Long courseId;

    String courseName;

    String instructorName;

    List<String> skills;

    @NotNull(groups = OnCreate.class, message = "User is required")
    Long userId;

    String userFullName;

    String userEmail;

    UUID verificationToken;

    String credentialCode;

    LocalDate issuedAt;

    CertificateStatus status;

    LocalDateTime revokedAt;

    String revokedReason;

    String revokedBy;

}

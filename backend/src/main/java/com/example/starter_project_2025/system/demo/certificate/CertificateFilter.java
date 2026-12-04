package com.example.starter_project_2025.system.demo.certificate;

import com.example.starter_project_2025.base.crud.dto.BaseFilter;
import com.example.starter_project_2025.base.crud.spec.FilterField;
import com.example.starter_project_2025.base.crud.spec.FilterOperator;
import lombok.*;
import lombok.experimental.FieldDefaults;
import org.springframework.format.annotation.DateTimeFormat;

import java.time.LocalDate;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
public class CertificateFilter extends BaseFilter {

    @FilterField(entityField = "course.id")
    Long courseId;

    @FilterField(entityField = "user.id")
    Long userId;

    @FilterField(entityField = "issuedAt", operator = FilterOperator.GREATER_OR_EQUAL)
    @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
    LocalDate issuedFrom;

    @FilterField(entityField = "issuedAt", operator = FilterOperator.LESS_OR_EQUAL)
    @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
    LocalDate issuedTo;

    @FilterField(entityField = "status")
    CertificateStatus status;
}

package com.example.starter_project_2025.system.interview.domain;

import com.example.starter_project_2025.base.crud.domain.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import lombok.AccessLevel;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import lombok.experimental.FieldDefaults;
import lombok.experimental.SuperBuilder;

import java.math.BigDecimal;

@Entity
@Table(
        name = "mock_interview_competencies",
        uniqueConstraints = @UniqueConstraint(
                name = "uk_mock_interview_competency_name",
                columnNames = {"interview_type_id", "name"}))
@Getter
@Setter
@SuperBuilder
@NoArgsConstructor
@AllArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
public class InterviewCompetency extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "interview_type_id", nullable = false)
    InterviewType interviewType;

    @Column(nullable = false, length = 120)
    String name;

    @Column(length = 500)
    String description;

    @Column(nullable = false, precision = 7, scale = 2)
    BigDecimal weight;

    @Column(nullable = false)
    Integer maxScore;

    @Column(nullable = false)
    Integer displayOrder;
}

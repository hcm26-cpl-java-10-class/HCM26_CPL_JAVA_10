package com.example.starter_project_2025.system.interview.domain;

import com.example.starter_project_2025.base.crud.domain.BaseEntity;
import com.example.starter_project_2025.init.annotation.ResourceMenu;
import com.example.starter_project_2025.init.annotation.ResourcePermission;
import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import jakarta.persistence.Version;
import lombok.AccessLevel;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import lombok.experimental.FieldDefaults;
import lombok.experimental.SuperBuilder;

import java.util.ArrayList;
import java.util.List;

@Entity
@Table(
        name = "mock_interview_types",
        uniqueConstraints = @UniqueConstraint(
                name = "uk_mock_interview_type_tenant_name",
                columnNames = {"tenant_id", "name"}))
@Getter
@Setter
@SuperBuilder
@NoArgsConstructor
@AllArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
@ResourcePermission("INTERVIEW")
@ResourceMenu(
        title = "Mock Interviews",
        group = "Training Management",
        icon = "users",
        url = "/mock-interviews",
        order = 80,
        permission = "INTERVIEW_READ")
public class InterviewType extends BaseEntity {

    @Column(name = "tenant_id", nullable = false)
    Long tenantId;

    @Column(nullable = false, length = 120)
    String name;

    @Column(length = 1000)
    String description;

    @Column(nullable = false)
    Integer durationMinutes;

    @Version
    Long version;

    @Builder.Default
    @OneToMany(mappedBy = "interviewType", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("displayOrder ASC, id ASC")
    List<InterviewCompetency> competencies = new ArrayList<>();

    @Builder.Default
    @OneToMany(mappedBy = "interviewType", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("displayOrder ASC, id ASC")
    List<InterviewQuestion> questions = new ArrayList<>();

    public void addCompetency(InterviewCompetency competency) {
        competencies.add(competency);
        competency.setInterviewType(this);
    }

    public void addQuestion(InterviewQuestion question) {
        questions.add(question);
        question.setInterviewType(this);
    }
}

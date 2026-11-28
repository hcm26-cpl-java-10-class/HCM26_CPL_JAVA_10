package com.example.starter_project_2025.system.interview.domain;

import com.example.starter_project_2025.base.crud.domain.BaseEntity;
import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OneToOne;
import jakarta.persistence.OrderBy;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import lombok.AccessLevel;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import lombok.experimental.FieldDefaults;
import lombok.experimental.SuperBuilder;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "mock_interview_scorecards")
@Getter
@Setter
@SuperBuilder
@NoArgsConstructor
@AllArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
public class InterviewScorecard extends BaseEntity {

    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "interview_id", nullable = false, unique = true)
    MockInterview interview;

    @Column(name = "private_notes", length = 10000)
    String privateNotes;

    @Column(name = "overall_feedback", length = 5000)
    String overallFeedback;

    @Column(length = 40)
    String recommendation;

    @Column(name = "submitted_at")
    Instant submittedAt;

    @Column(name = "published_at")
    Instant publishedAt;

    @Version
    Long version;

    @Builder.Default
    @OneToMany(mappedBy = "scorecard", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("id ASC")
    List<InterviewCriterionScore> scores = new ArrayList<>();

    public void addScore(InterviewCriterionScore score) {
        scores.add(score);
        score.setScorecard(this);
    }
}

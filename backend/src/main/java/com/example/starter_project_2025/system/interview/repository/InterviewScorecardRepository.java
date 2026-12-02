package com.example.starter_project_2025.system.interview.repository;

import com.example.starter_project_2025.system.interview.domain.InterviewScorecard;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface InterviewScorecardRepository extends JpaRepository<InterviewScorecard, Long> {
    Optional<InterviewScorecard> findByInterview_Id(Long interviewId);
}

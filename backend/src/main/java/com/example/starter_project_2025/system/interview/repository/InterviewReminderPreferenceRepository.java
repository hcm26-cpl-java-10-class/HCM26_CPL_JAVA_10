package com.example.starter_project_2025.system.interview.repository;

import com.example.starter_project_2025.system.interview.domain.InterviewReminderPreference;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface InterviewReminderPreferenceRepository extends JpaRepository<InterviewReminderPreference, Long> {

    Optional<InterviewReminderPreference> findByUser_Id(Long userId);

    List<InterviewReminderPreference> findAllByUser_IdIn(Collection<Long> userIds);
}

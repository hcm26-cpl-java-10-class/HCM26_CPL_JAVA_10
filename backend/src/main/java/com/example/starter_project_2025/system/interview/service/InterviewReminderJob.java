package com.example.starter_project_2025.system.interview.service;

import com.example.starter_project_2025.system.interview.domain.InterviewSessionStatus;
import com.example.starter_project_2025.system.interview.domain.MockInterview;
import com.example.starter_project_2025.system.interview.repository.MockInterviewRepository;
import com.example.starter_project_2025.system.interview.repository.InterviewReminderPreferenceRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Component
@RequiredArgsConstructor
@Slf4j
@ConditionalOnProperty(name = "app.interview.reminders.enabled", havingValue = "true", matchIfMissing = true)
public class InterviewReminderJob {

    private final MockInterviewRepository interviewRepository;
    private final InterviewReminderPreferenceRepository preferenceRepository;
    private final InterviewOutboxService outboxService;

    @Scheduled(fixedDelayString = "${app.interview.reminder.poll-interval-ms:60000}")
    public void enqueueUpcomingReminders() {
        Instant now = Instant.now();
        List<MockInterview> upcoming = interviewRepository.findAllByStatusAndStartsAtBetweenOrderByStartsAtAsc(
                InterviewSessionStatus.SCHEDULED,
                now,
                now.plusSeconds(48 * 60 * 60));
        if (upcoming.isEmpty()) {
            return;
        }
        List<Long> recipientIds = upcoming.stream()
                .flatMap(interview -> List.of(
                        interview.getStudent().getId(),
                        interview.getInterviewer().getId()).stream())
                .distinct()
                .toList();
        Map<Long, Integer> reminderHoursByUser = preferenceRepository.findAllByUser_IdIn(recipientIds)
                .stream()
                .collect(Collectors.toMap(
                        preference -> preference.getUser().getId(),
                        preference -> preference.getReminderHours()));

        for (MockInterview interview : upcoming) {
            try {
                LocalDateTime localStart = interview.getStartsAt()
                        .atZone(ZoneId.of(interview.getTimeZone()))
                        .toLocalDateTime();
                List<Long> participants = List.of(
                        interview.getStudent().getId(),
                        interview.getInterviewer().getId());
                Map<Long, Integer> participantReminderHours = participants.stream()
                        .collect(Collectors.toMap(
                                userId -> userId,
                                userId -> reminderHoursByUser.getOrDefault(userId, 24)));
                boolean bothUseDefault24Hours = participantReminderHours.values().stream()
                        .allMatch(hours -> hours == 24);
                boolean defaultReminderDue = now.isBefore(interview.getStartsAt())
                        && !now.isBefore(interview.getStartsAt().minusSeconds(24 * 60L * 60L));
                if (bothUseDefault24Hours && defaultReminderDue) {
                    outboxService.enqueue(
                            "INTERVIEW_REMINDER_24H_" + interview.getId(),
                            interview.getTenantId(),
                            interview.getCreatedBy(),
                            interview.getId(),
                            "INTERVIEW_REMINDER",
                            participants,
                            "Mock interview reminder",
                            "Your mock interview is scheduled for " + localStart
                                    + " (" + interview.getTimeZone() + ").",
                            "/mock-interviews");
                    continue;
                }

                for (Map.Entry<Long, Integer> preference : participantReminderHours.entrySet()) {
                    int hours = preference.getValue();
                    if (hours == 0 || !now.isBefore(interview.getStartsAt())
                            || now.isBefore(interview.getStartsAt().minusSeconds(hours * 60L * 60L))) {
                        continue;
                    }
                    String key = "INTERVIEW_REMINDER_" + hours + "H_" + interview.getId()
                            + "_" + interview.getVersion() + "_" + preference.getKey();
                    outboxService.enqueue(
                            key,
                            interview.getTenantId(),
                            interview.getCreatedBy(),
                            interview.getId(),
                            "INTERVIEW_REMINDER",
                            List.of(preference.getKey()),
                            "Mock interview reminder",
                            "Your mock interview is scheduled for " + localStart
                                    + " (" + interview.getTimeZone() + ").",
                            "/mock-interviews");
                }
            } catch (RuntimeException failure) {
                log.warn("Unable to enqueue reminder for mock interview {}", interview.getId(), failure);
            }
        }
    }
}

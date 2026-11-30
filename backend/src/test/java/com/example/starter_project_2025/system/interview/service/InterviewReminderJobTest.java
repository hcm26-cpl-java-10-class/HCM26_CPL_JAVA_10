package com.example.starter_project_2025.system.interview.service;

import com.example.starter_project_2025.system.interview.domain.InterviewReminderPreference;
import com.example.starter_project_2025.system.interview.domain.InterviewSessionStatus;
import com.example.starter_project_2025.system.interview.domain.InterviewType;
import com.example.starter_project_2025.system.interview.domain.MockInterview;
import com.example.starter_project_2025.system.interview.repository.InterviewReminderPreferenceRepository;
import com.example.starter_project_2025.system.interview.repository.MockInterviewRepository;
import com.example.starter_project_2025.system.rbac.user.User;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Instant;
import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class InterviewReminderJobTest {

    @Mock
    private MockInterviewRepository interviewRepository;
    @Mock
    private InterviewReminderPreferenceRepository preferenceRepository;
    @Mock
    private InterviewOutboxService outboxService;

    @InjectMocks
    private InterviewReminderJob job;

    @Test
    void sendsOnlyTheConfiguredOneHourReminderToItsParticipant() {
        User student = user(11L);
        User interviewer = user(12L);
        InterviewType type = new InterviewType();
        type.setDurationMinutes(30);
        MockInterview interview = new MockInterview();
        interview.setId(50L);
        interview.setVersion(2L);
        interview.setTenantId(10L);
        interview.setCreatedBy(7L);
        interview.setStudent(student);
        interview.setInterviewer(interviewer);
        interview.setInterviewType(type);
        interview.setStatus(InterviewSessionStatus.SCHEDULED);
        interview.setTimeZone("UTC");
        interview.setStartsAt(Instant.now().plusSeconds(3500));
        when(interviewRepository.findAllByStatusAndStartsAtBetweenOrderByStartsAtAsc(
                eq(InterviewSessionStatus.SCHEDULED), any(Instant.class), any(Instant.class)))
                .thenReturn(List.of(interview));
        when(preferenceRepository.findAllByUser_IdIn(anyList())).thenReturn(List.of(
                preference(student, 1),
                preference(interviewer, 0)));

        job.enqueueUpcomingReminders();

        verify(outboxService).enqueue(
                eq("INTERVIEW_REMINDER_1H_50_2_11"),
                eq(10L),
                eq(7L),
                eq(50L),
                eq("INTERVIEW_REMINDER"),
                eq(List.of(11L)),
                eq("Mock interview reminder"),
                any(),
                eq("/interviews"));
    }

    @Test
    void defaultTwentyFourHourReminderKeepsItsExistingIdempotencyKey() {
        User student = user(11L);
        User interviewer = user(12L);
        InterviewType type = new InterviewType();
        type.setDurationMinutes(30);
        MockInterview interview = new MockInterview();
        interview.setId(50L);
        interview.setVersion(2L);
        interview.setTenantId(10L);
        interview.setCreatedBy(7L);
        interview.setStudent(student);
        interview.setInterviewer(interviewer);
        interview.setInterviewType(type);
        interview.setStatus(InterviewSessionStatus.SCHEDULED);
        interview.setTimeZone("UTC");
        interview.setStartsAt(Instant.now().plusSeconds(24 * 60 * 60 - 30));
        when(interviewRepository.findAllByStatusAndStartsAtBetweenOrderByStartsAtAsc(
                eq(InterviewSessionStatus.SCHEDULED), any(Instant.class), any(Instant.class)))
                .thenReturn(List.of(interview));
        when(preferenceRepository.findAllByUser_IdIn(anyList())).thenReturn(List.of());

        job.enqueueUpcomingReminders();

        verify(outboxService).enqueue(
                eq("INTERVIEW_REMINDER_24H_50"),
                eq(10L),
                eq(7L),
                eq(50L),
                eq("INTERVIEW_REMINDER"),
                eq(List.of(11L, 12L)),
                eq("Mock interview reminder"),
                any(),
                eq("/interviews"));
    }

    private static User user(Long id) {
        User user = new User();
        user.setId(id);
        return user;
    }

    private static InterviewReminderPreference preference(User user, int hours) {
        InterviewReminderPreference preference = new InterviewReminderPreference();
        preference.setUser(user);
        preference.setReminderHours(hours);
        return preference;
    }
}

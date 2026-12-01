package com.example.starter_project_2025.system.interview.service;

import com.example.starter_project_2025.exception.ConflictException;
import com.example.starter_project_2025.exception.ResourceNotFoundException;
import com.example.starter_project_2025.security.UserPrincipal;
import com.example.starter_project_2025.system.interview.domain.InterviewCompetency;
import com.example.starter_project_2025.system.interview.domain.InterviewCriterionScore;
import com.example.starter_project_2025.system.interview.domain.InterviewAvailabilitySlot;
import com.example.starter_project_2025.system.interview.domain.InterviewAvailabilityStatus;
import com.example.starter_project_2025.system.interview.domain.InterviewBookingRequest;
import com.example.starter_project_2025.system.interview.domain.InterviewBookingStatus;
import com.example.starter_project_2025.system.interview.domain.InterviewScorecard;
import com.example.starter_project_2025.system.interview.domain.InterviewSessionStatus;
import com.example.starter_project_2025.system.interview.domain.InterviewType;
import com.example.starter_project_2025.system.interview.domain.MockInterview;
import com.example.starter_project_2025.system.interview.dto.InterviewScorecardRequest;
import com.example.starter_project_2025.system.interview.dto.InterviewScheduleRequest;
import com.example.starter_project_2025.system.interview.repository.InterviewAvailabilitySlotRepository;
import com.example.starter_project_2025.system.interview.repository.InterviewBookingRequestRepository;
import com.example.starter_project_2025.system.interview.dto.StudentInterviewDTO;
import com.example.starter_project_2025.system.interview.repository.InterviewScorecardRepository;
import com.example.starter_project_2025.system.interview.repository.InterviewTypeRepository;
import com.example.starter_project_2025.system.interview.repository.MockInterviewRepository;
import com.example.starter_project_2025.system.project.tenant.Tenant;
import com.example.starter_project_2025.system.project.tenant.TenantRepository;
import com.example.starter_project_2025.system.rbac.role.Role;
import com.example.starter_project_2025.system.rbac.user.User;
import com.example.starter_project_2025.system.rbac.user.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.access.AccessDeniedException;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class MockInterviewServiceTest {

    private static final Long TENANT_ID = 10L;
    private static final Long INTERVIEW_ID = 40L;

    @Mock
    private InterviewTypeRepository typeRepository;
    @Mock
    private MockInterviewRepository interviewRepository;
    @Mock
    private InterviewScorecardRepository scorecardRepository;
    @Mock
    private InterviewAvailabilitySlotRepository availabilitySlotRepository;
    @Mock
    private InterviewBookingRequestRepository bookingRequestRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private TenantRepository tenantRepository;
    @Mock
    private InterviewAuditWriter auditWriter;
    @Mock
    private InterviewOutboxService outboxService;

    @InjectMocks
    private MockInterviewService service;

    private User student;
    private User interviewer;
    private MockInterview interview;
    private InterviewScorecard scorecard;
    private UserPrincipal studentPrincipal;

    @BeforeEach
    void setUp() {
        student = user(101L, "STUDENT", "Taylor", "Student");
        interviewer = user(102L, "TEACHER", "Jordan", "Interviewer");
        studentPrincipal = principal(student);

        InterviewType type = new InterviewType();
        type.setId(30L);
        type.setTenantId(TENANT_ID);
        type.setName("Backend interview");
        type.setDurationMinutes(45);

        interview = new MockInterview();
        interview.setId(INTERVIEW_ID);
        interview.setTenantId(TENANT_ID);
        interview.setInterviewType(type);
        interview.setStudent(student);
        interview.setInterviewer(interviewer);
        interview.setStartsAt(Instant.parse("2030-01-01T10:00:00Z"));
        interview.setTimeZone("UTC");
        interview.setStatus(InterviewSessionStatus.COMPLETED);

        InterviewCompetency competency = new InterviewCompetency();
        competency.setId(50L);
        competency.setName("Problem solving");
        competency.setWeight(new BigDecimal("1.00"));
        competency.setMaxScore(5);

        InterviewCriterionScore criterionScore = new InterviewCriterionScore();
        criterionScore.setCompetency(competency);
        criterionScore.setScore(new BigDecimal("4.00"));
        criterionScore.setFeedback("Clearly explained the approach.");

        scorecard = new InterviewScorecard();
        scorecard.setInterview(interview);
        scorecard.setPrivateNotes("Confidential interviewer observation.");
        scorecard.setOverallFeedback("A constructive summary.");
        scorecard.setRecommendation("Continue practice");
        scorecard.setScores(List.of(criterionScore));
        interview.setScorecard(scorecard);

        Tenant tenant = new Tenant();
        tenant.setId(TENANT_ID);
        tenant.setActive(true);
        tenant.setIsActive(true);
        lenient().when(userRepository.findByIdAndIsActiveTrue(student.getId())).thenReturn(Optional.of(student));
        lenient().when(tenantRepository.findById(TENANT_ID)).thenReturn(Optional.of(tenant));
        lenient().when(interviewRepository.findByIdAndTenantId(INTERVIEW_ID, TENANT_ID))
                .thenReturn(Optional.of(interview));
    }

    @Test
    void studentCannotSeePrivateNotesOrUnpublishedFeedback() {
        scorecard.setPublishedAt(null);

        StudentInterviewDTO result = service.getMyInterview(INTERVIEW_ID, studentPrincipal);

        assertFalse(result.feedbackPublished());
        assertNull(result.overallFeedback());
        assertNull(result.recommendation());
        assertTrue(result.scores().isEmpty());
        assertFalse(List.of(StudentInterviewDTO.class.getRecordComponents())
                .stream()
                .anyMatch(component -> component.getName().equals("privateNotes")));
    }

    @Test
    void studentOnlyReceivesFeedbackAfterItIsPublished() {
        scorecard.setPublishedAt(Instant.parse("2030-01-02T10:00:00Z"));

        StudentInterviewDTO result = service.getMyInterview(INTERVIEW_ID, studentPrincipal);

        assertTrue(result.feedbackPublished());
        assertEquals("A constructive summary.", result.overallFeedback());
        assertEquals("Clearly explained the approach.", result.scores().getFirst().feedback());
    }

    @Test
    void studentCannotReadAnotherStudentsInterview() {
        User otherStudent = user(103L, "STUDENT", "Morgan", "Other");
        interview.setStudent(otherStudent);

        assertThrows(
                ResourceNotFoundException.class,
                () -> service.getMyInterview(INTERVIEW_ID, studentPrincipal));
    }

    @Test
    void submittedScorecardCannotBeEditedAgain() {
        UserPrincipal teacherPrincipal = principal(interviewer);
        when(userRepository.findByIdAndIsActiveTrue(interviewer.getId())).thenReturn(Optional.of(interviewer));
        when(scorecardRepository.findByInterview_Id(INTERVIEW_ID)).thenReturn(Optional.of(scorecard));
        scorecard.setSubmittedAt(Instant.parse("2030-01-01T11:00:00Z"));

        assertThrows(
                ConflictException.class,
                () -> service.saveScorecard(
                        INTERVIEW_ID,
                        new InterviewScorecardRequest(
                                scorecard.getVersion(), "Changed note", "Changed feedback", "Hire", false, List.of()),
                        teacherPrincipal));
        verify(scorecardRepository, never()).saveAndFlush(any());
    }

    @Test
    void inactiveTenantBlocksStudentInterviewAccess() {
        Tenant inactiveTenant = new Tenant();
        inactiveTenant.setId(TENANT_ID);
        inactiveTenant.setActive(false);
        inactiveTenant.setIsActive(true);
        when(tenantRepository.findById(TENANT_ID)).thenReturn(Optional.of(inactiveTenant));

        assertThrows(
                AccessDeniedException.class,
                () -> service.getMyInterview(INTERVIEW_ID, studentPrincipal));
    }

    @Test
    void scheduleRejectsOverlappingStudentOrInterviewerAppointments() {
        User mentor = user(104L, "MENTOR", "Casey", "Mentor");
        when(userRepository.findByIdAndIsActiveTrue(mentor.getId())).thenReturn(Optional.of(mentor));
        when(userRepository.findByIdAndIsActiveTrue(interviewer.getId())).thenReturn(Optional.of(interviewer));
        when(userRepository.findByIdAndIsActiveTrue(student.getId())).thenReturn(Optional.of(student));
        InterviewType type = interview.getInterviewType();
        type.setIsActive(true);
        when(typeRepository.findByIdAndTenantId(type.getId(), TENANT_ID)).thenReturn(Optional.of(type));
        when(interviewRepository.findPotentialScheduleConflicts(
                eq(TENANT_ID),
                eq(student.getId()),
                eq(interviewer.getId()),
                any(Instant.class),
                any(Instant.class),
                eq(InterviewSessionStatus.CANCELLED))).thenReturn(List.of(interview));

        assertThrows(
                ConflictException.class,
                () -> service.schedule(
                        new InterviewScheduleRequest(
                                type.getId(),
                                student.getId(),
                                interviewer.getId(),
                                null,
                                LocalDateTime.of(2030, 1, 1, 10, 15),
                                "UTC",
                                null),
                        principal(mentor)));
        verify(interviewRepository, never()).saveAndFlush(any());
    }

    @Test
    void studentBookingRequestReservesSlotUntilInterviewerDecision() {
        InterviewAvailabilitySlot slot = new InterviewAvailabilitySlot();
        slot.setId(81L);
        slot.setTenantId(TENANT_ID);
        slot.setInterviewer(interviewer);
        slot.setInterviewType(interview.getInterviewType());
        slot.setStartsAt(Instant.parse("2030-01-01T10:00:00Z"));
        slot.setTimeZone("UTC");
        slot.setStatus(InterviewAvailabilityStatus.OPEN);
        AtomicReference<InterviewBookingRequest> savedRequest = new AtomicReference<>();
        when(availabilitySlotRepository.findForUpdate(81L, TENANT_ID)).thenReturn(Optional.of(slot));
        when(bookingRequestRepository.saveAndFlush(any())).thenAnswer(invocation -> {
            InterviewBookingRequest request = invocation.getArgument(0);
            request.setId(91L);
            savedRequest.set(request);
            return request;
        });
        when(availabilitySlotRepository.saveAndFlush(any())).thenAnswer(invocation -> invocation.getArgument(0));
        when(bookingRequestRepository
                .findFirstByAvailabilitySlot_IdAndStudent_IdOrderByCreatedAtDesc(81L, student.getId()))
                .thenAnswer(invocation -> Optional.of(savedRequest.get()));

        var result = service.requestBooking(81L, studentPrincipal);
        var retry = service.requestBooking(81L, studentPrincipal);

        assertEquals(InterviewBookingStatus.PENDING, result.status());
        assertEquals(result.id(), retry.id());
        assertEquals(InterviewAvailabilityStatus.REQUESTED, slot.getStatus());
        assertEquals(student.getFullName(), result.studentName());
        verify(bookingRequestRepository).saveAndFlush(any());
        verify(auditWriter).write(eq(TENANT_ID), eq(null), eq(student.getId()), eq("BOOKING_REQUESTED"), eq(null), any());
        verify(outboxService).enqueue(
                eq("INTERVIEW_BOOKING_REQUESTED_91"),
                eq(TENANT_ID),
                eq(student.getId()),
                eq(91L),
                eq("INTERVIEW_BOOKING_REQUESTED"),
                any(),
                any(),
                any(),
                any());
    }

    @Test
    void anotherStudentCannotReserveAnAlreadyRequestedSlot() {
        InterviewAvailabilitySlot slot = new InterviewAvailabilitySlot();
        slot.setId(81L);
        slot.setTenantId(TENANT_ID);
        slot.setInterviewer(interviewer);
        slot.setInterviewType(interview.getInterviewType());
        slot.setStartsAt(Instant.parse("2030-01-01T10:00:00Z"));
        slot.setTimeZone("UTC");
        slot.setStatus(InterviewAvailabilityStatus.REQUESTED);
        when(availabilitySlotRepository.findForUpdate(81L, TENANT_ID)).thenReturn(Optional.of(slot));

        assertThrows(ConflictException.class, () -> service.requestBooking(81L, studentPrincipal));

        verify(bookingRequestRepository, never()).saveAndFlush(any());
    }

    @Test
    void interviewerApprovalCreatesScheduledInterviewAndLocksSlot() {
        User mentor = user(104L, "MENTOR", "Casey", "Mentor");
        when(userRepository.findByIdAndIsActiveTrue(mentor.getId())).thenReturn(Optional.of(mentor));
        when(userRepository.findByIdAndIsActiveTrue(interviewer.getId())).thenReturn(Optional.of(interviewer));
        InterviewType type = interview.getInterviewType();
        type.setIsActive(true);
        when(typeRepository.findByIdAndTenantId(type.getId(), TENANT_ID)).thenReturn(Optional.of(type));

        InterviewAvailabilitySlot slot = new InterviewAvailabilitySlot();
        slot.setId(81L);
        slot.setTenantId(TENANT_ID);
        slot.setInterviewer(interviewer);
        slot.setInterviewType(type);
        slot.setStartsAt(Instant.parse("2030-01-01T10:00:00Z"));
        slot.setTimeZone("UTC");
        slot.setStatus(InterviewAvailabilityStatus.REQUESTED);
        InterviewBookingRequest request = new InterviewBookingRequest();
        request.setId(91L);
        request.setTenantId(TENANT_ID);
        request.setAvailabilitySlot(slot);
        request.setStudent(student);
        request.setStatus(InterviewBookingStatus.PENDING);
        when(bookingRequestRepository.findByIdAndTenantId(91L, TENANT_ID)).thenReturn(Optional.of(request));
        when(availabilitySlotRepository.findForUpdate(81L, TENANT_ID)).thenReturn(Optional.of(slot));
        when(interviewRepository.findPotentialScheduleConflicts(
                eq(TENANT_ID),
                eq(student.getId()),
                eq(interviewer.getId()),
                any(Instant.class),
                any(Instant.class),
                eq(InterviewSessionStatus.CANCELLED))).thenReturn(List.of());
        AtomicReference<MockInterview> createdInterview = new AtomicReference<>();
        when(interviewRepository.saveAndFlush(any())).thenAnswer(invocation -> {
            MockInterview saved = invocation.getArgument(0);
            saved.setId(92L);
            createdInterview.set(saved);
            return saved;
        });
        when(interviewRepository.findByIdAndTenantId(92L, TENANT_ID))
                .thenAnswer(invocation -> Optional.of(createdInterview.get()));
        when(scorecardRepository.save(any())).thenAnswer(invocation -> invocation.getArgument(0));
        when(bookingRequestRepository.saveAndFlush(any())).thenAnswer(invocation -> invocation.getArgument(0));
        when(availabilitySlotRepository.saveAndFlush(any())).thenAnswer(invocation -> invocation.getArgument(0));

        var result = service.approveBooking(91L, principal(mentor));

        assertEquals(92L, result.id());
        assertEquals(InterviewBookingStatus.APPROVED, request.getStatus());
        assertEquals(InterviewAvailabilityStatus.BOOKED, slot.getStatus());
        verify(auditWriter).write(eq(TENANT_ID), eq(92L), eq(mentor.getId()), eq("BOOKING_APPROVED"), eq(null), any());
    }

    @Test
    void identicalScorecardSubmitRetryReturnsTheLockedScorecard() {
        when(userRepository.findByIdAndIsActiveTrue(interviewer.getId())).thenReturn(Optional.of(interviewer));
        when(scorecardRepository.findByInterview_Id(INTERVIEW_ID)).thenReturn(Optional.of(scorecard));
        scorecard.setSubmittedAt(Instant.parse("2030-01-01T11:00:00Z"));

        var result = service.saveScorecard(
                INTERVIEW_ID,
                new InterviewScorecardRequest(
                        0L,
                        "Confidential interviewer observation.",
                        "A constructive summary.",
                        "Continue practice",
                        true,
                        List.of(new InterviewScorecardRequest.CriterionScoreRequest(
                                50L,
                                new BigDecimal("4.00"),
                                "Clearly explained the approach."))),
                principal(interviewer));

        assertEquals(INTERVIEW_ID, result.interviewId());
        assertTrue(result.submittedAt() != null);
        verify(scorecardRepository, never()).saveAndFlush(any());
    }

    @Test
    void staleScorecardVersionIsRejected() {
        when(userRepository.findByIdAndIsActiveTrue(interviewer.getId())).thenReturn(Optional.of(interviewer));
        when(scorecardRepository.findByInterview_Id(INTERVIEW_ID)).thenReturn(Optional.of(scorecard));
        scorecard.setVersion(2L);

        assertThrows(
                ConflictException.class,
                () -> service.saveScorecard(
                        INTERVIEW_ID,
                        new InterviewScorecardRequest(1L, "", "", "", false, List.of()),
                        principal(interviewer)));
        verify(scorecardRepository, never()).saveAndFlush(any());
    }

    private static User user(Long id, String roleName, String firstName, String lastName) {
        Role role = new Role();
        role.setId(id + 1000);
        role.setName(roleName);
        role.setIsActive(true);

        User user = new User();
        user.setId(id);
        user.setTenantId(TENANT_ID);
        user.setIsActive(true);
        user.setLocked(false);
        user.setFirstName(firstName);
        user.setLastName(lastName);
        user.setEmail(firstName.toLowerCase() + "@example.test");
        user.setRoles(new HashSet<>(Set.of(role)));
        return user;
    }

    private static UserPrincipal principal(User user) {
        return new UserPrincipal(user, Set.<GrantedAuthority>of());
    }
}

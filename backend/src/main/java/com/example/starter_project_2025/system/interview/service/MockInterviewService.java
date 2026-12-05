package com.example.starter_project_2025.system.interview.service;

import com.example.starter_project_2025.exception.ConflictException;
import com.example.starter_project_2025.exception.ResourceNotFoundException;
import com.example.starter_project_2025.security.UserPrincipal;
import com.example.starter_project_2025.system.interview.domain.InterviewAvailabilitySlot;
import com.example.starter_project_2025.system.interview.domain.InterviewAvailabilityStatus;
import com.example.starter_project_2025.system.interview.domain.InterviewBookingRequest;
import com.example.starter_project_2025.system.interview.domain.InterviewBookingStatus;
import com.example.starter_project_2025.system.interview.domain.InterviewCompetency;
import com.example.starter_project_2025.system.interview.domain.InterviewCriterionScore;
import com.example.starter_project_2025.system.interview.domain.InterviewQuestion;
import com.example.starter_project_2025.system.interview.domain.InterviewScorecard;
import com.example.starter_project_2025.system.interview.domain.InterviewSessionStatus;
import com.example.starter_project_2025.system.interview.domain.InterviewType;
import com.example.starter_project_2025.system.interview.domain.MockInterview;
import com.example.starter_project_2025.system.interview.dto.InterviewScheduleRequest;
import com.example.starter_project_2025.system.interview.dto.InterviewAvailabilitySlotDTO;
import com.example.starter_project_2025.system.interview.dto.InterviewAvailabilitySlotRequest;
import com.example.starter_project_2025.system.interview.dto.InterviewBookingRequestDTO;
import com.example.starter_project_2025.system.interview.dto.InterviewScorecardDTO;
import com.example.starter_project_2025.system.interview.dto.InterviewScorecardRequest;
import com.example.starter_project_2025.system.interview.dto.InterviewSessionDTO;
import com.example.starter_project_2025.system.interview.dto.InterviewTypeDTO;
import com.example.starter_project_2025.system.interview.dto.InterviewTypeRequest;
import com.example.starter_project_2025.system.interview.dto.InterviewUserOptionDTO;
import com.example.starter_project_2025.system.interview.dto.StudentInterviewDTO;
import com.example.starter_project_2025.system.interview.repository.InterviewScorecardRepository;
import com.example.starter_project_2025.system.interview.repository.InterviewAvailabilitySlotRepository;
import com.example.starter_project_2025.system.interview.repository.InterviewBookingRequestRepository;
import com.example.starter_project_2025.system.interview.repository.InterviewTypeRepository;
import com.example.starter_project_2025.system.interview.repository.MockInterviewRepository;
import com.example.starter_project_2025.system.project.tenant.Tenant;
import com.example.starter_project_2025.system.project.tenant.TenantRepository;
import com.example.starter_project_2025.system.rbac.role.Role;
import com.example.starter_project_2025.system.rbac.user.User;
import com.example.starter_project_2025.system.rbac.user.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.net.URI;
import java.time.DateTimeException;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

import static org.springframework.http.HttpStatus.CONFLICT;
import static org.springframework.http.HttpStatus.FORBIDDEN;
import static org.springframework.http.HttpStatus.UNPROCESSABLE_ENTITY;

@Service
@RequiredArgsConstructor
public class MockInterviewService {

    private static final Set<String> INTERVIEWER_ROLES = Set.of("MENTOR", "TEACHER");
    private static final int MAX_INTERVIEW_DURATION_MINUTES = 480;

    private final InterviewTypeRepository typeRepository;
    private final MockInterviewRepository interviewRepository;
    private final InterviewScorecardRepository scorecardRepository;
    private final InterviewAvailabilitySlotRepository availabilitySlotRepository;
    private final InterviewBookingRequestRepository bookingRequestRepository;
    private final UserRepository userRepository;
    private final TenantRepository tenantRepository;
    private final InterviewAuditWriter auditWriter;
    private final InterviewOutboxService outboxService;

    @Transactional(readOnly = true)
    public List<InterviewTypeDTO> getTypes(UserPrincipal principal) {
        User actor = requireActor(principal);
        requireManagerOrInterviewer(actor);
        Long tenantId = requireActiveTenant(actor);
        return typeRepository.findAllByTenantIdAndIsActiveTrueOrderByNameAsc(tenantId)
                .stream()
                .map(this::toTypeDTO)
                .toList();
    }

    @Transactional
    public InterviewTypeDTO createType(InterviewTypeRequest request, UserPrincipal principal) {
        User actor = requireActor(principal);
        requireManager(actor);
        Long tenantId = requireActiveTenant(actor);
        validateTypeRequest(request);
        if (typeRepository.existsByTenantIdAndNameIgnoreCase(tenantId, request.name().trim())) {
            throw new ConflictException("An interview type with this name already exists.");
        }

        InterviewType type = new InterviewType();
        type.setTenantId(tenantId);
        applyTypeRequest(type, request);
        InterviewType saved = typeRepository.saveAndFlush(type);
        InterviewTypeDTO result = toTypeDTO(saved);
        auditWriter.write(tenantId, null, actor.getId(), "TYPE_CREATED", null, result);
        outboxService.enqueue(
                "INTERVIEW_TYPE_CREATED_" + saved.getId(),
                tenantId,
                actor.getId(),
                saved.getId(),
                "INTERVIEW_TYPE_CREATED",
                List.of(),
                null,
                null,
                null);
        return result;
    }

    @Transactional
    public InterviewTypeDTO updateType(Long typeId, InterviewTypeRequest request, UserPrincipal principal) {
        User actor = requireActor(principal);
        requireManager(actor);
        Long tenantId = requireActiveTenant(actor);
        validateTypeRequest(request);
        InterviewType type = typeRepository.findByIdAndTenantId(typeId, tenantId)
                .filter(row -> Boolean.TRUE.equals(row.getIsActive()))
                .orElseThrow(() -> new ResourceNotFoundException("Interview type not found"));
        if (typeRepository.existsByTenantIdAndNameIgnoreCaseAndIdNot(
                tenantId, request.name().trim(), typeId)) {
            throw new ConflictException("An interview type with this name already exists.");
        }

        InterviewTypeDTO before = toTypeDTO(type);
        if (hasSameTypeContent(type, request)) {
            return before;
        }
        if (request.version() == null || !request.version().equals(type.getVersion())) {
            throw new ConflictException("The interview type was changed by another request. Reload and try again.");
        }
        boolean hasSessions = interviewRepository.existsByInterviewType_IdAndStatusNot(
                typeId, InterviewSessionStatus.CANCELLED);
        if (hasSessions && (type.getDurationMinutes().intValue() != request.durationMinutes()
                || !hasSameQuestionSet(type, request))) {
            throw new ConflictException(
                    "Interview duration, competencies, and questions cannot change after sessions are created.");
        }

        type.setName(request.name().trim());
        type.setDescription(trimToNull(request.description()));
        if (!hasSessions) {
            applyTypeStructure(type, request);
        }
        InterviewType saved = typeRepository.saveAndFlush(type);
        InterviewTypeDTO after = toTypeDTO(saved);
        auditWriter.write(tenantId, null, actor.getId(), "TYPE_UPDATED", before, after);
        outboxService.enqueue(
                "INTERVIEW_TYPE_UPDATED_" + saved.getId() + "_" + Instant.now().toEpochMilli(),
                tenantId,
                actor.getId(),
                saved.getId(),
                "INTERVIEW_TYPE_UPDATED",
                List.of(),
                null,
                null,
                null);
        return after;
    }

    @Transactional
    public void archiveType(Long typeId, UserPrincipal principal) {
        User actor = requireActor(principal);
        requireManager(actor);
        Long tenantId = requireActiveTenant(actor);
        InterviewType type = typeRepository.findByIdAndTenantId(typeId, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Interview type not found"));
        if (!Boolean.TRUE.equals(type.getIsActive())) {
            return;
        }
        InterviewTypeDTO before = toTypeDTO(type);
        type.setIsActive(false);
        typeRepository.save(type);
        auditWriter.write(tenantId, null, actor.getId(), "TYPE_ARCHIVED", before, toTypeDTO(type));
        outboxService.enqueue(
                "INTERVIEW_TYPE_ARCHIVED_" + typeId,
                tenantId,
                actor.getId(),
                typeId,
                "INTERVIEW_TYPE_ARCHIVED",
                List.of(),
                null,
                null,
                null);
    }

    @Transactional(readOnly = true)
    public List<InterviewUserOptionDTO> getStudentOptions(UserPrincipal principal) {
        User actor = requireActor(principal);
        requireManager(actor);
        Long tenantId = requireActiveTenant(actor);
        return userRepository.findActiveUsersByTenantIdAndRoleNameIn(tenantId, List.of("STUDENT"))
                .stream()
                .map(this::toUserOption)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<InterviewUserOptionDTO> getInterviewerOptions(UserPrincipal principal) {
        User actor = requireActor(principal);
        requireManager(actor);
        Long tenantId = requireActiveTenant(actor);
        return userRepository.findActiveUsersByTenantIdAndRoleNameIn(tenantId, INTERVIEWER_ROLES)
                .stream()
                .map(this::toUserOption)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<InterviewAvailabilitySlotDTO> getOpenAvailability(UserPrincipal principal) {
        User student = requireActor(principal);
        requireStudent(student);
        Long tenantId = requireActiveTenant(student);
        return availabilitySlotRepository
                .findAllByTenantIdAndStatusAndStartsAtAfterOrderByStartsAtAsc(
                        tenantId, InterviewAvailabilityStatus.OPEN, Instant.now())
                .stream()
                .map(this::toAvailabilityDTO)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<InterviewAvailabilitySlotDTO> getAvailability(UserPrincipal principal) {
        User actor = requireActor(principal);
        requireManagerOrInterviewer(actor);
        Long tenantId = requireActiveTenant(actor);
        List<InterviewAvailabilitySlot> slots = isManager(actor)
                ? availabilitySlotRepository.findAllByTenantIdOrderByStartsAtAsc(tenantId)
                : availabilitySlotRepository.findAllByTenantIdAndInterviewer_IdOrderByStartsAtAsc(
                        tenantId, actor.getId());
        return slots.stream().map(this::toAvailabilityDTO).toList();
    }

    @Transactional
    public InterviewAvailabilitySlotDTO createAvailability(
            InterviewAvailabilitySlotRequest request,
            UserPrincipal principal) {
        User actor = requireActor(principal);
        requireManagerOrInterviewer(actor);
        Long tenantId = requireActiveTenant(actor);
        User interviewer;
        if (isManager(actor)) {
            if (request.interviewerId() == null) {
                throw invalid("Choose an interviewer for this availability slot.");
            }
            interviewer = requireUserInTenant(request.interviewerId(), tenantId);
        } else {
            if (request.interviewerId() != null && !request.interviewerId().equals(actor.getId())) {
                throw new AccessDeniedException("Interviewers can publish availability only for themselves.");
            }
            interviewer = actor;
        }
        if (INTERVIEWER_ROLES.stream().noneMatch(role -> hasRole(interviewer, role))) {
            throw invalid("The selected interviewer must have the Mentor or Teacher role.");
        }

        InterviewType type = typeRepository.findByIdAndTenantId(request.interviewTypeId(), tenantId)
                .filter(row -> Boolean.TRUE.equals(row.getIsActive()))
                .orElseThrow(() -> new ResourceNotFoundException("Interview type not found"));
        ZoneId zone = parseTimeZone(request.timeZone());
        Instant startsAt = parseFutureInstant(request.startsAt(), zone);
        String meetingUrl = trimToNull(request.meetingUrl());
        validateMeetingUrl(meetingUrl);
        Instant endsAt = startsAt.plusSeconds(type.getDurationMinutes() * 60L);
        Instant lookback = startsAt.minusSeconds(MAX_INTERVIEW_DURATION_MINUTES * 60L);

        List<MockInterview> scheduledConflicts = interviewRepository.findPotentialScheduleConflicts(
                tenantId,
                interviewer.getId(),
                interviewer.getId(),
                lookback,
                endsAt,
                InterviewSessionStatus.CANCELLED);
        if (scheduledConflicts.stream().anyMatch(existing -> overlaps(
                startsAt,
                endsAt,
                existing.getStartsAt(),
                existing.getStartsAt().plusSeconds(existing.getInterviewType().getDurationMinutes() * 60L)))) {
            throw new ConflictException("The interviewer already has an interview during this time.");
        }

        List<InterviewAvailabilitySlot> existingSlots =
                availabilitySlotRepository.findAllByTenantIdAndInterviewer_IdAndStartsAtBetweenAndStatusIn(
                        tenantId,
                        interviewer.getId(),
                        lookback,
                        endsAt,
                        List.of(InterviewAvailabilityStatus.OPEN, InterviewAvailabilityStatus.REQUESTED,
                                InterviewAvailabilityStatus.BOOKED));
        if (existingSlots.stream().anyMatch(existing -> overlaps(
                startsAt,
                endsAt,
                existing.getStartsAt(),
                existing.getStartsAt()
                        .plusSeconds(existing.getInterviewType().getDurationMinutes() * 60L)))) {
            throw new ConflictException("The interviewer already has an availability slot during this time.");
        }

        InterviewAvailabilitySlot slot = new InterviewAvailabilitySlot();
        slot.setTenantId(tenantId);
        slot.setInterviewer(interviewer);
        slot.setInterviewType(type);
        slot.setStartsAt(startsAt);
        slot.setTimeZone(zone.getId());
        slot.setMeetingUrl(meetingUrl);
        slot.setStatus(InterviewAvailabilityStatus.OPEN);
        InterviewAvailabilitySlot saved = availabilitySlotRepository.saveAndFlush(slot);
        InterviewAvailabilitySlotDTO after = toAvailabilityDTO(saved);
        auditWriter.write(tenantId, null, actor.getId(), "AVAILABILITY_PUBLISHED", null, after);
        return after;
    }

    @Transactional
    public void cancelAvailability(Long slotId, UserPrincipal principal) {
        User actor = requireActor(principal);
        requireManagerOrInterviewer(actor);
        Long tenantId = requireActiveTenant(actor);
        InterviewAvailabilitySlot slot = availabilitySlotRepository.findForUpdate(slotId, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Availability slot not found"));
        requireSlotOwnerOrManager(slot, actor);
        if (slot.getStatus() == InterviewAvailabilityStatus.CANCELLED) {
            return;
        }
        if (slot.getStatus() != InterviewAvailabilityStatus.OPEN) {
            throw new ConflictException("Only an open availability slot can be removed.");
        }
        InterviewAvailabilitySlotDTO before = toAvailabilityDTO(slot);
        slot.setStatus(InterviewAvailabilityStatus.CANCELLED);
        InterviewAvailabilitySlot saved = availabilitySlotRepository.saveAndFlush(slot);
        auditWriter.write(tenantId, null, actor.getId(), "AVAILABILITY_CANCELLED", before, toAvailabilityDTO(saved));
    }

    @Transactional(readOnly = true)
    public List<InterviewBookingRequestDTO> getMyBookingRequests(UserPrincipal principal) {
        User student = requireActor(principal);
        requireStudent(student);
        Long tenantId = requireActiveTenant(student);
        return bookingRequestRepository
                .findAllByTenantIdAndStudent_IdOrderByCreatedAtDesc(tenantId, student.getId())
                .stream()
                .map(this::toBookingRequestDTO)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<InterviewBookingRequestDTO> getBookingRequests(UserPrincipal principal) {
        User actor = requireActor(principal);
        requireManagerOrInterviewer(actor);
        Long tenantId = requireActiveTenant(actor);
        List<InterviewBookingRequest> requests = isManager(actor)
                ? bookingRequestRepository.findAllByTenantIdOrderByCreatedAtDesc(tenantId)
                : bookingRequestRepository
                        .findAllByTenantIdAndAvailabilitySlot_Interviewer_IdOrderByCreatedAtDesc(
                                tenantId, actor.getId());
        return requests.stream().map(this::toBookingRequestDTO).toList();
    }

    @Transactional
    public InterviewBookingRequestDTO requestBooking(Long slotId, UserPrincipal principal) {
        User student = requireActor(principal);
        requireStudent(student);
        Long tenantId = requireActiveTenant(student);
        InterviewAvailabilitySlot slot = availabilitySlotRepository.findForUpdate(slotId, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Availability slot not found"));
        if (slot.getStatus() != InterviewAvailabilityStatus.OPEN) {
            InterviewBookingRequest existingRequest = bookingRequestRepository
                    .findFirstByAvailabilitySlot_IdAndStudent_IdOrderByCreatedAtDesc(slotId, student.getId())
                    .orElse(null);
            if (existingRequest != null
                    && (existingRequest.getStatus() == InterviewBookingStatus.PENDING
                            || existingRequest.getStatus() == InterviewBookingStatus.APPROVED)) {
                return toBookingRequestDTO(existingRequest);
            }
            throw new ConflictException("This time is no longer available. Refresh the list and choose another.");
        }
        if (!slot.getStartsAt().isAfter(Instant.now())) {
            throw invalid("Only future availability slots can be requested.");
        }

        InterviewBookingRequest request = new InterviewBookingRequest();
        request.setTenantId(tenantId);
        request.setAvailabilitySlot(slot);
        request.setStudent(student);
        request.setStatus(InterviewBookingStatus.PENDING);
        InterviewBookingRequest saved = bookingRequestRepository.saveAndFlush(request);

        InterviewBookingRequestDTO after = toBookingRequestDTO(saved);
        slot.setStatus(InterviewAvailabilityStatus.REQUESTED);
        availabilitySlotRepository.saveAndFlush(slot);
        auditWriter.write(tenantId, null, student.getId(), "BOOKING_REQUESTED", null, after);
        outboxService.enqueue(
                "INTERVIEW_BOOKING_REQUESTED_" + saved.getId(),
                tenantId,
                student.getId(),
                saved.getId(),
                "INTERVIEW_BOOKING_REQUESTED",
                List.of(slot.getInterviewer().getId()),
                "Mock interview booking request",
                student.getFullName() + " requested " + slot.getInterviewType().getName()
                        + " for " + after.startsAt() + " (" + after.timeZone() + ").",
                "/mock-interviews");
        return after;
    }

    @Transactional
    public InterviewSessionDTO approveBooking(Long requestId, UserPrincipal principal) {
        User actor = requireActor(principal);
        requireManagerOrInterviewer(actor);
        Long tenantId = requireActiveTenant(actor);
        InterviewBookingRequest request = bookingRequestRepository.findByIdAndTenantId(requestId, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Booking request not found"));
        InterviewAvailabilitySlot slot = availabilitySlotRepository
                .findForUpdate(request.getAvailabilitySlot().getId(), tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Availability slot not found"));
        requireSlotOwnerOrManager(slot, actor);
        if (request.getStatus() == InterviewBookingStatus.APPROVED && request.getInterview() != null) {
            return toSessionDTO(request.getInterview());
        }
        if (request.getStatus() != InterviewBookingStatus.PENDING
                || slot.getStatus() != InterviewAvailabilityStatus.REQUESTED) {
            throw new ConflictException("This booking request is no longer pending.");
        }

        LocalDateTime localStart = LocalDateTime.ofInstant(slot.getStartsAt(), ZoneId.of(slot.getTimeZone()));
        ValidatedSchedule schedule = validateSchedule(
                new InterviewScheduleRequest(
                        slot.getInterviewType().getId(),
                        request.getStudent().getId(),
                        slot.getInterviewer().getId(),
                        null,
                        localStart,
                        slot.getTimeZone(),
                        slot.getMeetingUrl()),
                tenantId,
                null);
        InterviewSessionDTO session = createScheduledInterview(schedule, tenantId, actor, "SESSION_SCHEDULED");
        request.setStatus(InterviewBookingStatus.APPROVED);
        request.setInterview(findInterview(session.id(), tenantId));
        slot.setStatus(InterviewAvailabilityStatus.BOOKED);
        bookingRequestRepository.saveAndFlush(request);
        availabilitySlotRepository.saveAndFlush(slot);
        auditWriter.write(tenantId, session.id(), actor.getId(), "BOOKING_APPROVED", null, toBookingRequestDTO(request));
        return session;
    }

    @Transactional
    public InterviewBookingRequestDTO rejectBooking(Long requestId, UserPrincipal principal) {
        User actor = requireActor(principal);
        requireManagerOrInterviewer(actor);
        Long tenantId = requireActiveTenant(actor);
        InterviewBookingRequest request = bookingRequestRepository.findByIdAndTenantId(requestId, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Booking request not found"));
        InterviewAvailabilitySlot slot = availabilitySlotRepository
                .findForUpdate(request.getAvailabilitySlot().getId(), tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Availability slot not found"));
        requireSlotOwnerOrManager(slot, actor);
        if (request.getStatus() == InterviewBookingStatus.REJECTED) {
            return toBookingRequestDTO(request);
        }
        if (request.getStatus() != InterviewBookingStatus.PENDING
                || slot.getStatus() != InterviewAvailabilityStatus.REQUESTED) {
            throw new ConflictException("This booking request is no longer pending.");
        }
        InterviewBookingRequestDTO before = toBookingRequestDTO(request);
        request.setStatus(InterviewBookingStatus.REJECTED);
        slot.setStatus(InterviewAvailabilityStatus.OPEN);
        InterviewBookingRequest saved = bookingRequestRepository.saveAndFlush(request);
        availabilitySlotRepository.saveAndFlush(slot);
        InterviewBookingRequestDTO after = toBookingRequestDTO(saved);
        auditWriter.write(tenantId, null, actor.getId(), "BOOKING_REJECTED", before, after);
        outboxService.enqueue(
                "INTERVIEW_BOOKING_REJECTED_" + saved.getId(),
                tenantId,
                actor.getId(),
                saved.getId(),
                "INTERVIEW_BOOKING_REJECTED",
                List.of(saved.getStudent().getId()),
                "Mock interview request update",
                "Your request for " + slot.getInterviewType().getName()
                        + " on " + after.startsAt() + " was not approved. You may request another open time.",
                "/mock-interviews");
        return after;
    }

    @Transactional
    public InterviewBookingRequestDTO withdrawBooking(Long requestId, UserPrincipal principal) {
        User student = requireActor(principal);
        requireStudent(student);
        Long tenantId = requireActiveTenant(student);
        InterviewBookingRequest request = bookingRequestRepository.findByIdAndTenantId(requestId, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Booking request not found"));
        if (!request.getStudent().getId().equals(student.getId())) {
            throw new ResourceNotFoundException("Booking request not found");
        }
        InterviewAvailabilitySlot slot = availabilitySlotRepository
                .findForUpdate(request.getAvailabilitySlot().getId(), tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Availability slot not found"));
        if (request.getStatus() == InterviewBookingStatus.WITHDRAWN) {
            return toBookingRequestDTO(request);
        }
        if (request.getStatus() != InterviewBookingStatus.PENDING
                || slot.getStatus() != InterviewAvailabilityStatus.REQUESTED) {
            throw new ConflictException("Only pending booking requests can be withdrawn.");
        }
        InterviewBookingRequestDTO before = toBookingRequestDTO(request);
        request.setStatus(InterviewBookingStatus.WITHDRAWN);
        slot.setStatus(InterviewAvailabilityStatus.OPEN);
        InterviewBookingRequest saved = bookingRequestRepository.saveAndFlush(request);
        availabilitySlotRepository.saveAndFlush(slot);
        InterviewBookingRequestDTO after = toBookingRequestDTO(saved);
        auditWriter.write(tenantId, null, student.getId(), "BOOKING_WITHDRAWN", before, after);
        outboxService.enqueue(
                "INTERVIEW_BOOKING_WITHDRAWN_" + saved.getId(),
                tenantId,
                student.getId(),
                saved.getId(),
                "INTERVIEW_BOOKING_WITHDRAWN",
                List.of(slot.getInterviewer().getId()),
                "Mock interview request withdrawn",
                student.getFullName() + " withdrew the request for " + slot.getInterviewType().getName()
                        + " on " + after.startsAt() + ".",
                "/mock-interviews");
        return after;
    }

    @Transactional
    public InterviewSessionDTO schedule(InterviewScheduleRequest request, UserPrincipal principal) {
        User actor = requireActor(principal);
        requireManager(actor);
        Long tenantId = requireActiveTenant(actor);
        ValidatedSchedule schedule = validateSchedule(request, tenantId, null);
        return createScheduledInterview(schedule, tenantId, actor, "SESSION_SCHEDULED");
    }

    @Transactional
    public InterviewSessionDTO updateSchedule(
            Long interviewId,
            InterviewScheduleRequest request,
            UserPrincipal principal) {
        User actor = requireActor(principal);
        requireManager(actor);
        Long tenantId = requireActiveTenant(actor);
        MockInterview interview = findInterview(interviewId, tenantId);
        InterviewScorecard scorecard = requireScorecard(interview);
        if (interview.getStatus() != InterviewSessionStatus.SCHEDULED
                || scorecard.getSubmittedAt() != null) {
            throw new ConflictException("Only a scheduled interview without a submitted scorecard can be changed.");
        }

        ValidatedSchedule schedule = validateSchedule(request, tenantId, interviewId);
        boolean typeChanged = !interview.getInterviewType().getId().equals(schedule.type().getId());
        boolean assignmentChanged = typeChanged
                || !interview.getStudent().getId().equals(schedule.student().getId())
                || !interview.getInterviewer().getId().equals(schedule.interviewer().getId());
        if (assignmentChanged && hasScorecardContent(scorecard)) {
            throw new ConflictException("A draft scorecard must be cleared before changing the assigned people or type.");
        }
        if (!assignmentChanged
                && interview.getStartsAt().equals(schedule.startsAt())
                && interview.getTimeZone().equals(schedule.zone().getId())
                && java.util.Objects.equals(interview.getMeetingUrl(), schedule.meetingUrl())) {
            return toSessionDTO(interview);
        }
        if (request.version() == null || !request.version().equals(interview.getVersion())) {
            throw new ConflictException("The interview was changed by another request. Reload and try again.");
        }
        InterviewSessionDTO before = toSessionDTO(interview);
        interview.setInterviewType(schedule.type());
        interview.setStudent(schedule.student());
        interview.setInterviewer(schedule.interviewer());
        interview.setStartsAt(schedule.startsAt());
        interview.setTimeZone(schedule.zone().getId());
        interview.setMeetingUrl(schedule.meetingUrl());
        MockInterview saved = interviewRepository.saveAndFlush(interview);
        if (typeChanged) {
            resetScorecard(saved, schedule.type());
        }

        InterviewSessionDTO after = toSessionDTO(saved);
        auditWriter.write(tenantId, saved.getId(), actor.getId(), "SESSION_RESCHEDULED", before, after);
        outboxService.enqueue(
                "INTERVIEW_RESCHEDULED_" + saved.getId() + "_" + Instant.now().toEpochMilli(),
                tenantId,
                actor.getId(),
                saved.getId(),
                "INTERVIEW_RESCHEDULED",
                List.of(schedule.student().getId(), schedule.interviewer().getId()),
                "Mock interview updated",
                "A mock interview is now scheduled for " + after.startsAt() + " (" + after.timeZone() + ").",
                "/mock-interviews");
        return after;
    }

    @Transactional
    public InterviewSessionDTO cancel(Long interviewId, UserPrincipal principal) {
        User actor = requireActor(principal);
        requireManager(actor);
        Long tenantId = requireActiveTenant(actor);
        MockInterview interview = findInterview(interviewId, tenantId);
        if (interview.getStatus() != InterviewSessionStatus.SCHEDULED) {
            if (interview.getStatus() == InterviewSessionStatus.CANCELLED) {
                return toSessionDTO(interview);
            }
            throw new ConflictException("Only scheduled interviews can be cancelled.");
        }
        InterviewSessionDTO before = toSessionDTO(interview);
        interview.setStatus(InterviewSessionStatus.CANCELLED);
        MockInterview saved = interviewRepository.saveAndFlush(interview);
        InterviewSessionDTO after = toSessionDTO(saved);
        auditWriter.write(tenantId, saved.getId(), actor.getId(), "SESSION_CANCELLED", before, after);
        outboxService.enqueue(
                "INTERVIEW_CANCELLED_" + saved.getId(),
                tenantId,
                actor.getId(),
                saved.getId(),
                "INTERVIEW_CANCELLED",
                List.of(saved.getStudent().getId(), saved.getInterviewer().getId()),
                "Mock interview cancelled",
                "The mock interview scheduled for " + before.startsAt() + " has been cancelled.",
                "/mock-interviews");
        return after;
    }

    @Transactional(readOnly = true)
    public List<InterviewSessionDTO> getSessions(UserPrincipal principal) {
        User actor = requireActor(principal);
        requireManagerOrInterviewer(actor);
        Long tenantId = requireActiveTenant(actor);
        List<MockInterview> interviews = isManager(actor)
                ? interviewRepository.findAllByTenantIdOrderByStartsAtDesc(tenantId)
                : interviewRepository.findAllByTenantIdAndInterviewer_IdOrderByStartsAtDesc(
                        tenantId, actor.getId());
        return interviews.stream().map(this::toSessionDTO).toList();
    }

    @Transactional(readOnly = true)
    public InterviewSessionDTO getSession(Long interviewId, UserPrincipal principal) {
        User actor = requireActor(principal);
        requireManagerOrInterviewer(actor);
        Long tenantId = requireActiveTenant(actor);
        MockInterview interview = findInterview(interviewId, tenantId);
        requireAssignedOrManager(interview, actor);
        return toSessionDTO(interview);
    }

    @Transactional(readOnly = true)
    public List<StudentInterviewDTO> getMyInterviews(UserPrincipal principal) {
        User student = requireActor(principal);
        requireStudent(student);
        Long tenantId = requireActiveTenant(student);
        return interviewRepository.findAllByTenantIdAndStudent_IdOrderByStartsAtAsc(tenantId, student.getId())
                .stream()
                .map(this::toStudentDTO)
                .toList();
    }

    @Transactional(readOnly = true)
    public StudentInterviewDTO getMyInterview(Long interviewId, UserPrincipal principal) {
        User student = requireActor(principal);
        requireStudent(student);
        Long tenantId = requireActiveTenant(student);
        MockInterview interview = findInterview(interviewId, tenantId);
        if (!interview.getStudent().getId().equals(student.getId())) {
            throw new ResourceNotFoundException("Interview not found");
        }
        return toStudentDTO(interview);
    }

    @Transactional(readOnly = true)
    public InterviewScorecardDTO getScorecard(Long interviewId, UserPrincipal principal) {
        User actor = requireActor(principal);
        requireManagerOrInterviewer(actor);
        Long tenantId = requireActiveTenant(actor);
        MockInterview interview = findInterview(interviewId, tenantId);
        requireAssignedOrManager(interview, actor);
        return toScorecardDTO(requireScorecard(interview));
    }

    @Transactional
    public InterviewScorecardDTO saveScorecard(
            Long interviewId,
            InterviewScorecardRequest request,
            UserPrincipal principal) {
        User actor = requireActor(principal);
        requireManagerOrInterviewer(actor);
        Long tenantId = requireActiveTenant(actor);
        MockInterview interview = findInterview(interviewId, tenantId);
        requireAssignedOrManager(interview, actor);
        InterviewScorecard scorecard = requireScorecard(interview);
        if (scorecard.getSubmittedAt() != null) {
            if (isSameSubmittedScorecard(scorecard, request)) {
                return toScorecardDTO(scorecard);
            }
            throw new ConflictException("The scorecard is locked after submission.");
        }
        if (request.version() == null || !request.version().equals(scorecard.getVersion())) {
            throw new ConflictException("The scorecard was changed by another request. Reload and try again.");
        }

        InterviewScorecardDTO before = toScorecardDTO(scorecard);
        List<InterviewScorecardRequest.CriterionScoreRequest> requestedScores =
                request.scores() == null ? List.of() : request.scores();
        Set<Long> submittedCompetencyIds = new HashSet<>();
        Map<Long, InterviewCriterionScore> scoresByCompetency = new HashMap<>();
        for (InterviewCriterionScore score : scorecard.getScores()) {
            scoresByCompetency.put(score.getCompetency().getId(), score);
        }

        for (InterviewScorecardRequest.CriterionScoreRequest item : requestedScores) {
            if (!submittedCompetencyIds.add(item.competencyId())) {
                throw invalid("A competency can only be scored once.");
            }
            InterviewCriterionScore score = scoresByCompetency.get(item.competencyId());
            if (score == null) {
                throw invalid("The scorecard contains an unknown competency.");
            }
            if (item.score() != null
                    && item.score().compareTo(BigDecimal.valueOf(score.getCompetency().getMaxScore())) > 0) {
                throw invalid("A competency score cannot exceed its configured maximum.");
            }
            score.setScore(item.score());
            score.setFeedback(trimToNull(item.feedback()));
        }

        scorecard.setPrivateNotes(trimToNull(request.privateNotes()));
        scorecard.setOverallFeedback(trimToNull(request.overallFeedback()));
        scorecard.setRecommendation(trimToNull(request.recommendation()));
        boolean submitted = Boolean.TRUE.equals(request.submit());
        if (submitted) {
            if (scorecard.getOverallFeedback() == null) {
                throw invalid("Overall feedback is required before submitting the scorecard.");
            }
            boolean everyCriterionScored = scorecard.getScores().stream()
                    .allMatch(score -> score.getScore() != null);
            if (!everyCriterionScored) {
                throw invalid("Every competency must have a score before submitting.");
            }
            scorecard.setSubmittedAt(Instant.now());
            interview.setStatus(InterviewSessionStatus.COMPLETED);
        }

        InterviewScorecard saved = scorecardRepository.saveAndFlush(scorecard);
        if (submitted) {
            interviewRepository.save(interview);
        }
        InterviewScorecardDTO after = toScorecardDTO(saved);
        auditWriter.write(
                tenantId,
                interviewId,
                actor.getId(),
                submitted ? "SCORECARD_SUBMITTED" : "SCORECARD_SAVED",
                before,
                after);
        outboxService.enqueue(
                (submitted ? "INTERVIEW_SCORECARD_SUBMITTED_" : "INTERVIEW_SCORECARD_SAVED_")
                        + interviewId + "_" + Instant.now().toEpochMilli(),
                tenantId,
                actor.getId(),
                interviewId,
                submitted ? "INTERVIEW_SCORECARD_SUBMITTED" : "INTERVIEW_SCORECARD_SAVED",
                List.of(),
                null,
                null,
                null);
        return after;
    }

    @Transactional
    public InterviewScorecardDTO publishFeedback(Long interviewId, UserPrincipal principal) {
        User actor = requireActor(principal);
        requireManagerOrInterviewer(actor);
        Long tenantId = requireActiveTenant(actor);
        MockInterview interview = findInterview(interviewId, tenantId);
        requireAssignedOrManager(interview, actor);
        InterviewScorecard scorecard = requireScorecard(interview);
        if (scorecard.getSubmittedAt() == null) {
            throw new ConflictException("Submit the scorecard before publishing feedback.");
        }
        if (scorecard.getPublishedAt() != null) {
            return toScorecardDTO(scorecard);
        }

        InterviewScorecardDTO before = toScorecardDTO(scorecard);
        scorecard.setPublishedAt(Instant.now());
        InterviewScorecard saved = scorecardRepository.saveAndFlush(scorecard);
        InterviewScorecardDTO after = toScorecardDTO(saved);
        auditWriter.write(tenantId, interviewId, actor.getId(), "FEEDBACK_PUBLISHED", before, after);
        outboxService.enqueue(
                "INTERVIEW_FEEDBACK_PUBLISHED_" + interviewId,
                tenantId,
                actor.getId(),
                interviewId,
                "INTERVIEW_FEEDBACK_PUBLISHED",
                List.of(interview.getStudent().getId()),
                "Mock interview feedback is available",
                "Your interviewer has published feedback for your mock interview.",
                "/student/mock-interviews/" + interviewId);
        return after;
    }

    private void resetScorecard(MockInterview interview, InterviewType type) {
        InterviewScorecard scorecard = requireScorecard(interview);
        scorecard.getScores().clear();
        for (InterviewCompetency competency : type.getCompetencies()) {
            InterviewCriterionScore score = new InterviewCriterionScore();
            score.setCompetency(competency);
            scorecard.addScore(score);
        }
        scorecardRepository.save(scorecard);
    }

    private boolean hasScorecardContent(InterviewScorecard scorecard) {
        return trimToNull(scorecard.getPrivateNotes()) != null
                || trimToNull(scorecard.getOverallFeedback()) != null
                || trimToNull(scorecard.getRecommendation()) != null
                || scorecard.getScores().stream()
                        .anyMatch(score -> score.getScore() != null || trimToNull(score.getFeedback()) != null);
    }

    private boolean isSameSubmittedScorecard(
            InterviewScorecard scorecard,
            InterviewScorecardRequest request) {
        if (!Boolean.TRUE.equals(request.submit())
                || !java.util.Objects.equals(trimToNull(scorecard.getPrivateNotes()), trimToNull(request.privateNotes()))
                || !java.util.Objects.equals(trimToNull(scorecard.getOverallFeedback()), trimToNull(request.overallFeedback()))
                || !java.util.Objects.equals(trimToNull(scorecard.getRecommendation()), trimToNull(request.recommendation()))) {
            return false;
        }
        List<InterviewScorecardRequest.CriterionScoreRequest> requested =
                request.scores() == null ? List.of() : request.scores();
        if (requested.size() != scorecard.getScores().size()) {
            return false;
        }
        Map<Long, InterviewScorecardRequest.CriterionScoreRequest> requestsByCompetency = new HashMap<>();
        for (InterviewScorecardRequest.CriterionScoreRequest item : requested) {
            if (requestsByCompetency.put(item.competencyId(), item) != null) {
                return false;
            }
        }
        return scorecard.getScores().stream().allMatch(existing -> {
            InterviewScorecardRequest.CriterionScoreRequest item =
                    requestsByCompetency.get(existing.getCompetency().getId());
            return item != null
                    && sameDecimal(existing.getScore(), item.score())
                    && java.util.Objects.equals(
                            trimToNull(existing.getFeedback()),
                            trimToNull(item.feedback()));
        });
    }

    private boolean sameDecimal(BigDecimal left, BigDecimal right) {
        return left == null ? right == null : right != null && left.compareTo(right) == 0;
    }

    private InterviewSessionDTO createScheduledInterview(
            ValidatedSchedule schedule,
            Long tenantId,
            User actor,
            String auditAction) {
        MockInterview interview = new MockInterview();
        interview.setTenantId(tenantId);
        interview.setInterviewType(schedule.type());
        interview.setStudent(schedule.student());
        interview.setInterviewer(schedule.interviewer());
        interview.setStartsAt(schedule.startsAt());
        interview.setTimeZone(schedule.zone().getId());
        interview.setMeetingUrl(schedule.meetingUrl());
        interview.setStatus(InterviewSessionStatus.SCHEDULED);
        MockInterview saved = interviewRepository.saveAndFlush(interview);

        InterviewScorecard scorecard = new InterviewScorecard();
        scorecard.setInterview(saved);
        for (InterviewCompetency competency : schedule.type().getCompetencies()) {
            InterviewCriterionScore score = new InterviewCriterionScore();
            score.setCompetency(competency);
            scorecard.addScore(score);
        }
        saved.setScorecard(scorecard);
        scorecardRepository.save(scorecard);

        InterviewSessionDTO after = toSessionDTO(saved);
        auditWriter.write(tenantId, saved.getId(), actor.getId(), auditAction, null, after);
        outboxService.enqueue(
                "INTERVIEW_SCHEDULED_" + saved.getId(),
                tenantId,
                actor.getId(),
                saved.getId(),
                "INTERVIEW_SCHEDULED",
                List.of(schedule.student().getId(), schedule.interviewer().getId()),
                "Mock interview scheduled",
                "A mock interview is scheduled for " + after.startsAt() + " (" + after.timeZone() + ").",
                "/mock-interviews");
        return after;
    }

    private ValidatedSchedule validateSchedule(
            InterviewScheduleRequest request,
            Long tenantId,
            Long excludedInterviewId) {
        InterviewType type = typeRepository.findByIdAndTenantId(request.interviewTypeId(), tenantId)
                .filter(row -> Boolean.TRUE.equals(row.getIsActive()))
                .orElseThrow(() -> new ResourceNotFoundException("Interview type not found"));
        User student = requireUserInTenant(request.studentId(), tenantId);
        User interviewer = requireUserInTenant(request.interviewerId(), tenantId);
        if (!hasRole(student, "STUDENT")) {
            throw invalid("The selected candidate must have the Student role.");
        }
        if (INTERVIEWER_ROLES.stream().noneMatch(role -> hasRole(interviewer, role))) {
            throw invalid("The selected interviewer must have the Mentor or Teacher role.");
        }
        if (student.getId().equals(interviewer.getId())) {
            throw invalid("A student cannot be assigned as their own interviewer.");
        }

        ZoneId zone = parseTimeZone(request.timeZone());
        Instant startsAt = parseFutureInstant(request.startsAt(), zone);

        String meetingUrl = trimToNull(request.meetingUrl());
        validateMeetingUrl(meetingUrl);
        Instant newEnd = startsAt.plusSeconds(type.getDurationMinutes() * 60L);
        Instant lookback = startsAt.minusSeconds(MAX_INTERVIEW_DURATION_MINUTES * 60L);
        List<MockInterview> possibleConflicts = interviewRepository.findPotentialScheduleConflicts(
                tenantId,
                student.getId(),
                interviewer.getId(),
                lookback,
                newEnd,
                InterviewSessionStatus.CANCELLED);
        for (MockInterview existing : possibleConflicts) {
            if (existing.getId().equals(excludedInterviewId)) {
                continue;
            }
            Instant existingEnd = existing.getStartsAt()
                    .plusSeconds(existing.getInterviewType().getDurationMinutes() * 60L);
            boolean overlaps = existing.getStartsAt().isBefore(newEnd) && startsAt.isBefore(existingEnd);
            if (overlaps) {
                throw new ConflictException(
                        "The student or interviewer already has an interview during this time.");
            }
        }
        return new ValidatedSchedule(type, student, interviewer, startsAt, zone, meetingUrl);
    }

    private ZoneId parseTimeZone(String timeZone) {
        if (timeZone == null || timeZone.isBlank()) {
            throw invalid("Choose a valid IANA time zone.");
        }
        try {
            return ZoneId.of(timeZone.trim());
        } catch (DateTimeException failure) {
            throw invalid("Choose a valid IANA time zone.");
        }
    }

    private Instant parseFutureInstant(LocalDateTime localStart, ZoneId zone) {
        if (localStart == null || zone.getRules().getValidOffsets(localStart).size() != 1) {
            throw invalid("The selected local time is ambiguous or invalid in this time zone.");
        }
        Instant startsAt = localStart.atZone(zone).toInstant();
        if (!startsAt.isAfter(Instant.now())) {
            throw invalid("Interview start time must be in the future.");
        }
        return startsAt;
    }

    private boolean overlaps(Instant firstStart, Instant firstEnd, Instant secondStart, Instant secondEnd) {
        return firstStart.isBefore(secondEnd) && secondStart.isBefore(firstEnd);
    }

    private void validateMeetingUrl(String meetingUrl) {
        if (meetingUrl == null) {
            return;
        }
        URI uri;
        try {
            uri = URI.create(meetingUrl);
        } catch (IllegalArgumentException failure) {
            throw invalid("Meeting URL must be a valid HTTP or HTTPS URL.");
        }
        String scheme = uri.getScheme();
        if (!uri.isAbsolute()
                || uri.getHost() == null
                || scheme == null
                || !(scheme.equalsIgnoreCase("https") || scheme.equalsIgnoreCase("http"))) {
            throw invalid("Meeting URL must be an absolute HTTP or HTTPS URL.");
        }
    }

    private void validateTypeRequest(InterviewTypeRequest request) {
        Set<String> competencyNames = new HashSet<>();
        for (InterviewTypeRequest.CompetencyRequest competency : request.competencies()) {
            if (!competencyNames.add(competency.name().trim().toLowerCase(Locale.ROOT))) {
                throw invalid("Competency names must be unique within an interview type.");
            }
        }
        for (InterviewTypeRequest.QuestionRequest question : request.questions()) {
            if (question.competencyName() != null && !question.competencyName().isBlank()
                    && !competencyNames.contains(question.competencyName().trim().toLowerCase(Locale.ROOT))) {
                throw invalid("Each question competency must match a competency in this scorecard.");
            }
        }
    }

    private void applyTypeRequest(InterviewType type, InterviewTypeRequest request) {
        type.setName(request.name().trim());
        type.setDescription(trimToNull(request.description()));
        type.setDurationMinutes(request.durationMinutes());
        applyTypeStructure(type, request);
        type.setIsActive(true);
    }

    private void applyTypeStructure(InterviewType type, InterviewTypeRequest request) {
        type.getCompetencies().clear();
        Map<String, InterviewCompetency> competenciesByName = new HashMap<>();
        int competencyOrder = 0;
        for (InterviewTypeRequest.CompetencyRequest item : request.competencies()) {
            InterviewCompetency competency = new InterviewCompetency();
            competency.setName(item.name().trim());
            competency.setDescription(trimToNull(item.description()));
            competency.setWeight(item.weight());
            competency.setMaxScore(item.maxScore());
            competency.setDisplayOrder(competencyOrder++);
            type.addCompetency(competency);
            competenciesByName.put(item.name().trim().toLowerCase(Locale.ROOT), competency);
        }

        type.getQuestions().clear();
        int questionOrder = 0;
        for (InterviewTypeRequest.QuestionRequest item : request.questions()) {
            InterviewQuestion question = new InterviewQuestion();
            question.setPrompt(item.prompt().trim());
            question.setDisplayOrder(questionOrder++);
            if (item.competencyName() != null && !item.competencyName().isBlank()) {
                question.setCompetency(
                        competenciesByName.get(item.competencyName().trim().toLowerCase(Locale.ROOT)));
            }
            type.addQuestion(question);
        }
    }

    private boolean hasSameQuestionSet(InterviewType type, InterviewTypeRequest request) {
        List<InterviewCompetency> existingCompetencies = type.getCompetencies();
        List<InterviewTypeRequest.CompetencyRequest> requestedCompetencies = request.competencies();
        if (existingCompetencies.size() != requestedCompetencies.size()
                || type.getQuestions().size() != request.questions().size()) {
            return false;
        }
        for (int index = 0; index < existingCompetencies.size(); index++) {
            InterviewCompetency existing = existingCompetencies.get(index);
            InterviewTypeRequest.CompetencyRequest requested = requestedCompetencies.get(index);
            if (!existing.getName().equalsIgnoreCase(requested.name().trim())
                    || !java.util.Objects.equals(existing.getDescription(), trimToNull(requested.description()))
                    || existing.getWeight().compareTo(requested.weight()) != 0
                    || !existing.getMaxScore().equals(requested.maxScore())) {
                return false;
            }
        }
        for (int index = 0; index < type.getQuestions().size(); index++) {
            InterviewQuestion existing = type.getQuestions().get(index);
            InterviewTypeRequest.QuestionRequest requested = request.questions().get(index);
            String existingCompetencyName = existing.getCompetency() == null
                    ? null
                    : existing.getCompetency().getName();
            String requestedCompetencyName = trimToNull(requested.competencyName());
            if (!existing.getPrompt().equals(requested.prompt().trim())
                    || !java.util.Objects.equals(
                            existingCompetencyName == null ? null : existingCompetencyName.toLowerCase(Locale.ROOT),
                            requestedCompetencyName == null
                                    ? null
                                    : requestedCompetencyName.toLowerCase(Locale.ROOT))) {
                return false;
            }
        }
        return true;
    }

    private InterviewTypeDTO toTypeDTO(InterviewType type) {
        return new InterviewTypeDTO(
                type.getId(),
                type.getVersion(),
                type.getName(),
                type.getDescription(),
                type.getDurationMinutes(),
                type.getCompetencies().stream()
                        .map(item -> new InterviewTypeDTO.CompetencyDTO(
                                item.getId(),
                                item.getName(),
                                item.getDescription(),
                                item.getWeight(),
                                item.getMaxScore(),
                                item.getDisplayOrder()))
                        .toList(),
                type.getQuestions().stream()
                        .map(item -> new InterviewTypeDTO.QuestionDTO(
                                item.getId(),
                                item.getPrompt(),
                                item.getCompetency() == null ? null : item.getCompetency().getId(),
                                item.getCompetency() == null ? null : item.getCompetency().getName(),
                                item.getDisplayOrder()))
                        .toList());
    }

    private boolean hasSameTypeContent(InterviewType type, InterviewTypeRequest request) {
        return type.getName().equals(request.name().trim())
                && java.util.Objects.equals(type.getDescription(), trimToNull(request.description()))
                && type.getDurationMinutes().equals(request.durationMinutes())
                && hasSameQuestionSet(type, request);
    }

    private InterviewSessionDTO toSessionDTO(MockInterview interview) {
        InterviewScorecard scorecard = interview.getScorecard();
        return new InterviewSessionDTO(
                interview.getId(),
                interview.getVersion(),
                interview.getInterviewType().getId(),
                interview.getInterviewType().getName(),
                interview.getStudent().getId(),
                interview.getStudent().getFullName(),
                interview.getInterviewer().getId(),
                interview.getInterviewer().getFullName(),
                interview.getStartsAt().atZone(ZoneId.of(interview.getTimeZone())).toLocalDateTime(),
                interview.getTimeZone(),
                interview.getMeetingUrl(),
                interview.getStatus(),
                scorecard == null ? null : scorecard.getSubmittedAt(),
                scorecard == null ? null : scorecard.getPublishedAt());
    }

    private InterviewAvailabilitySlotDTO toAvailabilityDTO(InterviewAvailabilitySlot slot) {
        return new InterviewAvailabilitySlotDTO(
                slot.getId(),
                slot.getInterviewer().getId(),
                slot.getInterviewer().getFullName(),
                slot.getInterviewType().getId(),
                slot.getInterviewType().getName(),
                LocalDateTime.ofInstant(slot.getStartsAt(), ZoneId.of(slot.getTimeZone())),
                slot.getTimeZone(),
                slot.getInterviewType().getDurationMinutes(),
                slot.getStatus() == InterviewAvailabilityStatus.BOOKED ? slot.getMeetingUrl() : null,
                slot.getStatus());
    }

    private InterviewBookingRequestDTO toBookingRequestDTO(InterviewBookingRequest request) {
        InterviewAvailabilitySlot slot = request.getAvailabilitySlot();
        return new InterviewBookingRequestDTO(
                request.getId(),
                slot.getId(),
                request.getInterview() == null ? null : request.getInterview().getId(),
                request.getStudent().getFullName(),
                slot.getInterviewer().getFullName(),
                slot.getInterviewType().getId(),
                slot.getInterviewType().getName(),
                LocalDateTime.ofInstant(slot.getStartsAt(), ZoneId.of(slot.getTimeZone())),
                slot.getTimeZone(),
                request.getStatus() == InterviewBookingStatus.APPROVED ? slot.getMeetingUrl() : null,
                request.getStatus());
    }

    private InterviewScorecardDTO toScorecardDTO(InterviewScorecard scorecard) {
        return new InterviewScorecardDTO(
                scorecard.getInterview().getId(),
                scorecard.getVersion(),
                scorecard.getPrivateNotes(),
                scorecard.getOverallFeedback(),
                scorecard.getRecommendation(),
                scorecard.getSubmittedAt(),
                scorecard.getPublishedAt(),
                scorecard.getScores().stream()
                        .map(item -> new InterviewScorecardDTO.CriterionScoreDTO(
                                item.getCompetency().getId(),
                                item.getCompetency().getName(),
                                item.getScore(),
                                item.getCompetency().getWeight(),
                                item.getCompetency().getMaxScore(),
                                item.getFeedback()))
                        .toList());
    }

    private StudentInterviewDTO toStudentDTO(MockInterview interview) {
        InterviewScorecard scorecard = interview.getScorecard();
        boolean published = scorecard != null && scorecard.getPublishedAt() != null;
        List<StudentInterviewDTO.PublishedCriterionDTO> scores = published
                ? scorecard.getScores().stream()
                        .map(item -> new StudentInterviewDTO.PublishedCriterionDTO(
                                item.getCompetency().getName(),
                                item.getScore(),
                                item.getCompetency().getWeight(),
                                item.getCompetency().getMaxScore(),
                                item.getFeedback()))
                        .toList()
                : List.of();
        return new StudentInterviewDTO(
                interview.getId(),
                interview.getInterviewType().getName(),
                interview.getInterviewer().getFullName(),
                interview.getStartsAt().atZone(ZoneId.of(interview.getTimeZone())).toLocalDateTime(),
                interview.getTimeZone(),
                interview.getMeetingUrl(),
                interview.getStatus(),
                published,
                published ? scorecard.getOverallFeedback() : null,
                published ? scorecard.getRecommendation() : null,
                scores);
    }

    private InterviewUserOptionDTO toUserOption(User user) {
        return new InterviewUserOptionDTO(user.getId(), user.getFullName(), user.getEmail());
    }

    private InterviewScorecard requireScorecard(MockInterview interview) {
        return scorecardRepository.findByInterview_Id(interview.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Interview scorecard not found"));
    }

    private MockInterview findInterview(Long id, Long tenantId) {
        return interviewRepository.findByIdAndTenantId(id, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Interview not found"));
    }

    private User requireActor(UserPrincipal principal) {
        if (principal == null || principal.getUser() == null || principal.getUser().getId() == null) {
            throw new AccessDeniedException("Authenticated user is required.");
        }
        return requireUserInTenant(principal.getUser().getId(), principal.getUser().getTenantId());
    }

    private User requireUserInTenant(Long userId, Long tenantId) {
        if (tenantId == null) {
            throw new AccessDeniedException("A tenant scope is required.");
        }
        User user = userRepository.findByIdAndIsActiveTrue(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
        if (!tenantId.equals(user.getTenantId())) {
            throw new ResourceNotFoundException("User not found");
        }
        if (Boolean.TRUE.equals(user.getLocked())) {
            throw new AccessDeniedException("User account is locked.");
        }
        return user;
    }

    private Long requireActiveTenant(User actor) {
        Long tenantId = actor.getTenantId();
        if (tenantId == null) {
            throw new AccessDeniedException("A tenant scope is required.");
        }
        Tenant tenant = tenantRepository.findById(tenantId)
                .orElseThrow(() -> new AccessDeniedException("Tenant scope is unavailable."));
        if (!Boolean.TRUE.equals(tenant.getActive()) || !Boolean.TRUE.equals(tenant.getIsActive())) {
            throw new AccessDeniedException("The tenant is not active.");
        }
        return tenantId;
    }

    private void requireManager(User user) {
        if (!hasRole(user, "ADMIN") && !hasRole(user, "MENTOR")) {
            throw new AccessDeniedException("Only a Mentor or Admin can manage mock interviews.");
        }
    }

    private void requireManagerOrInterviewer(User user) {
        if (!isManager(user) && INTERVIEWER_ROLES.stream().noneMatch(role -> hasRole(user, role))) {
            throw new AccessDeniedException("Only an assigned interviewer, Mentor, or Admin can access this data.");
        }
    }

    private void requireAssignedOrManager(MockInterview interview, User actor) {
        if (!isManager(actor) && !interview.getInterviewer().getId().equals(actor.getId())) {
            throw new AccessDeniedException("Interviewers can only access sessions assigned to them.");
        }
    }

    private void requireSlotOwnerOrManager(InterviewAvailabilitySlot slot, User actor) {
        if (!isManager(actor) && !slot.getInterviewer().getId().equals(actor.getId())) {
            throw new AccessDeniedException("Interviewers can only manage their own availability and requests.");
        }
    }

    private void requireStudent(User user) {
        if (!hasRole(user, "STUDENT")) {
            throw new AccessDeniedException("This endpoint is available to students only.");
        }
    }

    private boolean isManager(User user) {
        return hasRole(user, "ADMIN") || hasRole(user, "MENTOR");
    }

    private boolean hasRole(User user, String roleName) {
        return user.getRoles().stream()
                .filter(role -> Boolean.TRUE.equals(role.getIsActive()))
                .map(Role::getName)
                .anyMatch(name -> roleName.equalsIgnoreCase(name));
    }

    private ResponseStatusException invalid(String message) {
        return new ResponseStatusException(UNPROCESSABLE_ENTITY, message);
    }

    private String trimToNull(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        return value.trim();
    }

    private record ValidatedSchedule(
            InterviewType type,
            User student,
            User interviewer,
            Instant startsAt,
            ZoneId zone,
            String meetingUrl) {
    }
}

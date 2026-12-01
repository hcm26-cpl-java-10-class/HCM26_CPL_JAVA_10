package com.example.starter_project_2025.system.exam.interview.service;

import com.example.starter_project_2025.exception.BadRequestException;
import com.example.starter_project_2025.exception.ResourceNotFoundException;
import com.example.starter_project_2025.security.UserPrincipal;
import com.example.starter_project_2025.system.demo.course.CourseRepository;
import com.example.starter_project_2025.system.demo.department.DepartmentRepository;
import com.example.starter_project_2025.system.demo.enrollment.CourseEnrollmentService;
import com.example.starter_project_2025.system.exam.core.service.ExamAccessGuard;
import com.example.starter_project_2025.system.exam.interview.domain.*;
import com.example.starter_project_2025.system.exam.interview.dto.*;
import com.example.starter_project_2025.system.notification.NotificationService;
import com.example.starter_project_2025.system.notification.service.EmailService;
import com.example.starter_project_2025.system.rbac.user.User;
import com.example.starter_project_2025.system.rbac.user.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.*;
import java.util.regex.Pattern;

@Service
@RequiredArgsConstructor
public class InterviewInvitationService {

    private static final Pattern EMAIL_PATTERN = Pattern.compile("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$");

    private final InterviewSessionRepository sessionRepository;
    private final InterviewInvitationRepository invitationRepository;
    private final UserRepository userRepository;
    private final CourseRepository courseRepository;
    private final CourseEnrollmentService courseEnrollmentService;
    private final DepartmentRepository departmentRepository;
    private final ExamAccessGuard examAccessGuard;

    @Autowired(required = false)
    private EmailService emailService;

    @Autowired(required = false)
    private NotificationService notificationService;

    @Transactional(readOnly = true)
    public List<InterviewInvitationDTO> listSessionInvitations(Long sessionId, UserPrincipal principal) {
        InterviewSession session = requireManageableSession(sessionId, principal);
        return invitationRepository.findAllBySession_IdAndIsActiveTrueOrderByCreatedAtDesc(session.getId())
                .stream()
                .map(inv -> toDto(inv, true))
                .toList();
    }

    @Transactional
    public InterviewBatchInviteResponseDTO inviteByEmails(
            Long sessionId,
            InterviewInviteEmailsRequest request,
            UserPrincipal principal
    ) {
        InterviewSession session = requireInvitableSession(sessionId, principal);
        List<InterviewBatchInviteItemDTO> items = new ArrayList<>();
        Set<String> seenEmails = new LinkedHashSet<>();

        for (String rawEmail : request.emails()) {
            String email = rawEmail == null ? "" : rawEmail.trim().toLowerCase(Locale.ROOT);
            if (email.isEmpty()) {
                continue;
            }
            if (!seenEmails.add(email)) {
                items.add(new InterviewBatchInviteItemDTO(
                        email, null, null, null,
                        InterviewBatchInviteItemDTO.Outcome.SKIPPED,
                        "Duplicate email in request"
                ));
                continue;
            }
            if (!EMAIL_PATTERN.matcher(email).matches()) {
                items.add(new InterviewBatchInviteItemDTO(
                        email, null, null, null,
                        InterviewBatchInviteItemDTO.Outcome.FAILED,
                        "Invalid email format"
                ));
                continue;
            }

            User user = userRepository.findByEmail(email).orElse(null);
            if (user == null || !Boolean.TRUE.equals(user.getIsActive())) {
                items.add(new InterviewBatchInviteItemDTO(
                        email, null, null, null,
                        InterviewBatchInviteItemDTO.Outcome.EMAIL_NOT_REGISTERED,
                        "Email is not registered to an active account"
                ));
                continue;
            }
            if (!isStudentRole(user)) {
                items.add(new InterviewBatchInviteItemDTO(
                        email, user.getId(), user.getFullName(), null,
                        InterviewBatchInviteItemDTO.Outcome.FAILED,
                        "Account does not have STUDENT role"
                ));
                continue;
            }

            items.add(inviteSingleStudent(
                    session, user, InterviewInvitationSource.EMAIL,
                    null, null, request.note(), request.expiresAt()
            ));
        }

        return summarizeBatch(items);
    }

    @Transactional
    public InterviewBatchInviteResponseDTO inviteByUsers(
            Long sessionId,
            InterviewInviteUsersRequest request,
            UserPrincipal principal
    ) {
        InterviewSession session = requireInvitableSession(sessionId, principal);
        List<InterviewBatchInviteItemDTO> items = new ArrayList<>();
        Set<Long> seenIds = new LinkedHashSet<>();

        for (Long userId : request.userIds()) {
            if (userId == null || !seenIds.add(userId)) {
                continue;
            }
            User user = userRepository.findByIdAndIsActiveTrue(userId).orElse(null);
            if (user == null) {
                items.add(new InterviewBatchInviteItemDTO(
                        null, userId, null, null,
                        InterviewBatchInviteItemDTO.Outcome.FAILED,
                        "Active user not found"
                ));
                continue;
            }
            if (!isStudentRole(user)) {
                items.add(new InterviewBatchInviteItemDTO(
                        user.getEmail(), user.getId(), user.getFullName(), null,
                        InterviewBatchInviteItemDTO.Outcome.FAILED,
                        "Account does not have STUDENT role"
                ));
                continue;
            }

            items.add(inviteSingleStudent(
                    session, user, InterviewInvitationSource.USER,
                    null, null, request.note(), request.expiresAt()
            ));
        }

        return summarizeBatch(items);
    }

    @Transactional
    public InterviewBatchInviteResponseDTO inviteByCourse(
            Long sessionId,
            InterviewInviteGroupRequest request,
            UserPrincipal principal
    ) {
        InterviewSession session = requireInvitableSession(sessionId, principal);
        Long courseId = request.targetId();
        courseRepository.findById(courseId)
                .orElseThrow(() -> new ResourceNotFoundException("Course not found"));

        List<User> enrolled = courseEnrollmentService.getActiveStudentsByCourse(courseId);
        Map<Long, User> enrolledById = new LinkedHashMap<>();
        for (User student : enrolled) {
            enrolledById.put(student.getId(), student);
        }

        return inviteVerifiedGroupMembers(
                session,
                enrolledById,
                request.userIds(),
                InterviewInvitationSource.COURSE,
                courseId,
                null,
                "Student is not an active member of this course",
                request.note(),
                request.expiresAt()
        );
    }

    @Transactional
    public InterviewBatchInviteResponseDTO inviteByDepartment(
            Long sessionId,
            InterviewInviteGroupRequest request,
            UserPrincipal principal
    ) {
        InterviewSession session = requireInvitableSession(sessionId, principal);
        Long departmentId = request.targetId();
        departmentRepository.findById(departmentId)
                .orElseThrow(() -> new ResourceNotFoundException("Department not found"));

        List<User> members = userRepository.findActiveStudentsByDepartmentId(departmentId);
        Map<Long, User> membersById = new LinkedHashMap<>();
        for (User student : members) {
            membersById.put(student.getId(), student);
        }

        return inviteVerifiedGroupMembers(
                session,
                membersById,
                request.userIds(),
                InterviewInvitationSource.DEPARTMENT,
                null,
                departmentId,
                "Student is not an active member of this department",
                request.note(),
                request.expiresAt()
        );
    }

    @Transactional
    public InterviewInvitationDTO revokeInvitation(Long invitationId, String reason, UserPrincipal principal) {
        InterviewInvitation invitation = requireActiveInvitation(invitationId);
        requireManageableSession(invitation.getSession().getId(), principal);

        if (invitation.getStatus() == InterviewInvitationStatus.COMPLETED
                || invitation.getStatus() == InterviewInvitationStatus.REVOKED) {
            throw new BadRequestException("Cannot revoke invitation in status: " + invitation.getStatus());
        }

        invitation.setStatus(InterviewInvitationStatus.REVOKED);
        invitation.setRevokedAt(LocalDateTime.now());
        invitation.setRevokedReason(trimToNull(reason));
        invitation = invitationRepository.save(invitation);
        return toDto(invitation, true);
    }

    @Transactional
    public InterviewInvitationDTO resendInvitation(Long invitationId, UserPrincipal principal) {
        InterviewInvitation invitation = requireActiveInvitation(invitationId);
        requireManageableSession(invitation.getSession().getId(), principal);

        if (invitation.getStatus() != InterviewInvitationStatus.PENDING
                && invitation.getStatus() != InterviewInvitationStatus.ACCEPTED) {
            throw new BadRequestException(
                    "Only PENDING or ACCEPTED invitations can be resent. Re-invite explicitly for "
                            + invitation.getStatus() + " invitations."
            );
        }

        invitation.setSentAt(LocalDateTime.now());
        invitation = invitationRepository.save(invitation);
        dispatchInviteNotifications(invitation);
        return toDto(invitation, true);
    }

    @Transactional(readOnly = true)
    public List<InterviewInvitationDTO> listMyInvitations(UserPrincipal principal) {
        User student = requireAuthenticatedUser(principal);
        return invitationRepository.findAllByStudent_IdAndIsActiveTrueOrderByCreatedAtDesc(student.getId())
                .stream()
                .filter(inv -> inv.getSession() != null
                        && Boolean.TRUE.equals(inv.getSession().getIsActive())
                        && inv.getSession().getStatus() != InterviewSessionStatus.DRAFT)
                .map(inv -> toDto(inv, false))
                .toList();
    }

    @Transactional
    public InterviewInvitationDTO acceptInvitation(Long invitationId, UserPrincipal principal) {
        User student = requireAuthenticatedUser(principal);
        InterviewInvitation invitation = requireActiveInvitation(invitationId);

        if (invitation.getStudent() == null || !Objects.equals(invitation.getStudent().getId(), student.getId())) {
            throw new AccessDeniedException("You are not authorized to accept this invitation");
        }

        InterviewSession session = invitation.getSession();
        if (session == null || !Boolean.TRUE.equals(session.getIsActive())) {
            throw new ResourceNotFoundException("Interview session not found");
        }
        if (session.getStatus() == InterviewSessionStatus.CANCELLED) {
            throw new BadRequestException("This interview session has been cancelled");
        }
        if (session.getStatus() == InterviewSessionStatus.COMPLETED) {
            throw new BadRequestException("This interview session has already been completed");
        }
        if (session.getStatus() == InterviewSessionStatus.DRAFT) {
            throw new BadRequestException("This interview session is not open yet");
        }

        if (invitation.getExpiresAt() != null && invitation.getExpiresAt().isBefore(LocalDateTime.now())) {
            invitation.setStatus(InterviewInvitationStatus.EXPIRED);
            invitationRepository.save(invitation);
            throw new BadRequestException("This interview invitation has expired");
        }

        if (invitation.getStatus() == InterviewInvitationStatus.ACCEPTED) {
            return toDto(invitation, false);
        }
        if (invitation.getStatus() != InterviewInvitationStatus.PENDING) {
            throw new BadRequestException("Cannot accept invitation in status: " + invitation.getStatus());
        }

        invitation.setStatus(InterviewInvitationStatus.ACCEPTED);
        invitation.setAcceptedAt(LocalDateTime.now());
        invitation = invitationRepository.save(invitation);
        return toDto(invitation, false);
    }

    @Transactional
    public InterviewInvitationDTO rejectInvitation(Long invitationId, UserPrincipal principal) {
        User student = requireAuthenticatedUser(principal);
        InterviewInvitation invitation = requireActiveInvitation(invitationId);

        if (invitation.getStudent() == null || !Objects.equals(invitation.getStudent().getId(), student.getId())) {
            throw new AccessDeniedException("You are not authorized to reject this invitation");
        }

        if (invitation.getStatus() != InterviewInvitationStatus.PENDING) {
            throw new BadRequestException("Cannot reject invitation in status: " + invitation.getStatus());
        }

        invitation.setStatus(InterviewInvitationStatus.REJECTED);
        invitation.setRejectedAt(LocalDateTime.now());
        invitation = invitationRepository.save(invitation);
        return toDto(invitation, false);
    }

    private InterviewBatchInviteResponseDTO inviteVerifiedGroupMembers(
            InterviewSession session,
            Map<Long, User> verifiedMembersById,
            List<Long> requestedUserIds,
            InterviewInvitationSource source,
            Long sourceCourseId,
            Long sourceDepartmentId,
            String nonMemberReason,
            String note,
            LocalDateTime expiresAt
    ) {
        List<Long> targetIds = (requestedUserIds == null || requestedUserIds.isEmpty())
                ? new ArrayList<>(verifiedMembersById.keySet())
                : new ArrayList<>(new LinkedHashSet<>(requestedUserIds));

        List<InterviewBatchInviteItemDTO> items = new ArrayList<>();
        for (Long userId : targetIds) {
            if (userId == null) continue;
            User student = verifiedMembersById.get(userId);
            if (student == null) {
                items.add(new InterviewBatchInviteItemDTO(
                        null, userId, null, null,
                        InterviewBatchInviteItemDTO.Outcome.FAILED,
                        nonMemberReason
                ));
                continue;
            }
            items.add(inviteSingleStudent(
                    session, student, source, sourceCourseId, sourceDepartmentId, note, expiresAt
            ));
        }
        return summarizeBatch(items);
    }

    private InterviewBatchInviteItemDTO inviteSingleStudent(
            InterviewSession session,
            User student,
            InterviewInvitationSource source,
            Long sourceCourseId,
            Long sourceDepartmentId,
            String note,
            LocalDateTime expiresAt
    ) {
        InterviewInvitation existing = invitationRepository
                .findBySession_IdAndStudent_IdAndIsActiveTrue(session.getId(), student.getId())
                .orElse(null);

        if (existing != null) {
            if (existing.getStatus() == InterviewInvitationStatus.PENDING
                    || existing.getStatus() == InterviewInvitationStatus.ACCEPTED
                    || existing.getStatus() == InterviewInvitationStatus.COMPLETED) {
                return new InterviewBatchInviteItemDTO(
                        student.getEmail(),
                        student.getId(),
                        student.getFullName(),
                        existing.getId(),
                        InterviewBatchInviteItemDTO.Outcome.SKIPPED,
                        "Student already has an invitation (" + existing.getStatus() + ")"
                );
            }

            // Explicit re-invite for REVOKED / REJECTED / EXPIRED respects uk_interview_invitation_session_student.
            existing.setStatus(InterviewInvitationStatus.PENDING);
            existing.setInvitationSource(source);
            existing.setSourceCourseId(sourceCourseId);
            existing.setSourceDepartmentId(sourceDepartmentId);
            existing.setNote(trimToNull(note));
            existing.setExpiresAt(expiresAt);
            existing.setSentAt(LocalDateTime.now());
            existing.setAcceptedAt(null);
            existing.setRejectedAt(null);
            existing.setRevokedAt(null);
            existing.setRevokedReason(null);
            existing = invitationRepository.save(existing);
            dispatchInviteNotifications(existing);

            return new InterviewBatchInviteItemDTO(
                    student.getEmail(),
                    student.getId(),
                    student.getFullName(),
                    existing.getId(),
                    InterviewBatchInviteItemDTO.Outcome.INVITED,
                    "Re-invited"
            );
        }

        InterviewInvitation created = new InterviewInvitation();
        created.setSession(session);
        created.setStudent(student);
        created.setStatus(InterviewInvitationStatus.PENDING);
        created.setInvitationSource(source);
        created.setSourceCourseId(sourceCourseId);
        created.setSourceDepartmentId(sourceDepartmentId);
        created.setNote(trimToNull(note));
        created.setExpiresAt(expiresAt);
        created.setSentAt(LocalDateTime.now());
        created = invitationRepository.save(created);
        dispatchInviteNotifications(created);

        return new InterviewBatchInviteItemDTO(
                student.getEmail(),
                student.getId(),
                student.getFullName(),
                created.getId(),
                InterviewBatchInviteItemDTO.Outcome.INVITED,
                "Invitation sent"
        );
    }

    private void dispatchInviteNotifications(InterviewInvitation invitation) {
        User student = invitation.getStudent();
        InterviewSession session = invitation.getSession();
        if (student == null || session == null) return;

        if (notificationService != null && student.getId() != null && invitation.getId() != null) {
            notificationService.createOnce(
                    student.getId(),
                    "interview.invitation." + invitation.getId() + "." + System.currentTimeMillis(),
                    "New live interview invitation",
                    "You have been invited to live interview \"" + session.getTitle() + "\".",
                    "/invitations"
            );
        }
        if (emailService != null) {
            emailService.sendInterviewInvitation(
                    session.getTitle(),
                    session.getScheduledStart(),
                    invitation.getExpiresAt(),
                    session.getDurationMinutes(),
                    invitation.getNote(),
                    student
            );
        }
    }

    private InterviewBatchInviteResponseDTO summarizeBatch(List<InterviewBatchInviteItemDTO> items) {
        int invited = 0;
        int skipped = 0;
        int notRegistered = 0;
        int failed = 0;
        for (InterviewBatchInviteItemDTO item : items) {
            switch (item.status()) {
                case INVITED -> invited++;
                case SKIPPED -> skipped++;
                case EMAIL_NOT_REGISTERED -> notRegistered++;
                case FAILED -> failed++;
            }
        }
        return new InterviewBatchInviteResponseDTO(items.size(), invited, skipped, notRegistered, failed, items);
    }

    private InterviewInvitationDTO toDto(InterviewInvitation inv, boolean isManagerView) {
        InterviewSession session = inv.getSession();
        User student = inv.getStudent();

        boolean exposeCode = isManagerView || (
                session != null
                        && session.getStatus() != InterviewSessionStatus.DRAFT
                        && session.getStatus() != InterviewSessionStatus.CANCELLED
                        && session.getStatus() != InterviewSessionStatus.COMPLETED
                        && inv.getStatus() == InterviewInvitationStatus.ACCEPTED
                        && (inv.getExpiresAt() == null || !inv.getExpiresAt().isBefore(LocalDateTime.now()))
        );

        String roomCode = exposeCode && session != null ? session.getRoomCode() : null;
        String joinPath = roomCode != null ? "/interviews/join?code=" + roomCode : null;

        return new InterviewInvitationDTO(
                inv.getId(),
                session != null ? session.getId() : null,
                session != null ? session.getTitle() : "",
                session != null ? session.getDescription() : null,
                session != null && session.getOwner() != null ? session.getOwner().getFullName() : "",
                session != null ? session.getStatus() : null,
                roomCode,
                joinPath,
                session != null ? session.getScheduledStart() : null,
                session != null ? session.getScheduledEnd() : null,
                session != null ? session.getDurationMinutes() : null,
                student != null ? student.getId() : null,
                student != null ? student.getFullName() : "",
                student != null ? student.getEmail() : "",
                inv.getStatus(),
                inv.getInvitationSource(),
                inv.getSourceCourseId(),
                inv.getSourceDepartmentId(),
                inv.getNote(),
                inv.getSentAt(),
                inv.getAcceptedAt(),
                inv.getRejectedAt(),
                inv.getRevokedAt(),
                inv.getRevokedReason(),
                inv.getExpiresAt(),
                inv.getCreatedAt()
        );
    }

    private InterviewSession requireInvitableSession(Long sessionId, UserPrincipal principal) {
        InterviewSession session = requireManageableSession(sessionId, principal);
        if (session.getStatus() == InterviewSessionStatus.CANCELLED
                || session.getStatus() == InterviewSessionStatus.COMPLETED) {
            throw new BadRequestException("Cannot send invitations for a " + session.getStatus().name().toLowerCase() + " interview session");
        }
        return session;
    }

    private InterviewSession requireManageableSession(Long sessionId, UserPrincipal principal) {
        User user = requireAuthenticatedUser(principal);
        if (!hasManagerRole(user)) {
            throw new AccessDeniedException("Only ADMIN or TEACHER can manage interview invitations");
        }
        InterviewSession session = sessionRepository.findByIdAndIsActiveTrue(sessionId)
                .orElseThrow(() -> new ResourceNotFoundException("Interview session not found"));
        if (!examAccessGuard.isAdmin(principal)
                && (session.getOwner() == null || !Objects.equals(session.getOwner().getId(), user.getId()))) {
            throw new AccessDeniedException("You are not authorized to manage invitations for this interview session");
        }
        return session;
    }

    private InterviewInvitation requireActiveInvitation(Long invitationId) {
        return invitationRepository.findById(invitationId)
                .filter(i -> Boolean.TRUE.equals(i.getIsActive()))
                .orElseThrow(() -> new ResourceNotFoundException("Interview invitation not found"));
    }

    private User requireAuthenticatedUser(UserPrincipal principal) {
        if (principal == null || principal.getUser() == null || !Boolean.TRUE.equals(principal.getUser().getIsActive())) {
            throw new AccessDeniedException("Authentication required");
        }
        return principal.getUser();
    }

    private boolean hasManagerRole(User user) {
        return user.getRoles() != null && user.getRoles().stream()
                .anyMatch(r -> "ADMIN".equals(r.getName()) || "TEACHER".equals(r.getName()));
    }

    private boolean isStudentRole(User user) {
        return user.getRoles() != null && user.getRoles().stream()
                .anyMatch(r -> "STUDENT".equalsIgnoreCase(r.getName()));
    }

    private String trimToNull(String value) {
        if (value == null) return null;
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}

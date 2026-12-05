package com.example.starter_project_2025.system.interview.service;

import com.example.starter_project_2025.exception.ConflictException;
import com.example.starter_project_2025.exception.ResourceNotFoundException;
import com.example.starter_project_2025.security.UserPrincipal;
import com.example.starter_project_2025.system.interview.domain.InterviewActionItem;
import com.example.starter_project_2025.system.interview.domain.InterviewScorecard;
import com.example.starter_project_2025.system.interview.domain.MockInterview;
import com.example.starter_project_2025.system.interview.dto.InterviewActionItemCompletionRequest;
import com.example.starter_project_2025.system.interview.dto.InterviewActionItemDTO;
import com.example.starter_project_2025.system.interview.dto.InterviewActionItemRequest;
import com.example.starter_project_2025.system.interview.repository.InterviewActionItemRepository;
import com.example.starter_project_2025.system.interview.repository.InterviewScorecardRepository;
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

import java.time.Instant;
import java.util.List;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class InterviewActionPlanService {

    private static final Set<String> INTERVIEWER_ROLES = Set.of("MENTOR", "TEACHER");

    private final InterviewActionItemRepository actionItemRepository;
    private final InterviewScorecardRepository scorecardRepository;
    private final MockInterviewRepository interviewRepository;
    private final UserRepository userRepository;
    private final TenantRepository tenantRepository;
    private final InterviewAuditWriter auditWriter;
    private final InterviewOutboxService outboxService;

    @Transactional(readOnly = true)
    public List<InterviewActionItemDTO> getItems(Long interviewId, UserPrincipal principal) {
        User actor = requireActor(principal);
        MockInterview interview = findInterview(interviewId, actor);
        requireAccessible(interview, actor);
        InterviewScorecard scorecard = scorecardRepository.findByInterview_Id(interviewId)
                .orElseThrow(() -> new ResourceNotFoundException("Interview scorecard not found"));
        if (isStudent(actor) && scorecard.getPublishedAt() == null) {
            return List.of();
        }
        return actionItemRepository.findAllByScorecard_IdOrderByCreatedAtAsc(scorecard.getId())
                .stream()
                .map(this::toDTO)
                .toList();
    }

    @Transactional
    public InterviewActionItemDTO createItem(
            Long interviewId,
            InterviewActionItemRequest request,
            UserPrincipal principal) {
        User actor = requireActor(principal);
        MockInterview interview = findInterview(interviewId, actor);
        requireInterviewerAccess(interview, actor);
        InterviewScorecard scorecard = scorecardRepository.findByInterview_Id(interviewId)
                .orElseThrow(() -> new ResourceNotFoundException("Interview scorecard not found"));
        if (scorecard.getSubmittedAt() == null || scorecard.getPublishedAt() == null) {
            throw new ConflictException("Publish the scorecard before creating a student practice plan.");
        }

        InterviewActionItem item = new InterviewActionItem();
        item.setScorecard(scorecard);
        item.setTitle(request.title().trim());
        item.setDescription(trimToNull(request.description()));
        item.setDueDate(request.dueDate());
        InterviewActionItem saved = actionItemRepository.saveAndFlush(item);
        InterviewActionItemDTO after = toDTO(saved);
        auditWriter.write(
                interview.getTenantId(),
                interviewId,
                actor.getId(),
                "ACTION_PLAN_ITEM_CREATED",
                null,
                after);
        outboxService.enqueue(
                "INTERVIEW_ACTION_ITEM_CREATED_" + saved.getId(),
                interview.getTenantId(),
                actor.getId(),
                interviewId,
                "INTERVIEW_ACTION_ITEM_CREATED",
                List.of(interview.getStudent().getId()),
                "A new mock interview practice action is available",
                "Your interviewer added a follow-up action: " + saved.getTitle(),
                "/student/mock-interviews/" + interviewId);
        return after;
    }

    @Transactional
    public InterviewActionItemDTO updateCompletion(
            Long itemId,
            InterviewActionItemCompletionRequest request,
            UserPrincipal principal) {
        User student = requireActor(principal);
        requireStudent(student);
        Long tenantId = requireActiveTenant(student);
        InterviewActionItem item = actionItemRepository.findByIdAndScorecard_Interview_TenantId(itemId, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Practice action not found"));
        MockInterview interview = item.getScorecard().getInterview();
        if (!interview.getStudent().getId().equals(student.getId())) {
            throw new ResourceNotFoundException("Practice action not found");
        }
        if (item.getScorecard().getPublishedAt() == null) {
            throw new ResourceNotFoundException("Practice action not found");
        }
        boolean completed = Boolean.TRUE.equals(request.completed());
        if (completed == (item.getCompletedAt() != null)) {
            return toDTO(item);
        }
        if (!request.version().equals(item.getVersion())) {
            throw new ConflictException("This practice action changed elsewhere. Reload and try again.");
        }
        InterviewActionItemDTO before = toDTO(item);
        item.setCompletedAt(completed ? Instant.now() : null);
        InterviewActionItem saved = actionItemRepository.saveAndFlush(item);
        InterviewActionItemDTO after = toDTO(saved);
        auditWriter.write(tenantId, interview.getId(), student.getId(), "ACTION_PLAN_ITEM_UPDATED", before, after);
        return after;
    }

    private MockInterview findInterview(Long interviewId, User actor) {
        Long tenantId = requireActiveTenant(actor);
        return interviewRepository.findByIdAndTenantId(interviewId, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Interview not found"));
    }

    private void requireAccessible(MockInterview interview, User actor) {
        if (isStudent(actor)) {
            if (!interview.getStudent().getId().equals(actor.getId())) {
                throw new ResourceNotFoundException("Interview not found");
            }
            return;
        }
        requireInterviewerAccess(interview, actor);
    }

    private void requireInterviewerAccess(MockInterview interview, User actor) {
        if (isManager(actor)) {
            return;
        }
        if (!INTERVIEWER_ROLES.stream().anyMatch(role -> hasRole(actor, role))) {
            throw new AccessDeniedException("Only an interviewer, Mentor, or Admin can access this data.");
        }
        if (!interview.getInterviewer().getId().equals(actor.getId())) {
            throw new AccessDeniedException("Interviewers can only access sessions assigned to them.");
        }
    }

    private User requireActor(UserPrincipal principal) {
        if (principal == null || principal.getUser() == null || principal.getUser().getId() == null) {
            throw new AccessDeniedException("Authenticated user is required.");
        }
        Long tenantId = principal.getUser().getTenantId();
        if (tenantId == null) {
            throw new AccessDeniedException("A tenant scope is required.");
        }
        User user = userRepository.findByIdAndIsActiveTrue(principal.getUser().getId())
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
        Tenant tenant = tenantRepository.findById(tenantId)
                .orElseThrow(() -> new AccessDeniedException("Tenant scope is unavailable."));
        if (!Boolean.TRUE.equals(tenant.getActive()) || !Boolean.TRUE.equals(tenant.getIsActive())) {
            throw new AccessDeniedException("The tenant is not active.");
        }
        return tenantId;
    }

    private void requireStudent(User user) {
        if (!hasRole(user, "STUDENT")) {
            throw new AccessDeniedException("This endpoint is available to students only.");
        }
    }

    private boolean isStudent(User user) {
        return hasRole(user, "STUDENT");
    }

    private boolean isManager(User user) {
        return hasRole(user, "ADMIN") || hasRole(user, "MENTOR");
    }

    private boolean hasRole(User user, String roleName) {
        return user.getRoles().stream()
                .filter(role -> Boolean.TRUE.equals(role.getIsActive()))
                .map(Role::getName)
                .anyMatch(roleName::equalsIgnoreCase);
    }

    private String trimToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    private InterviewActionItemDTO toDTO(InterviewActionItem item) {
        return new InterviewActionItemDTO(
                item.getId(),
                item.getTitle(),
                item.getDescription(),
                item.getDueDate(),
                item.getCompletedAt(),
                item.getVersion());
    }
}

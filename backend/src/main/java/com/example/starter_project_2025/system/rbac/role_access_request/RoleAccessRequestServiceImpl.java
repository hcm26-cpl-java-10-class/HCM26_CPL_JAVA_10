package com.example.starter_project_2025.system.rbac.role_access_request;

import com.example.starter_project_2025.exception.ResourceNotFoundException;
import com.example.starter_project_2025.security.UserPrincipal;
import com.example.starter_project_2025.system.rbac.role.Role;
import com.example.starter_project_2025.system.rbac.role.RoleRepository;
import com.example.starter_project_2025.system.rbac.role_access_request.dto.CreateRoleAccessRequestRequest;
import com.example.starter_project_2025.system.rbac.role_access_request.dto.ApproveRoleAccessRequestRequest;
import com.example.starter_project_2025.system.rbac.role_access_request.dto.ReviewRoleAccessRequestRequest;
import com.example.starter_project_2025.system.rbac.role_access_request.dto.RoleAccessOptionResponse;
import com.example.starter_project_2025.system.rbac.role_access_request.dto.RoleAccessRequestResponse;
import com.example.starter_project_2025.system.rbac.user.User;
import com.example.starter_project_2025.system.rbac.user.UserRepository;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@Transactional
@RequiredArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE, makeFinal = true)
public class RoleAccessRequestServiceImpl implements RoleAccessRequestService {

    RoleAccessRequestRepository requestRepository;
    RoleRepository roleRepository;
    UserRepository userRepository;

    @Override
    public Page<RoleAccessRequestResponse> getPage(
            Pageable pageable,
            String search,
            RoleAccessRequestStatus status,
            Long roleId
    ) {
        expireOverdueRequests();
        User currentUser = getCurrentUser();
        Long requesterId = isAdministrator() ? null : currentUser.getId();
        Specification<RoleAccessRequest> specification = buildSpecification(
                requesterId,
                search,
                status,
                roleId
        );
        return requestRepository.findAll(specification, pageable).map(this::toResponse);
    }

    @Override
    public RoleAccessRequestResponse getById(Long id) {
        expireOverdueRequests();
        RoleAccessRequest request = findRequest(id);
        if (!isAdministrator() && !request.getRequester().getId().equals(getCurrentUser().getId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You cannot view this request");
        }
        return toResponse(request);
    }

    @Override
    @Transactional(readOnly = true)
    public List<RoleAccessOptionResponse> getRoles() {
        return roleRepository.findAll().stream()
                .sorted(Comparator.comparing(Role::getName, String.CASE_INSENSITIVE_ORDER))
                .map(this::toRoleOption)
                .toList();
    }

    @Override
    public List<RoleAccessOptionResponse> getAvailableRoles() {
        expireOverdueRequests();
        User requester = getCurrentUser();
        Set<Long> ownedRoleIds = requester.getRoles().stream()
                .map(Role::getId)
                .collect(Collectors.toSet());
        Set<Long> pendingRoleIds = requestRepository.findAllByRequester_IdAndStatus(
                        requester.getId(),
                        RoleAccessRequestStatus.PENDING
                ).stream()
                .map(RoleAccessRequest::getRequestedRole)
                .filter(Objects::nonNull)
                .map(Role::getId)
                .collect(Collectors.toSet());

        return roleRepository.findAll().stream()
                .filter(role -> Boolean.TRUE.equals(role.getIsActive()))
                .filter(role -> !ownedRoleIds.contains(role.getId()))
                .filter(role -> !pendingRoleIds.contains(role.getId()))
                .sorted(Comparator.comparing(Role::getName, String.CASE_INSENSITIVE_ORDER))
                .map(this::toRoleOption)
                .toList();
    }

    @Override
    public RoleAccessRequestResponse create(CreateRoleAccessRequestRequest request) {
        expireOverdueRequests();
        User authenticatedUser = getCurrentUser();
        User requester = requestRepository.findUserByIdForUpdate(authenticatedUser.getId())
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.UNAUTHORIZED,
                        "User no longer exists"
                ));
        Role requestedRole = roleRepository.findById(request.roleId())
                .orElseThrow(() -> new ResourceNotFoundException("Role not found"));

        if (!Boolean.TRUE.equals(requestedRole.getIsActive())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The requested role is inactive");
        }
        if (requester.getRoles().stream().anyMatch(role -> role.getId().equals(requestedRole.getId()))) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "You already have this role");
        }
        if (requestRepository.existsByRequester_IdAndRequestedRole_IdAndStatus(
                requester.getId(),
                requestedRole.getId(),
                RoleAccessRequestStatus.PENDING
        )) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "A pending request for this role already exists"
            );
        }

        RoleAccessRequest newRequest = RoleAccessRequest.builder()
                .requester(requester)
                .requestedRole(requestedRole)
                .requestedRoleName(requestedRole.getName())
                .reason(request.reason().trim())
                .status(RoleAccessRequestStatus.PENDING)
                .build();

        return toResponse(requestRepository.save(newRequest));
    }

    @Override
    public RoleAccessRequestResponse approve(Long id, ApproveRoleAccessRequestRequest review) {
        requireAdministrator();
        User reviewer = getCurrentUser();
        RoleAccessRequest request = findRequestForUpdate(id);
        requirePending(request);

        Role requestedRole = request.getRequestedRole();
        if (requestedRole == null || !Boolean.TRUE.equals(requestedRole.getIsActive())) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "The requested role is no longer active"
            );
        }

        User requester = requestRepository.findUserByIdForUpdate(request.getRequester().getId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.CONFLICT, "The requester no longer exists"));
        requester.getRoles().add(requestedRole);
        userRepository.save(requester);

        LocalDateTime now = LocalDateTime.now();
        request.setStatus(RoleAccessRequestStatus.APPROVED);
        request.setReviewer(reviewer);
        request.setReviewNote(normalizeOptionalNote(review.reviewNote()));
        request.setReviewedAt(now);
        request.setDurationDays(review.durationDays());
        request.setExpiresAt(now.plusDays(review.durationDays()));
        return toResponse(requestRepository.save(request));
    }

    @Override
    public RoleAccessRequestResponse reject(Long id, ReviewRoleAccessRequestRequest review) {
        requireAdministrator();
        User reviewer = getCurrentUser();
        String reviewNote = review.reviewNote() == null ? "" : review.reviewNote().trim();
        if (reviewNote.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A review note is required to reject a request");
        }

        RoleAccessRequest request = findRequestForUpdate(id);
        requirePending(request);
        request.setStatus(RoleAccessRequestStatus.REJECTED);
        request.setReviewer(reviewer);
        request.setReviewNote(reviewNote);
        request.setReviewedAt(LocalDateTime.now());
        return toResponse(requestRepository.save(request));
    }

    @Override
    public RoleAccessRequestResponse cancel(Long id) {
        User currentUser = getCurrentUser();
        RoleAccessRequest request = findRequestForUpdate(id);
        if (!request.getRequester().getId().equals(currentUser.getId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only the requester can cancel this request");
        }
        requirePending(request);
        request.setStatus(RoleAccessRequestStatus.CANCELLED);
        return toResponse(requestRepository.save(request));
    }

    @Scheduled(fixedDelay = 60_000, initialDelay = 60_000)
    public void expireOverdueRequests() {
        LocalDateTime now = LocalDateTime.now();
        List<Long> overdueIds = requestRepository.findAllByStatusAndExpiresAtLessThanEqual(
                        RoleAccessRequestStatus.APPROVED,
                        now
                ).stream()
                .map(RoleAccessRequest::getId)
                .toList();

        for (Long requestId : overdueIds) {
            requestRepository.findByIdForUpdate(requestId).ifPresent(request -> {
                if (request.getStatus() != RoleAccessRequestStatus.APPROVED
                        || request.getExpiresAt() == null
                        || request.getExpiresAt().isAfter(now)) {
                    return;
                }

                request.setStatus(RoleAccessRequestStatus.EXPIRED);
                Role role = request.getRequestedRole();
                if (role == null) {
                    return;
                }

                User requester = requestRepository.findUserByIdForUpdate(request.getRequester().getId())
                        .orElse(null);
                if (requester == null) {
                    return;
                }

                boolean hasOtherActiveApproval = requestRepository.existsOtherActiveApproval(
                        requester.getId(),
                        role.getId(),
                        RoleAccessRequestStatus.APPROVED,
                        request.getId(),
                        now
                );
                if (!hasOtherActiveApproval) {
                    requester.getRoles().removeIf(assignedRole -> assignedRole.getId().equals(role.getId()));
                    userRepository.save(requester);
                }
            });
        }
    }

    private Specification<RoleAccessRequest> buildSpecification(
            Long requesterId,
            String search,
            RoleAccessRequestStatus status,
            Long roleId
    ) {
        Specification<RoleAccessRequest> specification = (root, query, criteriaBuilder) ->
                criteriaBuilder.conjunction();

        if (requesterId != null) {
            specification = specification.and((root, query, criteriaBuilder) ->
                    criteriaBuilder.equal(root.get("requester").get("id"), requesterId));
        }
        if (status != null) {
            specification = specification.and((root, query, criteriaBuilder) ->
                    criteriaBuilder.equal(root.get("status"), status));
        }
        if (roleId != null) {
            specification = specification.and((root, query, criteriaBuilder) ->
                    criteriaBuilder.equal(root.get("requestedRole").get("id"), roleId));
        }

        String queryText = search == null ? "" : search.trim().toLowerCase(Locale.ROOT);
        if (!queryText.isEmpty()) {
            String pattern = "%" + queryText + "%";
            specification = specification.and((root, query, criteriaBuilder) -> {
                var requester = root.join("requester");
                var fullName = criteriaBuilder.lower(criteriaBuilder.concat(
                        criteriaBuilder.concat(requester.get("firstName"), " "),
                        criteriaBuilder.coalesce(requester.get("lastName"), "")
                ));
                return criteriaBuilder.or(
                        criteriaBuilder.like(fullName, pattern),
                        criteriaBuilder.like(criteriaBuilder.lower(requester.get("email")), pattern),
                        criteriaBuilder.like(
                                criteriaBuilder.lower(root.get("requestedRoleName")),
                                pattern
                        )
                );
            });
        }
        return specification;
    }

    private RoleAccessRequest findRequest(Long id) {
        return requestRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Role access request not found"));
    }

    private RoleAccessRequest findRequestForUpdate(Long id) {
        return requestRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new ResourceNotFoundException("Role access request not found"));
    }

    private void requirePending(RoleAccessRequest request) {
        if (request.getStatus() != RoleAccessRequestStatus.PENDING) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Only pending requests can be reviewed");
        }
    }

    private User getCurrentUser() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null
                || !authentication.isAuthenticated()
                || !(authentication.getPrincipal() instanceof UserPrincipal principal)
                || principal.getUser() == null
                || principal.getUser().getId() == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Unauthenticated");
        }

        return userRepository.findById(principal.getUser().getId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User no longer exists"));
    }

    private boolean isAdministrator() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        return authentication != null && authentication.getAuthorities().stream()
                .map(GrantedAuthority::getAuthority)
                .map(authority -> authority.toUpperCase(Locale.ROOT))
                .anyMatch(authority -> Set.of(
                        "ADMIN",
                        "ROLE_ADMIN",
                        "ROLE_SYSTEM_ADMIN",
                        "ROLE_ROLE_SYSTEM_ADMIN"
                ).contains(authority));
    }

    private void requireAdministrator() {
        if (!isAdministrator()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Administrator access is required");
        }
    }

    private String normalizeOptionalNote(String note) {
        if (note == null || note.isBlank()) {
            return null;
        }
        return note.trim();
    }

    private RoleAccessRequestResponse toResponse(RoleAccessRequest request) {
        User requester = request.getRequester();
        User reviewer = request.getReviewer();
        Role requestedRole = request.getRequestedRole();
        return new RoleAccessRequestResponse(
                request.getId(),
                requester.getId(),
                requester.getFullName(),
                requester.getEmail(),
                requestedRole == null ? null : requestedRole.getId(),
                request.getRequestedRoleName(),
                request.getReason(),
                request.getStatus(),
                reviewer == null ? null : reviewer.getId(),
                reviewer == null ? null : reviewer.getFullName(),
                reviewer == null ? null : reviewer.getEmail(),
                request.getReviewNote(),
                request.getReviewedAt(),
                request.getDurationDays(),
                request.getExpiresAt(),
                request.getCreatedAt(),
                request.getUpdatedAt()
        );
    }

    private RoleAccessOptionResponse toRoleOption(Role role) {
        return new RoleAccessOptionResponse(role.getId(), role.getName(), role.getDescription());
    }
}

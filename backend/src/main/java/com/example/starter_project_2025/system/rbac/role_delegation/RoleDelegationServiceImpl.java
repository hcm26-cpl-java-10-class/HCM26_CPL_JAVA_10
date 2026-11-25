package com.example.starter_project_2025.system.rbac.role_delegation;

import com.example.starter_project_2025.exception.ResourceNotFoundException;
import com.example.starter_project_2025.security.UserPrincipal;
import com.example.starter_project_2025.system.rbac.role.Role;
import com.example.starter_project_2025.system.rbac.role.RoleRepository;
import com.example.starter_project_2025.system.rbac.role_delegation.dto.CreateRoleDelegationRequest;
import com.example.starter_project_2025.system.rbac.role_delegation.dto.RevokeRoleDelegationRequest;
import com.example.starter_project_2025.system.rbac.role_delegation.dto.RoleDelegationOptionResponse;
import com.example.starter_project_2025.system.rbac.role_delegation.dto.RoleDelegationOptionsResponse;
import com.example.starter_project_2025.system.rbac.role_delegation.dto.RoleDelegationResponse;
import com.example.starter_project_2025.system.rbac.role_delegation.dto.RoleDelegationUserOptionResponse;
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
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@Transactional
@RequiredArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE, makeFinal = true)
public class RoleDelegationServiceImpl implements RoleDelegationService {

    private static final List<RoleDelegationStatus> OPEN_STATUSES =
            List.of(RoleDelegationStatus.SCHEDULED, RoleDelegationStatus.ACTIVE);
    private static final Set<String> ADMIN_AUTHORITIES = Set.of(
            "ADMIN",
            "ROLE_ADMIN",
            "ROLE_SYSTEM_ADMIN",
            "ROLE_ROLE_SYSTEM_ADMIN"
    );

    RoleDelegationRepository delegationRepository;
    RoleRepository roleRepository;
    UserRepository userRepository;

    @Override
    @Transactional(readOnly = true)
    public Page<RoleDelegationResponse> getPage(
            Pageable pageable,
            String search,
            RoleDelegationStatus status,
            Long roleId
    ) {
        User currentUser = getCurrentUser();
        Long scopedUserId = isAdministrator() ? null : currentUser.getId();
        Specification<RoleDelegation> specification = buildSpecification(
                scopedUserId,
                search,
                status,
                roleId
        );
        return delegationRepository.findAll(specification, pageable).map(this::toResponse);
    }

    @Override
    @Transactional(readOnly = true)
    public RoleDelegationResponse getById(Long id) {
        RoleDelegation delegation = findDelegation(id);
        if (!isAdministrator() && !isParticipant(delegation, getCurrentUser().getId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You cannot view this delegation");
        }
        return toResponse(delegation);
    }

    @Override
    @Transactional(readOnly = true)
    public RoleDelegationOptionsResponse getOptions() {
        User currentUser = getCurrentUser();
        boolean admin = isAdministrator();
        List<Role> allRoles = roleRepository.findAll().stream()
                .sorted(Comparator.comparing(Role::getName, String.CASE_INSENSITIVE_ORDER))
                .toList();
        List<Role> activeRoles = allRoles.stream()
                .filter(role -> Boolean.TRUE.equals(role.getIsActive()))
                .toList();
        Set<Long> ownedRoleIds = currentUser.getRoles().stream()
                .filter(role -> Boolean.TRUE.equals(role.getIsActive()))
                .map(Role::getId)
                .collect(Collectors.toSet());
        List<RoleDelegationOptionResponse> delegableRoles = activeRoles.stream()
                .filter(role -> admin || ownedRoleIds.contains(role.getId()))
                .map(this::toRoleOption)
                .toList();
        List<RoleDelegationUserOptionResponse> eligibleUsers = userRepository.findAll().stream()
                .filter(user -> Boolean.TRUE.equals(user.getIsActive()))
                .filter(user -> !user.getId().equals(currentUser.getId()))
                .sorted(Comparator.comparing(User::getFirstName, String.CASE_INSENSITIVE_ORDER)
                        .thenComparing(user -> user.getEmail().toLowerCase(Locale.ROOT)))
                .map(this::toUserOption)
                .toList();

        return new RoleDelegationOptionsResponse(
                delegableRoles,
                allRoles.stream().map(this::toRoleOption).toList(),
                eligibleUsers
        );
    }

    @Override
    public RoleDelegationResponse create(CreateRoleDelegationRequest request) {
        User authenticatedDelegator = getCurrentUser();
        Long delegatorId = authenticatedDelegator.getId();
        Long delegateeId = request.delegateeId();
        if (delegatorId.equals(delegateeId)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "You cannot delegate a role to yourself");
        }
        if (!request.endAt().isAfter(request.startAt())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "End time must be after start time");
        }

        Long firstUserId = Math.min(delegatorId, delegateeId);
        Long secondUserId = Math.max(delegatorId, delegateeId);
        User firstUser = lockUser(firstUserId);
        User secondUser = lockUser(secondUserId);
        User delegator = firstUser.getId().equals(delegatorId) ? firstUser : secondUser;
        User delegatee = firstUser.getId().equals(delegateeId) ? firstUser : secondUser;
        if (!Boolean.TRUE.equals(delegatee.getIsActive())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The selected user is inactive");
        }

        Role role = roleRepository.findById(request.roleId())
                .orElseThrow(() -> new ResourceNotFoundException("Role not found"));
        if (!Boolean.TRUE.equals(role.getIsActive())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The selected role is inactive");
        }
        boolean admin = isAdministrator();
        if (!admin && !hasRole(delegator, role.getId())) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "You can only delegate a role that you currently own"
            );
        }
        if (hasRole(delegatee, role.getId())) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "The selected user already has this role"
            );
        }
        if (delegationRepository.existsByDelegatee_IdAndRole_IdAndStatusIn(
                delegateeId,
                role.getId(),
                OPEN_STATUSES
        )) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "An active or scheduled delegation for this role already exists"
            );
        }

        LocalDateTime now = LocalDateTime.now();
        boolean startsNow = !request.startAt().isAfter(now);
        RoleDelegation delegation = RoleDelegation.builder()
                .delegator(delegator)
                .delegatee(delegatee)
                .role(role)
                .roleName(role.getName())
                .startAt(request.startAt())
                .endAt(request.endAt())
                .reason(request.reason().trim())
                .status(startsNow ? RoleDelegationStatus.ACTIVE : RoleDelegationStatus.SCHEDULED)
                .grantedByDelegation(false)
                .build();
        if (startsNow) {
            delegatee.getRoles().add(role);
            delegation.setGrantedByDelegation(true);
            userRepository.save(delegatee);
        }
        return toResponse(delegationRepository.save(delegation));
    }

    @Override
    public RoleDelegationResponse revoke(Long id, RevokeRoleDelegationRequest request) {
        User currentUser = getCurrentUser();
        RoleDelegation delegation = delegationRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new ResourceNotFoundException("Role delegation not found"));
        boolean admin = isAdministrator();
        if (!admin && !delegation.getDelegator().getId().equals(currentUser.getId())) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "Only the delegator or an administrator can revoke this delegation"
            );
        }
        if (!OPEN_STATUSES.contains(delegation.getStatus())) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Only active or scheduled delegations can be revoked"
            );
        }

        if (delegation.getStatus() == RoleDelegationStatus.ACTIVE) {
            removeDelegatedRole(delegation);
        }
        delegation.setStatus(RoleDelegationStatus.REVOKED);
        delegation.setRevokedAt(LocalDateTime.now());
        delegation.setRevokeReason(normalizeOptionalReason(request.revokeReason()));
        return toResponse(delegationRepository.save(delegation));
    }

    @Override
    public void processDueDelegations() {
        LocalDateTime now = LocalDateTime.now();
        for (RoleDelegation delegation : delegationRepository.findDueToStart(
                RoleDelegationStatus.SCHEDULED,
                now
        )) {
            activate(delegation);
        }
        for (RoleDelegation delegation : delegationRepository.findDueToExpire(
                RoleDelegationStatus.ACTIVE,
                now
        )) {
            expire(delegation);
        }
    }

    private Specification<RoleDelegation> buildSpecification(
            Long scopedUserId,
            String search,
            RoleDelegationStatus status,
            Long roleId
    ) {
        Specification<RoleDelegation> specification = (root, query, criteriaBuilder) ->
                criteriaBuilder.conjunction();
        if (scopedUserId != null) {
            specification = specification.and((root, query, criteriaBuilder) ->
                    criteriaBuilder.or(
                            criteriaBuilder.equal(root.get("delegator").get("id"), scopedUserId),
                            criteriaBuilder.equal(root.get("delegatee").get("id"), scopedUserId)
                    ));
        }
        if (status != null) {
            specification = specification.and((root, query, criteriaBuilder) ->
                    criteriaBuilder.equal(root.get("status"), status));
        }
        if (roleId != null) {
            specification = specification.and((root, query, criteriaBuilder) ->
                    criteriaBuilder.equal(root.get("role").get("id"), roleId));
        }

        String queryText = search == null ? "" : search.trim().toLowerCase(Locale.ROOT);
        if (!queryText.isEmpty()) {
            String pattern = "%" + queryText + "%";
            specification = specification.and((root, query, criteriaBuilder) -> {
                var delegator = root.join("delegator");
                var delegatee = root.join("delegatee");
                var delegatorName = criteriaBuilder.lower(criteriaBuilder.concat(
                        criteriaBuilder.concat(delegator.<String>get("firstName"), " "),
                        criteriaBuilder.coalesce(delegator.<String>get("lastName"), "")
                ));
                var delegateeName = criteriaBuilder.lower(criteriaBuilder.concat(
                        criteriaBuilder.concat(delegatee.<String>get("firstName"), " "),
                        criteriaBuilder.coalesce(delegatee.<String>get("lastName"), "")
                ));
                return criteriaBuilder.or(
                        criteriaBuilder.like(delegatorName, pattern),
                        criteriaBuilder.like(
                                criteriaBuilder.lower(delegator.<String>get("email")),
                                pattern
                        ),
                        criteriaBuilder.like(delegateeName, pattern),
                        criteriaBuilder.like(
                                criteriaBuilder.lower(delegatee.<String>get("email")),
                                pattern
                        ),
                        criteriaBuilder.like(
                                criteriaBuilder.lower(root.<String>get("roleName")),
                                pattern
                        )
                );
            });
        }
        return specification;
    }

    private void activate(RoleDelegation delegation) {
        if (delegation.getStatus() != RoleDelegationStatus.SCHEDULED) {
            return;
        }
        Role role = delegation.getRole();
        if (role == null) {
            delegation.setStatus(RoleDelegationStatus.EXPIRED);
            delegationRepository.save(delegation);
            return;
        }

        User delegatee = delegation.getDelegatee();
        if (hasRole(delegatee, role.getId())) {
            delegation.setGrantedByDelegation(false);
        } else {
            delegatee.getRoles().add(role);
            delegation.setGrantedByDelegation(true);
            userRepository.save(delegatee);
        }
        delegation.setStatus(RoleDelegationStatus.ACTIVE);
        delegationRepository.save(delegation);
    }

    private void expire(RoleDelegation delegation) {
        if (delegation.getStatus() != RoleDelegationStatus.ACTIVE) {
            return;
        }
        removeDelegatedRole(delegation);
        delegation.setStatus(RoleDelegationStatus.EXPIRED);
        delegationRepository.save(delegation);
    }

    private void removeDelegatedRole(RoleDelegation delegation) {
        if (!Boolean.TRUE.equals(delegation.getGrantedByDelegation())) {
            return;
        }
        Role role = delegation.getRole();
        if (role == null) {
            return;
        }
        User delegatee = delegation.getDelegatee();
        if (delegatee.getRoles().removeIf(assignedRole ->
                assignedRole.getId().equals(role.getId()))) {
            userRepository.save(delegatee);
        }
        delegation.setGrantedByDelegation(false);
    }

    private User lockUser(Long id) {
        return delegationRepository.findUserByIdForUpdate(id)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
    }

    private RoleDelegation findDelegation(Long id) {
        return delegationRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Role delegation not found"));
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
                .anyMatch(ADMIN_AUTHORITIES::contains);
    }

    private boolean isParticipant(RoleDelegation delegation, Long userId) {
        return delegation.getDelegator().getId().equals(userId)
                || delegation.getDelegatee().getId().equals(userId);
    }

    private boolean hasRole(User user, Long roleId) {
        return user.getRoles().stream().anyMatch(role -> role.getId().equals(roleId));
    }

    private String normalizeOptionalReason(String reason) {
        if (reason == null || reason.isBlank()) {
            return null;
        }
        return reason.trim();
    }

    private RoleDelegationResponse toResponse(RoleDelegation delegation) {
        User delegator = delegation.getDelegator();
        User delegatee = delegation.getDelegatee();
        Role role = delegation.getRole();
        return new RoleDelegationResponse(
                delegation.getId(),
                delegator.getId(),
                delegator.getFullName(),
                delegator.getEmail(),
                delegatee.getId(),
                delegatee.getFullName(),
                delegatee.getEmail(),
                role == null ? null : role.getId(),
                delegation.getRoleName(),
                delegation.getStartAt(),
                delegation.getEndAt(),
                delegation.getReason(),
                delegation.getStatus(),
                delegation.getRevokedAt(),
                delegation.getRevokeReason(),
                delegation.getCreatedAt(),
                delegation.getUpdatedAt()
        );
    }

    private RoleDelegationOptionResponse toRoleOption(Role role) {
        return new RoleDelegationOptionResponse(role.getId(), role.getName());
    }

    private RoleDelegationUserOptionResponse toUserOption(User user) {
        return new RoleDelegationUserOptionResponse(
                user.getId(),
                user.getFullName(),
                user.getEmail()
        );
    }
}

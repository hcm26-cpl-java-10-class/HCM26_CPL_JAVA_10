package com.example.starter_project_2025.system.rbac.user;

import com.example.starter_project_2025.base.crud.domain.BaseCrudRepository;
import com.example.starter_project_2025.base.crud.mapper.BaseCrudMapper;
import com.example.starter_project_2025.base.crud.service.BaseCrudServiceImpl;
import com.example.starter_project_2025.base.crud.validation.ValidationContext;
import com.example.starter_project_2025.system.demo.department.Department;
import com.example.starter_project_2025.system.demo.department.DepartmentService;
import com.example.starter_project_2025.system.rbac.role.Role;
import com.example.starter_project_2025.system.rbac.role.RoleRepository;
import com.example.starter_project_2025.system.project.tenant.TenantRepository;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import lombok.experimental.NonFinal;
import com.example.starter_project_2025.system.auth.token.refresh.RefreshTokenRepository;
import com.example.starter_project_2025.system.auth.token.refresh.RefreshTokenService;
import com.example.starter_project_2025.system.auth.util.InitialPassword;
import com.example.starter_project_2025.exception.BadRequestException;
import org.springframework.beans.factory.annotation.Autowired;
import java.time.Instant;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;
import java.util.regex.Pattern;

@Service
@Transactional
@RequiredArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE, makeFinal = true)
public class UserServiceImpl
        extends BaseCrudServiceImpl<User, Long, UserDTO, UserFilter>
        implements UserService {

    private static final Pattern PHONE_PATTERN = Pattern.compile("^\\+?\\d{8,15}$");

    UserMapper userMapper;
    UserRepository userRepository;
    RoleRepository roleRepository;
    TenantRepository tenantRepository;
    DepartmentService departmentService;
    PasswordEncoder passwordEncoder;

    /** Field injection keeps the constructor of this service unchanged. */
    @NonFinal
    @Autowired
    RefreshTokenRepository refreshTokenRepository;

    @NonFinal
    @Autowired
    RefreshTokenService refreshTokenService;

    @NonFinal
    @Autowired
    StudentUserCodeGenerator studentUserCodeGenerator;

    @Override
    protected BaseCrudRepository<User, Long> getRepository() {
        return userRepository;
    }

    @Override
    protected BaseCrudMapper<User, UserDTO> getMapper() {
        return userMapper;
    }

    @Override
    protected String[] searchableFields() {
        return new String[]{"email", "username", "employeeCode", "firstName", "lastName"};
    }

    @Override
    protected void beforeCreate(User user, UserDTO request, ValidationContext ctx) {

        normalize(request);

        validateEmailUnique(request.getEmail(), null, ctx);
        validateUsernameUnique(request.getUsername(), null, ctx);
        validateEmployeeCodeUnique(request.getEmployeeCode(), null, ctx);
        validatePhone(request.getPhone(), ctx);
        validateRoles(request.getRoleIds(), ctx);
        validateTenant(request.getTenantId(), ctx);
        UserAccountRules.validateBirthDate(request.getDateOfBirth(), ctx);

        boolean generatedInitialPassword = request.getPassword() == null
                || request.getPassword().isBlank();
        if (generatedInitialPassword
                && ((request.getEmail() == null || request.getEmail().isBlank())
                || request.getDateOfBirth() == null)) {
            if (request.getEmail() == null || request.getEmail().isBlank()) {
                ctx.add("email", "Email is required to generate the initial password");
            }
            if (request.getDateOfBirth() == null) {
                ctx.add("dateOfBirth", "Date of Birth is required to generate the initial password");
            }
            return;
        }

        String initialOrProvidedPassword = generatedInitialPassword
                ? InitialPassword.from(request.getEmail(), request.getDateOfBirth())
                : request.getPassword();
        if (!generatedInitialPassword) {
            UserAccountRules.validatePassword(initialOrProvidedPassword, ctx);
        }

        user.setUsername(request.getUsername());
        user.setEmployeeCode(request.getEmployeeCode());
        user.setPhone(request.getPhone());
        user.setDescription(request.getDescription());

        user.setPasswordHash(passwordEncoder.encode(initialOrProvidedPassword));
        if (generatedInitialPassword) {
            user.setMustChangePassword(true);
        }
        user.setTenantId(request.getTenantId());

        Set<Role> roles = getRoles(request.getRoleIds());
        user.setRoles(roles);
        assignDepartment(user, request, ctx);
        user.setRoles(getRoles(request.getRoleIds()));

        UserAccountRules.validateEmployeeCode(roles, request.getEmployeeCode(), ctx);
        if (!ctx.hasErrors() && UserAccountRules.hasStudentRole(roles)) {
            studentUserCodeGenerator.assignIfMissing(user);
        }
    }

    @Override
    protected void beforeUpdate(User user, UserDTO request, ValidationContext ctx) {

        normalize(request);

        if (request.getEmail() != null) {
            validateEmailUnique(request.getEmail(), user.getId(), ctx);
        }

        if (request.getUsername() != null) {
            validateUsernameUnique(request.getUsername(), user.getId(), ctx);
        }

        if (request.getEmployeeCode() != null) {
            validateEmployeeCodeUnique(request.getEmployeeCode(), user.getId(), ctx);
        }

        validatePhone(request.getPhone(), ctx);
        UserAccountRules.validateBirthDate(request.getDateOfBirth(), ctx);
        UserAccountRules.validatePassword(request.getPassword(), ctx);

        if (request.getRoleIds() != null) {
            validateRoles(request.getRoleIds(), ctx);
            if (!ctx.hasErrors()) {
                String employeeCode = request.getEmployeeCode() != null
                        ? request.getEmployeeCode()
                        : user.getEmployeeCode();
                UserAccountRules.validateEmployeeCode(getRoles(request.getRoleIds()), employeeCode, ctx);
            }
        }

        if (request.getTenantId() != null) {
            validateTenant(request.getTenantId(), ctx);
        }

        if (ctx.hasErrors()) {
            return;
        }

        if (request.getTenantId() != null) {
            user.setTenantId(request.getTenantId());
        }

        if (request.getPassword() != null) {
            user.setPasswordHash(passwordEncoder.encode(request.getPassword()));
        }

        if (request.getRoleIds() != null) {
            user.getRoles().clear();
            user.getRoles().addAll(getRoles(request.getRoleIds()));
            if (UserAccountRules.hasStudentRole(user.getRoles())) {
                studentUserCodeGenerator.assignIfMissing(user);
            }
        }

        assignDepartment(user, request, ctx);
    }

    /**
     * A user who is signed in cannot be deleted (this also stops an admin from deleting their own account).
     * Their sign-in ends when they sign out or when it expires.
     */
    @Override
    protected void beforeDelete(User user) {
        if (refreshTokenRepository.existsByUser_IdAndRevokedFalseAndExpiryDateAfter(user.getId(), Instant.now())) {
            ValidationContext ctx = new ValidationContext();
            ctx.add("id", "Cannot delete a user who is signed in. Ask them to sign out, or wait until their session ends");
            ctx.throwIfErrors();
        }
    }

    private void normalize(UserDTO request) {
        request.setUsername(trimToNull(request.getUsername()));
        request.setEmployeeCode(trimToNull(request.getEmployeeCode()));

        if (request.getEmail() != null) {
            request.setEmail(request.getEmail().trim());
        }
        if (request.getDescription() != null) {
            request.setDescription(request.getDescription().trim());
        }
        if (request.getPhone() != null) {
            request.setPhone(request.getPhone().replaceAll("[\\s.\\-]", ""));
        }
    }

    private String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private void validatePhone(String phone, ValidationContext ctx) {
        if (phone != null && !phone.isEmpty() && !PHONE_PATTERN.matcher(phone).matches()) {
            ctx.add("phone", "Phone number is invalid");
        }
    }

    private void assignDepartment(User user, UserDTO request, ValidationContext ctx) {
        if (request.isClearDepartment()) {
            user.getDepartments().clear();
            return;
        }

        if (request.getDepartmentIds() != null) {
            Set<Department> departments = new HashSet<>(
                    departmentService.findDepartmentsForTenant(
                            request.getDepartmentIds(),
                            user.getTenantId()
                    ));
            if (departments.size() != request.getDepartmentIds().size()) {
                ctx.add("departmentIds", "One or more departments are outside the user's tenant");
                return;
            }
            user.setDepartments(departments);
            return;
        }

        if (request.getDepartmentId() == null) {
            return;
        }

        List<Department> departments = departmentService.findDepartmentsForTenant(
                List.of(request.getDepartmentId()),
                user.getTenantId()
        );
        if (departments.isEmpty()) {
            ctx.add("departmentId", "Department does not exist in the user's tenant");
            return;
        }

        user.setDepartments(new HashSet<>(departments));
    }

    private void validateEmailUnique(String email, Long currentUserId, ValidationContext ctx) {

        Optional<User> existing = userRepository.findByEmail(email);

        if (existing.isPresent()
                && (currentUserId == null || !existing.get().getId().equals(currentUserId))) {

            ctx.add("email", "Email is already in use");
        }
    }

    private void validateUsernameUnique(String username, Long currentUserId, ValidationContext ctx) {

        if (username == null) {
            return;
        }

        Optional<User> existing = userRepository.findByUsernameIgnoreCase(username);

        if (existing.isPresent()
                && (currentUserId == null || !existing.get().getId().equals(currentUserId))) {

            ctx.add("username", "Username is already in use");
        }
    }

    private void validateEmployeeCodeUnique(String employeeCode, Long currentUserId, ValidationContext ctx) {

        if (employeeCode == null) {
            return;
        }

        Optional<User> existing = userRepository.findByEmployeeCodeIgnoreCase(employeeCode);

        if (existing.isPresent()
                && (currentUserId == null || !existing.get().getId().equals(currentUserId))) {

            ctx.add("employeeCode", "Employee code is already in use");
        }
    }

    private void validateRoles(Set<Long> roleIds, ValidationContext ctx) {

        if (roleIds == null || roleIds.isEmpty()) {
            ctx.add("roleIds", "At least one role must be assigned");
            return;
        }

        long found = roleRepository.countByIdIn(roleIds);

        if (found != roleIds.size()) {
            ctx.add("roleIds", "One or more roles are invalid");
        }
    }

    private void validateTenant(Long tenantId, ValidationContext ctx) {
        if (tenantId != null && !tenantRepository.existsByIdAndIsActiveTrue(tenantId)) {
            ctx.add("tenantId", "Tenant does not exist or is inactive");
        }
    }

    private Set<Role> getRoles(Set<Long> roleIds) {
        return new HashSet<>(roleRepository.findAllById(roleIds));
    }

    @Override
    public void lockUser(Long userId) {
        User user = userRepository.findByIdForUpdate(userId)
                .orElseThrow(() ->
                        new com.example.starter_project_2025.exception.ResourceNotFoundException(
                                "User not found with id: " + userId
                        ));

        user.setLocked(true);
        user.setLockReason(UserLockReason.ADMIN);
        user.setLockSource(User.LockSource.ADMIN);
        user.setLockedUntil(null);
        userRepository.save(user);
    }

    @Override
    public void unlockUser(Long userId) {
        User user = userRepository.findByIdForUpdate(userId)
                .orElseThrow(() ->
                        new com.example.starter_project_2025.exception.ResourceNotFoundException(
                                "User not found with id: " + userId
                        ));

        user.setLocked(false);
        user.setLockReason(null);
        user.setLockSource(null);
        user.setLockedUntil(null);
        user.setFailedLoginAttempts(null);
        user.setFailedLoginLockoutCount(null);
        user.setFailedLoginWindowStartedAt(null);
        user.setTemporaryLockedUntil(null);
        user.setLoginFailureResetAt(Instant.now());
        userRepository.save(user);
    }

    @Override
    public void resetPassword(Long userId) {
        User user = userRepository.findByIdForUpdate(userId)
                .orElseThrow(() ->
                        new com.example.starter_project_2025.exception.ResourceNotFoundException(
                                "User not found with id: " + userId
                        ));

        if (user.getDateOfBirth() == null) {
            throw new BadRequestException("Không thể đặt lại mật khẩu vì tài khoản chưa có ngày sinh.");
        }

        String initialPassword = InitialPassword.from(user.getEmail(), user.getDateOfBirth());
        user.setPasswordHash(passwordEncoder.encode(initialPassword));
        user.setMustChangePassword(true);
        user.setFailedLoginAttempts(null);
        user.setFailedLoginWindowStartedAt(null);
        user.setTemporaryLockedUntil(null);
        userRepository.save(user);
        refreshTokenService.revokeAllRefreshTokens(user.getId());
    }

    @Override
    @Transactional(readOnly = true)
    public List<StudentSummaryDTO> findStudents() {
        return userRepository.findActiveUsersByRoleName("STUDENT").stream()
                .map(user -> new StudentSummaryDTO(
                        user.getId(),
                        user.getEmail(),
                        user.getFullName()
                ))
                .toList();
    }
}

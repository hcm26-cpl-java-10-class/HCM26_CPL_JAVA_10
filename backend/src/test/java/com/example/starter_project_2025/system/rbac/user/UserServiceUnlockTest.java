package com.example.starter_project_2025.system.rbac.user;

import com.example.starter_project_2025.exception.BadRequestException;
import com.example.starter_project_2025.system.rbac.role.RoleRepository;
import com.example.starter_project_2025.system.project.tenant.TenantRepository;
import com.example.starter_project_2025.system.demo.department.DepartmentRepository;
import com.example.starter_project_2025.system.auth.token.refresh.RefreshTokenService;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Instant;
import java.time.LocalDate;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class UserServiceUnlockTest {

    @Test
    void adminUnlockClearsTemporaryLockAndFailures() {
        UserRepository userRepository = mock(UserRepository.class);
        User user = new User();
        user.setId(42L);
        user.setEmail("user@example.com");
        user.setLocked(true);
        user.setFailedLoginAttempts(5);
        user.setFailedLoginLockoutCount(3);
        user.setFailedLoginLockoutLevel(4);
        user.setFailedLoginLockoutTotal(8);
        user.setFailedLoginWindowStartedAt(Instant.now().minusSeconds(10));
        user.setTemporaryLockedUntil(Instant.now().plusSeconds(600));
        when(userRepository.findByIdForUpdate(42L)).thenReturn(Optional.of(user));
        UserServiceImpl service = new UserServiceImpl(
                null,
                userRepository,
                mock(RoleRepository.class),
                mock(TenantRepository.class),
                mock(DepartmentRepository.class),
                null
        );
        service.unlockUser(42L);

        assertFalse(user.getLocked());
        assertNull(user.getFailedLoginAttempts());
        assertNull(user.getFailedLoginLockoutCount());
        assertEquals(8, user.getFailedLoginLockoutTotal());
        assertEquals(4, user.getFailedLoginLockoutLevel());
        assertNull(user.getFailedLoginWindowStartedAt());
        assertNull(user.getTemporaryLockedUntil());
        assertNotNull(user.getLoginFailureResetAt());
        verify(userRepository).save(user);
    }

    @Test
    void adminResetUsesInitialPasswordAndRequiresChangeWithoutRemovingAdminLock() {
        UserRepository userRepository = mock(UserRepository.class);
        PasswordEncoder passwordEncoder = mock(PasswordEncoder.class);
        RefreshTokenService refreshTokenService = mock(RefreshTokenService.class);
        User user = new User();
        user.setId(42L);
        user.setEmail("user@example.com");
        user.setDateOfBirth(LocalDate.of(1990, 1, 2));
        user.setLocked(true);
        user.setFailedLoginAttempts(5);
        user.setFailedLoginLockoutCount(3);
        user.setFailedLoginWindowStartedAt(Instant.now().minusSeconds(10));
        user.setTemporaryLockedUntil(Instant.now().plusSeconds(600));
        when(userRepository.findByIdForUpdate(42L)).thenReturn(Optional.of(user));
        when(passwordEncoder.encode("User02011990")).thenReturn("encoded-initial-password");
        UserServiceImpl service = new UserServiceImpl(
                null,
                userRepository,
                mock(RoleRepository.class),
                mock(TenantRepository.class),
                mock(DepartmentRepository.class),
                passwordEncoder
        );
        ReflectionTestUtils.setField(service, "refreshTokenService", refreshTokenService);

        service.resetPassword(42L);

        assertEquals("encoded-initial-password", user.getPasswordHash());
        assertTrue(user.getMustChangePassword());
        assertTrue(user.getLocked());
        assertNull(user.getFailedLoginAttempts());
        assertEquals(3, user.getFailedLoginLockoutCount());
        assertNull(user.getFailedLoginWindowStartedAt());
        assertNull(user.getTemporaryLockedUntil());
        assertNotNull(user.getLoginFailureResetAt());
        verify(userRepository).save(user);
        verify(refreshTokenService).revokeAllRefreshTokens(42L);
    }

    @Test
    void adminResetRejectsAccountsWithoutDateOfBirth() {
        UserRepository userRepository = mock(UserRepository.class);
        User user = new User();
        user.setId(42L);
        user.setEmail("user@example.com");
        when(userRepository.findByIdForUpdate(42L)).thenReturn(Optional.of(user));
        UserServiceImpl service = new UserServiceImpl(
                null,
                userRepository,
                mock(RoleRepository.class),
                mock(TenantRepository.class),
                mock(DepartmentRepository.class),
                mock(PasswordEncoder.class)
        );

        assertThrows(BadRequestException.class, () -> service.resetPassword(42L));

        verify(userRepository, never()).save(user);
    }
}

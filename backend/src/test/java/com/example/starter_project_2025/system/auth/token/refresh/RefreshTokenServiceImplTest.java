package com.example.starter_project_2025.system.auth.token.refresh;

import com.example.starter_project_2025.system.rbac.user.User;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Instant;
import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class RefreshTokenServiceImplTest {

    @Test
    void createRefreshTokenPersistsSanitizedSessionMetadata() {
        RefreshTokenRepository repository = mock(RefreshTokenRepository.class);
        User user = User.builder().email("user@example.com").build();
        user.setId(9L);
        RefreshTokenServiceImpl service = new RefreshTokenServiceImpl(null, null, repository, null);
        ReflectionTestUtils.setField(service, "refreshExpirationSeconds", 3600L);

        service.createRefreshToken(user, "192.0.2.10", "Mozilla/5.0\nChrome", "device-123");

        ArgumentCaptor<RefreshToken> tokenCaptor = ArgumentCaptor.forClass(RefreshToken.class);
        verify(repository).save(tokenCaptor.capture());
        assertEquals("192.0.2.10", tokenCaptor.getValue().getIpAddress());
        assertEquals("Mozilla/5.0 Chrome", tokenCaptor.getValue().getUserAgent());
        assertEquals("device-123", tokenCaptor.getValue().getDeviceId());
    }

    @Test
    void compactRolePermissionsForToken_removesOnlyDuplicatedAdminEntry() {
        Map<String, Set<String>> rolePermissions = new LinkedHashMap<>();
        rolePermissions.put("ADMIN", Set.of("USER_READ", "ROLE_READ"));
        rolePermissions.put("STUDENT", Set.of("BOOK_READ"));
        rolePermissions.put("TEACHER", Set.of("BOOK_READ", "BOOK_UPDATE"));

        RefreshTokenServiceImpl.compactRolePermissionsForToken(
                Set.of("ADMIN"),
                rolePermissions
        );

        assertFalse(rolePermissions.containsKey("ADMIN"));
        assertTrue(rolePermissions.containsKey("STUDENT"));
        assertTrue(rolePermissions.containsKey("TEACHER"));
        assertEquals(Set.of("BOOK_READ"), rolePermissions.get("STUDENT"));
    }

    @Test
    void compactRolePermissionsForToken_keepsRoleMapForNonAdmin() {
        Map<String, Set<String>> rolePermissions = new LinkedHashMap<>();
        rolePermissions.put("TEACHER", Set.of("BOOK_READ", "BOOK_UPDATE"));

        RefreshTokenServiceImpl.compactRolePermissionsForToken(
                Set.of("TEACHER"),
                rolePermissions
        );

        assertTrue(rolePermissions.containsKey("TEACHER"));
    }

    @Test
    void revokeOtherSessionsKeepsCurrentSessionAndMarksOtherTokens() {
        RefreshTokenRepository repository = mock(RefreshTokenRepository.class);
        User user = User.builder().email("user@example.com").build();
        user.setId(9L);
        RefreshToken current = RefreshToken.builder()
                .user(user)
                .sessionId("current-session")
                .expiryDate(Instant.now().plusSeconds(3600))
                .revoked(false)
                .build();
        RefreshToken other = RefreshToken.builder()
                .user(user)
                .sessionId("other-session")
                .expiryDate(Instant.now().plusSeconds(3600))
                .revoked(false)
                .build();
        when(repository.findAllByUserIdAndRevokedFalseAndExpiryDateAfterOrderByCreatedAtDesc(
                eq(9L), any(Instant.class))).thenReturn(List.of(current, other));

        RefreshTokenServiceImpl service = new RefreshTokenServiceImpl(null, null, repository, null);

        assertEquals(1, service.revokeOtherSessions(9L, "current-session", "TWO_FACTOR_ENABLED"));
        assertFalse(current.isRevoked());
        assertTrue(other.isRevoked());
        assertEquals("TWO_FACTOR_ENABLED", other.getRevokedReason());
        verify(repository).saveAll(List.of(other));
    }

    @Test
    void getActiveSessionsMapsOnlySessionsOwnedByRequestedUserAndMarksCurrent() {
        RefreshTokenRepository repository = mock(RefreshTokenRepository.class);
        User user = User.builder().email("user@example.com").build();
        user.setId(9L);
        RefreshToken current = RefreshToken.builder()
                .user(user)
                .sessionId("current-session")
                .ipAddress("192.0.2.10")
                .userAgent("Mozilla/5.0 Chrome")
                .createdAt(LocalDateTime.now())
                .expiryDate(Instant.now().plusSeconds(3600))
                .revoked(false)
                .build();
        RefreshToken other = RefreshToken.builder()
                .user(user)
                .sessionId("other-session")
                .expiryDate(Instant.now().plusSeconds(3600))
                .revoked(false)
                .build();
        when(repository.findAllByUserIdAndRevokedFalseAndExpiryDateAfterOrderByCreatedAtDesc(
                eq(9L), any(Instant.class))).thenReturn(List.of(current, other));

        RefreshTokenServiceImpl service = new RefreshTokenServiceImpl(null, null, repository, null);

        var sessions = service.getActiveSessions(9L, "current-session");

        assertEquals(2, sessions.size());
        assertTrue(sessions.get(0).isCurrent());
        assertFalse(sessions.get(1).isCurrent());
        assertEquals("current-session", sessions.get(0).getSessionId());
        assertEquals("192.0.2.10", sessions.get(0).getIpAddress());
        assertEquals("Mozilla/5.0 Chrome", sessions.get(0).getUserAgent());
        assertNull(sessions.get(0).getRememberMe());
    }

    @Test
    void rotatedRefreshTokenPreservesSessionMetadata() {
        RefreshTokenRepository repository = mock(RefreshTokenRepository.class);
        User user = User.builder().email("user@example.com").build();
        RefreshToken oldToken = RefreshToken.builder()
                .user(user)
                .sessionId("session-123")
                .ipAddress("192.0.2.10")
                .userAgent("Mozilla/5.0 Chrome")
                .deviceId("device-123")
                .expiryDate(Instant.now().plusSeconds(3600))
                .revoked(false)
                .build();
        RefreshTokenServiceImpl service = new RefreshTokenServiceImpl(null, null, repository, null);
        ReflectionTestUtils.setField(service, "refreshExpirationSeconds", 3600L);

        service.rotateRefreshToken(oldToken);

        ArgumentCaptor<RefreshToken> tokenCaptor = ArgumentCaptor.forClass(RefreshToken.class);
        verify(repository, times(2)).save(tokenCaptor.capture());
        RefreshToken newToken = tokenCaptor.getAllValues().get(1);
        assertEquals("session-123", newToken.getSessionId());
        assertEquals("192.0.2.10", newToken.getIpAddress());
        assertEquals("Mozilla/5.0 Chrome", newToken.getUserAgent());
        assertEquals("device-123", newToken.getDeviceId());
    }

    @Test
    void revokeSessionOnlyRevokesActiveSessionOwnedByUser() {
        RefreshTokenRepository repository = mock(RefreshTokenRepository.class);
        User user = User.builder().email("user@example.com").build();
        user.setId(9L);
        RefreshToken token = RefreshToken.builder()
                .user(user)
                .sessionId("target-session")
                .expiryDate(Instant.now().plusSeconds(3600))
                .revoked(false)
                .build();
        when(repository.findAllBySessionIdAndUser_IdAndRevokedFalseAndExpiryDateAfter(
                eq("target-session"), eq(9L), any(Instant.class))).thenReturn(List.of(token));

        RefreshTokenServiceImpl service = new RefreshTokenServiceImpl(null, null, repository, null);

        service.revokeSession(9L, "target-session");

        assertTrue(token.isRevoked());
        assertEquals("USER_REVOKED", token.getRevokedReason());
        verify(repository).saveAll(List.of(token));
    }
}

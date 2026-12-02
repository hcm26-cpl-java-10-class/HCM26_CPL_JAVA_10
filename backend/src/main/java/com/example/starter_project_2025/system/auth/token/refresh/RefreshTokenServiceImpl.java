package com.example.starter_project_2025.system.auth.token.refresh;

import com.example.starter_project_2025.exception.BadRequestException;
import com.example.starter_project_2025.security.UserPrincipal;
import com.example.starter_project_2025.system.auth.authentication.dto.response.UserSessionDTO;
import com.example.starter_project_2025.system.auth.util.TokenUtil;
import com.example.starter_project_2025.system.rbac.role.Role;
import com.example.starter_project_2025.system.rbac.role.RoleRepository;
import com.example.starter_project_2025.system.rbac.user.User;
import jakarta.transaction.Transactional;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import lombok.experimental.NonFinal;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

import java.time.Instant;
import java.time.ZoneId;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE, makeFinal = true)
public class RefreshTokenServiceImpl implements RefreshTokenService {

    JwtEncoder jwtEncoder;
    JwtDecoder jwtDecoder;
    RefreshTokenRepository refreshTokenRepository;
    RoleRepository roleRepository;

    @NonFinal
    @Value("${jwt.access-token.duration}")
    long accessExpirationSeconds;

    @NonFinal
    @Value("${jwt.refresh-token.duration}")
    long refreshExpirationSeconds;

    @Override
    public Jwt decodeAccessToken(String accessToken) {
        return jwtDecoder.decode(accessToken);
    }

    @Override
    public String generateAccessToken(Authentication authentication) {

        Instant now = Instant.now();

        JwtClaimsSet.Builder claimsBuilder = JwtClaimsSet.builder()
                .issuer("rbac-api")
                .issuedAt(now)
                .expiresAt(now.plusSeconds(accessExpirationSeconds))
                .subject(authentication.getName())
            .claim("type", "AccessToken");

        if (authentication.getPrincipal() instanceof UserPrincipal principal) {
            User user = principal.getUser();
            Set<String> roles = resolveRoles(user);
            Set<String> permissions = resolvePermissions(user);
            Map<String, Set<String>> rolePermissions = resolveRolePermissions(user, roles);

            /*
             * ADMIN owns every permission, so rolePermissions.ADMIN is an exact
             * duplicate of the top-level permissions claim. Keeping both made
             * the bearer token exceed Tomcat's request-header limit. The
             * frontend reconstructs the primary role entry from permissions,
             * while the STUDENT/TEACHER entries remain available for preview.
             */
            compactRolePermissionsForToken(roles, rolePermissions);

            // JwtClaimsSet rejects null claim values, and Last Name is optional (an account created or
            // imported without one has null), so a missing name goes into the token as an empty string.
            claimsBuilder
                .claim("email", user.getEmail())
                .claim("firstName", java.util.Objects.toString(user.getFirstName(), ""))
                .claim("lastName", java.util.Objects.toString(user.getLastName(), ""))
                .claim("roles", roles)
                .claim("permissions", permissions)
                .claim("rolePermissions", rolePermissions);

            String primaryRole = roles.stream().findFirst().orElse(null);
            if (primaryRole != null) {
                claimsBuilder.claim("role", primaryRole);
            }
        }

        JwtClaimsSet claims = claimsBuilder.build();

        return jwtEncoder.encode(JwtEncoderParameters.from(claims)).getTokenValue();
    }

    static void compactRolePermissionsForToken(
            Set<String> roles,
            Map<String, Set<String>> rolePermissions
    ) {
        if (roles.contains("ADMIN")) {
            rolePermissions.remove("ADMIN");
        }
    }

    @Override
    public String createRefreshToken(User user) {
        return createRefreshToken(user, null, null, null);
    }

    @Override
    public String createRefreshToken(User user, String ipAddress, String userAgent, String deviceId) {
        String rawToken = UUID.randomUUID().toString() + UUID.randomUUID();

        RefreshToken token = RefreshToken.builder()
                .tokenHash(TokenUtil.hash(rawToken))
                .sessionId(UUID.randomUUID().toString())
                .ipAddress(truncate(ipAddress, 64))
                .userAgent(truncate(sanitizeUserAgent(userAgent), 512))
                .deviceId(truncate(deviceId, 36))
                .user(user)
                .expiryDate(Instant.now().plusSeconds(refreshExpirationSeconds))
                .revoked(false)
                .build();

        refreshTokenRepository.save(token);

        return rawToken;
    }

    @Override
    public RefreshToken verifyRefreshToken(String rawToken) {
        String hash = TokenUtil.hash(rawToken);

        RefreshToken token = refreshTokenRepository.findByTokenHash(hash)
                .orElseThrow(() -> new BadRequestException("Invalid refresh token"));

        if (token.isRevoked()) {
            throw new BadRequestException("Refresh token has been revoked");
        }

        if (token.getExpiryDate().isBefore(Instant.now())) {
            token.setRevoked(true);
            refreshTokenRepository.save(token);

            throw new BadRequestException("Refresh token has expired");
        }

        return token;
    }

    @Override
    @Transactional
    public String rotateRefreshToken(RefreshToken oldToken) {
        oldToken.setRevoked(true);
        refreshTokenRepository.save(oldToken);

        String rawToken = UUID.randomUUID().toString() + UUID.randomUUID();
        RefreshToken nextToken = RefreshToken.builder()
                .tokenHash(TokenUtil.hash(rawToken))
                .sessionId(oldToken.getSessionId())
                .ipAddress(oldToken.getIpAddress())
                .userAgent(oldToken.getUserAgent())
                .deviceId(oldToken.getDeviceId())
                .user(oldToken.getUser())
                .expiryDate(Instant.now().plusSeconds(refreshExpirationSeconds))
                .revoked(false)
                .build();
        refreshTokenRepository.save(nextToken);
        return rawToken;
    }

    @Override
    public boolean isSessionActive(String sessionId) {
        return StringUtils.hasText(sessionId)
                && refreshTokenRepository.existsBySessionIdAndRevokedFalseAndExpiryDateAfter(
                        sessionId, Instant.now());
    }

    @Override
    public void revokeRefreshToken(String rawToken) {
        String hash = TokenUtil.hash(rawToken);

        refreshTokenRepository.findByTokenHash(hash)
                .ifPresent(token -> {
                    token.setRevoked(true);
                    refreshTokenRepository.save(token);
                });
    }

    @Override
    public void revokeAllRefreshTokens(Long userId) {
        List<RefreshToken> tokens = refreshTokenRepository.findAllByUserId(userId);

        tokens.forEach(t -> t.setRevoked(true));

        refreshTokenRepository.saveAll(tokens);
    }

    @Override
    @Transactional
    public void revokeAllRefreshTokens(Long userId, String reason) {
        List<RefreshToken> tokens = refreshTokenRepository.findAllByUserId(userId);

        tokens.forEach(token -> {
            token.setRevoked(true);
            token.setRevokedReason(StringUtils.hasText(reason) ? reason : "REVOKED");
        });

        refreshTokenRepository.saveAll(tokens);
    }

    @Override
    @Transactional
    public int revokeOtherSessions(Long userId, String currentSessionId, String reason) {
        if (userId == null || !StringUtils.hasText(currentSessionId)) {
            throw new IllegalArgumentException("A user and current session are required");
        }

        List<RefreshToken> otherSessions = refreshTokenRepository
                .findAllByUserIdAndRevokedFalseAndExpiryDateAfterOrderByCreatedAtDesc(userId, Instant.now())
                .stream()
                .filter(token -> !currentSessionId.equals(token.getSessionId()))
                .toList();
        otherSessions.forEach(token -> {
            token.setRevoked(true);
            token.setRevokedReason(StringUtils.hasText(reason) ? reason : "OTHER_SESSION_REVOKED");
        });
        refreshTokenRepository.saveAll(otherSessions);
        return otherSessions.size();
    }

    @Override
    @Transactional
    public List<UserSessionDTO> getActiveSessions(Long userId, String currentSessionId) {
        Map<String, RefreshToken> sessions = new LinkedHashMap<>();
        refreshTokenRepository.findAllByUserIdAndRevokedFalseAndExpiryDateAfterOrderByCreatedAtDesc(
                        userId, Instant.now())
                .stream()
                .filter(token -> StringUtils.hasText(token.getSessionId()))
                .forEach(token -> sessions.putIfAbsent(token.getSessionId(), token));

        return sessions.values().stream()
                .map(token -> UserSessionDTO.builder()
                        .sessionId(token.getSessionId())
                        .ipAddress(token.getIpAddress())
                        .userAgent(token.getUserAgent())
                        .current(token.getSessionId().equals(currentSessionId))
                        .createdAt(token.getCreatedAt())
                        .lastUsedAt(token.getCreatedAt() == null
                                ? null
                                : token.getCreatedAt().atZone(ZoneId.systemDefault()).toInstant())
                        .expiresAt(token.getExpiryDate())
                        .build())
                .toList();
    }

    @Override
    public List<RefreshToken> listActiveSessions(Long userId) {
        return refreshTokenRepository.findAllByUserIdAndRevokedFalseAndExpiryDateAfterOrderByCreatedAtDesc(
                userId, Instant.now());
    }

    @Override
    @Transactional
    public void revokeSession(Long userId, String sessionId) {
        if (userId == null || !StringUtils.hasText(sessionId)) {
            throw new IllegalArgumentException("A user and session are required");
        }
        List<RefreshToken> sessionTokens = refreshTokenRepository
                .findAllBySessionIdAndUser_IdAndRevokedFalseAndExpiryDateAfter(
                        sessionId, userId, Instant.now());
        if (sessionTokens.isEmpty()) {
            throw new BadRequestException("Active session was not found");
        }
        sessionTokens.forEach(token -> {
            token.setRevoked(true);
            token.setRevokedReason("USER_REVOKED");
        });
        refreshTokenRepository.saveAll(sessionTokens);
    }

    @Override
    @Transactional
    public String getSessionIdForUser(String rawToken, Long userId) {
        if (userId == null) {
            throw new IllegalArgumentException("A user is required");
        }
        RefreshToken token = verifyRefreshToken(rawToken);
        if (token.getUser() == null
                || !userId.equals(token.getUser().getId())
                || !StringUtils.hasText(token.getSessionId())) {
            throw new BadRequestException("The current authenticated session could not be identified");
        }
        return token.getSessionId();
    }

    private Set<String> resolveRoles(User user) {
        if (user.getRoles() == null || user.getRoles().isEmpty()) {
            return new LinkedHashSet<>();
        }

        return user.getRoles().stream()
                .map(Role::getName)
                .filter(StringUtils::hasText)
                .map(this::normalizeRoleName)
                .sorted()
                .collect(Collectors.toCollection(LinkedHashSet::new));
    }

    private Set<String> resolvePermissions(User user) {
        if (user.getRoles() == null || user.getRoles().isEmpty()) {
            return new LinkedHashSet<>();
        }

        return user.getRoles().stream()
                .filter(role -> role.getPermissions() != null)
                .flatMap(role -> role.getPermissions().stream())
                .map(permission -> permission.getName())
                .filter(StringUtils::hasText)
                .map(String::trim)
                .sorted()
                .collect(Collectors.toCollection(LinkedHashSet::new));
    }

    private Map<String, Set<String>> resolveRolePermissions(User user, Set<String> sortedRoles) {
        Map<String, Set<String>> rolePermissions = new LinkedHashMap<>();

        if (user.getRoles() != null) {
            Map<String, Role> rolesByName = user.getRoles().stream()
                    .filter(role -> StringUtils.hasText(role.getName()))
                    .collect(Collectors.toMap(
                            role -> normalizeRoleName(role.getName()),
                            role -> role,
                            (first, second) -> first,
                            LinkedHashMap::new
                    ));

            for (String roleName : sortedRoles) {
                Role role = rolesByName.get(roleName);
                if (role != null) {
                    rolePermissions.put(roleName, mapRolePermissions(role));
                }
            }
        }

        if (sortedRoles.contains("ADMIN")) {
            includePreviewRolePermissions(rolePermissions, "STUDENT");
            includePreviewRolePermissions(rolePermissions, "TEACHER");
        }

        return rolePermissions;
    }

    private void includePreviewRolePermissions(Map<String, Set<String>> rolePermissions, String roleName) {
        if (rolePermissions.containsKey(roleName)) {
            return;
        }

        roleRepository.findByName(roleName)
                .ifPresent(role -> rolePermissions.put(roleName, mapRolePermissions(role)));
    }

    private Set<String> mapRolePermissions(Role role) {
        if (role.getPermissions() == null || role.getPermissions().isEmpty()) {
            return new LinkedHashSet<>();
        }

        return role.getPermissions().stream()
                .map(permission -> permission.getName())
                .filter(StringUtils::hasText)
                .map(String::trim)
                .sorted()
                .collect(Collectors.toCollection(LinkedHashSet::new));
    }

    private String normalizeRoleName(String roleName) {
        return roleName.trim().toUpperCase();
    }

    private String sanitizeUserAgent(String userAgent) {
        return userAgent == null ? null : userAgent.replaceAll("[\\r\\n\\t]", " ").strip();
    }

    private String truncate(String value, int maxLength) {
        if (value == null || value.length() <= maxLength) {
            return value;
        }
        return value.substring(0, maxLength);
    }
}

package com.example.starter_project_2025.system.auth.token.refresh;

import com.example.starter_project_2025.system.rbac.user.User;
import com.example.starter_project_2025.system.auth.authentication.dto.response.UserSessionDTO;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.jwt.Jwt;

import java.util.List;

public interface RefreshTokenService {

    Jwt decodeAccessToken(String token);

    String generateAccessToken(Authentication authentication);

    String createRefreshToken(User user);

    String createRefreshToken(User user, String ipAddress, String userAgent, String deviceId);

    RefreshToken verifyRefreshToken(String rawToken);

    String rotateRefreshToken(RefreshToken oldToken);

    void revokeRefreshToken(String rawToken);

    void revokeAllRefreshTokens(Long userId);

    void revokeAllRefreshTokens(Long userId, String reason);

    int revokeOtherSessions(Long userId, String currentSessionId, String reason);

    List<UserSessionDTO> getActiveSessions(Long userId, String currentSessionId);

    void revokeSession(Long userId, String sessionId);

    String getSessionIdForUser(String rawToken, Long userId);
}

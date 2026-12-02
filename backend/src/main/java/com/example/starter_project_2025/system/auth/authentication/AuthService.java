package com.example.starter_project_2025.system.auth.authentication;

import com.example.starter_project_2025.system.auth.authentication.dto.request.*;
import com.example.starter_project_2025.system.auth.authentication.dto.response.AuthenticationResponse;

public interface AuthService {

    AuthenticationResponse login(LoginRequest request);

    AuthenticationResponse login(LoginRequest request, String ipAddress, String userAgent, String deviceId);

    AuthenticationResponse loginWithGoogle(String email, String firstName, String lastName);

    AuthenticationResponse loginWithGoogle(
            String email,
            String firstName,
            String lastName,
            String ipAddress,
            String userAgent,
            String deviceId
    );

    AuthenticationResponse verifyTwoFactorLogin(
            String preAuthToken,
            String code,
            String ipAddress,
            String userAgent,
            String deviceId
    );

    void register(RegisterRequest request);

    AuthenticationResponse refresh(TokenRequest request);

    void logout(TokenRequest request);

    void resetPassword(ResetPasswordRequest request);

    void changePassword(Long userId, ChangePasswordRequest request);

    void adminRevokeUserSessions(
            Long adminUserId,
            String adminEmail,
            Long targetUserId,
            String ipAddress,
            String userAgent
    );

}

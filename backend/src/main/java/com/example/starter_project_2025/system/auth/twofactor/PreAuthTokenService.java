package com.example.starter_project_2025.system.auth.twofactor;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.security.oauth2.jwt.JwtException;
import org.springframework.stereotype.Service;

import java.time.Instant;

@Service
public class PreAuthTokenService {

    private static final String TOKEN_TYPE = "PreAuthToken";
    private static final String TOKEN_PURPOSE = "2fa-pending";

    private final JwtEncoder jwtEncoder;
    private final JwtDecoder jwtDecoder;
    private final long expirationSeconds;

    public PreAuthTokenService(
            JwtEncoder jwtEncoder,
            JwtDecoder jwtDecoder,
            @Value("${app.security.2fa.pre-auth-expiration-seconds:300}") long expirationSeconds
    ) {
        if (expirationSeconds < 1 || expirationSeconds > 300) {
            throw new IllegalArgumentException("2FA pre-auth token lifetime must be between 1 and 300 seconds");
        }
        this.jwtEncoder = jwtEncoder;
        this.jwtDecoder = jwtDecoder;
        this.expirationSeconds = expirationSeconds;
    }

    public String create(String email, boolean rememberMe, boolean googleLogin) {
        Instant now = Instant.now();
        JwtClaimsSet claims = JwtClaimsSet.builder()
                .issuer("rbac-api")
                .issuedAt(now)
                .expiresAt(now.plusSeconds(expirationSeconds))
                .subject(email)
                .claim("type", TOKEN_TYPE)
                .claim("purpose", TOKEN_PURPOSE)
                .claim("rememberMe", rememberMe)
                .claim("googleLogin", googleLogin)
                .build();
        return jwtEncoder.encode(JwtEncoderParameters.from(claims)).getTokenValue();
    }

    public PendingLogin read(String token) {
        if (token == null || token.isBlank()) {
            throw invalidToken();
        }
        try {
            Jwt jwt = jwtDecoder.decode(token);
            if (!TOKEN_TYPE.equals(jwt.getClaimAsString("type"))
                    || !TOKEN_PURPOSE.equals(jwt.getClaimAsString("purpose"))
                    || jwt.getSubject() == null || jwt.getSubject().isBlank()) {
                throw invalidToken();
            }
            return new PendingLogin(
                    jwt.getSubject(),
                    Boolean.TRUE.equals(jwt.getClaimAsBoolean("rememberMe")),
                    Boolean.TRUE.equals(jwt.getClaimAsBoolean("googleLogin"))
            );
        } catch (JwtException exception) {
            throw invalidToken();
        }
    }

    private TwoFactorVerificationException invalidToken() {
        return new TwoFactorVerificationException(0);
    }

    public record PendingLogin(String email, boolean rememberMe, boolean googleLogin) {
    }
}

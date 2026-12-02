package com.example.starter_project_2025.system.auth.util;

import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.util.Arrays;
import java.util.Optional;
import java.util.UUID;

@Slf4j
@Component
@RequiredArgsConstructor
public class CookieUtil {

    @Value("${jwt.refresh-token.duration}")
    int REFRESH_TOKEN_DURATION;

    @Value("${app.security.2fa.pre-auth-expiration-seconds:300}")
    int PRE_AUTH_TOKEN_DURATION;

    @Value("${app.cookie-secure:false}")
    boolean cookieSecure;

    private static final String REFRESH_TOKEN_COOKIE_NAME = "refreshToken";
    private static final String DEVICE_ID_COOKIE_NAME = "deviceId";
    private static final String PRE_AUTH_TOKEN_COOKIE_NAME = "preAuthToken";

    public String getOrCreateDeviceId(HttpServletRequest request) {
        return getDeviceIdFromCookie(request).orElseGet(() -> UUID.randomUUID().toString());
    }

    public Optional<String> getDeviceIdFromCookie(HttpServletRequest request) {
        if (request.getCookies() == null) return Optional.empty();
        return Arrays.stream(request.getCookies())
                .filter(cookie -> DEVICE_ID_COOKIE_NAME.equals(cookie.getName()))
                .map(Cookie::getValue)
                .filter(this::isUuid)
                .findFirst();
    }

    public void setDeviceIdCookie(HttpServletResponse response, String deviceId) {
        Cookie deviceIdCookie = new Cookie(DEVICE_ID_COOKIE_NAME, deviceId);
        deviceIdCookie.setHttpOnly(true);
        deviceIdCookie.setSecure(cookieSecure);
        deviceIdCookie.setPath("/");
        deviceIdCookie.setMaxAge(60 * 60 * 24 * 365);
        response.addCookie(deviceIdCookie);
    }

    private boolean isUuid(String value) {
        if (value == null) return false;
        try {
            return UUID.fromString(value).toString().equalsIgnoreCase(value);
        } catch (IllegalArgumentException exception) {
            return false;
        }
    }

    public Optional<String> getRefreshTokenFromCookie(HttpServletRequest request) {
        if (request.getCookies() == null) return Optional.empty();

        return Arrays.stream(request.getCookies())
                .filter(cookie -> REFRESH_TOKEN_COOKIE_NAME.equals(cookie.getName()))
                .map(Cookie::getValue)
                .findFirst();
    }

    public Optional<String> getPreAuthTokenFromCookie(HttpServletRequest request) {
        if (request.getCookies() == null) return Optional.empty();
        return Arrays.stream(request.getCookies())
                .filter(cookie -> PRE_AUTH_TOKEN_COOKIE_NAME.equals(cookie.getName()))
                .map(Cookie::getValue)
                .filter(value -> value != null && !value.isBlank())
                .findFirst();
    }

    public void setPreAuthTokenCookie(HttpServletResponse response, String token) {
        Cookie preAuthTokenCookie = new Cookie(PRE_AUTH_TOKEN_COOKIE_NAME, token);
        preAuthTokenCookie.setHttpOnly(true);
        preAuthTokenCookie.setSecure(cookieSecure);
        preAuthTokenCookie.setPath("/");
        preAuthTokenCookie.setMaxAge(PRE_AUTH_TOKEN_DURATION);
        response.addCookie(preAuthTokenCookie);
    }

    public void clearPreAuthTokenCookie(HttpServletResponse response) {
        Cookie preAuthTokenCookie = new Cookie(PRE_AUTH_TOKEN_COOKIE_NAME, "");
        preAuthTokenCookie.setHttpOnly(true);
        preAuthTokenCookie.setSecure(cookieSecure);
        preAuthTokenCookie.setPath("/");
        preAuthTokenCookie.setMaxAge(0);
        response.addCookie(preAuthTokenCookie);
    }

    public void setRefreshTokenCookie(HttpServletResponse response, String token) {
        Cookie refreshTokenCookie = new Cookie(REFRESH_TOKEN_COOKIE_NAME, token);
        refreshTokenCookie.setHttpOnly(true);
        refreshTokenCookie.setSecure(cookieSecure);
        refreshTokenCookie.setPath("/");
        refreshTokenCookie.setMaxAge(REFRESH_TOKEN_DURATION);
        response.addCookie(refreshTokenCookie);
    }

    public void clearRefreshTokenCookie(HttpServletResponse response) {
        Cookie refreshTokenCookie = new Cookie(REFRESH_TOKEN_COOKIE_NAME, "");
        refreshTokenCookie.setHttpOnly(true);
        refreshTokenCookie.setSecure(cookieSecure);
        refreshTokenCookie.setPath("/");
        refreshTokenCookie.setMaxAge(0);
        response.addCookie(refreshTokenCookie);
    }
}

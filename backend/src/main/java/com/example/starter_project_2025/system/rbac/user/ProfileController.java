package com.example.starter_project_2025.system.rbac.user;

import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.Collections;
import java.util.List;

@RestController
@RequestMapping("/api/profile")
@RequiredArgsConstructor
public class ProfileController {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    public record ProfileResponse(
            Long id,
            String fullName,
            String firstName,
            String lastName,
            String email,
            String employeeCode,
            String phoneNumber,
            String role,
            List<String> roles,
            String department,
            String status,
            String lastLogin,
            String lastLoginAt,
            String device,
            List<String> skills
    ) {}

    public record UpdateProfileRequest(
            String fullName,
            String email,
            String phoneNumber
    ) {}

    public record ChangePasswordRequest(
            String currentPassword,
            String newPassword,
            String confirmNewPassword
    ) {}

    @GetMapping
    public ResponseEntity<ProfileResponse> getProfile(Authentication authentication) {
        User user = getCurrentUser(authentication);
        return ResponseEntity.ok(toResponse(user));
    }

    @PutMapping
    public ResponseEntity<ProfileResponse> updateProfile(
            Authentication authentication,
            @RequestBody UpdateProfileRequest request
    ) {
        User user = getCurrentUser(authentication);
        if (request.fullName() != null && !request.fullName().trim().isEmpty()) {
            String trimmed = request.fullName().trim();
            int lastSpace = trimmed.lastIndexOf(' ');
            if (lastSpace > 0) {
                user.setFirstName(trimmed.substring(0, lastSpace).trim());
                user.setLastName(trimmed.substring(lastSpace + 1).trim());
            } else {
                user.setFirstName(trimmed);
                user.setLastName("");
            }
        }
        if (request.phoneNumber() != null) {
            String phoneNumber = request.phoneNumber().trim();
            user.setPhone(phoneNumber.isEmpty() ? null : phoneNumber);
        }
        userRepository.save(user);
        return ResponseEntity.ok(toResponse(user));
    }

    @PostMapping("/change-password")
    public ResponseEntity<Void> changePassword(
            Authentication authentication,
            @RequestBody ChangePasswordRequest request
    ) {
        User user = getCurrentUser(authentication);
        if (request.currentPassword() == null || !passwordEncoder.matches(request.currentPassword(), user.getPasswordHash())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Current password is incorrect");
        }
        if (request.newPassword() == null || request.newPassword().length() < 8) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "New password must be at least 8 characters");
        }
        user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        userRepository.save(user);
        return ResponseEntity.ok().build();
    }

    private User getCurrentUser(Authentication authentication) {
        if (authentication == null || authentication.getName() == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Not authenticated");
        }
        return userRepository.findByEmail(authentication.getName())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));
    }

    private ProfileResponse toResponse(User user) {
        String first = user.getFirstName() != null ? user.getFirstName() : "";
        String last = user.getLastName() != null ? user.getLastName() : "";
        String fullName = (first + " " + last).trim();
        List<String> roleNames = user.getRoles() != null
                ? user.getRoles().stream().map(r -> r.getName()).toList()
                : Collections.emptyList();
        String primaryRole = roleNames.isEmpty() ? "USER" : roleNames.get(0);
        String deptName = "";
        String statusStr = "Active";

        return new ProfileResponse(
                user.getId(),
                fullName,
                first,
                last,
                user.getEmail(),
                user.getUserCode() != null ? user.getUserCode() : "",
                user.getPhone() != null ? user.getPhone() : "",
                primaryRole,
                roleNames,
                deptName,
                statusStr,
                null,
                null,
                null,
                Collections.emptyList()
        );
    }
}

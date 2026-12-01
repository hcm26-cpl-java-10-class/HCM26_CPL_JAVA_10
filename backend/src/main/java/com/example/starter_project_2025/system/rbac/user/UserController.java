package com.example.starter_project_2025.system.rbac.user;

import com.example.starter_project_2025.base.crud.controller.BaseCrudDataIoController;
import com.example.starter_project_2025.base.crud.domain.BaseCrudRepository;
import com.example.starter_project_2025.base.crud.service.BaseCrudService;
import com.example.starter_project_2025.security.UserPrincipal;
import com.example.starter_project_2025.system.auth.authentication.AuthService;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.util.StringUtils;

import com.example.starter_project_2025.base.dataio.importer.result.ImportResult;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;

@RestController
@RequiredArgsConstructor
@RequestMapping("/api/users")
@FieldDefaults(level = AccessLevel.PRIVATE, makeFinal = true)
@Tag(name = "User", description = "APIs for managing users")
public class UserController
        extends BaseCrudDataIoController<User, Long, UserDTO, UserFilter> {

    UserService service;
    UserRepository repository;
    AuthService authService;
    UserImportService userImportService;
    UserSmartCreationService smartCreationService;

    @Override
    protected BaseCrudService<Long, UserDTO, UserFilter> getService() {
        return service;
    }

    @Override
    protected BaseCrudRepository<User, Long> getRepository() {
        return repository;
    }

    @Override
    protected Class<User> getEntityClass() {
        return User.class;
    }

    @PatchMapping("/{id}/lock")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> lockUser(@PathVariable Long id) {
        service.lockUser(id);
        return ResponseEntity.noContent().build();
    }

    @PatchMapping("/{id}/unlock")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> unlockUser(@PathVariable Long id) {
        service.unlockUser(id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/reset-password")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> resetPassword(@PathVariable Long id) {
        service.resetPassword(id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/revoke-sessions")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('USER_UPDATE')")
    public ResponseEntity<Void> revokeUserSessions(
            @PathVariable Long id,
            @AuthenticationPrincipal UserPrincipal principal,
            HttpServletRequest request
    ) {
        String xff = request.getHeader("X-Forwarded-For");
        String ip = StringUtils.hasText(xff) ? xff.split(",")[0].trim() : request.getRemoteAddr();
        authService.adminRevokeUserSessions(
                principal.getUser().getId(),
                principal.getUser().getEmail(),
                id,
                ip,
                request.getHeader("User-Agent")
        );
        return ResponseEntity.noContent().build();
    }

    /**
     * Imports users. The file is imported completely or not at all, and the first password of an account
     * without a Password cell is built from its email and date of birth (see {@link UserImportService}).
     */
    @Override
    @PostMapping(value = "/import", consumes = "multipart/form-data")
    @PreAuthorize("hasAuthority('USER_CREATE') or hasAuthority('USER_UPDATE')")
    public ImportResult importFile(@RequestParam("file") MultipartFile file) {
        return userImportService.importFile(file);
    }

    @GetMapping("/students")
    @PreAuthorize("hasAuthority('INVITATION_READ') or hasAuthority('USER_READ')")
    public ResponseEntity<List<StudentSummaryDTO>> students() {
        return ResponseEntity.ok(service.findStudents());
    }

    @PostMapping("/ai-smart-creation")
    @PreAuthorize("hasAuthority('USER_CREATE')")
    public ResponseEntity<UserSmartCreationResponse> extractUserDetails(
            @Valid @RequestBody UserSmartCreationRequest request
    ) {
        return ResponseEntity.ok(smartCreationService.extract(request));
    }

}

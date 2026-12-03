package com.example.starter_project_2025.system.demo.certificate;

import com.example.starter_project_2025.base.crud.controller.BaseCrudDataIoController;
import com.example.starter_project_2025.base.crud.domain.BaseCrudRepository;
import com.example.starter_project_2025.base.crud.service.BaseCrudService;
import com.example.starter_project_2025.security.UserPrincipal;
import com.example.starter_project_2025.system.demo.certificate.CertificateExtrasDTO.RevokeCertificateRequest;
import com.example.starter_project_2025.system.demo.certificate.CertificateExtrasDTO.StudentCertificateProgressItem;
import com.example.starter_project_2025.system.demo.certificate.CertificateExtrasDTO.SyncEligibleResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.UUID;

@RestController
@RequiredArgsConstructor
@RequestMapping("/api/certificates")
@FieldDefaults(level = AccessLevel.PRIVATE, makeFinal = true)
@Tag(name = "Certificate", description = "APIs for managing certificates")
public class CertificateController
        extends BaseCrudDataIoController<Certificate, Long, CertificateDTO, CertificateFilter> {

    CertificateService certificateService;
    CertificateRepository certificateRepository;
    CertificateQrService certificateQrService;

    @GetMapping("/verify/{verificationToken}")
    @Operation(summary = "Publicly verify a certificate by its UUID verification token")
    public CertificateVerificationDTO verify(@PathVariable UUID verificationToken) {
        return certificateService.verify(verificationToken);
    }

    @GetMapping(value = "/qr/{verificationToken}", produces = MediaType.IMAGE_PNG_VALUE)
    @Operation(summary = "Generate scannable PNG QR code for a certificate's public verification URL")
    public ResponseEntity<byte[]> qrCode(
            @PathVariable UUID verificationToken,
            @RequestParam(required = false) String origin,
            @RequestHeader(value = "Origin", required = false) String originHeader
    ) {
        certificateRepository.findByVerificationToken(verificationToken)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Certificate not found"));

        String effectiveOrigin = (origin != null && !origin.isBlank()) ? origin : originHeader;
        byte[] png = certificateQrService.generateVerificationQrPng(verificationToken, effectiveOrigin);
        return ResponseEntity.ok()
                .contentType(MediaType.IMAGE_PNG)
                .cacheControl(CacheControl.noCache())
                .body(png);
    }

    @GetMapping("/my-certificates")
    @Operation(summary = "List active earned certificates of the signed-in learner")
    public List<CertificateDTO> getMyCertificates(@AuthenticationPrincipal UserPrincipal principal) {
        Long userId = principal.getUser().getId();
        return certificateService.getMyCertificates(userId);
    }

    @GetMapping("/my-progress")
    @Operation(summary = "Track in-progress courses and remaining certificate eligibility requirements for the signed-in learner")
    public List<StudentCertificateProgressItem> getMyCertificateProgress(
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return certificateService.getMyCertificateProgress(principal.getUser().getId());
    }

    @GetMapping("/enrollment/{enrollmentId}")
    @PreAuthorize("hasAuthority('CERTIFICATE_READ')")
    public CertificateDTO getByEnrollment(@PathVariable Long enrollmentId) {
        return certificateService.getByEnrollment(enrollmentId);
    }

    @PostMapping("/{id}/revoke")
    @PreAuthorize("hasAnyRole('ADMIN', 'CLASS_ADMIN', 'PROGRAM_MANAGER') or hasAuthority('CERTIFICATE_UPDATE')")
    @Operation(summary = "Revoke an issued certificate with an audit reason")
    public CertificateDTO revoke(
            @PathVariable Long id,
            @Valid @RequestBody RevokeCertificateRequest request,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        String actor = principal != null && principal.getUser() != null
                ? principal.getUser().getEmail()
                : "ADMIN";
        return certificateService.revoke(id, request.reason(), actor);
    }

    @PostMapping("/{id}/reinstate")
    @PreAuthorize("hasAnyRole('ADMIN', 'CLASS_ADMIN', 'PROGRAM_MANAGER') or hasAuthority('CERTIFICATE_UPDATE')")
    @Operation(summary = "Reinstate a previously revoked certificate")
    public CertificateDTO reinstate(@PathVariable Long id) {
        return certificateService.reinstate(id);
    }

    @PostMapping("/sync-eligible")
    @PreAuthorize("hasAnyRole('ADMIN', 'TEACHER', 'CLASS_ADMIN', 'PROGRAM_MANAGER') or hasAuthority('CERTIFICATE_UPDATE')")
    @Operation(summary = "Issue certificates to active learners who already satisfy all course completion & grading criteria")
    public SyncEligibleResponse syncEligible(@RequestParam(required = false) Long courseId) {
        return certificateService.syncEligibleCertificates(courseId);
    }

    @Override
    protected BaseCrudService<Long, CertificateDTO, CertificateFilter> getService() {
        return certificateService;
    }

    @Override
    protected BaseCrudRepository<Certificate, Long> getRepository() {
        return certificateRepository;
    }

    @Override
    protected Class<Certificate> getEntityClass() {
        return Certificate.class;
    }
}

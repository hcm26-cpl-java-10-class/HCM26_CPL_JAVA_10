package com.example.starter_project_2025.system.interview.service;

import com.example.starter_project_2025.exception.BadRequestException;
import com.example.starter_project_2025.exception.ResourceNotFoundException;
import com.example.starter_project_2025.security.UserPrincipal;
import com.example.starter_project_2025.system.interview.domain.InterviewType;
import com.example.starter_project_2025.system.interview.domain.RecordedInterviewInvitation;
import com.example.starter_project_2025.system.interview.domain.RecordedInterviewStatus;
import com.example.starter_project_2025.system.interview.dto.RecordedInterviewCreateRequest;
import com.example.starter_project_2025.system.interview.dto.RecordedInterviewDTO;
import com.example.starter_project_2025.system.interview.dto.RecordedInterviewPublicDTO;
import com.example.starter_project_2025.system.interview.dto.InterviewUserOptionDTO;
import com.example.starter_project_2025.system.interview.repository.InterviewTypeRepository;
import com.example.starter_project_2025.system.interview.repository.RecordedInterviewInvitationRepository;
import com.example.starter_project_2025.system.notification.NotificationCategory;
import com.example.starter_project_2025.system.notification.NotificationService;
import com.example.starter_project_2025.system.notification.email.EmailOutboxService;
import com.example.starter_project_2025.system.rbac.user.User;
import com.example.starter_project_2025.system.rbac.user.UserRepository;
import com.example.starter_project_2025.system.project.tenant.Tenant;
import com.example.starter_project_2025.system.project.tenant.TenantRepository;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.channels.FileChannel;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.nio.file.StandardOpenOption;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

@Service
@RequiredArgsConstructor
public class RecordedInterviewService {

    private static final long MAX_VIDEO_BYTES = 250L * 1024 * 1024;
    private static final long MAX_CHUNK_BYTES = 8L * 1024 * 1024;
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final ConcurrentHashMap<Long, Object> UPLOAD_LOCKS = new ConcurrentHashMap<>();

    private final RecordedInterviewInvitationRepository invitationRepository;
    private final InterviewTypeRepository interviewTypeRepository;
    private final UserRepository userRepository;
    private final TenantRepository tenantRepository;
    private final EmailOutboxService emailOutboxService;
    private final ObjectMapper objectMapper;

    @Autowired(required = false)
    private NotificationService notificationService;

    @Value("${app.frontend-domain:http://localhost:5173}")
    private String frontendUrl;
    @Value("${app.interview.recordings.storage-path:./data/mock-interview-recordings}")
    private String storagePath;

    @Transactional
    public List<RecordedInterviewDTO> createInvitations(
            RecordedInterviewCreateRequest request, UserPrincipal principal) {
        User actor = requireActor(principal);
        Long tenantId = requireActiveTenant(actor);
        InterviewType type = interviewTypeRepository.findByIdAndTenantId(request.interviewTypeId(), tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Interview type not found"));
        List<RecordedInterviewDTO> results = new ArrayList<>();
        String batchId = "recorded-interview-" + UUID.randomUUID();
        for (RecordedInterviewCreateRequest.Recipient recipient : request.recipients()) {
            User target = resolveRecipient(recipient, tenantId);
            String email = (target == null ? recipient.email() : target.getEmail()).trim();
            String name = target == null
                    ? (recipient.name() == null || recipient.name().isBlank() ? email : recipient.name().trim())
                    : target.getFullName();
            String token = newToken();
            RecordedInterviewInvitation invitation = new RecordedInterviewInvitation();
            invitation.setTenantId(tenantId);
            invitation.setInterviewType(type);
            invitation.setInterviewTypeNameSnapshot(type.getName());
            invitation.setQuestionsSnapshot(serializeQuestions(type));
            invitation.setRecipientUser(target);
            invitation.setRecipientName(name);
            invitation.setRecipientEmail(email);
            invitation.setInvitedBy(actor);
            invitation.setTokenHash(hash(token));
            invitation.setStatus(RecordedInterviewStatus.INVITED);
            invitation.setTokenExpiresAt(Instant.now().plus(30, ChronoUnit.DAYS));
            invitation.setUploadedChunks(0);
            invitation = invitationRepository.saveAndFlush(invitation);

            String emailStatus;
            if (target != null) {
                if (notificationService != null) {
                    notificationService.createOnce(target.getId(), "recorded.interview.invitation." + invitation.getId(),
                            "New recorded mock interview", "You have a recorded interview to complete: " + type.getName(),
                            "/student/interviews/recorded/" + invitation.getId());
                }
                emailStatus = "IN_APP";
            } else {
                String link = frontendUrl.replaceAll("/+$", "") + "/interviews/record/" + token;
                String safeTypeName = type.getName().replaceAll("[\\r\\n]+", " ").trim();
                String subject = "Invitation: " + safeTypeName + " interview practice";
                String body = "<p>Hello " + escapeHtml(name) + ",</p>"
                        + "<p>You are invited to complete a recorded interview practice for <strong>"
                        + escapeHtml(type.getName()) + "</strong>.</p>"
                        + "<p>Open your individual interview link: <a href=\"" + escapeHtml(link)
                        + "\">Start interview</a></p>"
                        + "<p>Your submitted video is available to authorized interview reviewers for 30 days.</p>";
                emailOutboxService.enqueue(new EmailOutboxService.EnqueueCommand(
                        tenantId,
                        "recorded-interview:" + invitation.getId(),
                        batchId,
                        null,
                        email,
                        NotificationCategory.SYSTEM,
                        "RECORDED_INTERVIEW_INVITATION",
                        1,
                        "RECORDED_INTERVIEW:" + invitation.getId(),
                        subject,
                        body,
                        actor.getId(),
                        false));
                emailStatus = "QUEUED";
            }
            results.add(toDTO(invitation, emailStatus));
        }
        return results;
    }

    @Transactional(readOnly = true)
    public List<RecordedInterviewDTO> list(UserPrincipal principal) {
        User actor = requireActor(principal);
        Long tenantId = requireActiveTenant(actor);
        return invitationRepository.findAllByTenantIdOrderByCreatedAtDesc(tenantId).stream()
                .map(invite -> toDTO(invite, null)).toList();
    }

    @Transactional(readOnly = true)
    public List<InterviewUserOptionDTO> recipientOptions(UserPrincipal principal) {
        User actor = requireActor(principal);
        Long tenantId = requireActiveTenant(actor);
        return userRepository.findByTenantIdAndIsActiveTrue(tenantId).stream()
                .filter(user -> !Boolean.TRUE.equals(user.getLocked()))
                .filter(user -> user.getRoles().stream().anyMatch(role -> "STUDENT".equalsIgnoreCase(role.getName())))
                .map(user -> new InterviewUserOptionDTO(user.getId(), user.getFullName(), user.getEmail()))
                .toList();
    }

    @Transactional(readOnly = true)
    public List<RecordedInterviewDTO> mine(UserPrincipal principal) {
        User actor = requireActor(principal);
        requireActiveTenant(actor);
        return invitationRepository.findAllByRecipientUser_IdOrderByCreatedAtDesc(actor.getId()).stream()
                .map(invite -> toDTO(invite, "IN_APP")).toList();
    }

    @Transactional(readOnly = true)
    public RecordedInterviewPublicDTO getMine(Long id, UserPrincipal principal) {
        RecordedInterviewInvitation invite = findOwnedInvitation(id, principal);
        if (invite.getStatus() == RecordedInterviewStatus.SUBMITTED) return publicDTO(invite);
        ensureTokenUsable(invite);
        return new RecordedInterviewPublicDTO(invite.getRecipientName(), typeName(invite),
                questions(invite),
                invite.getStatus().name());
    }

    @Transactional
    public RecordedInterviewPublicDTO consentMine(Long id, UserPrincipal principal) {
        RecordedInterviewInvitation invite = findOwnedInvitation(id, principal);
        resetForConsent(invite);
        return getMine(id, principal);
    }

    @Transactional
    public void appendMineChunk(Long id, int chunkIndex, MultipartFile chunk, UserPrincipal principal) {
        RecordedInterviewInvitation invite = findOwnedInvitation(id, principal);
        appendChunk(invite, chunkIndex, chunk);
    }

    @Transactional
    public RecordedInterviewPublicDTO submitMine(Long id, UserPrincipal principal) {
        RecordedInterviewInvitation invite = findOwnedInvitation(id, principal);
        return submitInvitation(invite);
    }

    @Transactional(readOnly = true)
    public RecordedInterviewPublicDTO getPublicInterview(String token) {
        RecordedInterviewInvitation invite = findByToken(token);
        if (!invite.getTokenExpiresAt().isAfter(Instant.now())
                || invite.getStatus() == RecordedInterviewStatus.EXPIRED) {
            throw new ResourceNotFoundException("Interview invitation is unavailable");
        }
        if (invite.getStatus() == RecordedInterviewStatus.SUBMITTED) return publicDTO(invite);
        return new RecordedInterviewPublicDTO(
                invite.getRecipientName(),
                typeName(invite),
                questions(invite),
                invite.getStatus().name());
    }

    @Transactional
    public RecordedInterviewPublicDTO consent(String token) {
        RecordedInterviewInvitation invite = findByToken(token);
        resetForConsent(invite);
        return getPublicInterview(token);
    }

    private void resetForConsent(RecordedInterviewInvitation invite) {
        ensureTokenUsable(invite);
        if (invite.getStatus() == RecordedInterviewStatus.INVITED
                || invite.getStatus() == RecordedInterviewStatus.RECORDING) {
            deletePartial(invite);
            invite.setRecordingFileName(null);
            invite.setRecordingMimeType(null);
            invite.setRecordingSizeBytes(null);
            invite.setUploadedChunks(0);
            invite.setCameraConsentAt(Instant.now());
            invite.setStatus(RecordedInterviewStatus.RECORDING);
            invitationRepository.saveAndFlush(invite);
        }
    }

    @Transactional
    public void appendChunk(String token, int chunkIndex, MultipartFile chunk) {
        appendChunk(findByToken(token), chunkIndex, chunk);
    }

    private void appendChunk(RecordedInterviewInvitation invite, int chunkIndex, MultipartFile chunk) {
        if (chunk == null || chunk.isEmpty() || chunk.getSize() > MAX_CHUNK_BYTES) {
            throw new BadRequestException("Video chunk must be between 1 byte and 8 MB");
        }
        ensureTokenUsable(invite);
        if (invite.getStatus() != RecordedInterviewStatus.RECORDING || invite.getCameraConsentAt() == null) {
            throw new BadRequestException("Confirm camera consent before recording.");
        }
        if (chunkIndex < 0 || chunkIndex > 10000) throw new BadRequestException("Invalid video chunk index");
        String contentType = chunk.getContentType() == null ? "" : chunk.getContentType().toLowerCase(Locale.ROOT);
        if (!contentType.startsWith("video/webm")) throw new BadRequestException("Only WebM video is supported");
        if (chunkIndex == 0) {
            try (var signatureStream = chunk.getInputStream()) {
                byte[] signature = signatureStream.readNBytes(4);
                if (signature.length != 4 || signature[0] != 0x1a || signature[1] != 0x45
                        || signature[2] != (byte) 0xdf || signature[3] != (byte) 0xa3) {
                    throw new BadRequestException("Uploaded file is not a valid WebM recording.");
                }
            } catch (IOException e) {
                throw new BadRequestException("Could not inspect the uploaded video.");
            }
        }

        synchronized (UPLOAD_LOCKS.computeIfAbsent(invite.getId(), ignored -> new Object())) {
            if (chunkIndex < invite.getUploadedChunks()) return;
            if (chunkIndex != invite.getUploadedChunks()) throw new BadRequestException("Video chunks must be uploaded in order");
            long newSize = (invite.getRecordingSizeBytes() == null ? 0 : invite.getRecordingSizeBytes()) + chunk.getSize();
            if (newSize > MAX_VIDEO_BYTES) throw new BadRequestException("Recording size is limited to 250 MB");
            String fileName = invite.getRecordingFileName();
            if (fileName == null) {
                fileName = UUID.randomUUID() + ".webm";
                invite.setRecordingFileName(fileName);
                invite.setRecordingMimeType("video/webm");
            }
            Path part = recordingPath(fileName + ".part");
            try {
                Files.createDirectories(part.getParent());
                try (FileChannel channel = FileChannel.open(part,
                        StandardOpenOption.CREATE, StandardOpenOption.WRITE, StandardOpenOption.APPEND);
                     var input = chunk.getInputStream()) {
                    byte[] buffer = new byte[8192];
                    int read;
                    while ((read = input.read(buffer)) != -1) {
                        var bytes = java.nio.ByteBuffer.wrap(buffer, 0, read);
                        while (bytes.hasRemaining()) channel.write(bytes);
                    }
                    channel.force(false);
                }
                invite.setRecordingSizeBytes(newSize);
                invite.setUploadedChunks(invite.getUploadedChunks() + 1);
                invitationRepository.saveAndFlush(invite);
            } catch (IOException e) {
                throw new IllegalStateException("Could not store interview video chunk", e);
            }
        }
    }

    @Transactional
    public RecordedInterviewPublicDTO submit(String token) {
        return submitInvitation(findByToken(token));
    }

    private RecordedInterviewPublicDTO submitInvitation(RecordedInterviewInvitation invite) {
        if (invite.getStatus() == RecordedInterviewStatus.SUBMITTED) return publicDTO(invite);
        ensureTokenUsable(invite);
        if (invite.getStatus() != RecordedInterviewStatus.RECORDING || invite.getUploadedChunks() == 0) {
            throw new BadRequestException("Record and upload a video before submitting.");
        }
        Path part = recordingPath(invite.getRecordingFileName() + ".part");
        Path complete = recordingPath(invite.getRecordingFileName());
        try {
            if (!Files.isRegularFile(part) || Files.size(part) == 0) {
                throw new BadRequestException("The recorded video is missing.");
            }
            Files.move(part, complete, StandardCopyOption.ATOMIC_MOVE);
        } catch (IOException e) {
            throw new IllegalStateException("Could not finalize interview video", e);
        }
        invite.setStatus(RecordedInterviewStatus.SUBMITTED);
        invite.setSubmittedAt(Instant.now());
        invite.setVideoExpiresAt(Instant.now().plus(30, ChronoUnit.DAYS));
        invitationRepository.saveAndFlush(invite);
        return publicDTO(invite);
    }

    @Transactional(readOnly = true)
    public Resource video(Long id, UserPrincipal principal) {
        User actor = requireActor(principal);
        Long tenantId = requireActiveTenant(actor);
        RecordedInterviewInvitation invite = invitationRepository.findByIdAndTenantId(id, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Recorded interview not found"));
        if (invite.getStatus() != RecordedInterviewStatus.SUBMITTED
                || invite.getVideoExpiresAt() == null || !invite.getVideoExpiresAt().isAfter(Instant.now())) {
            throw new ResourceNotFoundException("Recorded video not found");
        }
        Path path = recordingPath(invite.getRecordingFileName());
        if (!Files.isRegularFile(path)) throw new ResourceNotFoundException("Recorded video not found");
        return new FileSystemResource(path);
    }

    @Transactional
    public int expireInvitationsAndDeleteVideos() {
        Instant now = Instant.now();
        int processed = 0;
        for (RecordedInterviewInvitation invite : invitationRepository.findAllByStatusAndTokenExpiresAtBefore(
                RecordedInterviewStatus.INVITED, now)) {
            invite.setStatus(RecordedInterviewStatus.EXPIRED);
            invitationRepository.save(invite);
            processed++;
        }
        for (RecordedInterviewInvitation invite : invitationRepository.findAllByStatusAndTokenExpiresAtBefore(
                RecordedInterviewStatus.RECORDING, now)) {
            deletePartial(invite);
            invite.setStatus(RecordedInterviewStatus.EXPIRED);
            invitationRepository.save(invite);
            processed++;
        }
        for (RecordedInterviewInvitation invite : invitationRepository.findAllByStatusAndVideoExpiresAtBefore(
                RecordedInterviewStatus.SUBMITTED, now)) {
            deletePartial(invite);
            deleteVideo(invite);
            invite.setStatus(RecordedInterviewStatus.EXPIRED);
            invite.setRecordingFileName(null);
            invite.setRecordingSizeBytes(null);
            invite.setVideoExpiresAt(null);
            invitationRepository.save(invite);
            processed++;
        }
        return processed;
    }

    private User resolveRecipient(RecordedInterviewCreateRequest.Recipient recipient, Long tenantId) {
        if ((recipient.userId() == null) == (recipient.email() == null || recipient.email().isBlank())) {
            throw new BadRequestException("Provide either an internal user ID or an email address for each recipient.");
        }
        if (recipient.userId() != null) {
            return userRepository.findByIdAndIsActiveTrue(recipient.userId())
                    .filter(user -> tenantId.equals(user.getTenantId()))
                    .orElseThrow(() -> new ResourceNotFoundException("Active recipient not found in this tenant"));
        }
        String email = recipient.email().trim();
        if (!email.matches("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$")) throw new BadRequestException("Invalid recipient email");
        return null;
    }

    private RecordedInterviewInvitation findByToken(String token) {
        if (token == null || token.length() < 32 || token.length() > 100) {
            throw new ResourceNotFoundException("Interview invitation not found");
        }
        return invitationRepository.findByTokenHash(hash(token))
                .orElseThrow(() -> new ResourceNotFoundException("Interview invitation not found"));
    }

    private RecordedInterviewInvitation findOwnedInvitation(Long id, UserPrincipal principal) {
        User actor = requireActor(principal);
        Long tenantId = requireActiveTenant(actor);
        return invitationRepository.findByIdAndTenantIdAndRecipientUser_Id(id, tenantId, actor.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Recorded interview not found"));
    }

    private void ensureTokenUsable(RecordedInterviewInvitation invite) {
        if (!invite.getTokenExpiresAt().isAfter(Instant.now())
                || invite.getStatus() == RecordedInterviewStatus.EXPIRED
                || invite.getStatus() == RecordedInterviewStatus.SUBMITTED) {
            throw new ResourceNotFoundException("Interview invitation is unavailable");
        }
    }

    private RecordedInterviewPublicDTO publicDTO(RecordedInterviewInvitation invite) {
        return new RecordedInterviewPublicDTO(invite.getRecipientName(), typeName(invite),
                questions(invite),
                invite.getStatus().name());
    }

    private RecordedInterviewDTO toDTO(RecordedInterviewInvitation invite, String emailStatus) {
        boolean videoAvailable = invite.getStatus() == RecordedInterviewStatus.SUBMITTED
                && invite.getVideoExpiresAt() != null && invite.getVideoExpiresAt().isAfter(Instant.now());
        return new RecordedInterviewDTO(invite.getId(), invite.getRecipientName(), invite.getRecipientEmail(),
                typeName(invite), invite.getStatus(), invite.getCreatedAt(), invite.getSubmittedAt(),
                invite.getVideoExpiresAt(), videoAvailable, emailStatus);
    }

    private User requireActor(UserPrincipal principal) {
        if (principal == null || principal.getUser() == null || principal.getUser().getId() == null) {
            throw new AccessDeniedException("Authenticated user is required.");
        }
        return userRepository.findByIdAndIsActiveTrue(principal.getUser().getId())
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
    }

    private Long requireActiveTenant(User actor) {
        Long tenantId = actor.getTenantId();
        Tenant tenant = tenantRepository.findById(tenantId)
                .orElseThrow(() -> new AccessDeniedException("Tenant scope is unavailable."));
        if (!Boolean.TRUE.equals(tenant.getActive()) || !Boolean.TRUE.equals(tenant.getIsActive())) {
            throw new AccessDeniedException("The tenant is not active.");
        }
        return tenantId;
    }

    private Path recordingPath(String name) {
        if (name == null || !name.matches("[a-f0-9-]{36}\\.webm(?:\\.part)?")) {
            throw new ResourceNotFoundException("Recorded video not found");
        }
        return Path.of(storagePath).toAbsolutePath().normalize().resolve(name);
    }

    private void deletePartial(RecordedInterviewInvitation invite) {
        if (invite.getRecordingFileName() == null) return;
        try { Files.deleteIfExists(recordingPath(invite.getRecordingFileName() + ".part")); }
        catch (IOException e) { throw new IllegalStateException("Could not remove expired video upload", e); }
    }

    private void deleteVideo(RecordedInterviewInvitation invite) {
        if (invite.getRecordingFileName() == null) return;
        try { Files.deleteIfExists(recordingPath(invite.getRecordingFileName())); }
        catch (IOException e) { throw new IllegalStateException("Could not remove expired interview video", e); }
    }

    private String newToken() {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    private String hash(String value) {
        try { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes(java.nio.charset.StandardCharsets.UTF_8))); }
        catch (Exception e) { throw new IllegalStateException("SHA-256 is unavailable", e); }
    }

    private String escapeHtml(String value) {
        return org.springframework.web.util.HtmlUtils.htmlEscape(value == null ? "" : value);
    }

    private String serializeQuestions(InterviewType type) {
        try {
            return objectMapper.writeValueAsString(type.getQuestions().stream()
                    .map(question -> question.getPrompt()).toList());
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Could not snapshot interview questions", e);
        }
    }

    private List<String> questions(RecordedInterviewInvitation invite) {
        try {
            return objectMapper.readValue(invite.getQuestionsSnapshot(), new TypeReference<List<String>>() { });
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Stored interview questions are invalid", e);
        }
    }

    private String typeName(RecordedInterviewInvitation invite) {
        return invite.getInterviewTypeNameSnapshot() == null
                ? invite.getInterviewType().getName() : invite.getInterviewTypeNameSnapshot();
    }
}

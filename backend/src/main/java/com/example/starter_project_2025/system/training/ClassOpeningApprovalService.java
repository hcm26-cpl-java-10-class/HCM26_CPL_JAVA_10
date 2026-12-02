package com.example.starter_project_2025.system.training;

import com.example.starter_project_2025.exception.BadRequestException;
import com.example.starter_project_2025.exception.ConflictException;
import com.example.starter_project_2025.exception.ResourceNotFoundException;
import com.example.starter_project_2025.security.UserPrincipal;
import com.example.starter_project_2025.system.notification.NotificationService;
import com.example.starter_project_2025.system.rbac.user.UserRepository;
import com.example.starter_project_2025.system.training.entity.ClassOpeningApproval;
import com.example.starter_project_2025.system.training.entity.ClassOpeningApproval.Status;
import com.example.starter_project_2025.system.training.entity.TrainingClass;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Clock;
import java.time.Instant;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Objects;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ClassOpeningApprovalService {
    private final TrainingClassRepository classes;
    private final ClassOpeningApprovalRepository approvals;
    private final ClassReadinessService readiness;
    private final ClassHistoryService history;
    private final UserRepository users;
    private final NotificationService notifications;
    private final Clock trainingClassClock;

    @Value("${app.training.approval.enabled:false}")
    private boolean enabled;
    @Value("${app.training.approval.decision-authority:}")
    private String decisionAuthority;

    @Schema(name = "ClassOpeningApprovalView")
    public record View(boolean enabled, boolean canRequest, boolean canDecide, String message,
                       Status status, int attempt, Long requestedBy, Instant requestedAt,
                       Long decidedBy, Instant decidedAt, String reason) {}
    public record Decision(@Positive int attempt, @NotNull Boolean approved, @Size(max = 500) String reason) {}

    public View get(Long id) {
        var item = classes.findByIdAndIsActiveTrue(id).orElseThrow(ClassOpeningApprovalService::missingClass);
        return view(item, configured() ? approvals.findById(id).orElse(null) : null);
    }

    @Transactional
    public View request(Long id) {
        ensureConfigured();
        var actor = actorId();
        var item = assignedClass(id);
        var approval = approvals.findById(id).orElseGet(ClassOpeningApproval::new);
        String context = contextHash(item);
        if ((approval.getStatus() == Status.REQUESTED || approval.getStatus() == Status.APPROVED)
                && context.equals(approval.getContextHash())) return view(item, approval);
        requireReady(id);
        requireManager(item);
        var before = snapshot(approval);
        approval.setClassId(id);
        approval.setStatus(Status.REQUESTED);
        approval.setAttempt(approval.getAttempt() + 1);
        approval.setRequestedBy(actor);
        approval.setRequestedAt(trainingClassClock.instant());
        approval.setContextHash(context);
        approval.setDecidedBy(null);
        approval.setDecidedAt(null);
        approval.setReason(null);
        approval = approvals.save(approval);
        history.record(ClassHistoryService.Action.APPROVAL_REQUESTED, id, before, snapshot(approval));
        return view(item, approval);
    }

    @Transactional
    public View decide(Long id, Decision decision) {
        ensureConfigured();
        if (!isReviewer(SecurityContextHolder.getContext().getAuthentication())) throw new AccessDeniedException("Bạn không có quyền duyệt khai giảng.");
        Long actor = actorId();
        var item = assignedClass(id);
        var approval = approvals.findById(id).orElseThrow(() -> new ConflictException("Lớp chưa có yêu cầu phê duyệt."));
        if (approval.getAttempt() != decision.attempt() || approval.getStatus() != Status.REQUESTED)
            throw new ConflictException("Yêu cầu đã thay đổi. Vui lòng tải lại trước khi quyết định.");
        if (Objects.equals(actor, approval.getRequestedBy())) throw new AccessDeniedException("Người gửi không thể tự duyệt yêu cầu.");
        if (decision.approved() == null || decision.reason() == null || decision.reason().isBlank())
            throw new BadRequestException("Vui lòng chọn kết quả và nhập lý do xử lý yêu cầu.");
        String reason = ClassHistoryService.redact(decision.reason().strip());
        if (reason.length() > 500) throw new BadRequestException("Lý do không được vượt quá 500 ký tự.");
        if (decision.approved()) {
            if (!contextHash(item).equals(approval.getContextHash()))
                throw new ConflictException("Thông tin lớp đã thay đổi. Vui lòng gửi lại yêu cầu.");
            requireReady(id);
        }
        Long managerId = requireManager(item);
        var before = snapshot(approval);
        var status = decision.approved() ? Status.APPROVED : Status.REJECTED;
        approval.setStatus(status);
        approval.setDecidedBy(actor);
        approval.setDecidedAt(trainingClassClock.instant());
        approval.setReason(reason);
        history.record(decision.approved() ? ClassHistoryService.Action.APPROVAL_APPROVED : ClassHistoryService.Action.APPROVAL_REJECTED,
                id, before, snapshot(approval));
        notifications.createOnce(managerId, "class-opening:" + id + ":" + approval.getAttempt(),
                "Kết quả phê duyệt khai giảng", item.getCode() + (decision.approved() ? " đã được duyệt khai giảng." : " bị từ chối khai giảng."),
                "/classes/" + id + "?tab=info");
        return view(item, approval);
    }

    private View view(TrainingClass item, ClassOpeningApproval approval) {
        boolean configured = configured();
        boolean assigned = "assigned".equals(item.getStatus());
        var authentication = SecurityContextHolder.getContext().getAuthentication();
        Long actor = ClassHistoryService.currentActorId();
        Status status = approval == null ? null : approval.getStatus();
        boolean stale = approval != null && !contextHash(item).equals(approval.getContextHash());
        boolean canRequest = configured && assigned && actor != null && hasAuthority(authentication, "CLASS_UPDATE")
                && (status == null || status == Status.REJECTED || stale);
        boolean canDecide = configured && assigned && status == Status.REQUESTED && isReviewer(authentication)
                && !Objects.equals(actor, approval.getRequestedBy());
        String message = !configured ? "Chưa bật quy trình phê duyệt khai giảng."
                : !assigned ? "Chỉ xử lý yêu cầu khi lớp ở trạng thái Đã phân công."
                : stale ? "Thông tin lớp đã thay đổi. Vui lòng gửi lại yêu cầu."
                : status == null ? "Chưa có yêu cầu phê duyệt." : null;
        if (approval == null) return new View(configured, canRequest, canDecide, message, null, 0, null, null, null, null, null);
        return new View(configured, canRequest, canDecide, message, status, approval.getAttempt(), approval.getRequestedBy(),
                approval.getRequestedAt(), approval.getDecidedBy(), approval.getDecidedAt(), approval.getReason());
    }

    private boolean configured() {
        return enabled && !decisionAuthority.isBlank();
    }

    private boolean isReviewer(Authentication authentication) {
        return configured() && authentication != null && authentication.getPrincipal() instanceof UserPrincipal
                && hasAuthority(authentication, "CLASS_READ") && hasAuthority(authentication, decisionAuthority.strip());
    }

    private static boolean hasAuthority(Authentication authentication, String authority) {
        return authentication != null && authentication.isAuthenticated()
                && authentication.getAuthorities().stream().anyMatch(granted -> authority.equals(granted.getAuthority()));
    }

    private void ensureConfigured() {
        if (!configured()) throw new ConflictException("Chưa bật quy trình phê duyệt khai giảng.");
    }

    private static Long actorId() {
        Long id = ClassHistoryService.currentActorId();
        if (id == null) throw new AccessDeniedException("Không xác định được tài khoản đang xử lý yêu cầu.");
        return id;
    }

    private TrainingClass assignedClass(Long id) {
        var item = classes.findForUpdate(id).orElseThrow(ClassOpeningApprovalService::missingClass);
        if (!"assigned".equals(item.getStatus())) throw new ConflictException("Lớp phải ở trạng thái Đã phân công.");
        return item;
    }

    private static ResourceNotFoundException missingClass() {
        return new ResourceNotFoundException("Không tìm thấy lớp học.");
    }

    private Long requireManager(TrainingClass item) {
        Long id = item.getClassAdminId();
        if (id == null || users.findByIdAndIsActiveTrue(id).filter(user -> !Boolean.TRUE.equals(user.getLocked())).isEmpty())
            throw new BadRequestException("Vui lòng chọn lại quản lý lớp có tài khoản đang hoạt động.");
        return id;
    }

    private void requireReady(Long id) {
        var result = readiness.get(id);
        if (result.checks().isEmpty() || result.checks().stream().anyMatch(check -> check.status() != ClassReadinessService.State.READY))
            throw new ConflictException("Lớp chưa đáp ứng đầy đủ điều kiện khai giảng.");
    }

    private static String contextHash(TrainingClass item) {
        Object[] fields = {item.getCode(), item.getName(), item.getSite(), item.getTraineeType(), item.getProgram(),
                item.getClassAdminId(), item.getClassAdmin(), item.getMasterTrainerId(), item.getMasterTrainer(),
                item.getStartDate(), item.getEndDate(), item.getPlannedSize(), item.getDeliveryType(), item.getFormatType(),
                item.getLocation(), item.getSkills()};
        try {
            var digest = MessageDigest.getInstance("SHA-256");
            for (Object field : fields) {
                if (field == null) {
                    digest.update((byte) 0);
                    continue;
                }
                byte[] value = field.toString().getBytes(StandardCharsets.UTF_8);
                digest.update((value.length + ":").getBytes(StandardCharsets.UTF_8));
                digest.update(value);
            }
            return HexFormat.of().formatHex(digest.digest());
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException(exception);
        }
    }

    private static Map<String, Object> snapshot(ClassOpeningApproval approval) {
        if (approval.getStatus() == null) return Map.of();
        Map<String, Object> state = new LinkedHashMap<>();
        state.put("decision", approval.getStatus().name());
        state.put("approvalAttempt", approval.getAttempt());
        state.put("reason", approval.getReason());
        return state;
    }
}

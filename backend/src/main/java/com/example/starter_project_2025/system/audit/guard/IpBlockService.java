package com.example.starter_project_2025.system.audit.guard;

import com.example.starter_project_2025.exception.BadRequestException;
import com.example.starter_project_2025.exception.ResourceNotFoundException;
import com.example.starter_project_2025.system.audit.AuditLogService;
import com.example.starter_project_2025.system.audit.AuditSupport;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Pattern;

/**
 * Temporary blocking of IP addresses. The active set is cached in memory so the request filter can check it
 * without touching the database; every change is written to the audit log.
 */
@Service
@RequiredArgsConstructor
public class IpBlockService {

    private static final Logger log = LoggerFactory.getLogger(IpBlockService.class);
    private static final String ENTITY = "IP_ADDRESS";
    private static final Pattern IP_PATTERN = Pattern.compile("^[0-9a-fA-F:.]{3,45}$");

    private final BlockedIpRepository repository;
    private final AuditLogService auditLogService;

    private final Map<String, LocalDateTime> active = new ConcurrentHashMap<>();

    /** Loaded on first use, not at startup, so this runtime service stays free of startup callbacks. */
    private volatile boolean loaded;

    private void ensureLoaded() {
        if (loaded) {
            return;
        }

        try {
            repository.findByBlockedUntilAfterOrderByBlockedUntilAsc(LocalDateTime.now())
                    .forEach(ip -> active.putIfAbsent(ip.getIpAddress(), ip.getBlockedUntil()));
            loaded = true;
        } catch (RuntimeException ex) {
            log.warn("Could not load blocked IP addresses: {}", ex.getMessage());
        }
    }

    public boolean isBlocked(String ip) {
        if (ip == null) {
            return false;
        }

        ensureLoaded();

        LocalDateTime until = active.get(ip);

        if (until == null) {
            return false;
        }

        if (until.isBefore(LocalDateTime.now())) {
            active.remove(ip);
            return false;
        }

        return true;
    }

    @Transactional
    public BlockedIpDTO block(String ip, int days, String reason, Long adminId, String adminEmail, String requesterIp) {
        String address = ip == null ? "" : ip.trim();

        if (!IP_PATTERN.matcher(address).matches()) {
            throw new BadRequestException("Invalid IP address");
        }

        if (address.equals(requesterIp)) {
            throw new BadRequestException("You cannot block your own IP address");
        }

        LocalDateTime until = LocalDate.now().plusDays(days).atStartOfDay();
        String cleanReason = reason == null || reason.isBlank() ? null : reason.trim();

        BlockedIp entry = repository.findByIpAddress(address)
                .orElseGet(() -> BlockedIp.builder().ipAddress(address).build());
        entry.setBlockedUntil(until);
        entry.setReason(cleanReason);
        entry.setBlockedBy(adminEmail);
        repository.save(entry);
        active.put(address, until);

        auditLogService.logAs(adminId, adminEmail, "BLOCK_IP", ENTITY, address, null,
                AuditSupport.json("blockedUntil", until.toString(), "days", days, "reason", cleanReason),
                null, "SUCCESS");

        return BlockedIpDTO.from(entry);
    }

    @Transactional
    public void unblock(String ip, Long adminId, String adminEmail) {
        BlockedIp entry = repository.findByIpAddress(ip)
                .orElseThrow(() -> new ResourceNotFoundException("IP address is not blocked"));
        repository.delete(entry);
        active.remove(ip);

        auditLogService.logAs(adminId, adminEmail, "UNBLOCK_IP", ENTITY, ip,
                AuditSupport.json("blockedUntil", entry.getBlockedUntil().toString()), null,
                null, "SUCCESS");
    }

    @Transactional(readOnly = true)
    public List<BlockedIpDTO> list() {
        return repository.findByBlockedUntilAfterOrderByBlockedUntilAsc(LocalDateTime.now()).stream()
                .map(BlockedIpDTO::from)
                .toList();
    }

    /** Removes expired entries and records the automatic unblock. */
    @Scheduled(fixedDelayString = "${app.security.block.expiry-check-ms:60000}")
    @Transactional
    public void releaseExpired() {
        for (BlockedIp entry : repository.findByBlockedUntilBefore(LocalDateTime.now())) {
            repository.delete(entry);
            active.remove(entry.getIpAddress());
            auditLogService.logAs(null, "SYSTEM", "AUTO_UNBLOCK_IP", ENTITY, entry.getIpAddress(),
                    AuditSupport.json("blockedUntil", entry.getBlockedUntil().toString()), null,
                    null, "SUCCESS");
        }
    }
}

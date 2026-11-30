package com.example.starter_project_2025.system.audit.guard;

import java.time.LocalDateTime;

public record BlockedIpDTO(String ipAddress, String reason, String blockedBy, LocalDateTime blockedUntil) {

    public static BlockedIpDTO from(BlockedIp ip) {
        return new BlockedIpDTO(ip.getIpAddress(), ip.getReason(), ip.getBlockedBy(), ip.getBlockedUntil());
    }
}

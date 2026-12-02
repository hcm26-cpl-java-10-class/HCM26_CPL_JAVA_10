package com.example.starter_project_2025.system.audit.guard;

import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface BlockedIpRepository extends JpaRepository<BlockedIp, Long> {

    Optional<BlockedIp> findByIpAddress(String ipAddress);

    List<BlockedIp> findByBlockedUntilAfterOrderByBlockedUntilAsc(LocalDateTime now);

    List<BlockedIp> findByBlockedUntilBefore(LocalDateTime now);
}

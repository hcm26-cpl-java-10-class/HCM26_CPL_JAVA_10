package com.example.starter_project_2025.system.auth.loginactivity;

import com.example.starter_project_2025.system.rbac.user.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;

@Service
@RequiredArgsConstructor
@Slf4j
public class LoginLockoutExpiryJob {

    private final UserRepository userRepository;

    @Transactional
    @Scheduled(fixedDelayString = "${app.security.login-lockout.cleanup-interval-ms:30000}")
    public void unlockExpiredAccounts() {
        int unlockedCount = userRepository.unlockExpiredLoginLocks(Instant.now());
        if (unlockedCount > 0) {
            log.info("Automatically unlocked {} accounts after their login lockout expired", unlockedCount);
        }
    }
}
